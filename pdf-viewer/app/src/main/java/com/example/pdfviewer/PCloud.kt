package com.example.pdfviewer

import android.content.Context
import android.net.Uri
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/** A pCloud folder or file as listed by the API. */
data class CloudItem(
    val name: String,
    val isFolder: Boolean,
    val id: Long,
    val size: Long,
    val modified: Long,
) {
    val isPdf get() = !isFolder && name.endsWith(".pdf", ignoreCase = true)
}

/** A PDF downloaded from pCloud: where it lives in the cloud, so marks can be uploaded back. */
data class CloudRef(val fileId: Long, val folderId: Long, val name: String) {
    fun toJson(): String = JSONObject().put("fileId", fileId).put("folderId", folderId).put("name", name).toString()

    companion object {
        fun fromJson(s: String): CloudRef? = runCatching {
            val o = JSONObject(s)
            CloudRef(o.getLong("fileId"), o.getLong("folderId"), o.getString("name"))
        }.getOrNull()
    }
}

/** pCloud said something went wrong. [code] is pCloud's error number. */
class PCloudException(val code: Int, message: String, val tfaToken: String? = null) : IOException(message) {
    /** pCloud wants (or rejected) a verification code: "Please provide 'code'", invalid or expired code. */
    val asksForCode get() = code == 1022 || code == 2012 || code == 2064 || code == 2074 ||
        (code != 2297 && message?.contains("code", ignoreCase = true) == true)

    /** The saved sign-in no longer works. */
    val signedOut get() = code == 1000 || code == 2000 || code == 2094 || code == 2095
}

/**
 * pCloud wants a code before it signs you in: a two-factor code ([tfaToken] set, finish with
 * [PCloud.finishTwoFactor]) or a new-device / e-mail verification code (sign in again with the code).
 * [rejected] = a code was sent with the request and pCloud said it was wrong or expired.
 */
class CodeNeeded(val host: String, val tfaToken: String?, val rejected: Boolean, val pcloudMessage: String) : Exception(pcloudMessage)

/**
 * Small pCloud client over the plain HTTPS JSON API (https://docs.pcloud.com).
 * Signs in with e-mail and password once and keeps only pCloud's auth token, never the password.
 * Accounts live in one of two data regions (EU: eapi.pcloud.com, US: api.pcloud.com); both are tried.
 */
class PCloud(context: Context) {
    private val app = context.applicationContext
    private val sp = app.getSharedPreferences("pcloud", Context.MODE_PRIVATE)

    val signedIn get() = token != null
    val email: String? get() = sp.getString("email", null)

    /** Folder shown last time, so the browser opens where you left it. */
    var lastFolder: Long
        get() = sp.getLong("lastFolder", 0L)
        set(value) = sp.edit().putLong("lastFolder", value).apply()

    private val token get() = sp.getString("auth", null)
    private val host get() = sp.getString("host", HOSTS.first())!!

    // ---- Signing in ---------------------------------------------------------------------------

    /**
     * Signs in with e-mail and password (plus [code] when pCloud asked for one).
     * Throws [CodeNeeded] when pCloud wants a code first.
     */
    fun signIn(email: String, password: String, code: String? = null, onlyHost: String? = null) {
        var last: PCloudException? = null
        for (h in onlyHost?.let { listOf(it) } ?: HOSTS) {
            try {
                val params = buildMap {
                    put("getauth", "1")
                    put("username", email)
                    put("password", password)
                    put("device", DEVICE_NAME)
                    if (!code.isNullOrBlank()) put("code", code.trim())
                }
                val res = call(h, "userinfo", params, post = true)
                saveAuth(h, email, res.getString("auth"))
                return
            } catch (e: PCloudException) {
                if (e.code == TFA_REQUIRED) throw CodeNeeded(h, e.tfaToken, rejected = false, e.message ?: "")
                if (e.asksForCode) throw CodeNeeded(h, null, rejected = !code.isNullOrBlank() && e.code != 1022, e.message ?: "")
                last = e
                // "Log in failed" on one region may mean the account lives in the other: try it.
                if (e.code != 2000 && e.code != 2321) throw e
            }
        }
        throw last ?: PCloudException(2000, "Log in failed.")
    }

