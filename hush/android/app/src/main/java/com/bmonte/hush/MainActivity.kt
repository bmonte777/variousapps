package com.bmonte.hush

import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.widget.FrameLayout
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

class MainActivity : ComponentActivity() {
    lateinit var browser: Browser
    var fullscreen by mutableStateOf(false)
        private set

    private var customView: View? = null
    private var customCb: WebChromeClient.CustomViewCallback? = null
    private var fileCb: ValueCallback<Array<Uri>>? = null
    private var permCb: ((Boolean) -> Unit)? = null
    private var permAny = false

    private val fileLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        fileCb?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r.resultCode, r.data))
        fileCb = null
    }
    private val permLauncher = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { res ->
        val ok = if (permAny) res.values.any { it } else res.values.all { it }
        permCb?.invoke(ok)
        permCb = null
    }
    private val importLauncher = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            try {
                val text = contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() } ?: ""
                browser.importHtml(text)
            } catch (e: Exception) {
                browser.toast("Could not read that file")
            }
        }
    }
    private val exportLauncher = registerForActivityResult(ActivityResultContracts.CreateDocument("text/html")) { uri ->
        if (uri != null) {
            try {
                contentResolver.openOutputStream(uri)?.bufferedWriter()?.use { it.write(BookmarkStore.toNetscape(browser.bookmarks.all)) }
                browser.toast("Bookmarks exported")
            } catch (e: Exception) {
                browser.toast("Could not save the file")
            }
        }
    }

    /** The Day / Night choice in Settings overrides the phone's own setting for the whole app, web pages included. */
    override fun attachBaseContext(base: Context) {
        val mode = base.getSharedPreferences("hush", Context.MODE_PRIVATE).getString("theme", "system") ?: "system"
        if (mode == "system") {
            super.attachBaseContext(base)
        } else {
            val c = Configuration(base.resources.configuration)
            val night = if (mode == "night") Configuration.UI_MODE_NIGHT_YES else Configuration.UI_MODE_NIGHT_NO
            c.uiMode = (c.uiMode and Configuration.UI_MODE_NIGHT_MASK.inv()) or night
            super.attachBaseContext(base.createConfigurationContext(c))
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        browser = Browser(this)
        browser.restore(urlFrom(intent))
        setContent { HushRoot(browser) }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        urlFrom(intent)?.let { browser.newTab(it) }
    }

    private fun urlFrom(i: Intent?): String? =
        if (i?.action == Intent.ACTION_VIEW) i.dataString?.takeIf { it.startsWith("http", true) } else null

    override fun onStart() {
        super.onStart()
        browser.onStart()
    }

    override fun onStop() {
        browser.onStop()
        super.onStop()
    }

    override fun onDestroy() {
        if (isFinishing && browser.prefs.clearOnExit) {
            browser.prefs.session = ""
            browser.clearBrowsingData()
        }
        browser.destroy()
        super.onDestroy()
    }

    // ---- called by the browser

    fun applyTheme(mode: String) {
        browser.prefs.theme = mode
        browser.saveSession()
        recreate()
    }

    fun openDefaultBrowserSettings() {
        try {
            startActivity(Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS))
        } catch (e: Exception) {
            browser.toast("Open Android Settings > Apps > Default apps")
        }
    }

    fun importBookmarks() {
        importLauncher.launch(arrayOf("text/html", "text/*", "*/*"))
    }

    fun exportBookmarks() {
        exportLauncher.launch("hush-bookmarks.html")
    }

    fun pickFiles(params: WebChromeClient.FileChooserParams, cb: ValueCallback<Array<Uri>>): Boolean {
        fileCb?.onReceiveValue(null)
        fileCb = cb
        return try {
            fileLauncher.launch(params.createIntent())
            true
        } catch (e: Exception) {
            fileCb = null
            cb.onReceiveValue(null)
            false
        }
    }

    fun withPermissions(perms: Array<String>, anyIsEnough: Boolean, cb: (Boolean) -> Unit) {
        val have = perms.map { ContextCompat.checkSelfPermission(this, it) == android.content.pm.PackageManager.PERMISSION_GRANTED }
        if (if (anyIsEnough) have.any { it } else have.all { it }) {
            cb(true)
            return
        }
        permCb = cb
        permAny = anyIsEnough
        permLauncher.launch(perms)
    }

    fun showFullscreen(v: View, cb: WebChromeClient.CustomViewCallback) {
        if (customView != null) {
            cb.onCustomViewHidden()
            return
        }
        customView = v
        customCb = cb
        v.setBackgroundColor(Color.BLACK)
        (window.decorView as FrameLayout).addView(
            v, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)
        )
        val c = WindowCompat.getInsetsController(window, window.decorView)
        c.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        c.hide(WindowInsetsCompat.Type.systemBars())
        fullscreen = true
    }

    fun exitFullscreen() {
        customCb?.onCustomViewHidden()
        hideFullscreen()
    }

    fun hideFullscreen() {
        val v = customView ?: return
        (window.decorView as FrameLayout).removeView(v)
        customView = null
        customCb = null
        WindowCompat.getInsetsController(window, window.decorView).show(WindowInsetsCompat.Type.systemBars())
        fullscreen = false
    }
}
