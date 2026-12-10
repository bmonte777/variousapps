package com.bmonte.hush

import androidx.compose.runtime.mutableStateListOf
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID
import java.util.concurrent.Executors

data class Bookmark(
    val id: String,
    val title: String,
    val url: String,
    val folder: String,
    val updated: Long,
    val deleted: Boolean = false
)

private val writer = Executors.newSingleThreadExecutor()

private fun writeAsync(file: File, text: String) {
    writer.execute {
        try {
            val tmp = File(file.parentFile, file.name + ".tmp")
            tmp.writeText(text)
            tmp.renameTo(file)
        } catch (e: Exception) {
        }
    }
}

class BookmarkStore(private val file: File) {
    /** Includes deleted entries (tombstones) so deletions sync to the other devices. */
    val all = mutableStateListOf<Bookmark>()

    init {
        try {
            if (file.exists()) all.addAll(parse(file.readText()))
        } catch (e: Exception) {
        }
    }

    fun visible(): List<Bookmark> = all.filter { !it.deleted }

    fun folders(): List<String> = visible().map { it.folder }.filter { it.isNotBlank() }.distinct().sorted()

    fun findByUrl(url: String): Bookmark? = all.firstOrNull { !it.deleted && UrlUtil.sameUrl(it.url, url) }

    fun add(title: String, url: String, folder: String = ""): Bookmark {
        val b = Bookmark(UUID.randomUUID().toString(), title.ifBlank { UrlUtil.displayHost(url) }, url, folder, System.currentTimeMillis())
        all.add(b)
        save()
        return b
    }

    fun update(id: String, title: String, url: String, folder: String) {
        val i = all.indexOfFirst { it.id == id }
        if (i < 0) return
        all[i] = all[i].copy(title = title, url = url, folder = normalizeFolder(folder), updated = System.currentTimeMillis())
        save()
    }

    // ---------------------------------------------------------------- folders ("Travel/Portugal")

    /** Bookmarks in this folder and all its subfolders. */
    fun under(path: String): List<Bookmark> = all.filter { !it.deleted && (it.folder == path || isUnder(path, it.folder)) }

    fun renameFolder(path: String, newName: String) {
        val parent = path.substringBeforeLast('/', "")
        val to = joinFolder(parent, newName)
        if (to == path || to.isEmpty()) return
        val now = System.currentTimeMillis()
        for (i in all.indices) {
            val b = all[i]
            if (!b.deleted && (b.folder == path || isUnder(path, b.folder))) all[i] = b.copy(folder = to + b.folder.substring(path.length), updated = now)
        }
        save()
    }

    fun deleteFolder(path: String) {
        val now = System.currentTimeMillis()
        for (i in all.indices) {
            val b = all[i]
            if (!b.deleted && (b.folder == path || isUnder(path, b.folder))) all[i] = b.copy(deleted = true, updated = now)
        }
        save()
    }

    fun remove(id: String) {
        val i = all.indexOfFirst { it.id == id }
        if (i < 0) return
        all[i] = all[i].copy(deleted = true, updated = System.currentTimeMillis())
        save()
    }

    fun snapshot(): List<Bookmark> = all.toList()

    fun replaceAll(list: List<Bookmark>) {
        all.clear()
        all.addAll(list)
        save()
    }

    fun importItems(items: List<Triple<String, String, String>>): Int {
        var n = 0
        var changed = false
        for ((title, url, folder) in items) {
            if (url.isBlank()) continue
            val have = findByUrl(url)
            if (have != null) {
                // imported before with only the innermost folder name: give it its full path now
                if (have.folder.isNotEmpty() && folder != have.folder && folder.endsWith("/" + have.folder)) {
                    val i = all.indexOfFirst { it.id == have.id }
                    if (i >= 0) {
                        all[i] = have.copy(folder = folder, updated = System.currentTimeMillis())
                        changed = true
                    }
                }
                continue
            }
            all.add(Bookmark(UUID.randomUUID().toString(), title.ifBlank { UrlUtil.displayHost(url) }, url, folder, System.currentTimeMillis()))
            n++
        }
        if (n > 0 || changed) save()
        return n
    }

    private fun save() = writeAsync(file, toJson(all))

    fun toJson(): String = toJson(all)

