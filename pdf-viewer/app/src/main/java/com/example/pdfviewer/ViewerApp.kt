package com.example.pdfviewer

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.view.WindowInsets
import android.view.WindowInsetsController
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material3.OutlinedTextField
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileNotFoundException
import kotlin.math.roundToInt

@Composable
fun ViewerApp(incoming: Uri?, onIncomingHandled: () -> Unit) {
    val context = LocalContext.current
    val prefs = remember { Prefs(context) }
    val memory = remember { ReadingMemory(context) }
    val pen = remember { PenSettings(context) }
    val cloud = remember { PCloud(context) }
    val scope = rememberCoroutineScope()
    val snackbar = remember { SnackbarHostState() }

    var mode by remember { mutableStateOf(prefs.mode) }
    var source by remember { mutableStateOf(prefs.lastUri?.let { Source(it, remember = true) }) }
    var page by remember { mutableIntStateOf(0) }
    var jumpTarget by remember { mutableStateOf<Int?>(null) }
    var chromeVisible by remember { mutableStateOf(true) }
    var annotating by remember { mutableStateOf(false) }
    var strokesAtStart by remember { mutableIntStateOf(0) }
    var reloadKey by remember { mutableIntStateOf(0) }
    val keepPage = remember { mutableStateOf<Int?>(null) }
    var busy by remember { mutableStateOf<String?>(null) }
    var pendingCopy by remember { mutableStateOf<File?>(null) }
    var showCloud by remember { mutableStateOf(false) }

    LaunchedEffect(incoming) {
        if (incoming != null) {
            source = Source(incoming, remember = false)
            onIncomingHandled()
        }
    }
    LaunchedEffect(source) { annotating = false }

    val openDocument = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) source = Source(uri, remember = takePermission(context, uri))
    }
    val openPicker = { openDocument.launch(arrayOf("application/pdf")) }
    val openCloud = { showCloud = true }

    fun openFromCloud(item: CloudItem, folderId: Long) {
        showCloud = false // the progress shows over the reader
        scope.launch {
            busy = "Downloading from pCloud…"
            var shown = -1
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    cloud.download(item, folderId) { p ->
                        val pct = (p * 100).roundToInt()
                        if (pct != shown) {
                            shown = pct
                            busy = "Downloading from pCloud… $pct%"
                        }
                    }
                }
            }
            busy = null
            result.onSuccess { uri ->
                source = Source(uri, remember = true)
            }.onFailure { e ->
                val res = snackbar.showSnackbar(
                    if (e is PCloudException && e.signedOut) "Your pCloud sign-in has expired. Sign in again."
                    else "Couldn't download this file from pCloud.",
                    actionLabel = "pCloud",
                )
                if (res == SnackbarResult.ActionPerformed) showCloud = true
            }
        }
    }

    val docState by produceState<DocState>(DocState.Empty, source, reloadKey) {
        val src = source
        if (src == null) {
            value = DocState.Empty
            return@produceState
        }
        value = DocState.Loading
        val result = withContext(Dispatchers.IO) {
            runCatching { PdfDoc.open(context, src.uri, src.password) to AnnotationStore.load(context, src.uri) }
        }
        val (doc, notes) = result.getOrElse { e ->
            if (e is PasswordProtectedException) {
                value = DocState.NeedsPassword(e.wrong)
                return@produceState
            }
            if (src.uri == prefs.lastUri) prefs.lastUri = null
            value = DocState.Failed(e.toUserMessage())
            return@produceState
        }
        val kept = keepPage.value
        keepPage.value = null
        page = when {
            kept != null -> kept
            else -> memory.page(memory.keyFor(doc))
                // Older versions only remembered the page of the last picked file.
                ?: if (src.remember && src.uri == prefs.lastUri) prefs.lastPage else 0
        }.coerceIn(0, doc.pageCount - 1)
        if (src.remember && src.uri != prefs.lastUri) prefs.lastUri = src.uri
        chromeVisible = true
        value = DocState.Ready(doc, notes)
        awaitDispose { doc.close() }
    }
    val ready = docState as? DocState.Ready
    val latestReady by rememberUpdatedState(ready)
    val docKey = ready?.let { memory.keyFor(it.doc) }
    var bookmarks by remember(docKey) { mutableStateOf(docKey?.let(memory::bookmarks).orEmpty()) }

    // ---- Saving the marks into a PDF -------------------------------------------------------

    val createCopy = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/pdf")) { dest ->
        val temp = pendingCopy
        pendingCopy = null
        if (temp == null) return@rememberLauncherForActivityResult
        if (dest == null) {
            temp.delete()
            return@rememberLauncherForActivityResult
        }
        val notes = latestReady?.notes
        scope.launch {
            busy = "Saving the copy…"
            val wrote = withContext(Dispatchers.IO) {
                runCatching { PdfExporter.writeTo(context, temp, dest) }.also { temp.delete() }
            }
            busy = null
            if (wrote.isSuccess) {
                notes?.discard()
                source = Source(dest, remember = takePermission(context, dest))
                snackbar.showSnackbar("Saved as a new PDF with your marks.")
            } else {
                snackbar.showSnackbar("Couldn't save the copy.")
            }
        }
    }

    /** Draws the marks into a temporary PDF. Returns null (and tells the user) if that fails. */
    suspend fun exportMarks(r: DocState.Ready, src: Source): File? {
        val marks = r.notes.snapshot()
        val temp = File(context.cacheDir, "annotated-${System.currentTimeMillis()}.pdf")
        val ok = withContext(Dispatchers.IO) {
            runCatching { PdfExporter.export(context, src.uri, marks, temp, src.password) }.isSuccess
        }
        if (!ok) {
            temp.delete()
            busy = null
            snackbar.showSnackbar("Couldn't add the marks to this PDF.")
            return null
        }
        return temp
    }

    fun saveAsCopy() {
        val r = ready ?: return
        val src = source ?: return
        scope.launch {
            busy = "Preparing…"
            val temp = exportMarks(r, src) ?: return@launch
            busy = null
            pendingCopy = temp
            createCopy.launch(copyName(r.doc.name))
        }
    }

    /** Sends a saved pCloud download back over the original in pCloud. */
    suspend fun uploadToCloud(src: Source, ref: CloudRef) {
        val file = File(src.uri.path ?: return)
        busy = "Uploading to pCloud…"
        val up = withContext(Dispatchers.IO) { runCatching { cloud.upload(file, ref) } }
        busy = null
        if (up.isSuccess) {
            snackbar.showSnackbar("Saved — your marks are in the PDF on pCloud too.")
        } else {
            val e = up.exceptionOrNull()
            val res = snackbar.showSnackbar(
                if (e is PCloudException && e.signedOut) "Saved on this device. Sign in to pCloud again, then save to upload."
                else "Saved on this device, but couldn't upload to pCloud.",
                actionLabel = if (e is PCloudException && e.signedOut) null else "Retry",
                duration = SnackbarDuration.Long,
            )
            if (res == SnackbarResult.ActionPerformed) uploadToCloud(src, cloud.refFor(src.uri) ?: ref)
        }
    }

    fun saveIntoFile() {
        val r = ready ?: return
        val src = source ?: return
        if (r.notes.isEmpty) return
        scope.launch {
            busy = "Saving…"
            val temp = exportMarks(r, src) ?: return@launch
            if (!withContext(Dispatchers.IO) { PdfExporter.canWrite(context, src.uri) }) {
                // e.g. a file shared from another app: we may read it but not change it.
                busy = null
                pendingCopy = temp
                createCopy.launch(copyName(r.doc.name))
                launch { snackbar.showSnackbar("This file can't be changed in place, so save the marked-up PDF as a copy.") }
                return@launch
            }
            keepPage.value = page
            val wrote = withContext(Dispatchers.IO) {
                r.doc.close() // release the file before rewriting it
                runCatching { PdfExporter.writeTo(context, temp, src.uri) }.also { temp.delete() }
            }
            if (wrote.isSuccess) {
                r.notes.discard()
                strokesAtStart = 0
            }
            val ref = if (wrote.isSuccess) cloud.refFor(src.uri) else null
            busy = null
            reloadKey++
            if (ref != null) {
                uploadToCloud(src, ref)
            } else {
                snackbar.showSnackbar(
                    if (wrote.isSuccess) "Saved — your marks are now part of the PDF." else "Couldn't save into this file.",
                )
            }
        }
    }

    fun startAnnotating() {
        val r = ready ?: return
        annotating = true
        chromeVisible = true
        strokesAtStart = r.notes.strokeCount
        if (!pen.hintShown) {
            pen.markHintShown()
            scope.launch {
                snackbar.showSnackbar(
                    "One finger draws. Use two fingers to move, zoom or turn pages. With a stylus, fingers keep scrolling.",
                    duration = SnackbarDuration.Long,
                )
            }
        }
    }

    fun finishAnnotating() {
        annotating = false
        val r = ready ?: return
        if (!r.notes.isEmpty && r.notes.strokeCount != strokesAtStart) {
            scope.launch {
                val res = snackbar.showSnackbar(
                    "Your marks are kept in this app. Save to put them into the PDF file.",
                    actionLabel = "Save",
                    duration = SnackbarDuration.Long,
                )
                if (res == SnackbarResult.ActionPerformed) saveIntoFile()
            }
        }
    }

    BackHandler(enabled = annotating) { finishAnnotating() }

    val ink = remember(ready?.notes, annotating) {
        ready?.let { r ->
            Ink(r.notes, pen, annotating) {
                // First time a stylus touches a page: let it draw and keep fingers for moving around.
                pen.markStylusSeen()
                if (!pen.stylusOnly) {
                    pen.changeStylusOnly(true)
                    scope.launch {
                        val res = snackbar.showSnackbar(
                            "Stylus detected: the pen draws, fingers scroll and zoom.",
                            actionLabel = "Fingers draw too",
                            duration = SnackbarDuration.Long,
                        )
                        if (res == SnackbarResult.ActionPerformed) pen.changeStylusOnly(false)
                    }
                }
            }
        }
    }

    // ---- Screen -------------------------------------------------------------------------------

    val barsVisible = chromeVisible || annotating || ready == null
    SystemBarsVisibility(barsVisible)

    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.surfaceContainerHighest)) {
        when (val state = docState) {
            DocState.Empty -> Message("Open a PDF to start reading.", openPicker, openCloud)
            DocState.Loading -> CircularProgressIndicator(Modifier.align(Alignment.Center))
            is DocState.Failed -> Message(state.message, openPicker, openCloud)
            is DocState.NeedsPassword -> key(source) {
                PasswordPrompt(
                    wrong = state.wrong,
                    onSubmit = { pw -> source = source?.copy(password = pw) },
                    onOpenOther = openPicker,
                )
            }
            is DocState.Ready -> key(state.doc) {
                val memoryKey = memory.keyFor(state.doc)
                val onPageChange: (Int) -> Unit = { p ->
                    page = p
                    memory.setPage(memoryKey, p)
                    if (source?.remember == true) prefs.lastPage = p
                }
                val onTap = { chromeVisible = !chromeVisible }
                val inkNow = ink ?: Ink(state.notes, pen, false) {}
                if (mode == ReadingMode.VERTICAL) {
                    ScrollReader(state.doc, page, jumpTarget, { jumpTarget = null }, onPageChange, onTap, inkNow)
                } else {
                    BookReader(
                        state.doc, mode == ReadingMode.BOOK_RTL, page, jumpTarget, { jumpTarget = null },
                        onPageChange, onTap, inkNow,
                    )
                }
            }
        }

        AnimatedVisibility(
            visible = barsVisible,
            modifier = Modifier.align(Alignment.TopCenter),
            enter = fadeIn(),
            exit = fadeOut(),
        ) {
            ViewerTopBar(
                title = ready?.doc?.name ?: "PDF Viewer",
                mode = mode,
                onModeChange = {
                    mode = it
                    prefs.mode = it
                },
                onOpen = openPicker,
                onCloud = openCloud,
                canAnnotate = ready != null,
                annotating = annotating,
                onPen = ::startAnnotating,
                onDone = ::finishAnnotating,
                canSave = ready != null && !ready.notes.isEmpty,
                onSave = ::saveIntoFile,
                onSaveCopy = ::saveAsCopy,
            )
        }

        if (ready != null) {
            AnimatedVisibility(
                visible = chromeVisible || annotating,
                modifier = Modifier.align(Alignment.BottomCenter),
                enter = fadeIn(),
                exit = fadeOut(),
            ) {
                Column {
                    AnimatedVisibility(
                        visible = annotating,
                        enter = fadeIn() + expandVertically(expandFrom = Alignment.Bottom),
                        exit = fadeOut() + shrinkVertically(shrinkTowards = Alignment.Bottom),
                    ) {
                        InkToolbar(pen, ready.notes, page)
                    }
                    PageBar(
                        page = page,
                        count = ready.doc.pageCount,
                        rtl = mode == ReadingMode.BOOK_RTL,
                        bookmarks = bookmarks,
                        onBookmarksChange = { marks ->
                            bookmarks = marks
                            docKey?.let { memory.setBookmarks(it, marks) }
                        },
                        onJump = { jumpTarget = it },
                    )
                }
            }
        }

        SnackbarHost(
            snackbar,
            Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(bottom = if (annotating) 136.dp else 64.dp),
        )

        if (showCloud) {
            PCloudBrowser(cloud, onDismiss = { showCloud = false }, onOpen = ::openFromCloud)
        }

        busy?.let { label ->
            Box(
                Modifier
                    .fillMaxSize()
                    .background(Color.Black.copy(alpha = 0.35f))
                    .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) {},
                contentAlignment = Alignment.Center,
            ) {
                Surface(shape = RoundedCornerShape(20.dp), tonalElevation = 6.dp) {
                    Row(
                        Modifier.padding(horizontal = 24.dp, vertical = 20.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(16.dp),
                    ) {
                        CircularProgressIndicator(Modifier.size(28.dp), strokeWidth = 3.dp)
                        Text(label, style = MaterialTheme.typography.bodyLarge)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ViewerTopBar(
    title: String,
    mode: ReadingMode,
    onModeChange: (ReadingMode) -> Unit,
    onOpen: () -> Unit,
    onCloud: () -> Unit,
    canAnnotate: Boolean,
    annotating: Boolean,
    onPen: () -> Unit,
    onDone: () -> Unit,
    canSave: Boolean,
    onSave: () -> Unit,
    onSaveCopy: () -> Unit,
) {
    var modeMenu by remember { mutableStateOf(false) }
    var saveMenu by remember { mutableStateOf(false) }
    TopAppBar(
        title = { Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        actions = {
            if (annotating) {
                Box {
                    TextButton(onClick = { saveMenu = true }, enabled = canSave) { Text("Save") }
                    DropdownMenu(expanded = saveMenu, onDismissRequest = { saveMenu = false }) {
                        DropdownMenuItem(
                            text = { Text("Save into this PDF") },
                            onClick = {
                                saveMenu = false
                                onSave()
                            },
                        )
                        DropdownMenuItem(
                            text = { Text("Save as a new PDF…") },
                            onClick = {
                                saveMenu = false
                                onSaveCopy()
                            },
                        )
                    }
                }
                FilledTonalButton(onClick = onDone, modifier = Modifier.padding(end = 8.dp)) { Text("Done") }
            } else {
                if (canAnnotate) {
                    IconButton(onClick = onPen) { Icon(InkIcons.Pen, contentDescription = "Write and draw") }
                }
                IconButton(onClick = onCloud) { Icon(InkIcons.Cloud, contentDescription = "Open from pCloud") }
                TextButton(onClick = onOpen) { Text("Open") }
                Box {
                    TextButton(onClick = { modeMenu = true }) { Text(mode.shortLabel) }
                    DropdownMenu(expanded = modeMenu, onDismissRequest = { modeMenu = false }) {
                        ReadingMode.entries.forEach { m ->
                            DropdownMenuItem(
                                text = { Text(m.label) },
                                onClick = {
                                    onModeChange(m)
                                    modeMenu = false
                                },
                                trailingIcon = { RadioButton(selected = m == mode, onClick = null) },
                            )
                        }
                    }
                }
            }
        },
        colors = TopAppBarDefaults.topAppBarColors(
            containerColor = MaterialTheme.colorScheme.surface.copy(alpha = 0.95f),
        ),
    )
}

@Composable
private fun PageBar(
    page: Int,
    count: Int,
    rtl: Boolean,
    bookmarks: List<Int>,
    onBookmarksChange: (List<Int>) -> Unit,
    onJump: (Int) -> Unit,
) {
    var dragging by remember { mutableStateOf<Float?>(null) }
    var bookmarkMenu by remember { mutableStateOf(false) }
    val marked = page in bookmarks
    Surface(color = MaterialTheme.colorScheme.surface.copy(alpha = 0.95f)) {
        Row(
            Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(start = 16.dp, end = 4.dp, top = 4.dp, bottom = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("${page + 1} / $count", style = MaterialTheme.typography.labelLarge)
            if (count > 1) {
                CompositionLocalProvider(LocalLayoutDirection provides if (rtl) LayoutDirection.Rtl else LayoutDirection.Ltr) {
                    Slider(
                        value = dragging ?: page.toFloat(),
                        onValueChange = {
                            dragging = it
                            onJump(it.roundToInt())
                        },
                        modifier = Modifier.weight(1f).padding(start = 16.dp, end = 4.dp),
                        valueRange = 0f..(count - 1).toFloat(),
                        onValueChangeFinished = { dragging = null },
                    )
                }
            } else {
                Spacer(Modifier.weight(1f))
            }
            IconButton(onClick = { onBookmarksChange(if (marked) bookmarks - page else bookmarks + page) }) {
                Icon(
                    if (marked) InkIcons.Bookmark else InkIcons.BookmarkBorder,
                    contentDescription = if (marked) "Remove bookmark" else "Bookmark this page",
                    tint = if (marked) MaterialTheme.colorScheme.primary else LocalContentColor.current,
                )
            }
            Box {
                IconButton(onClick = { bookmarkMenu = true }) { Icon(InkIcons.Bookmarks, contentDescription = "Bookmarks") }
                DropdownMenu(expanded = bookmarkMenu, onDismissRequest = { bookmarkMenu = false }) {
                    if (bookmarks.isEmpty()) {
                        DropdownMenuItem(
                            text = { Text("No bookmarks yet.\nTap the ribbon to bookmark a page.") },
                            onClick = {},
                            enabled = false,
                        )
                    }
                    bookmarks.sorted().forEach { b ->
                        DropdownMenuItem(
                            text = { Text("Page ${b + 1}") },
                            onClick = {
                                bookmarkMenu = false
                                onJump(b)
                            },
                            leadingIcon = {
                                Icon(
                                    InkIcons.Bookmark,
                                    contentDescription = null,
                                    tint = if (b == page) MaterialTheme.colorScheme.primary else LocalContentColor.current,
                                )
                            },
                            trailingIcon = {
                                IconButton(onClick = { onBookmarksChange(bookmarks - b) }) {
                                    Icon(Icons.Default.Close, contentDescription = "Remove bookmark for page ${b + 1}")
                                }
                            },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun Message(text: String, onOpen: () -> Unit, onCloud: () -> Unit) {
    Column(
        Modifier.fillMaxSize().padding(32.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(text, textAlign = TextAlign.Center, style = MaterialTheme.typography.bodyLarge)
        Button(onClick = onOpen) { Text("Open PDF") }
        FilledTonalButton(onClick = onCloud) {
            Icon(InkIcons.Cloud, contentDescription = null, Modifier.size(18.dp))
            Spacer(Modifier.size(8.dp))
            Text("Open from pCloud")
        }
    }
}

/** Asks for the password of a protected PDF. The password is kept for this session only. */
@Composable
private fun PasswordPrompt(wrong: Boolean, onSubmit: (String) -> Unit, onOpenOther: () -> Unit) {
    var password by remember { mutableStateOf("") }
    Column(
        Modifier.fillMaxSize().padding(32.dp).imePadding(),
        verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Icon(Icons.Default.Lock, contentDescription = null, Modifier.size(40.dp), tint = MaterialTheme.colorScheme.primary)
        Text(
            if (wrong) "That password didn't work. Try again." else "This PDF is protected with a password.",
            textAlign = TextAlign.Center,
            style = MaterialTheme.typography.bodyLarge,
            color = if (wrong) MaterialTheme.colorScheme.error else LocalContentColor.current,
        )
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text("Password") },
            singleLine = true,
            visualTransformation = PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { if (password.isNotEmpty()) onSubmit(password) }),
            modifier = Modifier.fillMaxWidth().widthIn(max = 420.dp),
        )
        Button(onClick = { onSubmit(password) }, enabled = password.isNotEmpty()) { Text("Unlock") }
        TextButton(onClick = onOpenOther) { Text("Open another PDF") }
    }
}

/** Hide the status and navigation bars while reading full screen. */
@Composable
private fun SystemBarsVisibility(visible: Boolean) {
    val view = LocalView.current
    LaunchedEffect(visible) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val controller = (view.context as? Activity)?.window?.insetsController ?: return@LaunchedEffect
            if (visible) {
                controller.show(WindowInsets.Type.systemBars())
            } else {
                controller.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                controller.hide(WindowInsets.Type.systemBars())
            }
        }
    }
}

/** Keep access to a file from our own picker so it reopens next time (and can be saved into). */
private fun takePermission(context: Context, uri: Uri): Boolean {
    val resolver = context.contentResolver
    val readWrite = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
    return runCatching { resolver.takePersistableUriPermission(uri, readWrite) }.isSuccess ||
        runCatching { resolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION) }.isSuccess
}

private fun copyName(name: String): String {
    val base = if (name.endsWith(".pdf", ignoreCase = true)) name.dropLast(4) else name
    return "$base (notes).pdf"
}

private fun Throwable.toUserMessage(): String = when (this) {
    is FileNotFoundException, is SecurityException -> "Couldn't access the file. It may have been moved or deleted."
    is OutOfMemoryError -> "This PDF is too large to open on this device."
    else -> "Couldn't open this file. It may be damaged or not a PDF."
}
