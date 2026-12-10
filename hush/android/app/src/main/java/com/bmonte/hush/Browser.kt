package com.bmonte.hush

import android.Manifest
import android.app.AlertDialog
import android.app.DownloadManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.net.http.SslError
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.Message
import android.text.TextUtils
import android.view.View
import android.view.ViewGroup
import android.webkit.*
import androidx.compose.runtime.*
import androidx.core.content.ContextCompat
import androidx.webkit.ProfileStore
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.util.UUID
import java.net.URLDecoder
import java.net.URLEncoder
import java.util.Locale

const val PRIVATE_PROFILE = "hush-private"

enum class Screen { Browser, Tabs, Bookmarks, History, Settings, Log }

class Tab(val id: Int) {
    var url by mutableStateOf("")
    var title by mutableStateOf("")
    var progress by mutableFloatStateOf(0f)
    var loading by mutableStateOf(false)
    var canBack by mutableStateOf(false)
    var canForward by mutableStateOf(false)
    var blocked by mutableIntStateOf(0)
    var home by mutableStateOf(true)
    var secure by mutableStateOf(false)
    var desktop by mutableStateOf(false)
    var viewGen by mutableIntStateOf(0)
    var parentId = -1
    var pendingUrl: String? = null
    var errorUrl: String? = null
    var webView: WebView? = null
    /** Private tab: its own cookies and storage (deleted when the last private tab closes), no history, no session, no site log. */
    var isPrivate = false
    var lastActive = System.currentTimeMillis()
    /** Put to sleep (its page closed to free memory); reloads when opened. */
    var sleeping by mutableStateOf(false)
    /** When reader view is showing: the page it was made from. */
    var readerOf by mutableStateOf<String?>(null)
    var readerLoading = false
    /** Secret for the element picker's messages, so a page can't fake them. */
    var pickToken: String? = null
    var scriptHandler: androidx.webkit.ScriptHandler? = null
    /** Whether the page now loading got the page script at document start (otherwise it's added as soon as possible). */
    var pageHasScript = false
    /** Domains blocked on the page now showing (for the shield and the site log). */
    val blockedHosts: MutableSet<String> = java.util.concurrent.ConcurrentHashMap.newKeySet()

    @Volatile
    var pageHost: String? = null

    val label: String get() = if (home) "New tab" else title.ifBlank { UrlUtil.displayHost(url) }
}

/** Everything the browser does that is not drawing: tabs, web views, privacy rules, downloads. */
class Browser(val activity: MainActivity) {
    val prefs = Prefs(activity)
    val blocker = Blocker(activity)
    val bookmarks = BookmarkStore(File(activity.filesDir, "bookmarks.json"))
    val history = HistoryStore(File(activity.filesDir, "history.json"))

    init {
        val webViewVersion = try {
            androidx.webkit.WebViewCompat.getCurrentWebViewPackage(activity)?.versionName ?: "?"
        } catch (e: Exception) {
            "?"
        }
        val appVersion = try {
            activity.packageManager.getPackageInfo(activity.packageName, 0).versionName
        } catch (e: Exception) {
            "?"
        }
        SiteLog.start(activity.filesDir, "Hush $appVersion · Android ${android.os.Build.VERSION.RELEASE} · WebView $webViewVersion")
    }

    val tabs = mutableStateListOf<Tab>()
    var currentId by mutableIntStateOf(-1)
    var screen by mutableStateOf(Screen.Browser)
    var menuOpen by mutableStateOf(false)
    var shieldOpen by mutableStateOf(false)
    var findOpen by mutableStateOf(false)
    /** Selected text waiting for the "Search with…" choice. */
    var searchPick by mutableStateOf<String?>(null)
    /** "Fire" confirmation showing. */
    var fireAsk by mutableStateOf(false)
    var findTotal by mutableIntStateOf(0)
    var findIndex by mutableIntStateOf(0)
    var addressFocused by mutableStateOf(false)
    var addressText by mutableStateOf("")
    var addressFocusTick by mutableIntStateOf(0)
    var message by mutableStateOf<String?>(null)
    var syncStatus by mutableStateOf("")
    var busy by mutableStateOf(false)

    private var nextId = 1
    private val bypass = HashSet<String>()
    private val httpOk = HashSet<String>()
    private val upgraded = HashMap<String, String>()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val main = Handler(Looper.getMainLooper())

    val current: Tab? get() = tabs.firstOrNull { it.id == currentId }

    val filters = Filters(activity)
    private var contentScript = ""

    init {
        Thread { blocker.load(); main.post { updateBlocklistInfo() } }.start()
        Thread {
            filters.load()
            main.post {
                SiteLog.add("FILTERS", if (filters.loaded) "element-hiding lists ${filters.version}" else "element-hiding lists missing")
                refreshContentScripts()
            }
        }.start()
        CookieManager.getInstance().setAcceptCookie(true)
        main.post { deletePrivateProfile() } // leftovers from last time
        main.postDelayed({ main.post(sleepLoop) }, 60_000)
    }

    private fun updateBlocklistInfo() {
        if (blocker.count > 0 && prefs.blocklistInfo.isEmpty()) prefs.blocklistInfo = "Built-in list"
    }

    // ------------------------------------------------------------------ tabs

    fun newTab(url: String? = null, activate: Boolean = true, parent: Tab? = null, private: Boolean = false): Tab {
        val t = Tab(nextId++)
        t.isPrivate = private || parent?.isPrivate == true // tabs opened from a private tab stay private
        t.parentId = parent?.id ?: -1
        t.desktop = prefs.desktopDefault
        tabs.add(t)
        if (activate) select(t)
        if (url != null) load(t, url)
        return t
    }

    fun select(t: Tab) {
        current?.lastActive = System.currentTimeMillis()
        t.lastActive = System.currentTimeMillis()
        if (t.sleeping) {
            t.sleeping = false
            if (t.webView == null && t.pendingUrl != null) {
                val u = t.pendingUrl!!
                t.pendingUrl = null
                main.post { load(t, u) }
            }
        }
        currentId = t.id
        screen = Screen.Browser
        findOpen = false
        for (o in tabs) {
            if (o.id == t.id) o.webView?.onResume() else o.webView?.onPause()
        }
        addressText = ""
    }

