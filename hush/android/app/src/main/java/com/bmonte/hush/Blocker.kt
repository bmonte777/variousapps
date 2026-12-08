package com.bmonte.hush

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.IOException
import java.util.Arrays
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Domain blocklist (ads, trackers, telemetry, malware, phishing). 230 000 domains are kept as sorted
 * 64-bit hashes, about 2 MB of memory, and a lookup is a handful of binary searches.
 */
class Blocker(private val ctx: Context) {
    @Volatile private var hashes = LongArray(0)
    @Volatile var count = 0
        private set
    private val ready = CountDownLatch(1)

    private val file get() = File(ctx.filesDir, "blocklist.txt")

    /** Run on a background thread. */
    fun load() {
        try {
            val f = file
            val stream = if (f.exists() && f.length() > 100_000) f.inputStream() else ctx.assets.open("blocklist.txt")
            hashes = parse(stream.bufferedReader().lineSequence())
            count = hashes.size
        } catch (e: Exception) {
            hashes = LongArray(0)
            count = 0
        } finally {
            ready.countDown()
        }
    }

    private fun parse(lines: Sequence<String>): LongArray {
        val list = ArrayList<Long>(240_000)
        for (raw in lines) {
            val line = raw.trim()
            if (line.isEmpty() || line[0] == '#' || line[0] == '!') continue
            var d = line.substringAfterLast(' ').substringAfterLast('\t').lowercase()
            if (d.startsWith("*.")) d = d.substring(2)
            if (d.isEmpty() || d.indexOf('/') >= 0 || d == "localhost" || d.indexOf('.') < 0) continue
            list.add(fnv64(d))
        }
        val arr = list.toLongArray()
        arr.sort()
        return arr
    }

    fun isBlocked(host: String): Boolean {
        if (hashes.isEmpty()) {
            try {
                ready.await(4, TimeUnit.SECONDS)
            } catch (e: InterruptedException) {
            }
        }
        val arr = hashes
        if (arr.isEmpty()) return false
        var i = 0
        while (true) {
            if (Arrays.binarySearch(arr, fnv64(host, i)) >= 0) return true
            val dot = host.indexOf('.', i)
            if (dot < 0 || host.indexOf('.', dot + 1) < 0) break
            i = dot + 1
        }
        return false
    }

    /** Downloads the newest list (public, from GitHub) and swaps it in. Returns a message for the user. */
    suspend fun update(): String = withContext(Dispatchers.IO) {
        val client = OkHttpClient.Builder().connectTimeout(20, TimeUnit.SECONDS).readTimeout(60, TimeUnit.SECONDS).build()
        val req = Request.Builder().url(LIST_URL).header("User-Agent", "Hush").build()
        client.newCall(req).execute().use { r ->
            if (!r.isSuccessful) throw IOException("Download failed (${r.code})")
            val tmp = File(ctx.filesDir, "blocklist.tmp")
            r.body!!.byteStream().use { input -> tmp.outputStream().use { out -> input.copyTo(out) } }
            val parsed = parse(tmp.bufferedReader().lineSequence())
            if (parsed.size < 50_000) {
                tmp.delete()
                throw IOException("The downloaded list looks incomplete")
            }
            tmp.renameTo(file)
            hashes = parsed
            count = parsed.size
        }
        "Blocklist updated: ${"%,d".format(count)} domains"
    }

    companion object {
        const val LIST_URL = "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/pro-onlydomains.txt"
    }
}
