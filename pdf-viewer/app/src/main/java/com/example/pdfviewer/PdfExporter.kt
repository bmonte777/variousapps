package com.example.pdfviewer

import android.content.Context
import android.net.Uri
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.cos.COSName
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.PDPageContentStream
import com.tom_roush.pdfbox.pdmodel.graphics.state.PDExtendedGraphicsState
import java.io.File
import java.io.FileOutputStream

/**
 * Draws the marks into the PDF pages as real vector paths (sharp at any zoom, visible in every PDF app).
 * The original page content is left untouched; the ink is appended on top of it.
 */
object PdfExporter {

    /** Reads [source], adds [marks] and writes the finished PDF to [out]. Runs on a background thread. */
    fun export(context: Context, source: Uri, marks: Map<Int, List<InkStroke>>, out: File, password: String? = null) {
        PDFBoxResourceLoader.init(context.applicationContext)
        val input = File(context.cacheDir, "export-source.pdf")
        try {
            context.contentResolver.openInputStream(source)!!.use { src ->
                FileOutputStream(input).use { src.copyTo(it) }
            }
            PdfRepair.load(input, password).use { doc ->
                PdfRepair.prepareEncryptionForSave(doc, password)
                for ((index, strokes) in marks) {
                    if (strokes.isEmpty() || index !in 0 until doc.numberOfPages) continue
                    drawOnPage(doc, index, strokes)
                }
                out.delete()
                doc.save(out)
            }
        } finally {
            input.delete()
        }
    }

    private fun drawOnPage(doc: PDDocument, index: Int, strokes: List<InkStroke>) {
        val page = doc.getPage(index)
        val box = page.cropBox
        val rotation = ((page.rotation % 360) + 360) % 360
        val boxW = box.width
        val boxH = box.height
        // What the reader showed: the crop box, turned by the page's rotation.
        val shownWidth = if (rotation == 90 || rotation == 270) boxH else boxW

        /** Normalised point on the shown page (origin top-left) → PDF user space (origin bottom-left). */
        fun map(u: Float, v: Float): Pair<Float, Float> = when (rotation) {
            90 -> box.lowerLeftX + v * boxW to box.lowerLeftY + u * boxH
            180 -> box.lowerLeftX + (1 - u) * boxW to box.lowerLeftY + v * boxH
            270 -> box.lowerLeftX + (1 - v) * boxW to box.lowerLeftY + (1 - u) * boxH
            else -> box.lowerLeftX + u * boxW to box.lowerLeftY + (1 - v) * boxH
        }

        // APPEND + resetContext wraps the existing content in q/Q, so our coordinates are clean.
        PDPageContentStream(doc, page, PDPageContentStream.AppendMode.APPEND, true, true).use { cs ->
            cs.setLineCapStyle(1)  // round
            cs.setLineJoinStyle(1) // round
            for (s in strokes) {
                cs.saveGraphicsState()
                if (s.highlighter) {
                    val gs = PDExtendedGraphicsState()
                    gs.strokingAlphaConstant = HIGHLIGHTER_ALPHA
                    gs.nonStrokingAlphaConstant = HIGHLIGHTER_ALPHA
                    gs.cosObject.setItem(COSName.getPDFName("BM"), COSName.getPDFName("Multiply"))
                    cs.setGraphicsStateParameters(gs)
                }
                val r = ((s.color shr 16) and 0xFF) / 255f
                val g = ((s.color shr 8) and 0xFF) / 255f
                val b = (s.color and 0xFF) / 255f
                cs.setStrokingColor(r, g, b)
                cs.setLineWidth((s.width * shownWidth).coerceAtLeast(0.2f))

                val n = s.pointCount
                val p = s.points
                val (x0, y0) = map(p[0], p[1])
                cs.moveTo(x0, y0)
                if (n == 1) {
                    // A dot: a tiny segment with round caps.
                    cs.lineTo(x0 + 0.05f, y0)
                } else if (n == 2) {
                    val (x1, y1) = map(p[2], p[3])
                    cs.lineTo(x1, y1)
                } else {
                    // Same smoothing as on screen: quadratic curves between midpoints (as cubic Béziers).
                    var cx = x0
                    var cy = y0
                    for (i in 1 until n - 1) {
                        val (qx, qy) = map(p[2 * i], p[2 * i + 1])
                        val (nx, ny) = map(p[2 * i + 2], p[2 * i + 3])
                        val mx = (qx + nx) / 2f
                        val my = (qy + ny) / 2f
                        cs.curveTo(
                            cx + 2f / 3f * (qx - cx), cy + 2f / 3f * (qy - cy),
                            mx + 2f / 3f * (qx - mx), my + 2f / 3f * (qy - my),
                            mx, my,
                        )
                        cx = mx
                        cy = my
                    }
                    val (lx, ly) = map(p[2 * n - 2], p[2 * n - 1])
                    cs.lineTo(lx, ly)
                }
                cs.stroke()
                cs.restoreGraphicsState()
            }
        }
    }

    /** Can we change this file in place? (Opens it for writing without truncating it.) */
    fun canWrite(context: Context, uri: Uri): Boolean = runCatching {
        context.contentResolver.openFileDescriptor(uri, "rw")?.close() != null
    }.getOrDefault(false)

    /** Replaces the contents of [uri] with [file]. */
    fun writeTo(context: Context, file: File, uri: Uri) {
        val resolver = context.contentResolver
        val stream = listOf("wt", "rwt", "w").firstNotNullOfOrNull { mode ->
            runCatching { resolver.openOutputStream(uri, mode) }.getOrNull()
        } ?: error("Can't write to this file")
        stream.use { out -> file.inputStream().use { it.copyTo(out) } }
    }
}