    fun closeTab(t: Tab) {
        val idx = tabs.indexOf(t)
        if (idx < 0) return
        val wasCurrent = t.id == currentId
        val parent = tabs.firstOrNull { it.id == t.parentId }
        tabs.removeAt(idx)
        t.webView?.let { destroyWebView(it) }
        t.webView = null
        if (t.isPrivate && tabs.none { it.isPrivate }) main.postDelayed({ deletePrivateProfile() }, 500)
        if (tabs.isEmpty()) {
            newTab()
        } else if (wasCurrent) {
            select(parent ?: tabs[minOf(idx, tabs.size - 1)])
        }
    }

    fun closeAllTabs() {
        for (t in tabs.toList()) t.webView?.let { destroyWebView(it) }
        tabs.clear()
        main.postDelayed({ deletePrivateProfile() }, 500)
        newTab()
    }

    private fun destroyWebView(wv: WebView) {
        (wv.parent as? ViewGroup)?.removeView(wv)
        wv.stopLoading()
        wv.destroy()
    }

    // ------------------------------------------------------------------ navigation

    fun navigate(tab: Tab, input: String) {
        val url = UrlUtil.toUrl(input, Engine.byId(prefs.engine))
        if (url.isEmpty()) return
        load(tab, url)
    }

    /** Strips tracking parameters and upgrades http to https, as the privacy settings say. */
    private fun rewrite(url: String): String {
        var t = url
        if (prefs.stripParams) t = UrlUtil.stripTracking(t)
        if (prefs.httpsOnly && t.startsWith("http://", true)) {
            val h = UrlUtil.host(t)
            if (h != null && !UrlUtil.isLocalHost(h) && h !in httpOk) {
                val up = "https://" + t.substring(7)
                upgraded[up] = t
                t = up
            }
        }
        return t
    }

    private fun isBlockedPage(url: String): Boolean {
        if (!prefs.blockTrackers) return false
        val h = UrlUtil.host(url) ?: return false
        if (h in bypass || prefs.isAllowed(h)) return false
        return blocker.isBlocked(h)
    }

    fun load(tab: Tab, url: String) {
        val wv = ensureWebView(tab)
        tab.pendingUrl = null
        tab.errorUrl = null
        tab.home = false
        val t = rewrite(url)
        if (t != url) log(tab, if (t.startsWith("https://") && url.startsWith("http://", true)) "UPGRADE" else "CLEANED", "${SiteLog.short(url)}  →  ${SiteLog.short(t)}")
        tab.url = t
        tab.pageHost = UrlUtil.host(t)
        tab.secure = t.startsWith("https://")
        if (isBlockedPage(t)) {
            log(tab, "BLOCKED", "page ${UrlUtil.host(t)} is on the blocklist — shown the Blocked page")
            tab.errorUrl = t
            wv.loadDataWithBaseURL(null, blockedHtml(t), "text/html", "utf-8", null)
        } else {
            wv.loadUrl(t)
        }
    }

    /** Shows the Hush home page in this tab; Back returns to the page. */
    fun goHome(t: Tab) {
        if (t.home) return
        t.webView?.stopLoading()
        t.loading = false
        t.blocked = 0
        t.home = true
    }

    /** Android's print screen, where "Save as PDF" is one of the printers. */
    fun print(t: Tab) {
        val wv = t.webView
        if (t.home || wv == null) return
        try {
            val name = t.title.ifBlank { UrlUtil.displayHost(t.url) }.replace(Regex("[\\\\/:*?\"<>|]"), " ").trim().take(80).ifBlank { "Hush page" }
            val pm = activity.getSystemService(android.content.Context.PRINT_SERVICE) as android.print.PrintManager
            pm.print(name, wv.createPrintDocumentAdapter(name), android.print.PrintAttributes.Builder().build())
        } catch (e: Exception) {
            toast("Printing isn't available")
        }
    }

    fun back(): Boolean {
        val t = current ?: return false
        val wv = t.webView
        if (t.home && wv != null && t.url.startsWith("http")) {
            t.home = false
            return true
        }
        if (!t.home && wv != null && wv.canGoBack()) {
            wv.goBack()
            return true
        }
        val parent = tabs.firstOrNull { it.id == t.parentId }
        if (parent != null) {
            closeTab(t)
            select(parent)
            return true
        }
        if (t.home && tabs.size > 1) {
            closeTab(t)
            return true
        }
        return false
    }

    fun forward() {
        current?.webView?.takeIf { it.canGoForward() }?.goForward()
    }

    fun reload(t: Tab) {
        val e = t.errorUrl
        if (e != null) load(t, e) else t.webView?.reload()
    }

    fun stop(t: Tab) {
        t.webView?.stopLoading()
        t.loading = false
    }

    fun toggleDesktop(t: Tab) {
        t.desktop = !t.desktop
        t.webView?.let { applyUa(it, t) }
        reload(t)
    }

    fun setSiteAllowed(t: Tab, allowed: Boolean) {
        val h = t.pageHost ?: return
        prefs.setAllowed(h, allowed)
        refreshContentScripts()
        reload(t)
    }

