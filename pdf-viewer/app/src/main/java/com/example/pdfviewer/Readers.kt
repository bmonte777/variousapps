package com.example.pdfviewer

import android.graphics.Bitmap
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.PointerType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.flow.distinctUntilChanged

private const val MAX_ZOOM = 5f
private const val DOUBLE_TAP_ZOOM = 2.5f

/** Render pages sharper once zoomed in. */
private fun qualityFor(zoom: Float) = if (zoom > 1.4f) 2 else 1

/** Book mode: one page at a time, swipe sideways (or reversed for right-to-left). */
@Composable
fun BookReader(
    doc: PdfDoc,
    rtl: Boolean,
    initialPage: Int,
    jumpTarget: Int?,
    onJumpHandled: () -> Unit,
    onPageChange: (Int) -> Unit,
    onTap: () -> Unit,
    ink: Ink,
) {
    val pagerState = rememberPagerState(initialPage = initialPage) { doc.pageCount }
    val pageChanged by rememberUpdatedState(onPageChange)
    LaunchedEffect(pagerState) {
        snapshotFlow { pagerState.currentPage }.distinctUntilChanged().collect { pageChanged(it) }
    }
    LaunchedEffect(jumpTarget) {
        if (jumpTarget != null) {
            pagerState.scrollToPage(jumpTarget)
            onJumpHandled()
        }
    }
    HorizontalPager(
        state = pagerState,
        modifier = Modifier.fillMaxSize(),
        beyondViewportPageCount = 1,
        reverseLayout = rtl,
        // While one finger draws, swiping would fight the pen: change page with the slider or two fingers.
        userScrollEnabled = !ink.fingerDraws,
        key = { it },
    ) { index ->
        ZoomBox(onTap = onTap, ink = ink) { zoom ->
            BoxWithConstraints(
                Modifier.fillMaxSize().padding(8.dp),
                contentAlignment = Alignment.Center,
            ) {
                val boxW = maxWidth
                val boxH = maxHeight
                val pageWidth = minOf(boxW, boxH * doc.aspectRatios[index])
                val px = with(LocalDensity.current) { pageWidth.roundToPx() } * qualityFor(zoom)
                PageImage(doc, index, px, Modifier.width(pageWidth), ink)
            }
        }
    }
}

