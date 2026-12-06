package com.example.pdfviewer

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.provider.DocumentsContract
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

/** No engine could open the file; [reasons] says what each one reported. */
class PdfOpenException(val reasons: List<String>) : Exception(reasons.joinToString(" · "))

/** The PDF needs a password. [wrong] = one was given but didn't work. */
class PasswordProtectedException(val wrong: Boolean = false) : Exception()

/** One way of drawing PDF pages. */
private interface Engine : Closeable {
    val label: String
    val pageCount: Int
    /** width / height of a page, as displayed (rotation applied). */
    fun aspect(index: Int): Float
    /** Draws the page over the whole of [bitmap]. */
    fun render(index: Int, bitmap: Bitmap)
}

/**
 * PDFium bundled inside the app (the engine Chrome uses). Not affected by system updates, reads big
 * files straight from disk, copes with damaged files and opens restricted / password PDFs itself.
 */
private class PdfiumEngine(private val doc: io.legere.pdfiumandroid.PdfDocument) : Engine {
    override val label = "PDFium"
    override val pageCount: Int = doc.getPageCount()
    override fun aspect(index: Int): Float = doc.openPage(index).use { p ->
        p.getPageWidthPoint().coerceAtLeast(1).toFloat() / p.getPageHeightPoint().coerceAtLeast(1).toFloat()
    }
    override fun render(index: Int, bitmap: Bitmap) {
        doc.openPage(index).use {
            it.renderPageBitmap(
                bitmap, 0, 0, bitmap.width, bitmap.height,
                renderAnnot = true,
                canvasColor = Color.WHITE,
                pageBackgroundColor = Color.WHITE,
            )
        }
    }
    override fun close() = doc.close() // also closes the file descriptor
}

/** Android's own PdfRenderer (updated by the system, not by this app). Used only if PDFium can't open a file. */
private class SystemEngine(private val fd: ParcelFileDescriptor, private val renderer: PdfRenderer) : Engine {
    override val label = "Android"
    override val pageCount: Int = renderer.pageCount
    override fun aspect(index: Int): Float = renderer.openPage(index).use { it.width.toFloat() / it.height.toFloat() }
    override fun render(index: Int, bitmap: Bitmap) {
        renderer.openPage(index).use { it.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY) }
    }
    override fun close() {
        runCatching { renderer.close() }
        runCatching { fd.close() }
    }
}

