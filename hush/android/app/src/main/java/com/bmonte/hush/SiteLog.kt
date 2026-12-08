package com.bmonte.hush

import androidx.compose.runtime.mutableIntStateOf
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * What each page did: opened, redirected, upgraded to https, blocked, failed (with the error code).
 * Kept on this phone only, in the app's private files (last 3000 lines).
 */
object SiteLog {
    private const val MAX = 3000
    private val lines = ArrayList<String>()
    private val fmt = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US)
    private val io = Executors.newSingleThreadScheduledExecutor()
    private var file: File? = null
    @Volatile private var dirty = false
    val version = mutableIntStateOf(0)

    fun start(dir: File, header: String) {
        if (file != null) return
        val f = File(dir, "site-log.txt")
        file = f
        try {
            if (f.exists()) synchronized(this) { lines.addAll(f.readLines().takeLast(MAX)) }
        } catch (e: Exception) {
        }
        add("START", header)
        io.scheduleWithFixedDelay({ flush() }, 2, 2, TimeUnit.SECONDS)
    }

    fun add(kind: String, text: String) {
        synchronized(this) {
            lines.add("${fmt.format(Date())}  ${kind.padEnd(8)} $text")
            if (lines.size > MAX + 200) lines.subList(0, lines.size - MAX).clear()
            dirty = true
        }
        version.intValue++
    }

    fun snapshot(): List<String> = synchronized(this) { lines.toList() }

    fun clear() {
        synchronized(this) {
            lines.clear()
            dirty = true
        }
        version.intValue++
        io.execute { flush() }
    }

    fun flush() {
        val f = file ?: return
        val copy: List<String>
        synchronized(this) {
            if (!dirty) return
            dirty = false
            copy = lines.toList()
        }
        try {
            val tmp = File(f.parentFile, f.name + ".tmp")
            tmp.writeText(copy.joinToString("\n", postfix = "\n"))
            tmp.renameTo(f)
        } catch (e: Exception) {
        }
    }

    fun short(u: String) = if (u.length > 160) u.take(157) + "…" else u
}
