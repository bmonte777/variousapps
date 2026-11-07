package com.example.pdfviewer

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.PointerType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import kotlin.math.hypot

const val HIGHLIGHTER_ALPHA = 0.4f

/**
 * What the pages need to show and edit marks.
 * [annotating] = pen mode is on. [onStylus] is called the first time a stylus touches a page.
 */
class Ink(
    val notes: AnnotationStore,
    val pen: PenSettings,
    val annotating: Boolean,
    val onStylus: () -> Unit,
) {
    /** One finger draws (no stylus-only): page swipes/scrolls then need two fingers. */
    val fingerDraws: Boolean get() = annotating && !pen.stylusOnly
}

/** Transparent layer over a page: draws its marks and, in pen mode, turns touches into ink. */
@OptIn(ExperimentalComposeUiApi::class)
@Composable
fun InkLayer(ink: Ink, page: Int, modifier: Modifier = Modifier) {
    val notes = ink.notes
    val pen = ink.pen
    val live = remember { LiveStroke() }
    var eraserAt by remember { mutableStateOf<Offset?>(null) }
    val onStylus by rememberUpdatedState(ink.onStylus)

    val input = if (!ink.annotating) Modifier else Modifier.pointerInput(notes, page) {
        awaitEachGesture {
            val down = awaitFirstDown(requireUnconsumed = false)
            val isPen = down.type == PointerType.Stylus || down.type == PointerType.Eraser
            if (isPen && !pen.stylusSeen) onStylus()
            // Fingers only navigate in stylus-only mode; leave the touch for scrolling/zooming.
            if (pen.stylusOnly && !isPen) return@awaitEachGesture
            if (down.isConsumed) return@awaitEachGesture
            val w = size.width.toFloat()
            val h = size.height.toFloat()
            if (w <= 0f || h <= 0f) return@awaitEachGesture

            // The eraser end of a stylus always erases.
            val tool = if (down.type == PointerType.Eraser) Tool.ERASER else pen.tool
            down.consume()

            val erased = mutableListOf<InkStroke>()
            val eraserRadius = pen.eraserSize / REFERENCE_PAGE_PT * w
            fun eraseAt(p: Offset) {
                eraserAt = p
                for (s in notes.strokes(page)) {
                    if (s.hits(p, eraserRadius, w, h)) {
                        notes.eraseLive(page, s)
                        erased += s
                    }
                }
            }

            if (tool == Tool.ERASER) {
                eraseAt(down.position)
            } else {
                live.start(
                    x = down.position.x / w, y = down.position.y / h,
                    color = pen.currentColor,
                    width = pen.sizeFor(tool) / REFERENCE_PAGE_PT,
                    highlighter = tool == Tool.HIGHLIGHTER,
                )
            }

            var cancelled = false
            while (true) {
                val event = awaitPointerEvent()
                // A second finger means pinch / two-finger pan: drop this stroke and let the page move.
                if (!isPen && event.changes.count { it.pressed } > 1) {
                    cancelled = true
                    break
                }
                val change = event.changes.firstOrNull { it.id == down.id } ?: break
                if (!change.pressed) {
                    change.consume()
                    break
                }
                change.historical.forEach { hist ->
                    if (tool == Tool.ERASER) eraseAt(hist.position) else live.add(hist.position.x / w, hist.position.y / h, w)
                }
                if (tool == Tool.ERASER) eraseAt(change.position) else live.add(change.position.x / w, change.position.y / h, w)
                change.consume()
            }

            if (tool == Tool.ERASER) {
                eraserAt = null
                notes.recordErased(mapOf(page to erased.toList()))
            } else {
                val stroke = live.finish()
                if (!cancelled && stroke != null) notes.add(page, stroke)
            }
        }
    }

    Canvas(modifier.clipToBounds().then(input)) {
        for (s in notes.strokes(page)) drawInk(s)
        live.draw(this)
        eraserAt?.let { c ->
            val r = pen.eraserSize / REFERENCE_PAGE_PT * size.width
            drawCircle(Color(0x22000000), r, c)
            drawCircle(Color(0xAA5F6368), r, c, style = Stroke(1.5.dp.toPx()))
        }
    }
}