    fun share(url: String) {
        val i = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, url)
        activity.startActivity(Intent.createChooser(i, null))
    }

    fun toggleBookmark(t: Tab) {
        if (t.home || t.url.isBlank()) return
        val existing = bookmarks.findByUrl(t.url)
        if (existing != null) {
            bookmarks.remove(existing.id)
            toast("Bookmark removed")
        } else {
            bookmarks.add(t.title, t.url)
            toast("Bookmarked")
        }
    }

    // ------------------------------------------------------------------ find in page

    fun find(q: String) {
        val wv = current?.webView ?: return
        if (q.isEmpty()) {
            wv.clearMatches()
            findTotal = 0
            findIndex = 0
        } else wv.findAllAsync(q)
    }

    fun findNext(forward: Boolean) {
        current?.webView?.findNext(forward)
    }

    fun closeFind() {
        current?.webView?.clearMatches()
        findOpen = false
        findTotal = 0
        findIndex = 0
    }

    // ------------------------------------------------------------------ web view

    fun webViewFor(tab: Tab): WebView {
        val wv = ensureWebView(tab)
        (wv.parent as? ViewGroup)?.removeView(wv)
        val p = tab.pendingUrl
        if (p != null) {
            tab.pendingUrl = null
            load(tab, p)
        }
        return wv
    }

    private fun ensureWebView(tab: Tab): WebView {
        tab.webView?.let { return it }
        val wv: WebView = HushWebView(activity) { text, choose ->
            if (choose) searchPick = text else newTab(Engine.byId(prefs.engine).searchUrl(text), parent = tab)
        }
        if (tab.isPrivate && WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
            try {
                ProfileStore.getInstance().getOrCreateProfile(PRIVATE_PROFILE)
                WebViewCompat.setProfile(wv, PRIVATE_PROFILE) // must come before anything else touches the web view
            } catch (e: Exception) {
            }
        }
        tab.webView = wv
        wv.setBackgroundColor(ContextCompat.getColor(activity, R.color.hush_bg))
        val s = wv.settings
        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.mediaPlaybackRequiresUserGesture = true
        s.useWideViewPort = true
        s.loadWithOverviewMode = true
        s.setSupportZoom(true)
        s.builtInZoomControls = true
        s.displayZoomControls = false
        s.allowFileAccess = false
        s.allowContentAccess = false
        s.javaScriptCanOpenWindowsAutomatically = false
        s.setSupportMultipleWindows(true)
        s.safeBrowsingEnabled = false
        s.saveFormData = false
        applyUa(wv, tab)
        applyDark(wv)
        cookiesFor(tab).setAcceptThirdPartyCookies(wv, false)
        installScript(tab, wv)
        // don't tell every site which app is browsing (X-Requested-With); some sign-in pages refuse apps that do
        if (WebViewFeature.isFeatureSupported(WebViewFeature.REQUESTED_WITH_HEADER_ALLOW_LIST)) {
            WebSettingsCompat.setRequestedWithHeaderOriginAllowList(s, emptySet())
        }
        wv.webViewClient = client(tab)
        wv.webChromeClient = chrome(tab)
        wv.setDownloadListener { url, ua, cd, mime, _ -> startDownload(url, ua, cd, mime) }
        wv.setFindListener { active, total, _ ->
            findTotal = total
            findIndex = if (total == 0) 0 else active + 1
        }
        wv.setOnLongClickListener {
            val r = wv.hitTestResult
            val extra = r.extra
            when (r.type) {
                WebView.HitTestResult.SRC_ANCHOR_TYPE, WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE ->
                    if (extra != null) { linkMenu(tab, extra, r.type == WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE); true } else false
                WebView.HitTestResult.IMAGE_TYPE ->
                    if (extra != null) { imageMenu(tab, extra); true } else false
                else -> false
            }
        }
        return wv
    }

    private fun applyUa(wv: WebView, tab: Tab) {
        val def = WebSettings.getDefaultUserAgent(activity)
        val chromeVer = Regex("Chrome/([\\d.]+)").find(def)?.groupValues?.get(1) ?: "130.0.0.0"
        wv.settings.userAgentString = if (tab.desktop)
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/$chromeVer Safari/537.36"
        else def.replace("; wv", "").replace(" Version/4.0", "")
        wv.settings.useWideViewPort = true
        wv.settings.loadWithOverviewMode = true
    }

    fun applyDark(wv: WebView) {
        try {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
                WebSettingsCompat.setAlgorithmicDarkeningAllowed(wv.settings, prefs.darkPages)
            }
        } catch (e: Exception) {
        }
    }

    fun applyDarkEverywhere() {
        for (t in tabs) t.webView?.let { applyDark(it) }
    }

    private fun client(tab: Tab) = object : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
            if (!prefs.blockTrackers || request.isForMainFrame) return null
            val u = request.url
            val sch = u.scheme
            if (sch != "http" && sch != "https") return null
            val host = u.host?.lowercase(Locale.ROOT) ?: return null
            // the site's own files are never blocked (matters after "Continue anyway" on a blocked page)
            if (host == tab.pageHost || host in bypass || prefs.isAllowed(tab.pageHost) || prefs.isAllowed(host)) return null
            if (blocker.isBlocked(host)) {
                if (tab.blockedHosts.add(host)) log(tab, "BLOCKED", "$host  (on ${tab.pageHost})")
                main.post {
                    tab.blocked++
                    prefs.blockedTotal = prefs.blockedTotal + 1
                }
                return WebResourceResponse("text/plain", "utf-8", 204, "Blocked", emptyMap(), ByteArrayInputStream(ByteArray(0)))
            }
            return null
        }

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val u = request.url
            val url = u.toString()
            when (u.scheme) {
                "hush-reader" -> {
                    readerMessage(tab, u.getQueryParameter("m") ?: "")
                    return true
                }
                "hush-pick" -> {
                    pickMessage(tab, u.host ?: "", u.getQueryParameter("m") ?: "")
                    return true
                }
                "hush-retry" -> {
                    u.getQueryParameter("u")?.let { load(tab, it) }
                    return true
                }
                "hush-bypass" -> {
                    val target = u.getQueryParameter("u") ?: return true
                    UrlUtil.host(target)?.let { bypass.add(it) }
                    log(tab, "ALLOWED", "${UrlUtil.host(target)} opened anyway from the blocked page")
                    load(tab, target)
                    return true
                }
                "hush-http" -> {
                    val target = u.getQueryParameter("u") ?: return true
                    UrlUtil.host(target)?.let { httpOk.add(it) }
                    log(tab, "HTTP OK", "${UrlUtil.host(target)} opened over plain http")
                    load(tab, target)
                    return true
                }
                "http", "https" -> {
                    // a site that sends https back to http would bounce forever: stop and offer the http version
                    if (request.isForMainFrame && request.isRedirect && prefs.httpsOnly && url.startsWith("http://", true)) {
                        val https = "https://" + url.substring(7)
                        if (upgraded.containsKey(https)) {
                            log(tab, "HTTPS", "${UrlUtil.host(url)} sends https back to http (redirect loop) — showing the choice page")
                            tab.loading = false
                            tab.errorUrl = https
                            showPage(view, https, httpsFailedHtml(https, url))
                            return true
                        }
                    }
                    if (request.isForMainFrame && request.isRedirect) log(tab, "REDIRECT", SiteLog.short(url))
                    if (request.isForMainFrame && (rewrite(url) != url || isBlockedPage(url))) {
                        load(tab, url)
                        return true
                    }
                    return false
                }
                "mailto", "tel", "sms", "geo" -> {
                    if (request.hasGesture()) openExternal(u)
                    return true
                }
                "about", "data", "blob", "javascript", "file" -> return false
                else -> {
                    // other apps (intent:, market: …) are only opened when you actually tapped something
                    if (request.hasGesture()) openExternal(u)
                    else log(tab, "STOPPED", "${u.scheme}: link the page opened by itself (not tapped) — ${SiteLog.short(url)}")
                    return true
                }
            }
        }

        override fun onPageCommitVisible(view: WebView, url: String?) {
            injectSite(tab, view)
        }

        override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
            tab.pageHasScript = tab.scriptHandler != null
            if (tab.readerLoading) {
                tab.readerLoading = false // the reader page itself
            } else {
                tab.readerOf = null
                tab.pickToken = null
            }
            if (tab.home) {
                // the page went on navigating after Home was pressed; keep showing home
                view.stopLoading()
                return
            }
            tab.loading = true
            tab.progress = 0.05f
            if (url != null && url.startsWith("http")) {
                if (url != tab.errorUrl) {
                    log(tab, "OPEN", SiteLog.short(url))
                    tab.blockedHosts.clear()
                }
                if (url != tab.errorUrl) tab.errorUrl = null
                tab.url = url
                tab.pageHost = UrlUtil.host(url)
                tab.secure = url.startsWith("https://")
                tab.blocked = 0
            }
        }

        override fun onPageFinished(view: WebView, url: String?) {
            tab.loading = false
            tab.canBack = view.canGoBack()
            tab.canForward = view.canGoForward()
            injectSite(tab, view)
            if (url != null && url.startsWith("http") && tab.errorUrl == null && !tab.home && tab.readerOf == null) {
                val n = tab.blockedHosts.size
                log(tab, "LOADED", "${SiteLog.short(url)}  · " + if (n == 0) "nothing blocked" else "${tab.blocked} blocked from $n domain${if (n == 1) "" else "s"}")
            }
            val title = view.title ?: ""
            if (url != null && url.startsWith("http") && tab.errorUrl == null) {
                tab.title = title
                if (!tab.isPrivate && tab.readerOf == null) history.add(url, title)
            }
            if (tab.id == currentId) main.postDelayed({ saveSession() }, 500)
        }

        override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
            tab.canBack = view.canGoBack()
            tab.canForward = view.canGoForward()
            if (url != null && url.startsWith("http") && tab.errorUrl == null) {
                tab.url = url
                tab.pageHost = UrlUtil.host(url)
                tab.secure = url.startsWith("https://")
            }
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (!request.isForMainFrame) return
            val failing = request.url.toString()
            log(tab, "ERROR", "${SiteLog.short(failing)}  · code ${error.errorCode} · ${error.description}" + if (upgraded.containsKey(failing)) " · (address was upgraded to https)" else "")
            tab.loading = false
            tab.errorUrl = failing
            val orig = upgraded[failing]
            if (orig != null && error.errorCode != WebViewClient.ERROR_HOST_LOOKUP) {
                showPage(view, failing, httpsFailedHtml(failing, orig))
            } else {
                showPage(view, failing, errorHtml(failing, error.description?.toString() ?: "The page could not be loaded"))
            }
        }

        override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, errorResponse: WebResourceResponse) {
            if (request.isForMainFrame && errorResponse.statusCode >= 400) {
                log(tab, "HTTP ${errorResponse.statusCode}", "${SiteLog.short(request.url.toString())}  · the site itself answered with an error (${errorResponse.reasonPhrase ?: ""})")
            }
        }

        override fun onReceivedSslError(view: WebView, handler: SslErrorHandler, error: SslError) {
            val why = when (error.primaryError) {
                SslError.SSL_EXPIRED -> "expired"
                SslError.SSL_IDMISMATCH -> "made for another site"
                SslError.SSL_NOTYETVALID -> "not valid yet (check the phone's date)"
                SslError.SSL_UNTRUSTED -> "issued by an unknown authority"
                SslError.SSL_DATE_INVALID -> "invalid date"
                else -> "invalid"
            }
            log(tab, "CERT", "${SiteLog.short(error.url)}  · certificate $why")
            handler.cancel()
            tab.loading = false
            tab.errorUrl = error.url
            showPage(view, error.url, errorHtml(error.url, "This site's security certificate is not trusted. Hush will not load it."))
        }

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            // a page crashed: drop that tab's web view and let it be rebuilt when the tab is shown again
            log(tab, "CRASH", "page process ${if (detail.didCrash()) "crashed" else "was stopped by Android (low memory)"} · on ${tab.pageHost}")
            val url = tab.url
            (view.parent as? ViewGroup)?.removeView(view)
            view.destroy()
            tab.webView = null
            tab.pendingUrl = url.ifBlank { null }
            tab.viewGen++
            return true
        }
    }

    private fun showPage(view: WebView, base: String, html: String) {
        view.loadDataWithBaseURL(base, html, "text/html", "utf-8", base)
    }

    private fun chrome(tab: Tab) = object : WebChromeClient() {
        override fun onProgressChanged(view: WebView, newProgress: Int) {
            tab.progress = newProgress / 100f
            if (newProgress >= 100) tab.loading = false
        }

        override fun onReceivedTitle(view: WebView, title: String?) {
            if (tab.errorUrl == null) tab.title = title ?: ""
        }

        override fun onShowCustomView(view: View, callback: CustomViewCallback) {
            activity.showFullscreen(view, callback)
        }

        override fun onHideCustomView() {
            activity.hideFullscreen()
        }

        override fun getDefaultVideoPoster(): Bitmap? = Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888)

        override fun onCreateWindow(view: WebView, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message): Boolean {
            if (!isUserGesture) {
                log(tab, "POPUP", "blocked a pop-up ${tab.pageHost} opened by itself")
                return false // pop-up nobody asked for
            }
            val nt = newTab(null, true, tab)
            nt.home = false
            val wv = ensureWebView(nt)
            val transport = resultMsg.obj as WebView.WebViewTransport
            transport.webView = wv
            resultMsg.sendToTarget()
            return true
        }

        override fun onPermissionRequest(request: PermissionRequest) {
            activity.runOnUiThread {
                val granted = ArrayList<String>()
                val android = ArrayList<String>()
                val names = ArrayList<String>()
                for (r in request.resources) {
                    when (r) {
                        PermissionRequest.RESOURCE_VIDEO_CAPTURE -> { granted.add(r); android.add(Manifest.permission.CAMERA); names.add("camera") }
                        PermissionRequest.RESOURCE_AUDIO_CAPTURE -> { granted.add(r); android.add(Manifest.permission.RECORD_AUDIO); names.add("microphone") }
                        PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID -> granted.add(r)
                    }
                }
                if (granted.isEmpty()) {
                    request.deny()
                } else if (names.isEmpty()) {
                    request.grant(granted.toTypedArray())
                } else {
                    val host = request.origin?.host ?: "This site"
                    askSite(host, names.joinToString(" and ")) { ok ->
                        if (!ok) request.deny() else activity.withPermissions(android.toTypedArray(), false) { good ->
                            if (good) request.grant(granted.toTypedArray()) else request.deny()
                        }
                    }
                }
            }
        }

        override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
            val host = UrlUtil.host(origin) ?: origin
            askSite(host, "location") { ok ->
                if (!ok) callback.invoke(origin, false, false) else
                    activity.withPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), true) { good ->
                        callback.invoke(origin, good, false)
                    }
            }
        }

        override fun onShowFileChooser(webView: WebView, filePathCallback: ValueCallback<Array<Uri>>, fileChooserParams: FileChooserParams): Boolean =
            activity.pickFiles(fileChooserParams, filePathCallback)
    }

    private fun askSite(host: String, what: String, answer: (Boolean) -> Unit) {
        AlertDialog.Builder(activity)
            .setTitle("Allow $what?")
            .setMessage("$host wants to use your $what.")
            .setPositiveButton("Allow") { _, _ -> answer(true) }
            .setNegativeButton("Block") { _, _ -> answer(false) }
            .setOnCancelListener { answer(false) }
            .show()
    }

    private fun openExternal(u: Uri) {
        try {
            activity.startActivity(Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: Exception) {
            toast("No app can open that")
        }
    }

    // ------------------------------------------------------------------ long-press menus and downloads

    private fun copy(text: String) {
        (activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("Hush", text))
        toast("Copied")
    }

    private fun linkMenu(tab: Tab, url: String, isImage: Boolean) {
        val items = arrayOf("Open in new tab", "Copy link", "Share link")
        AlertDialog.Builder(activity).setTitle(UrlUtil.displayHost(url)).setItems(items) { _, i ->
            when (i) {
                0 -> newTab(url, true, tab)
                1 -> copy(url)
                2 -> share(url)
            }
        }.show()
    }

    private fun imageMenu(tab: Tab, url: String) {
        val items = arrayOf("Open image in new tab", "Download image", "Copy image address")
        AlertDialog.Builder(activity).setTitle("Image").setItems(items) { _, i ->
            when (i) {
                0 -> newTab(url, true, tab)
                1 -> startDownload(url, null, null, null)
                2 -> copy(url)
            }
        }.show()
    }

    private fun startDownload(url: String, ua: String?, cd: String?, mime: String?) {
        if (!url.startsWith("http")) {
            toast("This kind of link can't be downloaded")
            return
        }
        try {
            val name = URLUtil.guessFileName(url, cd, mime)
            val req = DownloadManager.Request(Uri.parse(url))
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
            if (!mime.isNullOrBlank()) req.setMimeType(mime)
            if (!ua.isNullOrBlank()) req.addRequestHeader("User-Agent", ua)
            val cookie = CookieManager.getInstance().getCookie(url)
            if (!cookie.isNullOrBlank()) req.addRequestHeader("Cookie", cookie)
            (activity.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(req)
            toast("Downloading $name")
        } catch (e: Exception) {
            toast("Download failed")
        }
    }

    // ------------------------------------------------------------------ data, sync, lists

    fun clearBrowsingData(includeHistory: Boolean = true) {
        val cm = CookieManager.getInstance()
        cm.removeAllCookies(null)
        cm.flush()
        WebStorage.getInstance().deleteAllData()
        WebViewDatabase.getInstance(activity).clearHttpAuthUsernamePassword()
        for (t in tabs) {
            t.webView?.clearCache(true)
            t.webView?.clearFormData()
        }
        if (includeHistory) history.clear()
        toast("Browsing data cleared")
    }

    fun syncNow() {
        if (busy) return
        busy = true
        syncStatus = "Syncing…"
        scope.launch {
            val m = GistSync.sync(prefs, bookmarks)
            syncStatus = m
            busy = false
            toast(m)
        }
    }

    fun updateBlocklist() {
        if (busy) return
        busy = true
        scope.launch {
            val m = try {
                val r = blocker.update()
                prefs.blocklistInfo = "Updated " + java.text.SimpleDateFormat("yyyy-MM-dd", Locale.US).format(java.util.Date())
                r
            } catch (e: Exception) {
                "Update failed: ${e.message ?: e.javaClass.simpleName}"
            }
            busy = false
            toast(m)
        }
    }

    fun importHtml(text: String) {
        val n = try {
            bookmarks.importItems(BookmarkStore.parseAny(text))
        } catch (e: Exception) {
            toast("That file isn't a bookmarks file")
            return
        }
        toast(if (n == 0) "No new bookmarks found" else "Imported $n bookmarks")
    }

    /** Sends the newest part of the site log to another app (mail, chat, files). */
    fun shareLog() {
        val text = SiteLog.snapshot().takeLast(1200).joinToString("\n")
        try {
            val send = android.content.Intent(android.content.Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(android.content.Intent.EXTRA_SUBJECT, "Hush site log")
                putExtra(android.content.Intent.EXTRA_TEXT, text)
            }
            activity.startActivity(android.content.Intent.createChooser(send, "Share site log"))
        } catch (e: Exception) {
            toast("Could not share the log")
        }
    }

    fun copyLog() {
        val cm = activity.getSystemService(android.content.Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
        cm.setPrimaryClip(android.content.ClipData.newPlainText("Hush site log", SiteLog.snapshot().takeLast(1200).joinToString("\n")))
        toast("Site log copied")
    }

    fun toast(text: String) {
        message = text
        scope.launch {
            delay(2400)
            if (message == text) message = null
        }
    }

    fun focusAddress() {
        addressFocusTick++
    }

    // ------------------------------------------------------------------ session

    fun saveSession() {
        try {
            val arr = JSONArray()
            for (t in tabs.filter { !it.isPrivate }.take(40)) {
                arr.put(JSONObject().put("u", if (t.home) "" else (t.readerOf ?: t.pendingUrl ?: t.url)).put("t", t.title).put("d", t.desktop))
            }
            val idx = tabs.filter { !it.isPrivate }.indexOfFirst { it.id == currentId }.coerceAtLeast(0)
            prefs.session = JSONObject().put("i", idx).put("tabs", arr).toString()
        } catch (e: Exception) {
        }
    }

    fun restore(startUrl: String?) {
        try {
            if (prefs.session.isNotEmpty()) {
                val o = JSONObject(prefs.session)
                val arr = o.getJSONArray("tabs")
                for (i in 0 until arr.length()) {
                    val e = arr.getJSONObject(i)
                    val u = e.optString("u")
                    val t = Tab(nextId++)
                    t.desktop = e.optBoolean("d")
                    t.title = e.optString("t")
                    if (u.isNotEmpty()) {
                        t.home = false
                        t.url = u
                        t.pageHost = UrlUtil.host(u)
                        t.secure = u.startsWith("https://")
                        t.pendingUrl = u
                    }
                    tabs.add(t)
                }
                if (tabs.isNotEmpty()) select(tabs[o.optInt("i").coerceIn(0, tabs.size - 1)])
            }
        } catch (e: Exception) {
            tabs.clear()
        }
        if (tabs.isEmpty()) newTab()
        if (startUrl != null) newTab(startUrl)
    }

    fun onStart() {
        current?.webView?.onResume()
    }

    fun onStop() {
        saveSession()
        Thread { SiteLog.flush() }.start()
        for (t in tabs) if (t.id != currentId) t.webView?.onPause()
    }

    fun destroy() {
        for (t in tabs) t.webView?.let { destroyWebView(it) }
        tabs.clear()
    }

    // ------------------------------------------------------------------ generated pages


    // ================================================================== power features

    private fun log(tab: Tab, kind: String, text: String) {
        if (!tab.isPrivate) SiteLog.add(kind, text)
    }

    // ---------------------------------------------------------------- element hiding + cookie banners

    private fun installScript(tab: Tab, wv: WebView) {
        if (contentScript.isEmpty() || !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return
        try {
            tab.scriptHandler = WebViewCompat.addDocumentStartJavaScript(wv, contentScript, setOf("*"))
        } catch (e: Exception) {
        }
    }

    /** Rebuilds the page script after a setting, the allow list or your hidden elements changed. Applies from the next page load. */
    fun refreshContentScripts() {
        filters.clearCache()
        contentScript = if (filters.loaded) filters.contentScript(prefs) else ""
        for (t in tabs) {
            val wv = t.webView ?: continue
            try {
                t.scriptHandler?.remove()
            } catch (e: Exception) {
            }
            t.scriptHandler = null
            installScript(t, wv)
            if (!t.loading) injectSite(t, wv) // pages already showing get it right away
        }
    }

    /** EasyList rules for this site (and, on phones without document-start scripts, the page script itself). */
    private fun injectSite(tab: Tab, view: WebView) {
        if (tab.readerOf != null || tab.errorUrl != null || tab.home) return
        val url = view.url ?: return
        if (!url.startsWith("http")) return
        val host = UrlUtil.host(url) ?: return
        if (prefs.isAllowed(host)) return
        // the page started before the script was ready (first page after launch, or an older WebView): add it now
        if (!tab.pageHasScript && contentScript.isNotEmpty()) {
            view.evaluateJavascript(contentScript, null)
            tab.pageHasScript = true
        }
        val js = filters.siteScript(prefs, host)
        if (js.isNotEmpty()) view.evaluateJavascript(js, null)
    }

    // ---------------------------------------------------------------- private tabs

    /** Separate cookie jar for private tabs needs a recent Android System WebView. */
    val privateSupported: Boolean = WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)

    private fun cookiesFor(tab: Tab): CookieManager =
        if (tab.isPrivate && WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
            try {
                ProfileStore.getInstance().getOrCreateProfile(PRIVATE_PROFILE).cookieManager
            } catch (e: Exception) {
                CookieManager.getInstance()
            }
        } else CookieManager.getInstance()

    fun newPrivateTab() {
        newTab(private = true)
        focusAddress()
        toast(
            if (privateSupported) "Private tab: no history, and its cookies vanish when the last private tab closes"
            else "Private tab: no history. Update Android System WebView to give private tabs their own cookies."
        )
    }

    private fun deletePrivateProfile() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE) || tabs.any { it.isPrivate }) return
        try {
            val store = ProfileStore.getInstance()
            if (store.getProfile(PRIVATE_PROFILE) != null) store.deleteProfile(PRIVATE_PROFILE)
        } catch (e: Exception) {
            // still in use for a moment; try again shortly
            main.postDelayed({
                if (tabs.none { it.isPrivate } && WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                    try {
                        ProfileStore.getInstance().deleteProfile(PRIVATE_PROFILE)
                    } catch (x: Exception) {
                    }
                }
            }, 3000)
        }
    }

    // ---------------------------------------------------------------- sleeping tabs

    private val sleepLoop: Runnable = object : Runnable {
        override fun run() {
            sleepIdleTabs(false)
            main.postDelayed(this, 60_000)
        }
    }

    /** Closes the page of tabs you haven't looked at for a while (or all background tabs when memory runs low). Tabs playing media stay awake. */
    fun sleepIdleTabs(lowMemory: Boolean) {
        val minutes = prefs.sleepMinutes.toIntOrNull() ?: 30
        if (minutes <= 0 && !lowMemory) return
        val limit = System.currentTimeMillis() - minutes * 60_000L
        for (t in tabs.toList()) {
            val wv = t.webView ?: continue
            if (t.id == currentId || t.home || t.sleeping || t.loading || (!lowMemory && t.lastActive > limit)) continue
            wv.evaluateJavascript("Array.prototype.some.call(document.querySelectorAll('video,audio'),function(m){return !m.paused})") { playing ->
                if (playing == "true" || t.id == currentId || t.webView !== wv) return@evaluateJavascript
                t.pendingUrl = t.readerOf ?: t.url
                t.readerOf = null
                try {
                    t.scriptHandler?.remove()
                } catch (e: Exception) {
                }
                t.scriptHandler = null
                destroyWebView(wv)
                t.webView = null
                t.viewGen++
                t.sleeping = true
            }
        }
    }

    // ---------------------------------------------------------------- Fire and Forget this site

    /** Closes every tab and erases history, cookies, cache, site data and the site log. Bookmarks and settings stay. */
    fun fire() {
        for (t in tabs.toList()) t.webView?.let { destroyWebView(it) }
        tabs.clear()
        bypass.clear()
        httpOk.clear()
        upgraded.clear()
        val cm = CookieManager.getInstance()
        cm.removeAllCookies(null)
        cm.flush()
        WebStorage.getInstance().deleteAllData()
        WebViewDatabase.getInstance(activity).clearHttpAuthUsernamePassword()
        history.clear()
        prefs.session = ""
        SiteLog.clear()
        newTab()
        // one throwaway web view clears the shared cache
        WebView(activity).apply { clearCache(true); destroy() }
        main.postDelayed({ deletePrivateProfile() }, 500)
        toast("Everything erased")
    }

    private fun siteOf(host: String): String {
        val p = host.split('.')
        if (p.size <= 2) return host
        val shortSecond = p[p.size - 1].length == 2 && p[p.size - 2] in setOf("co", "com", "org", "net", "gov", "edu", "ac", "or", "ne", "go")
        return p.takeLast(if (shortSecond) 3 else 2).joinToString(".")
    }

    /** Deletes this site's cookies, saved data and history, then reloads it. */
    fun forgetSite(tab: Tab) {
        val host = tab.pageHost ?: return
        val site = siteOf(host)
        val cm = cookiesFor(tab)
        var n = 0
        for (base in listOf("https://$host", "https://$site", "https://www.$site", "http://$host").distinct()) {
            val raw = cm.getCookie(base) ?: continue
            for (pair in raw.split(';')) {
                val name = pair.substringBefore('=').trim()
                if (name.isEmpty()) continue
                for (domain in listOf("", "; Domain=$site", "; Domain=.$site", "; Domain=$host")) {
                    cm.setCookie(base, "$name=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/$domain")
                }
                n++
            }
        }
        cm.flush()
        val storage = if (tab.isPrivate && WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
            try { ProfileStore.getInstance().getOrCreateProfile(PRIVATE_PROFILE).webStorage } catch (e: Exception) { WebStorage.getInstance() }
        } else WebStorage.getInstance()
        for (o in listOf("https://$host", "http://$host", "https://$site", "https://www.$site", "http://$site", "http://www.$site").distinct()) storage.deleteOrigin(o)
        history.removeWhere { UrlUtil.host(it.url)?.let { h -> h == site || h.endsWith(".$site") } == true }
        log(tab, "FORGOT", "$site: $n cookies, saved data and history deleted")
        toast("Forgot $site: $n cookies, its saved data and history")
        tab.webView?.reload()
    }

    // ---------------------------------------------------------------- reader view

    fun toggleReader(tab: Tab) {
        val wv = tab.webView ?: return
        if (tab.home) return
        tab.readerOf?.let { back ->
            tab.readerOf = null
            if (wv.canGoBack()) wv.goBack() else load(tab, back)
            return
        }
        if (tab.errorUrl != null) return
        val js = filters.extractScript
        if (js.isEmpty()) return
        wv.evaluateJavascript(js) { raw ->
            val json = try { JSONArray("[$raw]").optString(0, "") } catch (e: Exception) { "" }
            if (json.isBlank() || json == "null") {
                toast("No article on this page for reader view")
                return@evaluateJavascript
            }
            val article = try { JSONObject(json) } catch (e: Exception) { null } ?: return@evaluateJavascript
            val url = tab.url
            tab.readerOf = url
            tab.readerLoading = true
            wv.loadDataWithBaseURL(url, filters.readerPage(article, url, prefs), "text/html", "utf-8", url)
        }
    }

    private fun readerMessage(tab: Tab, m: String) {
        if (tab.readerOf == null) return
        when {
            m == "exit" -> toggleReader(tab)
            m.startsWith("size:") -> m.substring(5).toIntOrNull()?.let { prefs.readerSize = it.coerceIn(14, 30).toString() }
            m.startsWith("font:") -> prefs.readerFont = if (m.endsWith("sans")) "sans" else "serif"
            m.startsWith("theme:") -> prefs.readerTheme = m.substring(6).takeIf { it == "day" || it == "night" } ?: "auto"
        }
    }

    // ---------------------------------------------------------------- element blocker

    fun startPicker(tab: Tab) {
        val wv = tab.webView ?: return
        if (tab.home || tab.readerOf != null || tab.errorUrl != null) {
            toast("Open a page first")
            return
        }
        val token = UUID.randomUUID().toString().replace("-", "")
        tab.pickToken = token
        wv.evaluateJavascript(filters.pickerScript(token), null)
        toast("Tap what you want to hide")
    }

    private fun hidden(): JSONObject = try { JSONObject(prefs.hiddenElements) } catch (e: Exception) { JSONObject() }

    fun hiddenCount(host: String?): Int = if (host == null) 0 else hidden().optJSONArray(host)?.length() ?: 0

    fun hiddenSites(): List<Pair<String, Int>> {
        val h = hidden()
        return h.keys().asSequence().map { it to (h.optJSONArray(it)?.length() ?: 0) }.filter { it.second > 0 }.sortedBy { it.first }.toList()
    }

    fun unhide(host: String) {
        val h = hidden()
        h.remove(host)
        prefs.hiddenElements = h.toString()
        refreshContentScripts()
    }

    private fun pickMessage(tab: Tab, token: String, m: String) {
        if (tab.pickToken == null || token != tab.pickToken) return
        tab.pickToken = null
        if (!m.startsWith("hide:")) return
        val sel = m.substring(5)
        val host = tab.pageHost ?: return
        if (sel.isBlank()) return
        val h = hidden()
        val arr = h.optJSONArray(host) ?: JSONArray().also { h.put(host, it) }
        if ((0 until arr.length()).none { arr.getString(it) == sel }) arr.put(sel)
        prefs.hiddenElements = h.toString()
        refreshContentScripts()
        toast("Hidden on ${UrlUtil.displayHost(tab.url)} from now on. Undo from the shield.")
    }

    // ---------------------------------------------------------------- picture-in-picture

    /** Makes the biggest playing video fill the page and reports its shape (width / height), or "" when there's none. */
    fun prepareVideoForPip(tab: Tab, done: (Float?) -> Unit) {
        val wv = tab.webView ?: return done(null)
        if (tab.home) return done(null)
        wv.evaluateJavascript(
            "(function(){var v=[].slice.call(document.querySelectorAll('video')).filter(function(x){return x.readyState>0&&x.clientWidth>0})" +
                ".sort(function(a,b){return (b.clientWidth*b.clientHeight)-(a.clientWidth*a.clientHeight)})[0];if(!v)return '';" +
                "if(!document.fullscreenElement){v.setAttribute('data-hush-mini','');var s=document.getElementById('hush-mini')||document.createElement('style');s.id='hush-mini';" +
                "s.textContent='video[data-hush-mini]{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;" +
                "z-index:2147483647!important;background:#000!important;object-fit:contain!important;transform:none!important}html,body{overflow:hidden!important}';" +
                "document.documentElement.appendChild(s);}if(v.paused)v.play();return String((v.videoWidth||16)/(v.videoHeight||9))})()"
        ) { raw ->
            val r = raw.trim('"').toFloatOrNull()
            done(r)
        }
    }

    fun restoreAfterPip(tab: Tab?) {
        tab?.webView?.evaluateJavascript(
            "(function(){var s=document.getElementById('hush-mini');if(s)s.remove();document.querySelectorAll('[data-hush-mini]').forEach(function(v){v.removeAttribute('data-hush-mini')})})()", null
        )
    }

    private fun h(s: String) = TextUtils.htmlEncode(s)
    private fun q(s: String) = URLEncoder.encode(s, "UTF-8")

    private fun pageHtml(title: String, body: String) = """
        <!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
        <meta name="color-scheme" content="light dark"><title>${h(title)}</title>
        <style>
          :root{color-scheme:light dark;--bg:#f7f6f3;--fg:#1c1d1f;--mut:#6b6e72;--acc:#1e6f63;--line:#d6d3cc}
          @media(prefers-color-scheme:dark){:root{--bg:#17191b;--fg:#e8e9ea;--mut:#9aa0a6;--acc:#63c5b2;--line:#3a3f44}}
          body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center}
          main{max-width:30rem;padding:2rem}
          h1{font-size:1.4rem;font-weight:600;margin:0 0 .6rem}
          p{color:var(--mut);margin:.4rem 0}
          code{color:var(--fg);word-break:break-all}
          .row{margin-top:1.4rem;display:flex;gap:.7rem;flex-wrap:wrap}
          a.b{display:inline-block;padding:.65rem 1.1rem;border-radius:999px;border:1px solid var(--line);color:var(--fg);text-decoration:none}
          a.p{background:var(--acc);border-color:var(--acc);color:var(--bg)}
        </style></head><body><main>$body</main></body></html>
    """.trimIndent()

    private fun blockedHtml(url: String): String {
        val host = UrlUtil.host(url) ?: url
        return pageHtml(
            "Blocked by Hush",
            "<h1>Hush blocked this page</h1><p><code>${h(host)}</code> is on the list of ad, tracking, malware or phishing domains.</p>" +
                "<div class=\"row\"><a class=\"b p\" href=\"hush-bypass://go?u=${q(url)}\">Continue anyway</a></div>"
        )
    }

    private fun errorHtml(url: String, reason: String): String = pageHtml(
        "Can't open page",
        "<h1>Can't open this page</h1><p><code>${h(UrlUtil.displayHost(url))}</code></p><p>${h(reason)}</p>" +
            "<div class=\"row\"><a class=\"b p\" href=\"hush-retry://go?u=${q(url)}\">Try again</a></div>"
    )

    private fun httpsFailedHtml(failing: String, original: String): String = pageHtml(
        "No secure connection",
        "<h1>No secure connection</h1><p><code>${h(UrlUtil.displayHost(failing))}</code> does not offer a secure (https) connection.</p>" +
            "<p>You can still open the plain http version, but anyone on the network can read and change what you send and receive.</p>" +
            "<div class=\"row\"><a class=\"b p\" href=\"hush-retry://go?u=${q(failing)}\">Try again</a>" +
            "<a class=\"b\" href=\"hush-http://go?u=${q(original)}\">Open insecure version</a></div>"
    )

    @Suppress("unused")
    private fun decode(s: String) = URLDecoder.decode(s, "UTF-8")
}
