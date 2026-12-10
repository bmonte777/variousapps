package com.bmonte.hush

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.runtime.*
import kotlin.reflect.KProperty

class PrefBool(private val sp: SharedPreferences, private val key: String, def: Boolean) {
    private var state by mutableStateOf(sp.getBoolean(key, def))
    operator fun getValue(thisRef: Any?, p: KProperty<*>): Boolean = state
    operator fun setValue(thisRef: Any?, p: KProperty<*>, v: Boolean) {
        state = v
        sp.edit().putBoolean(key, v).apply()
    }
}

class PrefStr(private val sp: SharedPreferences, private val key: String, def: String) {
    private var state by mutableStateOf(sp.getString(key, def) ?: def)
    operator fun getValue(thisRef: Any?, p: KProperty<*>): String = state
    operator fun setValue(thisRef: Any?, p: KProperty<*>, v: String) {
        state = v
        sp.edit().putString(key, v).apply()
    }
}

class PrefLong(private val sp: SharedPreferences, private val key: String, def: Long) {
    private var state by mutableLongStateOf(sp.getLong(key, def))
    operator fun getValue(thisRef: Any?, p: KProperty<*>): Long = state
    operator fun setValue(thisRef: Any?, p: KProperty<*>, v: Long) {
        state = v
        sp.edit().putLong(key, v).apply()
    }
}

/** Everything Hush remembers about its settings. Lives only in the app's private storage. */
class Prefs(ctx: Context) {
    private val sp: SharedPreferences = ctx.getSharedPreferences("hush", Context.MODE_PRIVATE)

    var engine by PrefStr(sp, "engine", "duckduckgo")
    var blockTrackers by PrefBool(sp, "block", true)
    var httpsOnly by PrefBool(sp, "https_only", true)
    var stripParams by PrefBool(sp, "strip_params", true)
    var theme by PrefStr(sp, "theme", "system")          // system | day | night
    var darkPages by PrefBool(sp, "dark_pages", true)
    var desktopDefault by PrefBool(sp, "desktop_default", false)
    var clearOnExit by PrefBool(sp, "clear_on_exit", false)
    var bookmarksBar by PrefBool(sp, "bookmarks_bar", true)
    var hideAds by PrefBool(sp, "hide_ads", true)
    var rejectCookies by PrefBool(sp, "reject_cookies", true)
    var syncPass by PrefStr(sp, "sync_pass", "")
    var sleepMinutes by PrefStr(sp, "sleep_minutes", "30")
    var readerSize by PrefStr(sp, "reader_size", "19")
    var readerFont by PrefStr(sp, "reader_font", "serif")
    var readerTheme by PrefStr(sp, "reader_theme", "auto")
    /** Elements hidden with the element blocker: {"host": ["selector", …]} */
    var hiddenElements by PrefStr(sp, "hidden_elements", "{}")
    /** Bookmark folders left open on the Bookmarks screen (JSON array of paths). */
    var expandedFolders by PrefStr(sp, "expanded_folders", "[]")

    var gistToken by PrefStr(sp, "gist_token", "")
    var gistId by PrefStr(sp, "gist_id", "")
    var lastSync by PrefStr(sp, "last_sync", "")

    var blockedTotal by PrefLong(sp, "blocked_total", 0L)
    var blocklistInfo by PrefStr(sp, "blocklist_info", "")
    var session by PrefStr(sp, "session", "")

    @Volatile
    var allowSet: Set<String> = (sp.getStringSet("allow", emptySet()) ?: emptySet()).toSet()
        private set
    val allowVersion = mutableIntStateOf(0)

    fun isAllowed(host: String?): Boolean = host != null && allowSet.contains(host)
    fun allowList(): List<String> = allowSet.toList()

    fun setAllowed(host: String, allowed: Boolean) {
        val n = allowSet.toMutableSet()
        if (allowed) n.add(host) else n.remove(host)
        allowSet = n
        sp.edit().putStringSet("allow", n).apply()
        allowVersion.intValue++
    }
}