/** The stroke being drawn right now. Reading [points] in draw makes the canvas redraw as it grows. */
private class LiveStroke {
    val points = mutableStateListOf<Float>()
    private var color = 0
    private var width = 0f
    private var highlighter = false

    fun start(x: Float, y: Float, color: Int, width: Float, highlighter: Boolean) {
        points.clear()
        this.color = color
        this.width = width
        this.highlighter = highlighter
        points.add(x)
        points.add(y)
    }

    /** Adds a point unless it is less than ~a pixel from the last one. */
    fun add(x: Float, y: Float, pageWidth: Float) {
        val n = points.size
        if (n >= 2 && hypot((x - points[n - 2]) * pageWidth, (y - points[n - 1]) * pageWidth) < 0.8f) return
        points.add(x)
        points.add(y)
    }

    fun finish(): InkStroke? {
        if (points.isEmpty()) return null
        val s = InkStroke(color, width, highlighter, points.toFloatArray())
        points.clear()
        return s
    }

    fun draw(scope: DrawScope) {
        if (points.size < 2) return
        val pts = points.toFloatArray()
        scope.drawInkPoints(pts, color, width, highlighter, null)
    }
}

private fun DrawScope.drawInk(s: InkStroke) {
    val path = if (s.path != null && s.pathW == size.width && s.pathH == size.height) {
        s.path
    } else if (s.pointCount > 1) {
        inkPath(s.points, size).also { s.path = it; s.pathW = size.width; s.pathH = size.height }
    } else null
    drawInkPoints(s.points, s.color, s.width, s.highlighter, path)
}

private fun DrawScope.drawInkPoints(pts: FloatArray, argb: Int, widthFrac: Float, highlighter: Boolean, cached: Path?) {
    val color = if (highlighter) Color(argb).copy(alpha = HIGHLIGHTER_ALPHA) else Color(argb)
    val blend = if (highlighter) BlendMode.Multiply else BlendMode.SrcOver
    val strokePx = (widthFrac * size.width).coerceAtLeast(0.75f)
    if (pts.size < 4) {
        drawCircle(color, strokePx / 2f, Offset(pts[0] * size.width, pts[1] * size.height), blendMode = blend)
        return
    }
    drawPath(
        path = cached ?: inkPath(pts, size),
        color = color,
        style = Stroke(width = strokePx, cap = StrokeCap.Round, join = StrokeJoin.Round),
        blendMode = blend,
    )
}

/** Smooth path through the points: quadratic curves between midpoints. */
private fun inkPath(pts: FloatArray, size: Size): Path {
    val w = size.width
    val h = size.height
    val n = pts.size / 2
    val path = Path()
    path.moveTo(pts[0] * w, pts[1] * h)
    if (n == 2) {
        path.lineTo(pts[2] * w, pts[3] * h)
        return path
    }
    for (i in 1 until n - 1) {
        val x = pts[2 * i] * w
        val y = pts[2 * i + 1] * h
        val mx = (x + pts[2 * i + 2] * w) / 2f
        val my = (y + pts[2 * i + 3] * h) / 2f
        path.quadraticBezierTo(x, y, mx, my)
    }
    path.lineTo(pts[2 * n - 2] * w, pts[2 * n - 1] * h)
    return path
}

/** Does an eraser circle at [p] (pixels, radius [r]) touch this stroke on a page drawn [w]×[h]? */
private fun InkStroke.hits(p: Offset, r: Float, w: Float, h: Float): Boolean {
    val reach = r + width * w / 2f
    val n = pointCount
    if (n == 1) return hypot(points[0] * w - p.x, points[1] * h - p.y) <= reach
    for (i in 0 until n - 1) {
        val ax = points[2 * i] * w
        val ay = points[2 * i + 1] * h
        val bx = points[2 * i + 2] * w
        val by = points[2 * i + 3] * h
        if (distToSegment(p.x, p.y, ax, ay, bx, by) <= reach) return true
    }
    return false
}

private fun distToSegment(px: Float, py: Float, ax: Float, ay: Float, bx: Float, by: Float): Float {
    val dx = bx - ax
    val dy = by - ay
    val len2 = dx * dx + dy * dy
    val t = if (len2 == 0f) 0f else (((px - ax) * dx + (py - ay) * dy) / len2).coerceIn(0f, 1f)
    return hypot(px - (ax + t * dx), py - (ay + t * dy))
}