/** Scroll mode: all pages in one vertical strip; pinch to widen, scroll sideways when zoomed. */
@Composable
fun ScrollReader(
    doc: PdfDoc,
    initialPage: Int,
    jumpTarget: Int?,
    onJumpHandled: () -> Unit,
    onPageChange: (Int) -> Unit,
    onTap: () -> Unit,
    ink: Ink,
) {
    val listState = rememberLazyListState(initialFirstVisibleItemIndex = initialPage)
    val hScroll = rememberScrollState()
    var zoom by remember { mutableFloatStateOf(1f) }
    val pageChanged by rememberUpdatedState(onPageChange)
    val tap by rememberUpdatedState(onTap)
    val annotating by rememberUpdatedState(ink.annotating)
    val fingerDraws = ink.fingerDraws

    LaunchedEffect(listState) {
        // The current page is the last one whose top is above the middle of the screen.
        snapshotFlow {
            val info = listState.layoutInfo
            val middle = (info.viewportStartOffset + info.viewportEndOffset) / 2
            info.visibleItemsInfo.lastOrNull { it.offset <= middle }?.index ?: listState.firstVisibleItemIndex
        }.distinctUntilChanged().collect { pageChanged(it) }
    }
    LaunchedEffect(jumpTarget) {
        if (jumpTarget != null) {
            listState.scrollToItem(jumpTarget)
            onJumpHandled()
        }
    }

    val taps = if (ink.annotating) Modifier else Modifier.pointerInput(Unit) {
        detectTapGestures(
            onDoubleTap = { zoom = if (zoom <= 1f) 2f else 1f },
            onTap = { tap() },
        )
    }

    BoxWithConstraints(
        Modifier
            .fillMaxSize()
            .then(taps)
            .pointerInput(fingerDraws) {
                // Two fingers: pinch zoom (and, while one finger draws, two-finger scrolling).
                awaitEachGesture {
                    awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
                    do {
                        val event = awaitPointerEvent(PointerEventPass.Initial)
                        val pressed = event.changes.count { it.pressed }
                        val stylusDown = event.changes.any {
                            it.pressed && (it.type == PointerType.Stylus || it.type == PointerType.Eraser)
                        }
                        if (pressed > 1 && !(annotating && stylusDown)) {
                            zoom = (zoom * event.calculateZoom()).coerceIn(1f, MAX_ZOOM)
                            if (fingerDraws) {
                                val pan = event.calculatePan()
                                listState.dispatchRawDelta(-pan.y)
                                hScroll.dispatchRawDelta(-pan.x)
                            }
                            event.changes.forEach { it.consume() }
                        }
                    } while (event.changes.any { it.pressed })
                }
            },
    ) {
        val viewWidth = maxWidth
        val px = with(LocalDensity.current) { viewWidth.roundToPx() } * qualityFor(zoom)
        Box(Modifier.fillMaxSize().horizontalScroll(hScroll, enabled = !fingerDraws)) {
            LazyColumn(
                modifier = Modifier.width(viewWidth * zoom).fillMaxHeight(),
                state = listState,
                contentPadding = PaddingValues(vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                userScrollEnabled = !fingerDraws,
            ) {
                items(doc.pageCount, key = { it }) { index ->
                    PageImage(doc, index, px, Modifier.fillMaxWidth(), ink)
                }
            }
        }
    }
}

/** A page bitmap (rendered off the main thread) with its ink layer on top. */
@Composable
private fun PageImage(doc: PdfDoc, index: Int, widthPx: Int, modifier: Modifier, ink: Ink) {
    val bitmap by produceState<Bitmap?>(doc.cached(index, widthPx), doc, index, widthPx) {
        value = doc.cached(index, widthPx) ?: doc.render(index, widthPx) ?: value
    }
    Box(modifier.aspectRatio(doc.aspectRatios[index]).background(Color.White)) {
        bitmap?.let {
            Image(
                bitmap = it.asImageBitmap(),
                contentDescription = "Page ${index + 1}",
                modifier = Modifier.fillMaxSize(),
                contentScale = ContentScale.FillBounds,
            )
        }
        InkLayer(ink, index, Modifier.fillMaxSize())
    }
}

/**
 * Pinch-zoom and pan for one book page. Double-tap toggles zoom, single tap toggles the bars.
 * In pen mode, taps are left to the pen, and gestures the pen has claimed are ignored here.
 */
@Composable
private fun ZoomBox(onTap: () -> Unit, ink: Ink, content: @Composable (zoom: Float) -> Unit) {
    var scale by remember { mutableFloatStateOf(1f) }
    var offset by remember { mutableStateOf(Offset.Zero) }
    val tap by rememberUpdatedState(onTap)
    val fingerDraws = ink.fingerDraws

    val taps = if (ink.annotating) Modifier else Modifier.pointerInput(Unit) {
        detectTapGestures(
            onDoubleTap = { pos ->
                if (scale <= 1f) {
                    val fromCentre = pos - Offset(size.width / 2f, size.height / 2f)
                    scale = DOUBLE_TAP_ZOOM
                    offset = clampOffset(fromCentre * (1f - DOUBLE_TAP_ZOOM), DOUBLE_TAP_ZOOM, size)
                } else {
                    scale = 1f
                    offset = Offset.Zero
                }
            },
            onTap = { tap() },
        )
    }

    Box(
        Modifier
            .fillMaxSize()
            .clipToBounds()
            .then(taps)
            .pointerInput(fingerDraws) {
                awaitEachGesture {
                    awaitFirstDown(requireUnconsumed = false)
                    do {
                        val event = awaitPointerEvent()
                        val pressed = event.changes.count { it.pressed }
                        val penOwnsIt = event.changes.any { it.isConsumed }
                        // Pinch always zooms. One finger pans a zoomed page, unless that finger is drawing.
                        val active = !penOwnsIt && (pressed > 1 || (!fingerDraws && scale > 1f))
                        if (active) {
                            val newScale = (scale * event.calculateZoom()).coerceIn(1f, MAX_ZOOM)
                            val centroid = event.calculateCentroid() - Offset(size.width / 2f, size.height / 2f)
                            val moved = (offset - centroid) * (newScale / scale) + centroid + event.calculatePan()
                            scale = newScale
                            offset = if (newScale == 1f) Offset.Zero else clampOffset(moved, newScale, size)
                            event.changes.forEach { if (it.positionChanged()) it.consume() }
                        }
                    } while (event.changes.any { it.pressed })
                }
            }
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
                translationX = offset.x
                translationY = offset.y
            },
    ) {
        content(scale)
    }
}

/** Keep a zoomed page from sliding off screen. */
private fun clampOffset(offset: Offset, scale: Float, size: IntSize): Offset {
    val maxX = size.width * (scale - 1f) / 2f
    val maxY = size.height * (scale - 1f) / 2f
    return Offset(offset.x.coerceIn(-maxX, maxX), offset.y.coerceIn(-maxY, maxY))
}
