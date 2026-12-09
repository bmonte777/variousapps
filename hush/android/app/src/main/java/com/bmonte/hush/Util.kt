package com.bmonte.hush

import android.net.Uri
import java.util.Locale

enum class Engine(val id: String, val label: String, private val template: String) {
    DuckDuckGo("duckduckgo", "DuckDuckGo", "https://duckduckgo.com/?q=%s"),
    Brave("brave", "Brave Search", "https://search.brave.com/search?q=%s"),
    Startpage("startpage", "Startpage", "https://www.startpage.com/do/search?q=%s"),
    Qwant("qwant", "Qwant", "https://www.qwant.com/?q=%s"),
    Google("google", "Google", "https://www.google.com/search?q=%s"),
    Bing("bing", "Bing", "https://www.bing.com/search?q=%s");

    fun searchUrl(q: String): String = template.replace("%s", Uri.encode(q))

    companion object {
        fun byId(id: String): Engine = values().firstOrNull { it.id == id } ?: DuckDuckGo
    }
}

/** Extra places offered under "Search with…" for selected text. */
enum class SearchSite(val label: String, private val template: String) {
    Wikipedia("Wikipedia", "https://en.wikipedia.org/w/index.php?search=%s"),
    YouTube("YouTube", "https://www.youtube.com/results?search_query=%s"),
    OpenStreetMap("OpenStreetMap", "https://www.openstreetmap.org/search?query=%s");

    fun searchUrl(q: String): String = template.replace("%s", Uri.encode(q))
}

object UrlUtil {
    private val trackParams = hashSetOf(
        "fbclid", "gclid", "gclsrc", "dclid", "gbraid", "wbraid", "msclkid", "yclid", "twclid", "ttclid",
        "li_fat_id", "igshid", "mc_eid", "mc_cid", "_hsenc", "_hsmi", "__hssc", "__hstc", "hsctatracking",
        "mkt_tok", "vero_id", "oly_enc_id", "oly_anon_id", "s_cid", "ref_src", "ref_url", "soc_src", "soc_trk",
        "_ga", "_gl", "pk_campaign", "pk_kwd", "pk_source", "pk_medium", "cmpid", "wickedid", "irclickid",
        "sc_cid", "epik", "fb_action_ids", "fb_action_types", "fb_source", "guccounter", "guce_referrer",
        "guce_referrer_sig", "mibextid"
    )

    fun isTracking(name: String): Boolean {
        val n = name.lowercase(Locale.ROOT)
        return n.startsWith("utm_") || n in trackParams
    }

    /** Removes well-known tracking parameters (utm_*, fbclid, gclid …) and leaves everything else untouched. */
    fun stripTracking(url: String): String {
        if (!url.startsWith("http", true) || url.indexOf('?') < 0) return url
        return try {
            val uri = Uri.parse(url)
            val names = uri.queryParameterNames
            if (names.none { isTracking(it) }) return url
            val b = uri.buildUpon().clearQuery()
            for (n in names) {
                if (!isTracking(n)) for (v in uri.getQueryParameters(n)) b.appendQueryParameter(n, v)
            }
            b.build().toString()
        } catch (e: Exception) {
            url
        }
    }

    fun host(url: String): String? = try {
        Uri.parse(url).host?.lowercase(Locale.ROOT)
    } catch (e: Exception) {
        null
    }

    fun isLocalHost(h: String): Boolean =
        h == "localhost" || h.endsWith(".local") || h.endsWith(".lan") || h.endsWith(".home.arpa") ||
            Regex("^\\d{1,3}(\\.\\d{1,3}){3}$").matches(h) || h.startsWith("[")

    /** Turns whatever was typed into a URL: an address if it looks like one, a search otherwise. */
    fun toUrl(input: String, engine: Engine): String {
        val t = input.trim()
        if (t.isEmpty()) return ""
        if (t.startsWith("http://", true) || t.startsWith("https://", true)) return t
        if (!t.contains(' ')) {
            val hostPart = t.substringBefore('/').substringBefore('?').substringBefore('#')
            val bare = hostPart.substringBeforeLast(':', hostPart)
            val looksLocal = bare == "localhost" || Regex("^\\d{1,3}(\\.\\d{1,3}){3}$").matches(bare)
            if (looksLocal) return "http://$t"
            if (bare.contains('.') && !bare.endsWith('.') && !bare.startsWith('.')) return "https://$t"
        }
        return engine.searchUrl(t)
    }

    fun displayHost(url: String): String {
        val h = host(url) ?: return url
        return h.removePrefix("www.")
    }

    fun sameUrl(a: String, b: String): Boolean = a.trimEnd('/') == b.trimEnd('/')
}

/** 64-bit FNV-1a over the part of [s] starting at [from] — compact blocklist keys (8 bytes a domain). */
fun fnv64(s: String, from: Int = 0): Long {
    var h = -3750763034362895579L
    for (i in from until s.length) {
        h = h xor s[i].code.toLong()
        h *= 1099511628211L
    }
    return h
}
