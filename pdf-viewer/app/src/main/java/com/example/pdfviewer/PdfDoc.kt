package com.example.pdfviewer

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.provider.OpenableColumns
import android.system.Os
import android.system.OsConstants
import android.util.LruCache
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.Closeable
import java.io.File
import java.io.FileNotFoundException
import java.io.FileOutputStream
import kotlin.math.roundToInt

/** Only [got] of the [expected] bytes arrived: the sending app hadn't finished writing the file. */
class IncompleteFileException(val got: Long, val expected: Long) : Exception("Got $got of $expected bytes")

internal fun mb(bytes: Long): String = String.format(java.util.Locale.US, "%.1f MB", bytes / 1_048_576.0)

/** The PDF needs a password. [wrong] = one was given but didn't work. */
class PasswordProtectedException(val wrong: Boolean = false) : Exception()

/** An open PDF: renders pages to bitmaps (cached) with Android's built-in PdfRenderer. */
class PdfDoc private constructor(
    private val fd: ParcelFileDescriptor,
    private val renderer: PdfRenderer,
    val name: String,
    /** A readable copy we made (decrypted or repaired); deleted when the document closes. */
    private val tempFile: File?,
) : Closeable {

    val pageCount: Int = renderer.pageCount

    /** width / height of every page, as displayed (rotation applied). */
    val aspectRatios: FloatArray = FloatArray(pageCount) { i ->
        renderer.openPage(i).use { it.width.toFloat() / it.height.toFloat() }
    }

    private val cache = object : LruCache<String, Bitmap>((Runtime.getRuntime().maxMemory() / 4).toInt()) {
        override fun sizeOf(key: String, value: Bitmap) = value.byteCount
    }

    private var closed = false

    private fun key(index: Int, width: Int) = "$index@${width.coerceIn(1, MAX_RENDER_WIDTH)}"

    fun cached(index: Int, width: Int): Bitmap? = cache.get(key(index, width))

    suspend fun render(index: Int, width: Int): Bitmap? = withContext(Dispatchers.IO) {
        val w = width.coerceIn(1, MAX_RENDER_WIDTH)
        val k = key(index, w)
        cache.get(k)?.let { return@withContext it }
        synchronized(this@PdfDoc) {
            if (closed) return@synchronized null
            cache.get(k) ?: try {
                val h = (w / aspectRatios[index]).roundToInt().coerceIn(1, 4096)
                val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                bitmap.eraseColor(Color.WHITE)
                renderer.openPage(index).use {
                    it.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                }
                cache.put(k, bitmap)
                bitmap
            } catch (e: OutOfMemoryError) {
                // Heavy pages (big scans): free the cache instead of crashing; the page retries when shown again.
                cache.evictAll()
                null
            } catch (e: Exception) {
                null
            }
        }
    }

    override fun close() {
        synchronized(this) {
            if (closed) return
            closed = true
            runCatching { renderer.close() }
            runCatching { fd.close() }
            cache.evictAll()
            tempFile?.delete()
        }
    }

    companion object {
        private const val MAX_RENDER_WIDTH = 2048

        /**
         * Opens [uri] for reading. [progress] receives short status lines for the loading screen.
         *
         * Big files are the tricky ones. Apps that hand a file over ("Open with", "Share", cloud apps)
         * sometimes do it while they are still downloading or writing it: small files are complete by
         * the time we look, big ones are not, and PdfRenderer then sees a cut-off PDF and refuses it.
         * So before opening, the file is checked against the size the sending app reports and for the
         * end-of-file marker every PDF ends with; while it is still growing, we wait for it.
         *
         * Android's PdfRenderer is also stricter than desktop readers: it refuses every encrypted PDF
         * (even ones that only carry "no printing / no copying" restrictions) and many slightly
         * malformed files. When it says no to a complete file, the file is passed through PDFBox,
         * which decrypts or repairs it into a clean copy that PdfRenderer accepts.
         */
        fun open(context: Context, uri: Uri, password: String? = null, progress: (String) -> Unit = {}): PdfDoc {
            val name = displayName(context, uri)
            val expected = reportedSize(context, uri)
            if (password == null) {
                // Fast path: the provider gives a seekable file descriptor and PdfRenderer likes the file.
                directFd(context, uri)?.let { fd ->
                    val size = waitUntilComplete(fd, expected, progress)
                    tryOpen(fd, name, null).onSuccess { return it }
                    if (expected != null && size < expected) throw IncompleteFileException(size, expected)
                }
            }
            progress(if ((expected ?: 0L) > BIG_FILE) "Reading the file…" else "Opening…")
            val local = localCopy(context, uri, expected, progress)
            try {
                if (password == null && local.temporary) {
                    // The provider only streams (cloud apps, mail, "Share"): try our own copy.
                    val fd = ParcelFileDescriptor.open(local.file, ParcelFileDescriptor.MODE_READ_ONLY)
                    tryOpen(fd, name, local.file).onSuccess { return it }
                }
                // PdfRenderer refused the file itself: decrypt / repair it with PDFBox and try again.
                progress(
                    if (local.file.length() > BIG_FILE) "Android can't show this PDF as it is. Fixing a copy — big files take a while…"
                    else "Fixing a copy of this PDF so Android can show it…",
                )
                val readable = PdfRepair.readableCopy(context, local.file, password)
                if (local.temporary) local.file.delete()
                progress("Opening…")
                val fd = ParcelFileDescriptor.open(readable, ParcelFileDescriptor.MODE_READ_ONLY)
                return tryOpen(fd, name, readable).getOrElse { e ->
                    readable.delete()
                    throw e
                }
            } catch (e: Exception) {
                if (local.temporary) local.file.delete()
                throw e
            }
        }

        /** The size the sending app says the file has, if it says (and it's believable). */
        private fun reportedSize(context: Context, uri: Uri): Long? {
            if (uri.scheme == "file") return null
            return runCatching {
                context.contentResolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)?.use { c ->
                    if (c.moveToFirst() && !c.isNull(0)) c.getLong(0) else null
                }
            }.getOrNull()?.takeIf { it > 0 }
        }

        private fun currentSize(fd: ParcelFileDescriptor): Long =
            runCatching { Os.fstat(fd.fileDescriptor).st_size }.getOrDefault(fd.statSize)

        /** True if the last bytes of the file contain "%%EOF", the marker every complete PDF ends with. */
        private fun endsLikePdf(fd: ParcelFileDescriptor, size: Long): Boolean {
            if (size <= 0) return false
            val n = minOf(size, 4096L).toInt()
            val buf = ByteArray(n)
            var read = 0
            return runCatching {
                while (read < n) {
                    val r = Os.pread(fd.fileDescriptor, buf, read, n - read, size - n + read)
                    if (r <= 0) break
                    read += r
                }
                String(buf, 0, read, Charsets.ISO_8859_1).contains("%%EOF")
            }.getOrDefault(true) // can't tell: don't hold the file up
        }

        /**
         * Waits while the file behind [fd] is visibly still being written (smaller than reported,
         * or no end-of-file marker yet and still growing). Returns the final size.
         */
        private fun waitUntilComplete(fd: ParcelFileDescriptor, expected: Long?, progress: (String) -> Unit): Long {
            var size = currentSize(fd)
            val start = SystemClock.elapsedRealtime()
            var lastGrowth = start
            while (true) {
                val complete = if (expected != null) size >= expected else endsLikePdf(fd, size)
                if (complete) return size
                val now = SystemClock.elapsedRealtime()
                // Give up waiting once it stops growing (longer when we know it's short) or after 3 minutes.
                val stall = if (expected != null) 20_000L else 4_000L
                if (now - lastGrowth > stall || now - start > 180_000L) return size
                progress(waitingText(size, expected))
                Thread.sleep(500)
                val s = currentSize(fd)
                if (s != size) {
                    size = s
                    lastGrowth = SystemClock.elapsedRealtime()
                }
            }
        }

        private fun waitingText(size: Long, expected: Long?): String =
            if (expected != null) "Waiting for the file to finish arriving… ${mb(size)} of ${mb(expected)}"
            else "Waiting for the file to finish arriving… ${mb(size)}"

        private const val BIG_FILE = 20L * 1024 * 1024

        /** PdfRenderer on [fd]. On failure everything is closed (but [temp] is left for the caller). */
        private fun tryOpen(fd: ParcelFileDescriptor, name: String, temp: File?): Result<PdfDoc> {
            var renderer: PdfRenderer? = null
            return runCatching {
                renderer = PdfRenderer(fd)
                val doc = PdfDoc(fd, renderer!!, name, temp)
                if (doc.pageCount <= 0) error("PDF has no pages")
                doc
            }.onFailure {
                runCatching { renderer?.close() }
                runCatching { fd.close() }
            }
        }

        /** A seekable descriptor straight from the provider, or null if it can't give one. */
        private fun directFd(context: Context, uri: Uri): ParcelFileDescriptor? {
            val pfd = runCatching { context.contentResolver.openFileDescriptor(uri, "r") }.getOrNull() ?: return null
            val seekable = runCatching { Os.lseek(pfd.fileDescriptor, 0, OsConstants.SEEK_CUR) }.isSuccess
            if (seekable) return pfd
            runCatching { pfd.close() }
            return null
        }

        private class Local(val file: File, val temporary: Boolean)

        /**
         * A real file we can hand to PdfRenderer and PDFBox. Plain files are used as they are;
         * everything else is copied into the cache, because many providers (cloud apps, mail,
         * messengers, "Share") hand out pipes or refuse file descriptors altogether. If the copy
         * comes out shorter than the size the sending app reported, it's still being written:
         * wait and copy again a few times before giving up.
         */
        private fun localCopy(context: Context, uri: Uri, expected: Long?, progress: (String) -> Unit): Local {
            if (uri.scheme == "file") {
                val f = File(uri.path ?: "")
                if (f.canRead()) return Local(f, temporary = false)
            }
            val dir = File(context.cacheDir, "open").apply { mkdirs() }
            // Leftovers from a crash; never the files of documents still open (those are < 1 day old).
            dir.listFiles()?.filter { System.currentTimeMillis() - it.lastModified() > 86_400_000L }?.forEach { it.delete() }
            val copy = File(dir, "doc-${System.nanoTime()}.pdf")
            var attempt = 0
            var previous = -1L
            while (true) {
                try {
                    val input = context.contentResolver.openInputStream(uri) ?: throw FileNotFoundException(uri.toString())
                    input.use { inp ->
                        FileOutputStream(copy).use { out ->
                            val buf = ByteArray(256 * 1024)
                            var done = 0L
                            var lastReport = 0L
                            while (true) {
                                val n = inp.read(buf)
                                if (n < 0) break
                                out.write(buf, 0, n)
                                done += n
                                if (done - lastReport > 4L * 1024 * 1024) {
                                    lastReport = done
                                    progress(if (expected != null) "Reading the file… ${mb(done)} of ${mb(expected)}" else "Reading the file… ${mb(done)}")
                                }
                            }
                        }
                    }
                } catch (e: Exception) {
                    copy.delete()
                    throw e
                }
                val got = copy.length()
                if (got == 0L && expected == null) {
                    copy.delete()
                    throw FileNotFoundException("Empty file")
                }
                if (expected == null || got >= expected) return Local(copy, temporary = true)
                // Short copy. Try again while the source is still growing (up to ~2 minutes).
                if (got <= previous || attempt >= 40) {
                    copy.delete()
                    throw IncompleteFileException(got, expected)
                }
                previous = got
                attempt++
                progress(waitingText(got, expected))
                Thread.sleep(3_000)
            }
        }

        fun displayName(context: Context, uri: Uri): String {
            val name = if (uri.scheme == "file") null else runCatching {
                context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                    ?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
            }.getOrNull()
            return name ?: uri.lastPathSegment?.substringAfterLast('/') ?: "Document"
        }
    }
}

