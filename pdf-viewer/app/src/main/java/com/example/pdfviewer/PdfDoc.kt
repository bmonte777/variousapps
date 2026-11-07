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
import java.io.FileOutputStream
import kotlin.math.roundToInt

class PasswordProtectedException : Exception()

/** An open PDF: renders pages to bitmaps (cached) with Android's built-in PdfRenderer. */
class PdfDoc private constructor(
    private val fd: ParcelFileDescriptor,
    private val renderer: PdfRenderer,
    val name: String,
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
            renderer.close()
            fd.close()
            cache.evictAll()
        }
    }

    companion object {
        private const val MAX_RENDER_WIDTH = 2048

        fun open(context: Context, uri: Uri): PdfDoc {
            val fd = openSeekable(context, uri)
            val renderer = try {
                PdfRenderer(fd)
            } catch (e: SecurityException) {
                fd.close()
                throw PasswordProtectedException()
            } catch (e: Exception) {
                fd.close()
                throw e
            }
            val doc = try {
                PdfDoc(fd, renderer, displayName(context, uri))
            } catch (e: Exception) {
                renderer.close()
                fd.close()
                throw e
            }
            check(doc.pageCount > 0) { doc.close(); "PDF has no pages" }
            return doc
        }

        /** PdfRenderer needs a seekable file; some providers hand out pipes, so copy those to cache. */
        private fun openSeekable(context: Context, uri: Uri): ParcelFileDescriptor {
            context.contentResolver.openFileDescriptor(uri, "r")?.let { pfd ->
                val seekable = runCatching { Os.lseek(pfd.fileDescriptor, 0, OsConstants.SEEK_CUR) }.isSuccess
                if (seekable) return pfd
                pfd.close()
            }
            val copy = File(context.cacheDir, "opened.pdf")
            copy.delete()
            context.contentResolver.openInputStream(uri)!!.use { input ->
                FileOutputStream(copy).use { input.copyTo(it) }
            }
            return ParcelFileDescriptor.open(copy, ParcelFileDescriptor.MODE_READ_ONLY)
        }

        fun displayName(context: Context, uri: Uri): String {
            val name = runCatching {
                context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                    ?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
            }.getOrNull()
            return name ?: uri.lastPathSegment ?: "Document"
        }
    }
}

enum class ReadingMode(val label: String, val shortLabel: String) {
    BOOK_LTR("Book: left to right", "Left → Right"),
    BOOK_RTL("Book: right to left", "Right → Left"),
    VERTICAL("Scroll: up and down", "Scroll ↕"),
}

/** The document being shown. [remember] = reopen it on next launch (it came from our own picker). */
data class Source(val uri: Uri, val remember: Boolean)

sealed interface DocState {
    data object Empty : DocState
    data object Loading : DocState
    data class Failed(val message: String) : DocState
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
