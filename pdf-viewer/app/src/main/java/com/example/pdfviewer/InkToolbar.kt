package com.example.pdfviewer

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.drag
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import java.util.Locale
import kotlin.math.abs
import kotlin.math.sin

/** Floating pen toolbar: tools, colour and thickness, undo/redo and more. */
@Composable
fun InkToolbar(pen: PenSettings, notes: AnnotationStore, page: Int, modifier: Modifier = Modifier) {
    var styleOpen by remember { mutableStateOf(false) }
    var menuOpen by remember { mutableStateOf(false) }
    var confirmClearAll by remember { mutableStateOf(false) }

    fun pick(t: Tool) {
        // Tapping the tool that's already selected opens its colour / thickness panel.
        if (pen.tool == t) styleOpen = !styleOpen else pen.chooseTool(t)
    }

    Column(
        modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        AnimatedVisibility(
            visible = styleOpen,
            enter = fadeIn() + expandVertically(expandFrom = Alignment.Bottom),
            exit = fadeOut() + shrinkVertically(shrinkTowards = Alignment.Bottom),
        ) {
            StylePanel(pen, onClose = { styleOpen = false })
        }

        Surface(
            shape = RoundedCornerShape(28.dp),
            color = MaterialTheme.colorScheme.surfaceContainerHigh,
            tonalElevation = 3.dp,
            shadowElevation = 6.dp,
        ) {
            Row(
                Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 6.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                ToolButton(InkIcons.Pen, "Pen", pen.tool == Tool.PEN, Color(pen.penColor)) { pick(Tool.PEN) }
                ToolButton(InkIcons.Highlighter, "Highlighter", pen.tool == Tool.HIGHLIGHTER, Color(pen.highlighterColor)) {
                    pick(Tool.HIGHLIGHTER)
                }
                ToolButton(InkIcons.Eraser, "Eraser", pen.tool == Tool.ERASER, null) { pick(Tool.ERASER) }
                Separator()
                StyleSwatch(pen, open = styleOpen) { styleOpen = !styleOpen }
                Separator()
                IconButton(onClick = notes::undo, enabled = notes.canUndo) { Icon(InkIcons.Undo, "Undo") }
                IconButton(onClick = notes::redo, enabled = notes.canRedo) { Icon(InkIcons.Redo, "Redo") }
                Box {
                    IconButton(onClick = { menuOpen = true }) { Icon(Icons.Filled.MoreVert, "More pen options") }
                    DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                        DropdownMenuItem(
                            text = { Text("Draw with stylus only") },
                            trailingIcon = { Checkbox(checked = pen.stylusOnly, onCheckedChange = null) },
                            onClick = { pen.changeStylusOnly(!pen.stylusOnly) },
                        )
                        Text(
                            if (pen.stylusOnly) "Fingers scroll, swipe and zoom." else "One finger draws; two fingers move and zoom.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(horizontal = 12.dp).padding(bottom = 8.dp).widthIn(max = 240.dp),
                        )
                        HorizontalDivider()
                        DropdownMenuItem(
                            text = { Text("Clear this page") },
                            leadingIcon = { Icon(Icons.Filled.Delete, null) },
                            enabled = notes.pageHasMarks(page),
                            onClick = {
                                notes.clearPage(page)
                                menuOpen = false
                            },
                        )
                        DropdownMenuItem(
                            text = { Text("Clear all pages") },
                            leadingIcon = { Icon(Icons.Filled.Delete, null) },
                            enabled = !notes.isEmpty,
                            onClick = {
                                menuOpen = false
                                confirmClearAll = true
                            },
                        )
                    }
                }
            }
        }
    }

    if (confirmClearAll) {
        AlertDialog(
            onDismissRequest = { confirmClearAll = false },
            title = { Text("Clear all marks?") },
            text = { Text("This removes every mark in this document. You can still undo it.") },
            confirmButton = {
                TextButton(onClick = {
                    notes.clearAll()
                    confirmClearAll = false
                }) { Text("Clear") }
            },
            dismissButton = { TextButton(onClick = { confirmClearAll = false }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun ToolButton(icon: ImageVector, label: String, selected: Boolean, accent: Color?, onClick: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    Box(
        Modifier
            .size(48.dp)
            .clip(CircleShape)
            .background(if (selected) colors.secondaryContainer else Color.Transparent)
            .clickable(role = Role.RadioButton, onClick = onClick)
            .semantics {
                contentDescription = label
                this.selected = selected
            },
        contentAlignment = Alignment.Center,
    ) {
        Icon(
            icon, null,
            tint = if (selected) colors.onSecondaryContainer else colors.onSurfaceVariant,
            modifier = Modifier.size(22.dp),
        )
        if (accent != null) {
            Box(
                Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 6.dp)
                    .size(width = 16.dp, height = 3.dp)
                    .clip(RoundedCornerShape(2.dp))
                    .background(accent)
                    .border(0.5.dp, colors.outline.copy(alpha = 0.5f), RoundedCornerShape(2.dp)),
            )
        }
    }
}

@Composable
private fun Separator() {
    Box(
        Modifier
            .padding(horizontal = 4.dp)
            .size(width = 1.dp, height = 28.dp)
            .background(MaterialTheme.colorScheme.outlineVariant),
    )
}

/** Shows the current colour and thickness; opens the panel. */
@Composable
private fun StyleSwatch(pen: PenSettings, open: Boolean, onClick: () -> Unit) {
    val outline = MaterialTheme.colorScheme.outline
    val selectedBg = MaterialTheme.colorScheme.secondaryContainer
    Box(
        Modifier
            .size(48.dp)
            .clip(CircleShape)
            .background(if (open) selectedBg else Color.Transparent)
            .clickable(onClick = onClick)
            .semantics { contentDescription = "Colour and thickness" },
        contentAlignment = Alignment.Center,
    ) {
        Canvas(Modifier.size(30.dp)) {
            val t = pen.tool
            val range = PenSettings.SIZE_RANGE.getValue(t)
            val frac = ((pen.sizeFor(t) - range.start) / (range.endInclusive - range.start)).coerceIn(0f, 1f)
            val r = 3.dp.toPx() + frac * (size.minDimension / 2f - 4.dp.toPx())
            if (t == Tool.ERASER) {
                drawCircle(outline, r, style = Stroke(2.dp.toPx()))
            } else {
                val c = Color(pen.currentColor)
                drawCircle(if (t == Tool.HIGHLIGHTER) c.copy(alpha = 0.7f) else c, size.minDimension / 2f)
                drawCircle(outline.copy(alpha = 0.6f), size.minDimension / 2f, style = Stroke(1.dp.toPx()))
                // Thickness: a ring of the opposite brightness inside the colour.
                val ring = if (c.luminance() > 0.6f) Color.Black else Color.White
                drawCircle(ring.copy(alpha = 0.85f), r.coerceAtMost(size.minDimension / 2f - 3.dp.toPx()), style = Stroke(1.5.dp.toPx()))
            }
        }
    }
}

private fun Color.luminance(): Float = 0.2126f * red + 0.7152f * green + 0.0722f * blue

/** Colour palette, custom colour bars and thickness for the selected tool. */
@Composable
private fun StylePanel(pen: PenSettings, onClose: () -> Unit) {
    val tool = pen.tool
    val colors = MaterialTheme.colorScheme
    Surface(
        shape = RoundedCornerShape(24.dp),
        color = colors.surfaceContainerHigh,
        tonalElevation = 3.dp,
        shadowElevation = 6.dp,
        modifier = Modifier.widthIn(max = 440.dp).fillMaxWidth(),
    ) {
        Column(Modifier.padding(start = 16.dp, end = 8.dp, top = 4.dp, bottom = 12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    when (tool) {
                        Tool.PEN -> "Pen"
                        Tool.HIGHLIGHTER -> "Highlighter"
                        Tool.ERASER -> "Eraser — removes whole strokes"
                    },
                    style = MaterialTheme.typography.titleSmall,
                )
                Spacer(Modifier.weight(1f))
                Text(
                    String.format(Locale.US, "%.1f pt", pen.sizeFor(tool)),
                    style = MaterialTheme.typography.labelLarge,
                    color = colors.onSurfaceVariant,
                )
                IconButton(onClick = onClose) { Icon(Icons.Filled.Close, "Close") }
            }
            Column(Modifier.padding(end = 8.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                StrokePreview(pen)
                if (tool != Tool.ERASER) {
                    val palette = if (tool == Tool.HIGHLIGHTER) PenSettings.HIGHLIGHTER_COLORS else PenSettings.PEN_COLORS
                    palette.toList().chunked(7).forEach { row ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            row.forEach { c ->
                                ColorDot(c, selected = pen.currentColor == c) { pen.setColor(tool, c) }
                            }
                        }
                    }
                    CustomColorBars(pen, tool)
                }
                Text("Thickness", style = MaterialTheme.typography.labelMedium, color = colors.onSurfaceVariant)
                Slider(
                    value = pen.sizeFor(tool),
                    onValueChange = { pen.setSize(tool, it) },
                    valueRange = PenSettings.SIZE_RANGE.getValue(tool),
                )
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
                    val presets = PenSettings.SIZE_PRESETS.getValue(tool)
                    val maxPreset = presets.last()
                    presets.forEach { p ->
                        val chosen = abs(pen.sizeFor(tool) - p) < 0.05f
                        Box(
                            Modifier
                                .size(44.dp)
                                .clip(CircleShape)
                                .background(if (chosen) colors.secondaryContainer else Color.Transparent)
                                .clickable { pen.setSize(tool, p) }
                                .semantics { contentDescription = "${p} point" },
                            contentAlignment = Alignment.Center,
                        ) {
                            val dot = (4f + 22f * (p / maxPreset)).dp
                            Box(
                                Modifier
                                    .size(dot)
                                    .clip(CircleShape)
                                    .background(
                                        if (tool == Tool.ERASER) colors.onSurfaceVariant.copy(alpha = 0.35f)
                                        else Color(pen.currentColor).copy(alpha = if (tool == Tool.HIGHLIGHTER) 0.7f else 1f),
                                    )
                                    .border(0.5.dp, colors.outline.copy(alpha = 0.6f), CircleShape),
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ColorDot(argb: Int, selected: Boolean, onClick: () -> Unit) {
    val c = Color(argb)
    val ring = MaterialTheme.colorScheme.primary
    Box(
        Modifier
            .size(40.dp)
            .clip(CircleShape)
            .clickable(onClick = onClick)
            .semantics { contentDescription = "Colour"; this.selected = selected },
        contentAlignment = Alignment.Center,
    ) {
        Box(
            Modifier
                .size(if (selected) 26.dp else 30.dp)
                .clip(CircleShape)
                .background(c)
                .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.5f), CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            if (selected) {
                Icon(
                    Icons.Filled.Check, null,
                    tint = if (c.luminance() > 0.6f) Color.Black else Color.White,
                    modifier = Modifier.size(16.dp),
                )
            }
        }
        if (selected) Box(Modifier.size(38.dp).border(2.dp, ring, CircleShape))
    }
}

/** Any colour: drag along the rainbow for the hue, then along the second bar from dark to light. */
@Composable
private fun CustomColorBars(pen: PenSettings, tool: Tool) {
    var hue by remember { mutableFloatStateOf(210f) }
    var shade by remember { mutableFloatStateOf(0.5f) }
    val highlighter = tool == Tool.HIGHLIGHTER

    fun pure(h: Float) = Color(
        android.graphics.Color.HSVToColor(floatArrayOf(h, if (highlighter) 0.6f else 1f, 1f)),
    )
    fun shaded(h: Float, s: Float): Color {
        val p = pure(h)
        return if (s < 0.5f) lerp(Color.Black, p, 0.25f + 1.5f * s) else lerp(p, Color.White, (s - 0.5f) * 1.6f)
    }
    fun applyColor() = pen.setColor(tool, shaded(hue, shade).toArgb())

    Text("Custom colour", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    GradientBar(
        brush = Brush.horizontalGradient(List(7) { pure(it * 60f) }),
        position = hue / 360f,
        description = "Hue",
    ) { f ->
        hue = f * 360f
        applyColor()
    }
    GradientBar(
        brush = Brush.horizontalGradient(listOf(shaded(hue, 0f), pure(hue), shaded(hue, 1f))),
        position = shade,
        description = "Shade",
    ) { f ->
        shade = f
        applyColor()
    }
}

@Composable
private fun GradientBar(brush: Brush, position: Float, description: String, onPick: (Float) -> Unit) {
    val knob = MaterialTheme.colorScheme.onSurface
    val pick by rememberUpdatedState(onPick)
    Canvas(
        Modifier
            .fillMaxWidth()
            .height(28.dp)
            .semantics { contentDescription = description }
            .pointerInput(Unit) {
                awaitEachGesture {
                    val down = awaitFirstDown()
                    pick((down.position.x / size.width).coerceIn(0f, 1f))
                    down.consume()
                    drag(down.id) { change ->
                        pick((change.position.x / size.width).coerceIn(0f, 1f))
                        change.consume()
                    }
                }
            },
    ) {
        val r = size.height / 2f
        drawRoundRect(brush, cornerRadius = androidx.compose.ui.geometry.CornerRadius(r, r))
        val x = (position.coerceIn(0f, 1f) * (size.width - 2 * r)) + r
        drawCircle(Color.White, r - 2.dp.toPx(), Offset(x, r), style = Stroke(3.dp.toPx()))
        drawCircle(knob.copy(alpha = 0.5f), r - 0.5.dp.toPx(), Offset(x, r), style = Stroke(1.dp.toPx()))
    }
}

/** A sample squiggle in the chosen colour and thickness. */
@Composable
private fun StrokePreview(pen: PenSettings) {
    val tool = pen.tool
    val outline = MaterialTheme.colorScheme.onSurfaceVariant
    Box(
        Modifier
            .fillMaxWidth()
            .height(48.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(Color.White),
    ) {
        Canvas(Modifier.fillMaxWidth().height(48.dp)) {
            // Roughly how big the mark looks on a page that fills a phone screen.
            val px = (pen.sizeFor(tool) * size.width / REFERENCE_PAGE_PT * 1.6f).coerceAtLeast(1f)
            if (tool == Tool.ERASER) {
                drawCircle(outline.copy(alpha = 0.25f), px, center)
                drawCircle(outline, px, center, style = Stroke(1.5.dp.toPx()))
                return@Canvas
            }
            val path = Path()
            val left = 24.dp.toPx()
            val right = size.width - 24.dp.toPx()
            val mid = size.height / 2f
            val amp = size.height / 5f
            var x = left
            path.moveTo(x, mid)
            while (x <= right) {
                path.lineTo(x, mid + amp * sin((x - left) / (right - left) * 2f * Math.PI.toFloat()))
                x += 3f
            }
            val c = Color(pen.currentColor)
            drawPath(
                path,
                if (tool == Tool.HIGHLIGHTER) c.copy(alpha = HIGHLIGHTER_ALPHA) else c,
                style = Stroke(px, cap = StrokeCap.Round),
                blendMode = if (tool == Tool.HIGHLIGHTER) androidx.compose.ui.graphics.BlendMode.Multiply else androidx.compose.ui.graphics.BlendMode.SrcOver,
            )
        }
    }
}
