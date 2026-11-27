package com.example.pdfviewer

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Per-document memory: the page you were on and your bookmarks.
 *
 * Documents are recognised by file name + page count rather than by URI, because the same file
 * opened from a file manager, Downloads or our own picker arrives with a different URI each time.
 * Saving pen marks into a PDF changes neither, so the memory survives that too.
 */
class ReadingMemory(context: Context) {
    private val sp = context.getSharedPreferences("reading", Context.MODE_PRIVATE)

    fun keyFor(doc: PdfDoc) = "${doc.name}|${doc.pageCount}"

    fun page(key: String): Int? = entry(key)?.optInt("page", -1)?.takeIf { it >= 0 }

    fun setPage(key: String, page: Int) = update(key) { it.put("page", page) }

    fun bookmarks(key: String): List<Int> {
        val arr = entry(key)?.optJSONArray("bookmarks") ?: return emptyList()
        return List(arr.length()) { arr.getInt(it) }.sorted()
    }

    fun setBookmarks(key: String, pages: List<Int>) = update(key) { it.put("bookmarks", JSONArray(pages.sorted())) }

    private fun entry(key: String): JSONObject? =
        sp.getString(key, null)?.let { runCatching { JSONObject(it) }.getOrNull() }

    private fun update(key: String, change: (JSONObject) -> Unit) {
        val obj = entry(key) ?: JSONObject()
        change(obj)
        obj.put("used", System.currentTimeMillis())
        val edit = sp.edit().putString(key, obj.toString())
        val all = sp.all
        if (all.size > MAX_DOCS) {
            // Forget the documents opened longest ago, keeping ones that have bookmarks.
            all.keys.asSequence()
                .filter { it != key }
                .map { k -> k to (entry(k) ?: JSONObject()) }
                .filter { (_, o) -> (o.optJSONArray("bookmarks")?.length() ?: 0) == 0 }
                .sortedBy { (_, o) -> o.optLong("used") }
                .take(all.size - MAX_DOCS + PRUNE_EXTRA)
                .forEach { (k, _) -> edit.remove(k) }
        }
        edit.apply()
    }

    private companion object {
        const val MAX_DOCS = 500
        const val PRUNE_EXTRA = 50
    }
}