    fun finishTwoFactor(needed: CodeNeeded, email: String, code: String) {
        val token = needed.tfaToken ?: error("Not a two-factor sign-in")
        val res = try {
            call(needed.host, "tfa_login", mapOf("token" to token, "code" to code.trim(), "trustdevice" to "1", "device" to DEVICE_NAME), post = true)
        } catch (e: PCloudException) {
            if (e.asksForCode) throw CodeNeeded(needed.host, token, rejected = true, e.message ?: "")
            throw e
        }
        val auth = res.optString("auth").ifEmpty { res.optString("token") }
        if (auth.isEmpty()) throw PCloudException(-1, "pCloud didn't accept the code.")
        saveAuth(needed.host, email, auth)
    }

    private fun saveAuth(h: String, email: String, auth: String) {
        sp.edit().putString("host", h).putString("auth", auth).putString("email", email).putLong("lastFolder", 0L).apply()
    }

    fun signOut() {
        val t = token
        val h = host
        sp.edit().remove("auth").remove("email").putLong("lastFolder", 0L).apply()
        if (t != null) runCatching { call(h, "logout", mapOf("auth" to t)) }
    }

    // ---- Browsing -----------------------------------------------------------------------------

    /** Contents of a folder (0 = root): its name, its parent (null at the root) and the items. */
    fun list(folderId: Long): Triple<String, Long?, List<CloudItem>> {
        val meta = authed("listfolder", mapOf("folderid" to folderId.toString())).getJSONObject("metadata")
        val contents = meta.optJSONArray("contents")
        val items = buildList {
            for (i in 0 until (contents?.length() ?: 0)) {
                val o = contents!!.getJSONObject(i)
                val folder = o.optBoolean("isfolder")
                add(
                    CloudItem(
                        name = o.optString("name"),
                        isFolder = folder,
                        id = if (folder) o.optLong("folderid") else o.optLong("fileid"),
                        size = o.optLong("size"),
                        modified = o.optLong("modified"),
                    ),
                )
            }
        }.sortedWith(compareBy<CloudItem>({ !it.isFolder }, { it.name.lowercase() }))
        val parent = if (meta.has("parentfolderid") && folderId != 0L) meta.optLong("parentfolderid") else null
        val name = if (folderId == 0L) "pCloud" else meta.optString("name", "pCloud")
        return Triple(name, parent, items)
    }

    // ---- Files --------------------------------------------------------------------------------