enum class ReadingMode(val label: String, val shortLabel: String) {
    BOOK_LTR("Book: left to right", "Left → Right"),
    BOOK_RTL("Book: right to left", "Right → Left"),
    VERTICAL("Scroll: up and down", "Scroll ↕"),
}

/**
 * The document being shown. [remember] = reopen it on next launch (it came from our own picker).
 * [password] = typed in this session for a password-protected PDF (never stored).
 */
data class Source(val uri: Uri, val remember: Boolean, val password: String? = null)

sealed interface DocState {
    data object Empty : DocState
    data class Loading(val message: String? = null) : DocState
    data class Failed(val message: String) : DocState
    data class NeedsPassword(val wrong: Boolean) : DocState
    data class Ready(val doc: PdfDoc, val notes: AnnotationStore) : DocState
}

class Prefs(context: Context) {
    private val sp = context.getSharedPreferences("viewer", Context.MODE_PRIVATE)

    var mode: ReadingMode
        get() = ReadingMode.entries.firstOrNull { it.name == sp.getString("mode", null) } ?: ReadingMode.BOOK_LTR
        set(value) = sp.edit().putString("mode", value.name).apply()

    var lastUri: Uri?
        get() = sp.getString("lastUri", null)?.let(Uri::parse)
        set(value) = sp.edit().putString("lastUri", value?.toString()).putInt("lastPage", 0).apply()

    var lastPage: Int
        get() = sp.getInt("lastPage", 0)
        set(value) = sp.edit().putInt("lastPage", value).apply()
}
