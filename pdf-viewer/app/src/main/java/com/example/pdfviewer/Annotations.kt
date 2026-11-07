package com.example.pdfviewer

import android.content.Context
import android.net.Uri
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Path
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.MessageDigest
import java.util.concurrent.Executors

enum class Tool { PEN, HIGHLIGHTER, ERASER }

/**
 * InkStroke sizes are chosen in points on a reference page this wide (US Letter / close to A4),
 * and stored as a fraction of the page width so they scale with zoom and export exactly.
 */
const val REFERENCE_PAGE_PT = 612f

/**
 * One ink stroke on one page.
 * [points] holds x,y pairs normalised to the displayed page (0..1, origin top-left).
 * [width] is a fraction of the displayed page width.
 */
class InkStroke(
    val color: Int,
    val width: Float,
    val highlighter: Boolean,
    val points: FloatArray,
) {
    val pointCount get() = points.size / 2

    // Cached screen path; rebuilt only when the page is drawn at a new size.
    internal var path: Path? = null
    internal var pathW = 0f
    internal var pathH = 0f

    fun toJson(): JSONObject = JSONObject()
        .put("c", color)
        .put("w", width.toDouble())
        .put("h", highlighter)
        .put("p", JSONArray().apply { points.forEach { put(Math.round(it * 100000.0) / 100000.0) } })

    companion object {
        fun fromJson(o: JSONObject): InkStroke {
            val p = o.getJSONArray("p")
            return InkStroke(
                color = o.getInt("c"),
                width = o.getDouble("w").toFloat(),
                highlighter = o.optBoolean("h"),
                points = FloatArray(p.length()) { p.getDouble(it).toFloat() },
            )
        }
    }
}

/** A reversible edit: strokes added and/or removed, per page. */
private class Change(val added: Map<Int, List<InkStroke>>, val removed: Map<Int, List<InkStroke>>) {
    fun inverse() = Change(removed, added)
}

/**
 * All marks for one document, kept in the app (auto-saved after every change) until they are
 * written into the PDF file itself.
 */
@Stable
class AnnotationStore private constructor(private val file: File) {

    private val pages = mutableStateMapOf<Int, List<InkStroke>>()
    private val undoStack = ArrayDeque<Change>()
    private val redoStack = ArrayDeque<Change>()

    var canUndo by mutableStateOf(false)
        private set
    var canRedo by mutableStateOf(false)
        private set

    /** Total number of strokes in the document; drives "Save" and the unsaved hint. */
    var strokeCount by mutableIntStateOf(0)
        private set
    val isEmpty get() = strokeCount == 0

    fun strokes(page: Int): List<InkStroke> = pages[page].orEmpty()

    fun pageHasMarks(page: Int) = strokes(page).isNotEmpty()

    fun snapshot(): Map<Int, List<InkStroke>> = pages.filterValues { it.isNotEmpty() }.toMap()

    fun add(page: Int, stroke: InkStroke) = commit(Change(mapOf(page to listOf(stroke)), emptyMap()))

    /** Eraser: strokes disappear immediately while dragging, then [recordErased] makes it one undo step. */
    fun eraseLive(page: Int, stroke: InkStroke) {
        pages[page] = strokes(page) - stroke
        refresh()
    }

    fun recordErased(removed: Map<Int, List<InkStroke>>) {
        if (removed.values.all { it.isEmpty() }) return
        undoStack.addLast(Change(emptyMap(), removed))
        redoStack.clear()
        refresh()
        persist()
    }

    fun clearPage(page: Int) {
        val s = strokes(page)
        if (s.isNotEmpty()) commit(Change(emptyMap(), mapOf(page to s)))
    }

    fun clearAll() {
        val all = snapshot()
        if (all.isNotEmpty()) commit(Change(emptyMap(), all))
    }

    fun undo() {
        val c = undoStack.removeLastOrNull() ?: return
        apply(c.inverse())
        redoStack.addLast(c)
        refresh()
        persist()
    }

    fun redo() {
        val c = redoStack.removeLastOrNull() ?: return
        apply(c)
        undoStack.addLast(c)
        refresh()
        persist()
    }

    /** The marks are now inside the PDF file: forget the in-app copy. */
    fun discard() {
        pages.clear()
        undoStack.clear()
        redoStack.clear()
        refresh()
        io.execute { file.delete() }
    }

    private fun commit(c: Change) {
        apply(c)
        undoStack.addLast(c)
        if (undoStack.size > 500) undoStack.removeFirst()
        redoStack.clear()
        refresh()
        persist()
    }

    private fun apply(c: Change) {
        c.removed.forEach { (page, list) -> pages[page] = strokes(page) - list.toSet() }
        c.added.forEach { (page, list) -> pages[page] = strokes(page) + list }
    }

    private fun refresh() {
        canUndo = undoStack.isNotEmpty()
        canRedo = redoStack.isNotEmpty()
        strokeCount = pages.values.sumOf { it.size }
    }

    private fun persist() {
        val data = snapshot()
        io.execute {
            runCatching {
                if (data.isEmpty()) {
                    file.delete()
                } else {
                    val json = JSONObject().put("v", 1).put("pages", JSONObject().apply {
                        data.forEach { (page, list) -> put(page.toString(), JSONArray().apply { list.forEach { put(it.toJson()) } }) }
                    })
                    file.parentFile?.mkdirs()
                    val tmp = File(file.path + ".tmp")
                    tmp.writeText(json.toString())
                    tmp.renameTo(file)
                }
            }
        }
    }

