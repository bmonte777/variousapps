package com.bmonte.hush

import android.content.Context
import android.text.TextUtils
import org.json.JSONArray
import org.json.JSONObject
import java.security.SecureRandom
import java.util.UUID

/**
 * Element hiding (ad leftovers, cookie notices) and the other page scripts, from the files shared with the
 * Windows app (bundled as assets). Builds the document-start script and a small per-site script.
 */
class Filters(private val context: Context) {
    private class Lists {
        val lowly = ArrayList<String>()
        val keyed = HashMap<String, String>() // token -> "1" (just the token) or "sel\nsel"
        val specific = HashMap<String, List<String>>()
        val except = HashMap<String, List<String>>()
    }

    private val ads = Lists()
    private val cookies = Lists()
    private var content = ""
    private var picker = ""
    private var readability = ""
    private var extract = ""
    private var reader = ""
    private val siteCache = HashMap<String, String>()

    /** Random per launch: names the style element and the "already ran" flag, so pages can't predict them. */
    val mark = "h" + UUID.randomUUID().toString().replace("-", "").take(10)
    @Volatile var loaded = false
        private set
    var version = ""
        private set

    /** Reads the bundled files; call off the main thread. */
    fun load() {
        try {
            content = asset("content.js")
            picker = asset("picker.js")
            readability = asset("Readability.js")
            extract = asset("extract.js")
            reader = asset("reader.html")
            val root = JSONObject(asset("filters.json"))
            version = root.optString("version")
            fill(ads, root.getJSONObject("ads"))
            fill(cookies, root.getJSONObject("cookies"))
            loaded = true
        } catch (e: Exception) {
            loaded = false
        }
    }

    private fun asset(name: String): String = try {
        context.assets.open(name).bufferedReader().use { it.readText() }
    } catch (e: Exception) {
        ""
    }

    private fun strings(a: JSONArray): List<String> = List(a.length()) { a.getString(it) }

    private fun fill(l: Lists, o: JSONObject) {
        l.lowly.addAll(strings(o.getJSONArray("lowly")))
        val k = o.getJSONObject("keyed")
        for (tok in k.keys()) {
            val v = k.get(tok)
            l.keyed[tok] = if (v is Number) "1" else v.toString()
        }
        val sp = o.getJSONObject("specific")
        for (d in sp.keys()) l.specific[d] = strings(sp.getJSONArray(d))
        val ex = o.getJSONObject("except")
        for (d in ex.keys()) l.except[d] = strings(ex.getJSONArray(d))
    }

    @Synchronized
    fun clearCache() = siteCache.clear()

    private fun js(s: String) = JSONObject.quote(s)

    // ------------------------------------------------------------------ document-start script

    fun contentScript(p: Prefs): String {
        if (content.isEmpty()) return ""
        val lists = listOfNotNull(if (p.hideAds) ads else null, if (p.rejectCookies) cookies else null)
        val lowly = lists.flatMap { it.lowly }.distinct()
        val keyed = HashMap<String, String>()
        for (l in lists) for ((tok, v) in l.keyed) {
            val sels = if (v == "1") tok else v
            val have = keyed[tok]
            keyed[tok] = if (have == null) v else (if (have == "1") tok else have) + "\n" + sels
        }
        val keyedObj = JSONObject()
        for ((tok, v) in keyed) if (v == "1") keyedObj.put(tok, 1) else keyedObj.put(tok, v)
        val hidden = try { JSONObject(p.hiddenElements) } catch (e: Exception) { JSONObject() }
        val cfg = StringBuilder()
            .append("{mark:").append(js(mark))
            .append(",ads:").append(p.hideAds)
            .append(",cookies:").append(p.rejectCookies)
            .append(",lowly:").append(JSONArray(lowly).toString())
            // the big class/id table is only read in the top page (fast JSON.parse path); frames still get cookie handling
            .append(",keyed:(window.top===window?JSON.parse(").append(js(keyedObj.toString())).append("):{})")
            .append(",allow:").append(JSONArray(p.allowList()).toString())
            .append(",hidden:").append(hidden.toString())
            .append('}')
        val at = content.lastIndexOf("__HUSH_CONFIG__")
        return if (at < 0) "" else content.substring(0, at) + cfg + content.substring(at + "__HUSH_CONFIG__".length)
    }

