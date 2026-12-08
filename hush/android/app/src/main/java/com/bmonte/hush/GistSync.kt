package com.bmonte.hush

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.IOException
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.TimeUnit

/**
 * Bookmark sync through a secret GitHub Gist you own. Hush talks to api.github.com only, only when you
 * press "Sync now", and only with the token you pasted. Same file format as the Windows app.
 */
object GistSync {
    private const val FILE = "hush-bookmarks.json"
    private val client = OkHttpClient.Builder().connectTimeout(15, TimeUnit.SECONDS).readTimeout(30, TimeUnit.SECONDS).build()
    private val json = "application/json".toMediaType()

    private fun req(token: String, url: String) = Request.Builder().url(url)
        .header("Authorization", "Bearer $token")
        .header("Accept", "application/vnd.github+json")
        .header("X-GitHub-Api-Version", "2022-11-28")
        .header("User-Agent", "Hush")

    private fun call(r: Request): String = client.newCall(r).execute().use { resp ->
        val body = resp.body?.string() ?: ""
        if (!resp.isSuccessful) throw IOException("GitHub said ${resp.code}" + if (resp.code == 401) " (token not accepted)" else if (resp.code == 404) " (gist not found)" else "")
        body
    }

    private fun payload(content: String) = JSONObject().put("files", JSONObject().put(FILE, JSONObject().put("content", content))).toString()

    suspend fun sync(prefs: Prefs, store: BookmarkStore): String {
        val token = prefs.gistToken.trim()
        if (token.isEmpty()) return "Paste a GitHub token in Settings first"
        return try {
            val local = withContext(Dispatchers.Main) { store.snapshot() }
            var id = prefs.gistId.trim()
            if (id.isEmpty()) {
                val body = JSONObject().put("description", "Hush bookmarks (sync)").put("public", false)
                    .put("files", JSONObject().put(FILE, JSONObject().put("content", BookmarkStore.toJson(local)))).toString()
                val created = withContext(Dispatchers.IO) {
                    call(req(token, "https://api.github.com/gists").post(body.toRequestBody(json)).build())
                }
                id = JSONObject(created).getString("id")
                withContext(Dispatchers.Main) {
                    prefs.gistId = id
                    prefs.lastSync = stamp()
                }
                return "Created your sync gist and uploaded ${local.count { !it.deleted }} bookmarks"
            }
            val remote = withContext(Dispatchers.IO) {
                val g = JSONObject(call(req(token, "https://api.github.com/gists/$id").get().build()))
                val f = g.getJSONObject("files").optJSONObject(FILE)
                if (f == null) emptyList() else {
                    val text = if (f.optBoolean("truncated")) call(req(token, f.getString("raw_url")).get().build()) else f.getString("content")
                    BookmarkStore.parse(text)
                }
            }
            val merged = BookmarkStore.merge(local, remote)
            withContext(Dispatchers.Main) { store.replaceAll(merged) }
            if (BookmarkStore.canonical(merged) != BookmarkStore.canonical(remote)) {
                withContext(Dispatchers.IO) {
                    call(req(token, "https://api.github.com/gists/$id").patch(payload(BookmarkStore.toJson(merged)).toRequestBody(json)).build())
                }
            }
            withContext(Dispatchers.Main) { prefs.lastSync = stamp() }
            "Synced: ${merged.count { !it.deleted }} bookmarks"
        } catch (e: Exception) {
            "Sync failed: ${e.message ?: e.javaClass.simpleName}"
        }
    }

    private fun stamp(): String = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).format(Date())
}
