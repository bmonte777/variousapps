package com.example.pdfviewer

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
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
            cache.get(k) ?: run {
                val h = (w / aspectRatios[index]).roundToInt().coerceIn(1, 4096)
                val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                bitmap.eraseColor(Color.WHITE)
                renderer.openPage(index).use {
                    it.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                }
                cache.put(k, bitmap)
                bitmap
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
         * Opens [uri] for reading.
         *
         * Android's PdfRenderer is much stricter than desktop readers: it refuses every encrypted PDF
         * (even ones that only carry "no printing / no copying" restrictions and open without a
         * password everywhere else) and many slightly malformed files. When it says no, the file is
         * passed through PDFBox, which decrypts or repairs it into a clean copy that PdfRenderer accepts.
         */
        fun open(context: Context, uri: Uri, password: String? = null): PdfDoc {
            val name = displayName(context, uri)
            if (password == null) {
                // Fast path: the provider gives a seekable file descriptor and PdfRenderer likes the file.
                directFd(context, uri)?.let { fd -> tryOpen(fd, name, null).getOrNull()?.let { return it } }
            }
            val local = localCopy(context, uri)
            try {
                if (password == null && local.temporary) {
                    // The provider only streams (cloud apps, mail, "Share"): try our own copy.
                    val fd = ParcelFileDescriptor.open(local.file, ParcelFileDescriptor.MODE_READ_ONLY)
                    tryOpen(fd, name, local.file).getOrNull()?.let { return it }
                }
                // PdfRenderer refused the file itself: decrypt / repair it with PDFBox and try again.
                val readable = PdfRepair.readableCopy(context, local.file, password)
                if (local.temporary) local.file.delete()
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
         * A real file we can hand to PdfRenderer and PDFBox. Files of our own (pCloud downloads) are
         * used as they are; everything else is copied into the cache, because many providers (cloud
         * apps, mail, messengers, "Share") hand out pipes or refuse file descriptors altogether.
         */
        private fun localCopy(context: Context, uri: Uri): Local {
            if (uri.scheme == "file") {
                val f = File(uri.path ?: "")
                if (f.canRead()) return Local(f, temporary = false)
            }
            val dir = File(context.cacheDir, "open").apply { mkdirs() }
            // Leftovers from a crash; never the files of documents still open (those are < 1 day old).
            dir.listFiles()?.filter { System.currentTimeMillis() - it.lastModified() > 86_400_000L }?.forEach { it.delete() }
            val copy = File(dir, "doc-${System.nanoTime()}.pdf")
            try {
                val input = context.contentResolver.openInputStream(uri) ?: throw FileNotFoundException(uri.toString())
                input.use { FileOutputStream(copy).use { out -> it.copyTo(out, 256 * 1024) } }
            } catch (e: Exception) {
                copy.delete()
                throw e
            }
            if (copy.length() == 0L) {
                copy.delete()
                throw FileNotFoundException("Empty file")
            }
            return Local(copy, temporary = true)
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
 * The document being shown. [remember] = reopen it on next launch (it came from our own picker or pCloud).
 * [password] = typed in this session for a password-protected PDF (never stored).
 */
data class Source(val uri: Uri, val remember: Boolean, val password: String? = null)

sealed interface DocState {
    data object Empty : DocState
    data object Loading : DocState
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