    // ------------------------------------------------------------------ per-site script

    private fun keys(host: String): List<String> {
        val parts = host.split('.')
        val out = ArrayList<String>()
        for (i in 0 until parts.size - 1) {
            out.add(parts.drop(i).joinToString("."))
            out.add(parts[i] + ".*") // EasyList "example.*" (any top-level domain)
        }
        return out
    }

    @Synchronized
    fun siteScript(p: Prefs, hostIn: String?): String {
        if (hostIn.isNullOrEmpty() || (!p.hideAds && !p.rejectCookies) || !loaded) return ""
        val host = hostIn.lowercase()
        val key = "$host|${p.hideAds}|${p.rejectCookies}"
        siteCache[key]?.let { return it }
        val specific = ArrayList<String>()
        val except = HashSet<String>()
        for (l in listOfNotNull(if (p.hideAds) ads else null, if (p.rejectCookies) cookies else null)) {
            for (k in keys(host)) {
                l.specific[k]?.let { specific.addAll(it) }
                l.except[k]?.let { except.addAll(it) }
            }
        }
        val sp = specific.filter { it !in except }.distinct()
        val script = if (sp.isEmpty() && except.isEmpty()) "" else buildString {
            append("(function(){var s=document.querySelector('style[").append(mark).append("]');if(!s||s.hushSite)return;s.hushSite=1;")
            append("var ex=new Set(").append(JSONArray(except.toList()).toString()).append(");s.hushExcept=ex;")
            append("if(ex.size){var t=s.textContent.split('\\n').filter(function(l){var i=l.lastIndexOf('{display:none');return i<0||!ex.has(l.slice(0,i))});s.textContent=t.join('\\n')+'\\n';}")
            append("var sp=").append(JSONArray(sp).toString()).append(";")
            append("if(sp.length)s.appendChild(document.createTextNode(sp.map(function(x){return x+'{display:none!important}'}).join('\\n')+'\\n'));})();")
        }
        if (siteCache.size > 300) siteCache.clear()
        siteCache[key] = script
        return script
    }

    // ------------------------------------------------------------------ picker and reader

    fun pickerScript(token: String): String =
        if (picker.isEmpty()) "" else picker.replace("__HUSH_PICK__", JSONObject().put("token", token).put("platform", "android").toString())

    val extractScript: String get() = if (readability.isEmpty()) "" else "$readability\n;$extract"

    fun readerPage(a: JSONObject, url: String, p: Prefs): String {
        fun h(s: String?) = TextUtils.htmlEncode(s ?: "")
        val nonce = android.util.Base64.encodeToString(ByteArray(12).also { SecureRandom().nextBytes(it) }, android.util.Base64.NO_WRAP)
        val site = a.optString("site").ifBlank { UrlUtil.host(url) ?: "" }
        val minutes = maxOf(1, Math.round(a.optInt("length") / 1100.0).toInt())
        val by = listOf(a.optString("byline"), "$minutes min read").filter { it.isNotBlank() }.joinToString(" · ")
        return reader
            .replace("{{LANG}}", h(a.optString("lang")))
            .replace("{{THEME}}", h(p.readerTheme))
            .replace("{{FONT}}", h(p.readerFont))
            .replace("{{SIZE}}", (p.readerSize.toIntOrNull() ?: 19).toString())
            .replace("{{NONCE}}", nonce)
            .replace("{{TITLE}}", h(a.optString("title")))
            .replace("{{BYLINE}}", h(by))
            .replace("{{SITE}}", h(site))
            .replace("{{URL}}", h(url))
            .replace("{{SEND}}", "location.href='hush-reader://x?m='+encodeURIComponent(m);")
            .replace("{{CONTENT}}", a.optString("content"))
    }
}