    companion object {
        fun toJson(list: List<Bookmark>): String {
            val arr = JSONArray()
            for (b in list) {
                arr.put(
                    JSONObject().put("id", b.id).put("title", b.title).put("url", b.url)
                        .put("folder", b.folder).put("updated", b.updated).put("deleted", b.deleted)
                )
            }
            return JSONObject().put("version", 1).put("bookmarks", arr).toString()
        }

        fun parse(text: String): List<Bookmark> {
            val out = ArrayList<Bookmark>()
            val arr = JSONObject(text).optJSONArray("bookmarks") ?: return out
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                out.add(
                    Bookmark(
                        o.getString("id"), o.optString("title"), o.optString("url"), o.optString("folder"),
                        o.optLong("updated"), o.optBoolean("deleted")
                    )
                )
            }
            return out
        }

        /** Newest change wins, per bookmark. Deletions older than 90 days are forgotten. */
        fun merge(local: List<Bookmark>, remote: List<Bookmark>): List<Bookmark> {
            // order is kept (this device's order first, new ones from the other devices after), so the bookmarks bar stays put
            val map = HashMap<String, Bookmark>()
            for (b in remote) map[b.id] = b
            for (b in local) {
                val r = map[b.id]
                if (r == null || b.updated >= r.updated) map[b.id] = b
            }
            val order = LinkedHashSet<String>()
            local.forEach { order.add(it.id) }
            remote.forEach { order.add(it.id) }
            val cutoff = System.currentTimeMillis() - 90L * 24 * 3600 * 1000
            return order.mapNotNull { map[it] }.filter { !(it.deleted && it.updated < cutoff) }
        }

        fun canonical(list: List<Bookmark>): String =
            list.sortedBy { it.id }.joinToString("|") { "${it.id},${it.updated},${it.deleted}" }

        // ---- bookmarks.html (Netscape format, the one Chrome, Edge and Firefox export) ----

        private fun esc(s: String) = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")
        private fun unesc(s: String) = s.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&#39;", "'").replace("&amp;", "&")

        fun toNetscape(list: List<Bookmark>): String {
            val sb = StringBuilder()
            sb.append("<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV=\"Content-Type\" CONTENT=\"text/html; charset=UTF-8\">\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n")
            val live = list.filter { !it.deleted }
            sb.append("    <DT><H3 PERSONAL_TOOLBAR_FOLDER=\"true\">Bookmarks bar</H3>\n    <DL><p>\n")
            fun level(path: String, pad: String) {
                val seen = HashSet<String>()
                for (b in live) {
                    if (b.folder == path) {
                        sb.append("$pad<DT><A HREF=\"${esc(b.url)}\" ADD_DATE=\"${b.updated / 1000}\">${esc(b.title)}</A>\n")
                    } else {
                        val child = childOf(path, b.folder) ?: continue
                        if (!seen.add(child)) continue
                        sb.append("$pad<DT><H3>${esc(lastSegment(child))}</H3>\n$pad<DL><p>\n")
                        level(child, "$pad    ")
                        sb.append("$pad</DL><p>\n")
                    }
                }
            }
            level("", "        ")
            sb.append("    </DL><p>\n")
            sb.append("</DL><p>\n")
            return sb.toString()
        }