    /**
     * Downloads a PDF into the app's own storage (kept for offline reading) and returns its file Uri.
     * [progress] gets 0..1.
     */
    fun download(item: CloudItem, folderId: Long, progress: (Float) -> Unit): Uri {
        val link = authed("getfilelink", mapOf("fileid" to item.id.toString()))
        val hosts = link.getJSONArray("hosts")
        val url = "https://${hosts.getString(0)}${link.getString("path")}"
        val dir = File(app.filesDir, "pcloud/${item.id}").apply { mkdirs() }
        val dest = File(dir, safeName(item.name))
        val part = File(dir, dest.name + ".part")
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 20_000
            readTimeout = 60_000
        }
        try {
            if (conn.responseCode !in 200..299) throw IOException("Download failed (HTTP ${conn.responseCode})")
            val total = conn.contentLengthLong.takeIf { it > 0 } ?: item.size
            conn.inputStream.use { input ->
                FileOutputStream(part).use { out ->
                    val buf = ByteArray(128 * 1024)
                    var done = 0L
                    while (true) {
                        val n = input.read(buf)
                        if (n < 0) break
                        out.write(buf, 0, n)
                        done += n
                        if (total > 0) progress((done.toFloat() / total).coerceIn(0f, 1f))
                    }
                }
            }
        } catch (e: Exception) {
            part.delete()
            throw e
        } finally {
            conn.disconnect()
        }
        dest.delete()
        if (!part.renameTo(dest)) throw IOException("Couldn't store the download")
        val uri = Uri.fromFile(dest)
        remember(dest, CloudRef(item.id, folderId, item.name))
        return uri
    }

    /** Uploads [file] over the original in pCloud (pCloud keeps the old one in its file history). */
    fun upload(file: File, ref: CloudRef): CloudRef {
        val boundary = "----PdfViewer${System.nanoTime()}"
        val query = "auth=${enc(token ?: throw PCloudException(1000, "Not signed in"))}&folderid=${ref.folderId}&nopartial=1"
        val conn = (URL("https://$host/uploadfile?$query").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = 20_000
            readTimeout = 120_000
            setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
        }
        val head = ("--$boundary\r\nContent-Disposition: form-data; name=\"file\"; filename=\"${ref.name.replace("\"", "")}\"\r\n" +
            "Content-Type: application/pdf\r\n\r\n").toByteArray()
        val tail = "\r\n--$boundary--\r\n".toByteArray()
        conn.setFixedLengthStreamingMode(head.size + file.length() + tail.size)
        try {
            conn.outputStream.use { out ->
                out.write(head)
                file.inputStream().use { it.copyTo(out, 128 * 1024) }
                out.write(tail)
            }
            val res = readResult(conn)
            val meta = res.optJSONArray("metadata")?.optJSONObject(0)
            val updated = ref.copy(fileId = meta?.optLong("fileid")?.takeIf { it > 0 } ?: ref.fileId)
            remember(file, updated)
            return updated
        } finally {
            conn.disconnect()
        }
    }

    /** The pCloud file a downloaded copy belongs to, if [uri] is one of ours. */
    fun refFor(uri: Uri): CloudRef? {
        if (uri.scheme != "file") return null
        val path = uri.path ?: return null
        return sp.getString("file:$path", null)?.let(CloudRef::fromJson)
    }

    private fun remember(file: File, ref: CloudRef) {
        sp.edit().putString("file:${file.path}", ref.toJson()).apply()
    }

    // ---- HTTP ---------------------------------------------------------------------------------

    private fun authed(method: String, params: Map<String, String>): JSONObject {
        val t = token ?: throw PCloudException(1000, "Log in required.")
        return call(host, method, params + ("auth" to t))
    }

    private fun call(h: String, method: String, params: Map<String, String>, post: Boolean = false): JSONObject {
        val all = params + ("timeformat" to "timestamp")
        val body = all.entries.joinToString("&") { "${enc(it.key)}=${enc(it.value)}" }
        val url = if (post) "https://$h/$method" else "https://$h/$method?$body"
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 20_000
            readTimeout = 30_000
            if (post) {
                requestMethod = "POST"
                doOutput = true
                setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
            }
        }
        try {
            if (post) conn.outputStream.use { it.write(body.toByteArray()) }
            return readResult(conn)
        } finally {
            conn.disconnect()
        }
    }

    private fun readResult(conn: HttpURLConnection): JSONObject {
        val stream = if (conn.responseCode in 200..299) conn.inputStream else conn.errorStream
        val text = stream?.bufferedReader()?.use { it.readText() } ?: throw IOException("No answer from pCloud (HTTP ${conn.responseCode})")
        val json = runCatching { JSONObject(text) }.getOrElse { throw IOException("Unexpected answer from pCloud") }
        val result = json.optInt("result", -1)
        if (result != 0) {
            val msg = json.optString("error", "pCloud error $result")
            throw PCloudException(result, msg, json.optString("token").ifEmpty { null })
        }
        return json
    }

    private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")

    private fun safeName(name: String): String {
        val cleaned = name.replace(Regex("[\\\\/:*?\"<>|\\u0000-\\u001f]"), "_").trim().ifEmpty { "document.pdf" }
        return if (cleaned.endsWith(".pdf", ignoreCase = true)) cleaned else "$cleaned.pdf"
    }

    companion object {
        /** EU first (this app's owner is in Portugal), then US. */
        val HOSTS = listOf("eapi.pcloud.com", "api.pcloud.com")
        private const val TFA_REQUIRED = 2297
        private const val DEVICE_NAME = "PDF Viewer (Android)"
    }
}