    companion object {
        /** One background thread so saves never overlap or arrive out of order. */
        private val io = Executors.newSingleThreadExecutor()

        /** Loads (on the calling thread — call from IO) the marks saved for this document, if any. */
        fun load(context: Context, uri: Uri): AnnotationStore {
            // Let any pending save or delete finish first, so a reload never sees stale marks.
            runCatching { io.submit(Runnable {}).get() }
            val store = AnnotationStore(fileFor(context, uri))
            runCatching {
                if (store.file.exists()) {
                    val pages = JSONObject(store.file.readText()).getJSONObject("pages")
                    pages.keys().forEach { key ->
                        val arr = pages.getJSONArray(key)
                        store.pages[key.toInt()] = List(arr.length()) { InkStroke.fromJson(arr.getJSONObject(it)) }
                    }
                }
            }
            store.refresh()
            return store
        }

        private fun fileFor(context: Context, uri: Uri): File {
            val hash = MessageDigest.getInstance("SHA-1").digest(uri.toString().toByteArray())
                .joinToString("") { "%02x".format(it) }
            return File(File(context.filesDir, "annotations"), "$hash.json")
        }
    }
}

/** Pen / highlighter / eraser choices. Remembered between sessions. */
@Stable
class PenSettings(context: Context) {
    private val sp = context.getSharedPreferences("pen", Context.MODE_PRIVATE)

    var tool by mutableStateOf(Tool.entries.firstOrNull { it.name == sp.getString("tool", null) } ?: Tool.PEN)
        private set
    var penColor by mutableIntStateOf(sp.getInt("penColor", PEN_COLORS[9]))
        private set
    var penSize by mutableFloatStateOf(sp.getFloat("penSize", 2.5f))
        private set
    var highlighterColor by mutableIntStateOf(sp.getInt("hlColor", HIGHLIGHTER_COLORS[0]))
        private set
    var highlighterSize by mutableFloatStateOf(sp.getFloat("hlSize", 14f))
        private set
    var eraserSize by mutableFloatStateOf(sp.getFloat("eraserSize", 16f))
        private set

    /** Draw only with a stylus; fingers keep scrolling, swiping and zooming. */
    var stylusOnly by mutableStateOf(sp.getBoolean("stylusOnly", false))
        private set

    /** True once a stylus has been seen, so the automatic switch to stylus-only happens once. */
    var stylusSeen by mutableStateOf(sp.getBoolean("stylusSeen", false))
        private set

    /** The "one finger draws, two fingers move" tip is shown the first time only. */
    var hintShown by mutableStateOf(sp.getBoolean("hintShown", false))
        private set

    fun markHintShown() { hintShown = true; sp.edit().putBoolean("hintShown", true).apply() }

    fun chooseTool(t: Tool) { tool = t; sp.edit().putString("tool", t.name).apply() }

    val currentColor: Int get() = if (tool == Tool.HIGHLIGHTER) highlighterColor else penColor

    fun sizeFor(t: Tool) = when (t) {
        Tool.PEN -> penSize
        Tool.HIGHLIGHTER -> highlighterSize
        Tool.ERASER -> eraserSize
    }

    fun setColor(t: Tool, color: Int) {
        when (t) {
            Tool.PEN -> { penColor = color; sp.edit().putInt("penColor", color).apply() }
            Tool.HIGHLIGHTER -> { highlighterColor = color; sp.edit().putInt("hlColor", color).apply() }
            Tool.ERASER -> Unit
        }
    }

    fun setSize(t: Tool, size: Float) {
        when (t) {
            Tool.PEN -> { penSize = size; sp.edit().putFloat("penSize", size).apply() }
            Tool.HIGHLIGHTER -> { highlighterSize = size; sp.edit().putFloat("hlSize", size).apply() }
            Tool.ERASER -> { eraserSize = size; sp.edit().putFloat("eraserSize", size).apply() }
        }
    }

    fun changeStylusOnly(on: Boolean) { stylusOnly = on; sp.edit().putBoolean("stylusOnly", on).apply() }

    fun markStylusSeen() { stylusSeen = true; sp.edit().putBoolean("stylusSeen", true).apply() }

    companion object {
        val PEN_COLORS = intArrayOf(
            0xFF000000.toInt(), 0xFF5F6368.toInt(), 0xFFFFFFFF.toInt(), 0xFFD93025.toInt(),
            0xFFF57C00.toInt(), 0xFFF9AB00.toInt(), 0xFF188038.toInt(), 0xFF00897B.toInt(),
            0xFF039BE5.toInt(), 0xFF1A73E8.toInt(), 0xFF3949AB.toInt(), 0xFF8E24AA.toInt(),
            0xFFD81B60.toInt(), 0xFF6D4C41.toInt(),
        )
        val HIGHLIGHTER_COLORS = intArrayOf(
            0xFFFFEB3B.toInt(), 0xFFC6FF00.toInt(), 0xFF69F0AE.toInt(), 0xFF18FFFF.toInt(),
            0xFF82B1FF.toInt(), 0xFFEA80FC.toInt(), 0xFFFF80AB.toInt(),
        )
        val SIZE_RANGE = mapOf(
            Tool.PEN to 0.5f..20f,
            Tool.HIGHLIGHTER to 4f..40f,
            Tool.ERASER to 4f..60f,
        )
        val SIZE_PRESETS = mapOf(
            Tool.PEN to listOf(1f, 2.5f, 5f, 10f),
            Tool.HIGHLIGHTER to listOf(8f, 14f, 22f, 32f),
            Tool.ERASER to listOf(8f, 16f, 30f, 50f),
        )
    }
}