/** An open PDF: renders pages to bitmaps (cached). */
class PdfDoc private constructor(
    private val engine: Engine,
    val name: String,
    /** A readable copy we made (decrypted or repaired); deleted when the document closes. */
    private val tempFile: File?,
) : Closeable {

    val pageCount: Int = engine.pageCount

    /** width / height of every page, as displayed (rotation applied). */
    val aspectRatios: FloatArray = FloatArray(pageCount) { i -> engine.aspect(i) }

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
                engine.render(index, bitmap)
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
            runCatching { engine.close() }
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
         * Pages are drawn by PDFium bundled inside the app. Android's own PdfRenderer is no longer
         * relied on: since Android 15 it is a system module that Google updates in the background, so it
         * can change (and break files) without this app changing. It is kept only as a second try.
         * If neither engine can read a file, PDFBox rebuilds a clean copy as a last resort.
         */
        fun open(context: Context, uri: Uri, password: String? = null, progress: (String) -> Unit = {}): PdfDoc {
            val name = displayName(context, uri)
            val expected = reportedSize(context, uri)
            val modified = reportedModified(context, uri)
            val errors = mutableListOf<String>()
            var triedPath: String? = null
            directFd(context, uri)?.let { fd ->
                val path = fdPath(fd)
                if (isOnDevice(path)) {
                    // A real file on this device: open it in place, nothing to copy.
                    val size = waitUntilComplete(fd, expected, progress)
                    progress("Opening…")
                    tryOpen(context, fd, name, null, password, errors)?.let { return it }
                    if (expected != null && size < expected) throw IncompleteFileException(size, expected)
                    triedPath = path
                } else {
                    // Served live by another app (cloud apps like pCloud do this, fetching the bytes as they
                    // are asked for). Jumping around in such a file makes the app fetch over and over and
                    // can make it give up, so read it once, start to end, into a copy we keep.
                    runCatching { fd.close() }
                }
            }
            val local = keptCopy(context, uri, expected, modified, progress)
            val owned = local.file.path.startsWith(context.filesDir.path)
            try {
                if (local.file.canonicalPath != triedPath) {
                    progress("Opening…")
                    val fd = ParcelFileDescriptor.open(local.file, ParcelFileDescriptor.MODE_READ_ONLY)
                    tryOpen(context, fd, name, local.file.takeIf { local.temporary }, password, errors)?.let { return it }
                }
                // Neither engine could read it: let PDFBox rebuild a clean copy and try once more.
                progress(
                    if (local.file.length() > BIG_FILE) "Repairing a copy of this PDF — big files take a while…"
                    else "Repairing a copy of this PDF…",
                )
                val readable = try {
                    PdfRepair.readableCopy(context, local.file, password)
                } catch (e: PasswordProtectedException) {
                    throw e
                } catch (e: Throwable) {
                    errors += "PDFBox: ${e.javaClass.simpleName} ${e.message.orEmpty()}".trim()
                    if (owned) forgetCopy(context, uri) // don't keep a copy nothing can read
                    throw PdfOpenException(errors)
                }
                if (local.temporary) local.file.delete()
                progress("Opening…")
                val fd = ParcelFileDescriptor.open(readable, ParcelFileDescriptor.MODE_READ_ONLY)
                return tryOpen(context, fd, name, readable, null, errors) ?: run {
                    readable.delete()
                    throw PdfOpenException(errors)
                }
            } catch (e: Exception) {
                if (local.temporary) local.file.delete()
                throw e
            }
        }

        /** Where an open descriptor points ("/storage/...", "/mnt/appfuse/...", "pipe:[..]"), if we can tell. */
        private fun fdPath(fd: ParcelFileDescriptor): String? =
            runCatching { Os.readlink("/proc/self/fd/${fd.fd}") }.getOrNull()

        /** A file that really lives on this device (not a pipe, and not a file another app serves live). */
        private fun isOnDevice(path: String?): Boolean =
            path != null && path.startsWith("/") && !path.startsWith("/mnt/appfuse") && !path.startsWith("/proc/")

        /** When the sending app says the file was last changed (ms), if it says. */
        private fun reportedModified(context: Context, uri: Uri): Long? {
            if (uri.scheme == "file") return null
            return runCatching {
                context.contentResolver.query(uri, arrayOf(DocumentsContract.Document.COLUMN_LAST_MODIFIED), null, null, null)?.use { c ->
                    if (c.moveToFirst() && !c.isNull(0)) c.getLong(0) else null
                }
            }.getOrNull()?.takeIf { it > 0 }
        }

        private var pdfiumCore: io.legere.pdfiumandroid.PdfiumCore? = null

        @Synchronized
        private fun pdfium(context: Context): io.legere.pdfiumandroid.PdfiumCore? {
            pdfiumCore?.let { return it }
            return runCatching { io.legere.pdfiumandroid.PdfiumCore(context.applicationContext) }
                .getOrNull()?.also { pdfiumCore = it }
        }

        /**
         * Opens [fd] with the bundled PDFium first, then with Android's PdfRenderer. Returns null (and
         * notes why in [errors]) if neither can; throws [PasswordProtectedException] if a password is needed.
         * On failure the descriptor is closed, but [temp] is left for the caller.
         */
        private fun tryOpen(
            context: Context,
            fd: ParcelFileDescriptor,
            name: String,
            temp: File?,
            password: String?,
            errors: MutableList<String>,
        ): PdfDoc? {
            val core = pdfium(context)
            if (core == null) errors += "PDFium: couldn't load"
            if (core != null) {
                var engine: Engine? = null
                try {
                    engine = PdfiumEngine(core.newDocument(fd, password))
                    val doc = PdfDoc(engine, name, temp)
                    if (doc.pageCount > 0) return doc
                    errors += "PDFium: no pages"
                    runCatching { engine.close() }
                    return null // an empty document won't do better elsewhere; fd is closed with it
                } catch (e: io.legere.pdfiumandroid.PdfPasswordException) {
                    runCatching { fd.close() }
                    throw PasswordProtectedException(wrong = !password.isNullOrEmpty())
                } catch (e: Throwable) {
                    if (engine != null) {
                        runCatching { engine.close() }
                        errors += "PDFium: ${e.javaClass.simpleName} ${e.message.orEmpty()}".trim()
                        return null
                    }
                    errors += "PDFium: ${e.javaClass.simpleName} ${e.message.orEmpty()}".trim()
                }
            }
            if (password != null) {
                runCatching { fd.close() }
                return null
            }
            var renderer: PdfRenderer? = null
            return try {
                renderer = PdfRenderer(fd)
                val doc = PdfDoc(SystemEngine(fd, renderer), name, temp)
                if (doc.pageCount <= 0) error("no pages")
                doc
            } catch (e: Throwable) {
                errors += "Android: ${e.javaClass.simpleName} ${e.message.orEmpty()}".trim()
                runCatching { renderer?.close() }
                runCatching { fd.close() }
                null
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

        /** A seekable descriptor straight from the provider, or null if it can't give one. */
        private fun directFd(context: Context, uri: Uri): ParcelFileDescriptor? {
            val pfd = runCatching { context.contentResolver.openFileDescriptor(uri, "r") }.getOrNull() ?: return null
            val seekable = runCatching { Os.lseek(pfd.fileDescriptor, 0, OsConstants.SEEK_CUR) }.isSuccess
            if (seekable) return pfd
            runCatching { pfd.close() }
            return null
        }

        private class Local(val file: File, val temporary: Boolean)

        private fun copiesDir(context: Context) = File(context.filesDir, "copies")

        private fun copyDirFor(context: Context, uri: Uri): File {
            val hash = java.security.MessageDigest.getInstance("SHA-1").digest(uri.toString().toByteArray())
                .joinToString("") { "%02x".format(it) }.take(24)
            return File(copiesDir(context), hash)
        }

        /** Drops the kept copy of [uri] (after the file itself was changed, e.g. marks saved into it). */
        fun forgetCopy(context: Context, uri: Uri) {
            runCatching { copyDirFor(context, uri).deleteRecursively() }
        }

        /**
         * A real file we can hand to the engines. Plain files are used as they are. Anything else is read
         * once, start to end, into a copy that is KEPT (like other PDF apps do), so opening the same file
         * again is instant and doesn't make a cloud app send it again. The copy is reused while the
         * sending app reports the same size and date for the file.
         *
         * If the sending app stops part-way (an error such as ECANCELED, or the data just ends short of
         * the reported size), the read is retried a few times before giving up.
         */
        private fun keptCopy(context: Context, uri: Uri, expected: Long?, modified: Long?, progress: (String) -> Unit): Local {
            if (uri.scheme == "file") {
                val f = File(uri.path ?: "")
                if (f.canRead()) return Local(f, temporary = false)
            }
            File(context.cacheDir, "open").deleteRecursively() // copies from older versions of the app
            val dir = copyDirFor(context, uri).apply { mkdirs() }
            val tag = "${expected ?: "x"}-${modified ?: "x"}"
            val copy = File(dir, "$tag.pdf")
            val canReuse = expected != null || modified != null
            if (canReuse && copy.length() > 0 && (expected == null || copy.length() == expected)) {
                copy.setLastModified(System.currentTimeMillis())
                return Local(copy, temporary = false)
            }
            // Anything else in this file's folder is an older version of it.
            dir.listFiles()?.forEach { it.delete() }
            val part = File(dir, "$tag.part")
            var failures = 0
            var growthWaits = 0
            var previous = -1L
            while (true) {
                try {
                    readAll(context, uri, part, expected, progress)
                } catch (e: Exception) {
                    part.delete()
                    if (e is FileNotFoundException || e is SecurityException || ++failures >= 4) throw e
                    progress("The app sending this file stopped part-way. Trying again ($failures of 3)…")
                    Thread.sleep(2_000L * failures)
                    continue
                }
                val got = part.length()
                if (got == 0L && expected == null) {
                    part.delete()
                    throw FileNotFoundException("Empty file")
                }
                if (expected == null || got >= expected) {
                    if (!part.renameTo(copy)) {
                        part.copyTo(copy, overwrite = true)
                        part.delete()
                    }
                    pruneCopies(context, keep = dir)
                    return Local(copy, temporary = !canReuse)
                }
                // Short read: the sender may still be fetching or writing it. Retry while it keeps growing.
                part.delete()
                if (got <= previous || ++growthWaits > 40) throw IncompleteFileException(got, expected)
                previous = got
                progress(waitingText(got, expected))
                Thread.sleep(3_000)
            }
        }

        private fun readAll(context: Context, uri: Uri, dest: File, expected: Long?, progress: (String) -> Unit) {
            val input = context.contentResolver.openInputStream(uri) ?: throw FileNotFoundException(uri.toString())
            input.use { inp ->
                FileOutputStream(dest).use { out ->
                    val buf = ByteArray(256 * 1024)
                    var done = 0L
                    var lastReport = -1L
                    while (true) {
                        val n = inp.read(buf)
                        if (n < 0) break
                        out.write(buf, 0, n)
                        done += n
                        if (lastReport < 0 || done - lastReport > 2L * 1024 * 1024) {
                            lastReport = done
                            progress(
                                if (expected != null) "Getting the file from the app that has it… ${mb(done)} of ${mb(expected)}"
                                else "Getting the file from the app that has it… ${mb(done)}",
                            )
                        }
                    }
                }
            }
        }

        /** Keeps the kept copies under ~2 GB and 60 files, dropping the ones opened longest ago. */
        private fun pruneCopies(context: Context, keep: File) {
            val dirs = copiesDir(context).listFiles()?.filter { it.isDirectory && it != keep } ?: return
            var total = keep.walk().filter { it.isFile }.sumOf { it.length() }
            var count = 1
            dirs.sortedByDescending { d -> d.listFiles()?.maxOfOrNull { it.lastModified() } ?: 0L }.forEach { d ->
                val size = d.walk().filter { it.isFile }.sumOf { it.length() }
                if (total + size > 2L * 1024 * 1024 * 1024 || count >= 60) {
                    d.deleteRecursively()
                } else {
                    total += size
                    count++
                }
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