        fun parseNetscape(html: String): List<Triple<String, String, String>> {
            val out = ArrayList<Triple<String, String, String>>()
            val tok = Regex(
                "<H3[^>]*>(.*?)</H3>|<A\\s[^>]*?HREF=\"([^\"]*)\"[^>]*>(.*?)</A>|<DL[^>]*>|</DL>",
                setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL)
            )
            val stack = ArrayList<String>()
            var pending: String? = null
            for (m in tok.findAll(html)) {
                val t = m.value
                when {
                    // the browser's own bookmarks bar becomes Hush's bar (no folder)
                    t.startsWith("<H3", true) -> pending =
                        if (Regex("PERSONAL_TOOLBAR_FOLDER\\s*=\\s*\"true\"", RegexOption.IGNORE_CASE).containsMatchIn(t)) TOOLBAR
                        else unesc(m.groupValues[1].replace(Regex("<[^>]*>"), "").trim())
                    t.startsWith("<A", true) -> {
                        val url = unesc(m.groupValues[2].trim())
                        if (url.startsWith("http", true)) {
                            out.add(Triple(unesc(m.groupValues[3].replace(Regex("<[^>]*>"), "").trim()), url, stack.lastOrNull() ?: ""))
                        }
                    }
                    t.startsWith("<DL", true) -> {
                        // folders keep their full path ("Travel/Portugal"); the toolbar folder is Hush's top level
                        val parent = stack.lastOrNull() ?: ""
                        stack.add(when (val p = pending) { null -> parent; TOOLBAR -> ""; else -> joinFolder(parent, p) })
                        pending = null
                    }
                    else -> if (stack.isNotEmpty()) stack.removeAt(stack.size - 1)
                }
            }
            return out
        }

        private const val TOOLBAR = "\u0001"

        fun joinFolder(parent: String, name: String): String {
            val n = name.replace('/', '\u2215').trim()
            if (n.isEmpty()) return parent
            return if (parent.isEmpty()) n else "$parent/$n"
        }

        fun normalizeFolder(f: String) = f.split('/').map { it.trim() }.filter { it.isNotEmpty() }.joinToString("/")
        fun lastSegment(p: String) = p.substringAfterLast('/')
        fun isUnder(path: String, folder: String) = if (path.isEmpty()) folder.isNotEmpty() else folder.startsWith("$path/")

        /** The direct subfolder of [path] that [folder] lives in, or null. */
        fun childOf(path: String, folder: String): String? {
            if (!isUnder(path, folder)) return null
            val rest = if (path.isEmpty()) folder else folder.substring(path.length + 1)
            val name = rest.substringBefore('/')
            return if (path.isEmpty()) name else "$path/$name"
        }

        /** Chrome, Edge, Brave, Vivaldi and Opera keep bookmarks in a JSON file called "Bookmarks". */
        fun parseChromeJson(text: String): List<Triple<String, String, String>> {
            val out = ArrayList<Triple<String, String, String>>()
            val roots = JSONObject(text).optJSONObject("roots") ?: return out
            fun walk(node: JSONObject, folder: String) {
                val ch = node.optJSONArray("children") ?: return
                for (i in 0 until ch.length()) {
                    val c = ch.optJSONObject(i) ?: continue
                    when (c.optString("type")) {
                        "url" -> {
                            val url = c.optString("url")
                            if (url.startsWith("http", true)) out.add(Triple(c.optString("name"), url, folder))
                        }
                        "folder" -> walk(c, joinFolder(folder, c.optString("name")))
                    }
                }
            }
            roots.optJSONObject("bookmark_bar")?.let { walk(it, "") }
            for ((key, label) in listOf("other" to "Other bookmarks", "synced" to "Mobile bookmarks")) {
                roots.optJSONObject(key)?.let { walk(it, it.optString("name").ifBlank { label }) }
            }
            return out
        }

        /** bookmarks.html from any browser, or a Chromium "Bookmarks" file. */
        fun parseAny(text: String): List<Triple<String, String, String>> =
            if (text.trimStart().startsWith("{")) parseChromeJson(text) else parseNetscape(text)
    }
}

data class HistoryEntry(val url: String, val title: String, val time: Long)

class HistoryStore(private val file: File) {
    val items = mutableStateListOf<HistoryEntry>()

    init {
        try {
            if (file.exists()) {
                val arr = JSONArray(file.readText())
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    items.add(HistoryEntry(o.getString("u"), o.optString("t"), o.optLong("d")))
                }
            }
        } catch (e: Exception) {
        }
    }

    fun add(url: String, title: String) {
        if (!url.startsWith("http", true)) return
        val first = items.firstOrNull()
        if (first != null && UrlUtil.sameUrl(first.url, url)) {
            items[0] = first.copy(title = title.ifBlank { first.title }, time = System.currentTimeMillis())
        } else {
            items.add(0, HistoryEntry(url, title, System.currentTimeMillis()))
            while (items.size > 1500) items.removeAt(items.size - 1)
        }
        save()
    }

    fun clear() {
        items.clear()
        save()
    }

    fun remove(e: HistoryEntry) {
        items.remove(e)
        save()
    }

    fun removeWhere(test: (HistoryEntry) -> Boolean) {
        if (items.removeAll(test)) save()
    }

    private fun save() {
        val arr = JSONArray()
        for (e in items) arr.put(JSONObject().put("u", e.url).put("t", e.title).put("d", e.time))
        writeAsync(file, arr.toString())
    }
}
