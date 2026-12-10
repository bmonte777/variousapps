@file:OptIn(ExperimentalMaterial3Api::class, androidx.compose.foundation.ExperimentalFoundationApi::class)

package com.bmonte.hush

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.vector.addPathNodes
import android.view.ViewGroup
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun HushRoot(b: Browser) {
    HushTheme {
        val cs = MaterialTheme.colorScheme
        val fm = LocalFocusManager.current
        BackHandler(enabled = true) {
            when {
                b.activity.fullscreen -> b.activity.exitFullscreen()
                b.screen != Screen.Browser -> b.screen = Screen.Browser
                b.findOpen -> b.closeFind()
                b.addressFocused -> fm.clearFocus()
                !b.back() -> b.activity.moveTaskToBack(true)
            }
        }
        val tab = b.current
        Column(
            Modifier
                .fillMaxSize()
                .background(cs.background)
                .systemBarsPadding()
                .imePadding()
        ) {
            if (b.activity.inPip && tab != null) {
                Box(Modifier.weight(1f).fillMaxWidth()) { BrowserContent(b, tab) }
            } else if (b.screen == Screen.Browser && tab != null) {
                TopBar(b, tab)
                if (b.prefs.bookmarksBar && !b.addressFocused) BookmarksBar(b)
                Box(Modifier.weight(1f).fillMaxWidth()) {
                    BrowserContent(b, tab)
                    if (b.addressFocused) Suggestions(b, tab)
                    if (b.findOpen) FindBar(b, Modifier.align(Alignment.BottomCenter))
                    b.message?.let { Toast(it, Modifier.align(Alignment.BottomCenter)) }
                }
                BottomBar(b, tab)
            } else {
                Box(Modifier.weight(1f).fillMaxWidth()) {
                    when (b.screen) {
                        Screen.Tabs -> TabsScreen(b)
                        Screen.Bookmarks -> BookmarksScreen(b)
                        Screen.History -> HistoryScreen(b)
                        Screen.Settings -> SettingsScreen(b)
                        Screen.Log -> LogScreen(b)
                        else -> {}
                    }
                    b.message?.let { Toast(it, Modifier.align(Alignment.BottomCenter)) }
                }
            }
        }
        b.searchPick?.let { text -> SearchWithDialog(b, text) }
        if (b.menuOpen && tab != null) MenuSheet(b, tab)
        if (b.shieldOpen && tab != null) ShieldSheet(b, tab)
        if (b.fireAsk) FireDialog(b)
    }
}

// ------------------------------------------------------------------------------------ bookmarks bar

/** Bookmarks without a folder, in their own order, plus one chip per folder (placed where its first bookmark is). */
@Composable
private fun BookmarksBar(b: Browser) {
    val live = b.bookmarks.all.filter { !it.deleted }
    if (live.isEmpty()) return
    val entries = ArrayList<Pair<Bookmark?, String?>>()
    val seen = HashSet<String>()
    for (m in live) {
        if (m.folder.isBlank()) entries.add(m to null)
        else BookmarkStore.childOf("", m.folder)?.let { top -> if (seen.add(top)) entries.add(null to top) }
    }
    LazyRow(
        Modifier.fillMaxWidth().height(42.dp),
        contentPadding = PaddingValues(horizontal = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        items(entries, key = { it.first?.id ?: ("f:" + it.second) }) { (m, folder) ->
            if (m != null) BarChip(b, m) else FolderChip(b, folder!!, live)
        }
    }
}

@Composable
private fun BarChip(b: Browser, m: Bookmark) {
    val cs = MaterialTheme.colorScheme
    var menu by remember { mutableStateOf(false) }
    Box {
        Row(
            Modifier.height(32.dp).clip(RoundedCornerShape(16.dp)).background(cs.surfaceVariant)
                .combinedClickable(onClick = { b.current?.let { t -> b.navigate(t, m.url) } }, onLongClick = { menu = true })
                .padding(start = 4.dp, end = 12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(Modifier.size(24.dp).clip(CircleShape).background(cs.primaryContainer), contentAlignment = Alignment.Center) {
                Text(m.title.take(1).uppercase(), fontSize = 12.sp, color = cs.onPrimaryContainer, fontWeight = FontWeight.Medium)
            }
            Spacer(Modifier.width(6.dp))
            Text(m.title, fontSize = 13.sp, color = cs.onSurface, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.widthIn(max = 140.dp))
        }
        DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
            DropdownMenuItem(text = { Text("Open in new tab") }, onClick = { menu = false; b.newTab(m.url) })
            DropdownMenuItem(text = { Text("Remove bookmark", color = cs.error) }, onClick = { menu = false; b.bookmarks.remove(m.id) })
        }
    }
}

@Composable
private fun FolderChip(b: Browser, folder: String, live: List<Bookmark>) {
    val cs = MaterialTheme.colorScheme
    var open by remember { mutableStateOf(false) }
    var path by remember { mutableStateOf(folder) } // which folder the menu shows (subfolders open in place)
    Box {
        Row(
            Modifier.height(32.dp).clip(RoundedCornerShape(16.dp)).background(cs.surfaceVariant)
                .clickable { path = folder; open = true }
                .padding(start = 12.dp, end = 6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(BookmarkStore.lastSegment(folder), fontSize = 13.sp, color = cs.onSurface, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.widthIn(max = 140.dp))
            Icon(Icons.Filled.KeyboardArrowDown, null, tint = cs.onSurfaceVariant, modifier = Modifier.size(18.dp))
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }, modifier = Modifier.heightIn(max = 460.dp)) {
            if (path != folder) {
                val parent = path.substringBeforeLast('/', "")
                DropdownMenuItem(text = { Text("‹  " + BookmarkStore.lastSegment(parent), color = cs.primary) }, onClick = { path = parent })
                HorizontalDivider()
            }
            val marks = live.filter { it.folder == path }
            val subs = LinkedHashSet<String>()
            for (m in live) BookmarkStore.childOf(path, m.folder)?.let { subs.add(it) }
            for (sub in subs) {
                DropdownMenuItem(
                    text = {
                        Column {
                            Text("▸  " + BookmarkStore.lastSegment(sub), fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.widthIn(max = 260.dp))
                            Text("${live.count { it.folder == sub || BookmarkStore.isUnder(sub, it.folder) }} bookmarks", color = cs.onSurfaceVariant, fontSize = 12.sp)
                        }
                    },
                    onClick = { path = sub }
                )
            }
            if (subs.isNotEmpty() && marks.isNotEmpty()) HorizontalDivider()
            for (m in marks) {
                DropdownMenuItem(
                    text = {
                        Column {
                            Text(m.title, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.widthIn(max = 260.dp))
                            Text(UrlUtil.displayHost(m.url), color = cs.onSurfaceVariant, fontSize = 12.sp, maxLines = 1)
                        }
                    },
                    onClick = { open = false; b.current?.let { t -> b.navigate(t, m.url) } }
                )
            }
            if (marks.size > 1) {
                HorizontalDivider()
                DropdownMenuItem(text = { Text("Open all ${marks.size} in new tabs") }, onClick = {
                    open = false
                    marks.forEachIndexed { i, m -> b.newTab(m.url, activate = i == 0) }
                })
            }
        }
    }
}

@Composable
private fun Toast(text: String, modifier: Modifier) {
    val cs = MaterialTheme.colorScheme
    Surface(
        modifier = modifier.padding(16.dp),
        shape = RoundedCornerShape(20.dp),
        color = cs.onBackground,
        contentColor = cs.background,
        shadowElevation = 6.dp
    ) {
        Text(text, Modifier.padding(horizontal = 18.dp, vertical = 10.dp), fontSize = 14.sp)
    }
}

// ------------------------------------------------------------------------------------ top bar

@Composable
private fun TopBar(b: Browser, tab: Tab) {
    val cs = MaterialTheme.colorScheme
    Column {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            ShieldButton(b, tab)
            AddressField(b, tab, Modifier.weight(1f))
            IconButton(onClick = { if (tab.loading) b.stop(tab) else b.reload(tab) }, enabled = !tab.home) {
                Icon(
                    if (tab.loading) Icons.Filled.Close else Icons.Filled.Refresh,
                    contentDescription = if (tab.loading) "Stop" else "Reload",
                    tint = if (tab.home) cs.outline else cs.onSurface
                )
            }
        }
        if (tab.loading && !tab.home) {
            LinearProgressIndicator(
                progress = { tab.progress },
                modifier = Modifier.fillMaxWidth().height(2.dp),
                color = cs.primary,
                trackColor = Color.Transparent
            )
        } else Spacer(Modifier.height(2.dp))
    }
}

@Composable
private fun ShieldButton(b: Browser, tab: Tab) {
    val cs = MaterialTheme.colorScheme
    val safe = tab.home || tab.secure
    Box(
        Modifier.size(44.dp).clip(CircleShape).clickable { b.shieldOpen = true },
        contentAlignment = Alignment.Center
    ) {
        Icon(
            if (safe) Icons.Filled.Lock else Icons.Filled.Warning,
            contentDescription = "Site privacy",
            tint = if (safe) cs.primary else cs.error,
            modifier = Modifier.size(20.dp)
        )
        if (tab.blocked > 0) {
            Text(
                minOf(tab.blocked, 99).toString(),
                fontSize = 9.sp,
                color = cs.onPrimary,
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .offset(x = (-1).dp, y = 3.dp)
                    .clip(CircleShape)
                    .background(cs.primary)
                    .padding(horizontal = 4.dp)
            )
        }
    }
}

@Composable
private fun AddressField(b: Browser, tab: Tab, modifier: Modifier) {
    val cs = MaterialTheme.colorScheme
    val fr = remember { FocusRequester() }
    val fm = LocalFocusManager.current
    var tfv by remember { mutableStateOf(TextFieldValue("")) }
    LaunchedEffect(b.addressFocusTick) {
        if (b.addressFocusTick > 0) fr.requestFocus()
    }
    val shown = if (tab.home) "" else tab.url
    val value = if (b.addressFocused) tfv else TextFieldValue(if (tab.home) "" else (if (tab.readerOf != null) "Reader · " else "") + UrlUtil.displayHost(tab.url))
    Row(
        modifier.height(44.dp).clip(RoundedCornerShape(22.dp)).background(cs.surfaceVariant)
            .then(if (tab.isPrivate) Modifier.border(1.5.dp, PrivateColor, RoundedCornerShape(22.dp)) else Modifier)
            .padding(start = 16.dp, end = 6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
            if (value.text.isEmpty()) {
                Text(if (tab.isPrivate) "Search privately" else "Search or enter address", color = cs.onSurfaceVariant, fontSize = 15.sp, maxLines = 1)
            }
            BasicTextField(
                value = value,
                onValueChange = {
                    tfv = it
                    b.addressText = it.text
                },
                singleLine = true,
                textStyle = TextStyle(color = cs.onSurface, fontSize = 15.sp),
                cursorBrush = SolidColor(cs.primary),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Go),
                keyboardActions = KeyboardActions(onGo = {
                    b.navigate(tab, tfv.text)
                    fm.clearFocus()
                }),
                modifier = Modifier
                    .fillMaxWidth()
                    .focusRequester(fr)
                    .onFocusChanged { st ->
                        b.addressFocused = st.isFocused
                        if (st.isFocused) {
                            tfv = TextFieldValue(shown, TextRange(0, shown.length))
                            b.addressText = shown
                        }
                    }
            )
        }
        if (b.addressFocused && tfv.text.isNotEmpty()) {
            IconButton(onClick = {
                tfv = TextFieldValue("")
                b.addressText = ""
            }, modifier = Modifier.size(32.dp)) {
                Icon(Icons.Filled.Close, contentDescription = "Clear", tint = cs.onSurfaceVariant, modifier = Modifier.size(18.dp))
            }
        }
    }
}

@Composable
private fun Suggestions(b: Browser, tab: Tab) {
    val cs = MaterialTheme.colorScheme
    val fm = LocalFocusManager.current
    val text = b.addressText.trim()
    if (text.isEmpty()) return
    val fromBookmarks = b.bookmarks.visible()
        .filter { it.title.contains(text, true) || it.url.contains(text, true) }
        .take(4).map { Triple(it.title, it.url, Icons.Filled.Star) }
    val fromHistory = b.history.items
        .filter { (it.title.contains(text, true) || it.url.contains(text, true)) && fromBookmarks.none { f -> f.second == it.url } }
        .distinctBy { it.url }.take(4).map { Triple(it.title.ifBlank { UrlUtil.displayHost(it.url) }, it.url, Icons.Filled.DateRange) }
    Surface(Modifier.fillMaxWidth(), color = cs.surface, shadowElevation = 4.dp) {
        Column {
            SuggestionRow(Icons.Filled.Search, "Search for \"$text\"", "") {
                b.navigate(tab, text)
                fm.clearFocus()
            }
            for ((title, url, icon) in fromBookmarks + fromHistory) {
                SuggestionRow(icon, title, url) {
                    b.navigate(tab, url)
                    fm.clearFocus()
                }
            }
        }
    }
}

@Composable
private fun SuggestionRow(icon: ImageVector, title: String, sub: String, onClick: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 20.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(icon, null, tint = cs.onSurfaceVariant, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(16.dp))
        Column {
            Text(title, color = cs.onSurface, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (sub.isNotEmpty()) Text(sub, color = cs.onSurfaceVariant, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

// ------------------------------------------------------------------------------------ content

@Composable
private fun BrowserContent(b: Browser, tab: Tab) {
    if (tab.home) {
        HomeScreen(b)
    } else {
        key(tab.id, tab.viewGen) {
            AndroidView(
                factory = { _ -> b.webViewFor(tab) },
                modifier = Modifier.fillMaxSize(),
                onRelease = { v -> (v.parent as? ViewGroup)?.removeView(v) }
            )
        }
    }
}

@Composable
private fun HomeScreen(b: Browser) {
    val cs = MaterialTheme.colorScheme
    val marks = b.bookmarks.visible().take(12)
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Spacer(Modifier.height(56.dp))
        Text("hush", fontSize = 48.sp, fontWeight = FontWeight.Light, color = cs.onBackground, letterSpacing = 4.sp)
        Text("The web, quietly.", color = cs.onSurfaceVariant, fontSize = 15.sp)
        Spacer(Modifier.height(32.dp))
        Row(
            Modifier.fillMaxWidth().widthIn(max = 520.dp).height(52.dp).clip(RoundedCornerShape(26.dp))
                .background(cs.surface).border(1.dp, cs.outlineVariant, RoundedCornerShape(26.dp))
                .clickable { b.focusAddress() }.padding(horizontal = 18.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(Icons.Filled.Search, null, tint = cs.onSurfaceVariant, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(12.dp))
            Text("Search with ${Engine.byId(b.prefs.engine).label}", color = cs.onSurfaceVariant, fontSize = 15.sp)
        }
        Spacer(Modifier.height(32.dp))
        if (marks.isNotEmpty()) {
            for (row in marks.chunked(4)) {
                Row(Modifier.fillMaxWidth().widthIn(max = 520.dp)) {
                    for (m in row) {
                        Column(
                            Modifier.weight(1f).clip(RoundedCornerShape(14.dp)).clickable { b.current?.let { t -> b.navigate(t, m.url) } }.padding(8.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Box(
                                Modifier.size(52.dp).clip(CircleShape).background(cs.primaryContainer),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(m.title.firstOrNull()?.uppercaseChar()?.toString() ?: "•", color = cs.onPrimaryContainer, fontSize = 20.sp, fontWeight = FontWeight.Medium)
                            }
                            Spacer(Modifier.height(6.dp))
                            Text(m.title, color = cs.onBackground, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center)
                        }
                    }
                    repeat(4 - row.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        } else {
            Text(
                "Tap the star in the toolbar to keep a page here.",
                color = cs.onSurfaceVariant, fontSize = 13.sp, textAlign = TextAlign.Center
            )
        }
        Spacer(Modifier.height(40.dp))
        val n = b.prefs.blockedTotal
        Text(
            if (n == 0L) "Ads and trackers are blocked." else "${"%,d".format(n)} ads and trackers blocked so far.",
            color = cs.onSurfaceVariant, fontSize = 13.sp
        )
        Spacer(Modifier.height(32.dp))
    }
}

@Composable
private fun FindBar(b: Browser, modifier: Modifier) {
    val cs = MaterialTheme.colorScheme
    var q by remember { mutableStateOf("") }
    val fr = remember { FocusRequester() }
    LaunchedEffect(Unit) { fr.requestFocus() }
    Surface(modifier.fillMaxWidth(), color = cs.surface, shadowElevation = 8.dp) {
        Row(Modifier.padding(horizontal = 12.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            BasicTextField(
                value = q,
                onValueChange = { q = it; b.find(it) },
                singleLine = true,
                textStyle = TextStyle(color = cs.onSurface, fontSize = 16.sp),
                cursorBrush = SolidColor(cs.primary),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { b.findNext(true) }),
                modifier = Modifier.weight(1f).focusRequester(fr).padding(vertical = 10.dp)
            )
            Text("${b.findIndex}/${b.findTotal}", color = cs.onSurfaceVariant, fontSize = 13.sp)
            IconButton(onClick = { b.findNext(false) }) { Icon(Icons.Filled.KeyboardArrowUp, "Previous", tint = cs.onSurface) }
            IconButton(onClick = { b.findNext(true) }) { Icon(Icons.Filled.KeyboardArrowDown, "Next", tint = cs.onSurface) }
            IconButton(onClick = { b.closeFind() }) { Icon(Icons.Filled.Close, "Close", tint = cs.onSurface) }
        }
    }
}

// ------------------------------------------------------------------------------------ bottom bar and sheets

@Composable
private fun BottomBar(b: Browser, tab: Tab) {
    val cs = MaterialTheme.colorScheme
    val bookmarked = !tab.home && b.bookmarks.all.any { !it.deleted && UrlUtil.sameUrl(it.url, tab.url) }
    Row(Modifier.fillMaxWidth().height(52.dp).background(cs.surface), verticalAlignment = Alignment.CenterVertically) {
        val canBack = tab.canBack || tab.parentId >= 0 || (tab.home && (b.tabs.size > 1 || tab.url.startsWith("http")))
        BarButton(Modifier.weight(1f), enabled = canBack, onClick = { b.back() }) {
            Icon(Icons.Filled.ArrowBack, "Back", tint = if (canBack) cs.onSurface else cs.outline)
        }
        BarButton(Modifier.weight(1f), enabled = tab.canForward && !tab.home, onClick = { b.forward() }) {
            Icon(Icons.Filled.ArrowForward, "Forward", tint = if (tab.canForward && !tab.home) cs.onSurface else cs.outline)
        }
        BarButton(Modifier.weight(1f), enabled = !tab.home, onClick = { b.goHome(tab) }) {
            Icon(Icons.Filled.Home, "Home", tint = if (tab.home) cs.primary else cs.onSurface)
        }
        BarButton(Modifier.weight(1f), enabled = !tab.home, onClick = { b.toggleBookmark(tab) }) {
            Icon(
                if (bookmarked) Icons.Filled.Star else StarOutline,
                if (bookmarked) "Remove bookmark" else "Add bookmark",
                tint = if (bookmarked) cs.primary else if (tab.home) cs.outline else cs.onSurface
            )
        }
        BarButton(Modifier.weight(1f), enabled = true, onClick = { b.screen = Screen.Tabs }) {
            Box(
                Modifier.size(24.dp).border(1.8.dp, cs.onSurface, RoundedCornerShape(7.dp)),
                contentAlignment = Alignment.Center
            ) { Text(b.tabs.size.toString(), color = cs.onSurface, fontSize = 12.sp, fontWeight = FontWeight.Medium) }
        }
        BarButton(Modifier.weight(1f), enabled = true, onClick = { b.menuOpen = true }) {
            Icon(Icons.Filled.Menu, "Menu", tint = cs.onSurface)
        }
    }
}

private fun pathIcon(name: String, d: String): ImageVector =
    ImageVector.Builder(name, 24.dp, 24.dp, 24f, 24f).addPath(addPathNodes(d), fill = SolidColor(Color.Black)).build()

private val StarOutline = pathIcon(
    "StarOutline",
    "M22,9.24l-7.19,-0.62L12,2 9.19,8.63 2,9.24l5.46,4.73L5.82,21 12,17.27 18.18,21l-1.63,-7.03L22,9.24zM12,15.4l-3.76,2.27 1,-4.28 -3.32,-2.88 4.38,-0.38L12,6.1l1.71,4.04 4.38,0.38 -3.32,2.88 1,4.28L12,15.4z"
)

private val PrintIcon = pathIcon(
    "Print",
    "M19,8H5c-1.66,0 -3,1.34 -3,3v6h4v4h12v-4h4v-6c0,-1.66 -1.34,-3 -3,-3zM16,19H8v-5h8v5zM19,12c-0.55,0 -1,-0.45 -1,-1s0.45,-1 1,-1 1,0.45 1,1 -0.45,1 -1,1zM18,3H6v4h12V3z"
)

@Composable
private fun BarButton(modifier: Modifier, enabled: Boolean, onClick: () -> Unit, content: @Composable () -> Unit) {
    Box(
        modifier.fillMaxHeight().clickable(enabled = enabled, onClick = onClick),
        contentAlignment = Alignment.Center
    ) { content() }
}

@Composable
private fun MenuItem(icon: ImageVector, label: String, onClick: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 24.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(icon, null, tint = cs.onSurfaceVariant, modifier = Modifier.size(22.dp))
        Spacer(Modifier.width(20.dp))
        Text(label, color = cs.onSurface, fontSize = 16.sp)
    }
}

@Composable
private fun MenuSheet(b: Browser, tab: Tab) {
    val cs = MaterialTheme.colorScheme
    val dark = isSystemInDarkTheme()
    ModalBottomSheet(onDismissRequest = { b.menuOpen = false }, containerColor = cs.surface, contentColor = cs.onSurface) {
        Column(Modifier.padding(bottom = 20.dp).verticalScroll(rememberScrollState())) {
            MenuItem(Icons.Filled.Add, "New tab") { b.menuOpen = false; b.newTab(); b.focusAddress() }
            MenuItem(Icons.Filled.Lock, "New private tab") { b.menuOpen = false; b.newPrivateTab() }
            MenuItem(Icons.Filled.Star, "Bookmarks") { b.menuOpen = false; b.screen = Screen.Bookmarks }
            MenuItem(Icons.Filled.DateRange, "History") { b.menuOpen = false; b.screen = Screen.History }
            Row(
                Modifier.fillMaxWidth().clickable { b.prefs.bookmarksBar = !b.prefs.bookmarksBar }.padding(horizontal = 24.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(Icons.Filled.Star, null, tint = cs.onSurfaceVariant, modifier = Modifier.size(22.dp))
                Spacer(Modifier.width(20.dp))
                Text("Bookmarks bar", Modifier.weight(1f), color = cs.onSurface, fontSize = 16.sp)
                Switch(checked = b.prefs.bookmarksBar, onCheckedChange = { b.prefs.bookmarksBar = it })
            }
            if (!tab.home) {
                MenuItem(Icons.Filled.Share, "Share page") { b.menuOpen = false; b.share(tab.url) }
                MenuItem(Icons.Filled.Search, "Find in page") { b.menuOpen = false; b.findOpen = true }
                MenuItem(ReaderIcon, if (tab.readerOf != null) "Leave reader view" else "Reader view") { b.menuOpen = false; b.toggleReader(tab) }
                MenuItem(PipIcon, "Picture-in-picture") { b.menuOpen = false; b.activity.enterPip() }
                MenuItem(Icons.Filled.Clear, "Hide an element…") { b.menuOpen = false; b.startPicker(tab) }
                MenuItem(PrintIcon, "Print or save as PDF") { b.menuOpen = false; b.print(tab) }
                Row(
                    Modifier.fillMaxWidth().clickable { b.toggleDesktop(tab) }.padding(horizontal = 24.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(Icons.Filled.List, null, tint = cs.onSurfaceVariant, modifier = Modifier.size(22.dp))
                    Spacer(Modifier.width(20.dp))
                    Text("Desktop site", Modifier.weight(1f), color = cs.onSurface, fontSize = 16.sp)
                    Switch(checked = tab.desktop, onCheckedChange = { b.toggleDesktop(tab) })
                }
            }
            MenuItem(FireIcon, "Fire: close tabs, erase everything") { b.menuOpen = false; b.fireAsk = true }
            MenuItem(Icons.Filled.Settings, "Settings") { b.menuOpen = false; b.screen = Screen.Settings }
            MenuItem(Icons.Filled.Info, if (dark) "Switch to Day" else "Switch to Night") {
                b.menuOpen = false
                b.activity.applyTheme(if (dark) "day" else "night")
            }
        }
    }
}

@Composable
private fun ShieldSheet(b: Browser, tab: Tab) {
    val cs = MaterialTheme.colorScheme
    @Suppress("UNUSED_VARIABLE") val v = b.prefs.allowVersion.intValue
    ModalBottomSheet(onDismissRequest = { b.shieldOpen = false }, containerColor = cs.surface, contentColor = cs.onSurface) {
        Column(Modifier.padding(horizontal = 24.dp).padding(bottom = 28.dp)) {
            if (tab.home) {
                Text("Hush", fontSize = 20.sp, fontWeight = FontWeight.Medium)
                Spacer(Modifier.height(6.dp))
                Text("${"%,d".format(b.blocker.count)} domains on the blocklist.", color = cs.onSurfaceVariant)
                Text("${"%,d".format(b.prefs.blockedTotal)} requests blocked so far.", color = cs.onSurfaceVariant)
            } else {
                val host = tab.pageHost ?: UrlUtil.displayHost(tab.url)
                Text(host, fontSize = 20.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Spacer(Modifier.height(4.dp))
                Text(
                    if (tab.secure) "Secure connection (https)" else "Not secure — anyone on the network can read this page",
                    color = if (tab.secure) cs.primary else cs.error
                )
                Spacer(Modifier.height(12.dp))
                Text("${tab.blocked} ads and trackers blocked on this page", color = cs.onSurface)
                Text("${"%,d".format(b.prefs.blockedTotal)} in total", color = cs.onSurfaceVariant, fontSize = 13.sp)
                val hosts = tab.blockedHosts.sorted()
                if (hosts.isNotEmpty()) {
                    Spacer(Modifier.height(6.dp))
                    Text(
                        hosts.take(12).joinToString("\n") + if (hosts.size > 12) "\n… and ${hosts.size - 12} more" else "",
                        color = cs.onSurfaceVariant, fontSize = 12.sp, fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace
                    )
                }
                Spacer(Modifier.height(8.dp))
                val allowed = b.prefs.isAllowed(tab.pageHost)
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Block on this site", fontSize = 16.sp)
                        Text("Turn off if a page doesn't work", color = cs.onSurfaceVariant, fontSize = 12.sp)
                    }
                    Switch(checked = !allowed, onCheckedChange = { on ->
                        b.shieldOpen = false
                        b.setSiteAllowed(tab, !on)
                    })
                }
                val hiddenHere = b.hiddenCount(tab.pageHost)
                if (hiddenHere > 0) {
                    Spacer(Modifier.height(8.dp))
                    Text("You hid $hiddenHere element${if (hiddenHere == 1) "" else "s"} on this site.", color = cs.onSurfaceVariant, fontSize = 13.sp)
                    TextButton(onClick = { b.shieldOpen = false; tab.pageHost?.let { b.unhide(it) }; b.reload(tab) }, contentPadding = PaddingValues(0.dp)) { Text("Show hidden elements again") }
                }
                TextButton(onClick = { b.shieldOpen = false; b.startPicker(tab) }, contentPadding = PaddingValues(0.dp)) { Text("Hide an element on this site…") }
                TextButton(onClick = { b.shieldOpen = false; b.forgetSite(tab) }, contentPadding = PaddingValues(0.dp)) { Text("Forget this site") }
                TextButton(onClick = { b.shieldOpen = false; b.screen = Screen.Log }, contentPadding = PaddingValues(0.dp)) { Text("Open site log") }
            }
        }
    }
}

// ------------------------------------------------------------------------------------ tabs

@Composable
fun ScreenHeader(title: String, onBack: () -> Unit, actions: @Composable RowScope.() -> Unit = {}) {
    val cs = MaterialTheme.colorScheme
    Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        IconButton(onClick = onBack) { Icon(Icons.Filled.ArrowBack, "Back", tint = cs.onBackground) }
        Text(title, Modifier.weight(1f), fontSize = 20.sp, fontWeight = FontWeight.Medium, color = cs.onBackground, maxLines = 1)
        actions()
    }
}

@Composable
private fun TabsScreen(b: Browser) {
    val cs = MaterialTheme.colorScheme
    Column(Modifier.fillMaxSize()) {
        ScreenHeader("${b.tabs.size} ${if (b.tabs.size == 1) "tab" else "tabs"}", { b.screen = Screen.Browser }) {
            TextButton(onClick = { b.closeAllTabs() }) { Text("Close all", color = cs.onSurfaceVariant) }
            IconButton(onClick = { b.newTab(); b.focusAddress() }) { Icon(Icons.Filled.Add, "New tab", tint = cs.primary) }
        }
        LazyVerticalGrid(
            columns = GridCells.Adaptive(160.dp),
            contentPadding = PaddingValues(12.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            items(b.tabs.toList(), key = { it.id }) { t ->
                val selected = t.id == b.currentId
                Surface(
                    onClick = { b.select(t) },
                    shape = RoundedCornerShape(16.dp),
                    color = cs.surface,
                    border = BorderStroke(if (selected) 2.dp else 1.dp, if (selected) cs.primary else cs.outlineVariant),
                    modifier = Modifier.height(96.dp)
                ) {
                    Column(Modifier.padding(start = 14.dp, top = 6.dp, end = 4.dp, bottom = 10.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                t.label, Modifier.weight(1f).alpha(if (t.sleeping) 0.55f else 1f),
                                color = cs.onSurface, fontWeight = FontWeight.Medium, fontSize = 14.sp, maxLines = 2, overflow = TextOverflow.Ellipsis
                            )
                            IconButton(onClick = { b.closeTab(t) }, modifier = Modifier.size(32.dp)) {
                                Icon(Icons.Filled.Close, "Close tab", tint = cs.onSurfaceVariant, modifier = Modifier.size(18.dp))
                            }
                        }
                        Spacer(Modifier.weight(1f))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            if (t.isPrivate) {
                                Text("Private", color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Medium,
                                    modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(PrivateColor).padding(horizontal = 6.dp, vertical = 1.dp))
                                Spacer(Modifier.width(6.dp))
                            }
                            Text(
                                if (t.home) "" else if (t.sleeping) "Sleeping · " + UrlUtil.displayHost(t.pendingUrl ?: t.url) else UrlUtil.displayHost(t.url),
                                color = cs.onSurfaceVariant, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
            }
        }
    }
}

// ------------------------------------------------------------------------------------ bookmarks and history

@Composable
private fun SearchBox(value: String, onChange: (String) -> Unit, hint: String) {
    val cs = MaterialTheme.colorScheme
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp).height(44.dp).clip(RoundedCornerShape(22.dp)).background(cs.surfaceVariant).padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(Icons.Filled.Search, null, tint = cs.onSurfaceVariant, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(10.dp))
        Box(Modifier.weight(1f)) {
            if (value.isEmpty()) Text(hint, color = cs.onSurfaceVariant, fontSize = 15.sp)
            BasicTextField(
                value = value, onValueChange = onChange, singleLine = true,
                textStyle = TextStyle(color = cs.onSurface, fontSize = 15.sp), cursorBrush = SolidColor(cs.primary),
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}

@Composable
private fun BookmarksScreen(b: Browser) {
    val cs = MaterialTheme.colorScheme
    var query by remember { mutableStateOf("") }
    var editing by remember { mutableStateOf<Bookmark?>(null) }
    var more by remember { mutableStateOf(false) }
    var importing by remember { mutableStateOf(false) }
    var renaming by remember { mutableStateOf<String?>(null) }
    var deleting by remember { mutableStateOf<String?>(null) }
    if (importing) ImportDialog(b) { importing = false }
    Column(Modifier.fillMaxSize()) {
        ScreenHeader("Bookmarks", { b.screen = Screen.Browser }) {
            IconButton(onClick = { b.syncNow() }, enabled = !b.busy) { Icon(Icons.Filled.Refresh, "Sync", tint = cs.onBackground) }
            Box {
                IconButton(onClick = { more = true }) { Icon(Icons.Filled.MoreVert, "More", tint = cs.onBackground) }
                DropdownMenu(expanded = more, onDismissRequest = { more = false }) {
                    DropdownMenuItem(text = { Text("Import from another browser") }, onClick = { more = false; importing = true })
                    DropdownMenuItem(text = { Text("Export bookmarks file") }, onClick = { more = false; b.activity.exportBookmarks() })
                }
            }
        }
        SearchBox(query, { query = it }, "Search bookmarks")
        val list = b.bookmarks.visible().filter { query.isBlank() || it.title.contains(query, true) || it.url.contains(query, true) }
        if (list.isEmpty()) {
            Box(Modifier.fillMaxSize().padding(32.dp), contentAlignment = Alignment.Center) {
                Text(
                    if (query.isBlank()) "No bookmarks yet.\nTap the star in the toolbar while on a page." else "Nothing matches.",
                    color = cs.onSurfaceVariant, textAlign = TextAlign.Center
                )
            }
        } else {
            val open = remember(b.prefs.expandedFolders) {
                try { org.json.JSONArray(b.prefs.expandedFolders).let { a -> (0 until a.length()).map { a.getString(it) }.toSet() } } catch (e: Exception) { emptySet() }
            }
            fun toggle(path: String) {
                val next = if (path in open) open - path else open + path
                b.prefs.expandedFolders = org.json.JSONArray(next.toList()).toString()
            }
            val rows = remember(list, open, query) { if (query.isBlank()) bookmarkTree(list, open) else list.map { MarkNode(it, 0, true) } }
            LazyColumn(Modifier.fillMaxSize()) {
                items(rows, key = { r -> if (r is FolderNode) "f:" + r.path else "b:" + (r as MarkNode).mark.id }) { r ->
                    when (r) {
                        is FolderNode -> FolderLine(b, r, onToggle = { toggle(r.path) }, onRename = { renaming = r.path }, onDelete = { deleting = r.path })
                        is MarkNode -> {
                            val m = r.mark
                            Row(
                                Modifier.fillMaxWidth().clickable {
                                    b.screen = Screen.Browser
                                    b.current?.let { t -> b.navigate(t, m.url) }
                                }.padding(start = (20 + r.depth * 20).dp, top = 6.dp, bottom = 6.dp, end = 4.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Box(Modifier.size(26.dp).clip(CircleShape).background(cs.primaryContainer), contentAlignment = Alignment.Center) {
                                    Text(m.title.take(1).uppercase(), fontSize = 12.sp, color = cs.onPrimaryContainer, fontWeight = FontWeight.Medium)
                                }
                                Spacer(Modifier.width(12.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(m.title, color = cs.onBackground, fontSize = 16.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    val sub = if (r.showFolder && m.folder.isNotEmpty()) UrlUtil.displayHost(m.url) + "  ·  " + m.folder.replace("/", " › ") else UrlUtil.displayHost(m.url)
                                    Text(sub, color = cs.onSurfaceVariant, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                                IconButton(onClick = { editing = m }) { Icon(Icons.Filled.Edit, "Edit", tint = cs.onSurfaceVariant, modifier = Modifier.size(20.dp)) }
                            }
                        }
                    }
                }
            }
        }
    }
    renaming?.let { path ->
        TextDialog("Rename folder", BookmarkStore.lastSegment(path), false, { name ->
            if (name.isNotBlank()) {
                val to = BookmarkStore.joinFolder(path.substringBeforeLast('/', ""), name)
                b.bookmarks.renameFolder(path, name)
                val a = try { org.json.JSONArray(b.prefs.expandedFolders) } catch (e: Exception) { org.json.JSONArray() }
                val moved = (0 until a.length()).map { a.getString(it) }.map { if (it == path || it.startsWith("$path/")) to + it.substring(path.length) else it }
                b.prefs.expandedFolders = org.json.JSONArray(moved).toString()
            }
        }, { renaming = null })
    }
    deleting?.let { path ->
        val n = b.bookmarks.under(path).size
        AlertDialog(
            onDismissRequest = { deleting = null },
            containerColor = cs.surface,
            title = { Text("Delete folder") },
            text = { Text("Delete “${BookmarkStore.lastSegment(path)}” and the $n bookmark${if (n == 1) "" else "s"} in it?", color = cs.onSurfaceVariant) },
            confirmButton = { TextButton(onClick = { b.bookmarks.deleteFolder(path); deleting = null }) { Text("Delete", color = cs.error) } },
            dismissButton = { TextButton(onClick = { deleting = null }) { Text("Cancel") } }
        )
    }
    editing?.let { m ->
        var title by remember(m.id) { mutableStateOf(m.title) }
        var url by remember(m.id) { mutableStateOf(m.url) }
        var folder by remember(m.id) { mutableStateOf(m.folder) }
        AlertDialog(
            onDismissRequest = { editing = null },
            containerColor = cs.surface,
            title = { Text("Edit bookmark") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(title, { title = it }, label = { Text("Title") }, singleLine = true)
                    OutlinedTextField(url, { url = it }, label = { Text("Address") }, singleLine = true)
                    OutlinedTextField(folder, { folder = it }, label = { Text("Folder (optional)") }, singleLine = true,
                        supportingText = { Text("Travel/Portugal puts it in a folder inside a folder") })
                }
            },
            confirmButton = {
                TextButton(onClick = { b.bookmarks.update(m.id, title.trim(), url.trim(), folder.trim()); editing = null }) { Text("Save") }
            },
            dismissButton = {
                Row {
                    TextButton(onClick = { b.bookmarks.remove(m.id); editing = null }) { Text("Delete", color = cs.error) }
                    TextButton(onClick = { editing = null }) { Text("Cancel") }
                }
            }
        )
    }
}

@Composable
private fun HistoryScreen(b: Browser) {
    val cs = MaterialTheme.colorScheme
    var query by remember { mutableStateOf("") }
    val fmt = remember { SimpleDateFormat("dd/MM  HH:mm", Locale.getDefault()) }
    Column(Modifier.fillMaxSize()) {
        ScreenHeader("History", { b.screen = Screen.Browser }) {
            TextButton(onClick = { b.history.clear() }) { Text("Clear", color = cs.onSurfaceVariant) }
        }
        SearchBox(query, { query = it }, "Search history")
        val list = b.history.items.filter { query.isBlank() || it.title.contains(query, true) || it.url.contains(query, true) }.take(300)
        if (list.isEmpty()) {
            Box(Modifier.fillMaxSize().padding(32.dp), contentAlignment = Alignment.Center) {
                Text("Nothing here.", color = cs.onSurfaceVariant)
            }
        } else {
            LazyColumn(Modifier.fillMaxSize()) {
                items(list) { e ->
                    Row(
                        Modifier.fillMaxWidth().clickable {
                            b.screen = Screen.Browser
                            b.current?.let { t -> b.navigate(t, e.url) }
                        }.padding(start = 20.dp, top = 8.dp, bottom = 8.dp, end = 8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(e.title.ifBlank { UrlUtil.displayHost(e.url) }, color = cs.onBackground, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text("${UrlUtil.displayHost(e.url)}  ·  ${fmt.format(Date(e.time))}", color = cs.onSurfaceVariant, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        IconButton(onClick = { b.history.remove(e) }) { Icon(Icons.Filled.Close, "Remove", tint = cs.onSurfaceVariant, modifier = Modifier.size(18.dp)) }
                    }
                }
            }
        }
    }
}

// ------------------------------------------------------------------------------------ settings

@Composable
private fun SectionTitle(text: String) {
    Text(text, Modifier.padding(start = 20.dp, top = 24.dp, bottom = 6.dp), color = MaterialTheme.colorScheme.primary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
}

@Composable
private fun SwitchRow(title: String, sub: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    val cs = MaterialTheme.colorScheme
    Row(
        Modifier.fillMaxWidth().clickable { onChange(!checked) }.padding(horizontal = 20.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(Modifier.weight(1f).padding(end = 12.dp)) {
            Text(title, color = cs.onBackground, fontSize = 16.sp)
            if (sub.isNotEmpty()) Text(sub, color = cs.onSurfaceVariant, fontSize = 13.sp)
        }
        Switch(checked = checked, onCheckedChange = onChange)
    }
}

@Composable
private fun ValueRow(title: String, value: String, onClick: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 20.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(title, Modifier.weight(1f), color = cs.onBackground, fontSize = 16.sp)
        Text(value, color = cs.onSurfaceVariant, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.widthIn(max = 180.dp))
    }
}

@Composable
private fun ActionRow(title: String, sub: String = "", enabled: Boolean = true, onClick: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    Column(Modifier.fillMaxWidth().clickable(enabled = enabled, onClick = onClick).padding(horizontal = 20.dp, vertical = 12.dp)) {
        Text(title, color = if (enabled) cs.onBackground else cs.onSurfaceVariant, fontSize = 16.sp)
        if (sub.isNotEmpty()) Text(sub, color = cs.onSurfaceVariant, fontSize = 13.sp)
    }
}

@Composable
private fun ChoiceDialog(title: String, options: List<Pair<String, String>>, selected: String, onPick: (String) -> Unit, onDismiss: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = cs.surface,
        title = { Text(title) },
        text = {
            Column {
                for ((id, label) in options) {
                    Row(
                        Modifier.fillMaxWidth().clickable { onPick(id); onDismiss() }.padding(vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        RadioButton(selected = id == selected, onClick = { onPick(id); onDismiss() })
                        Text(label, fontSize = 16.sp)
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Close") } }
    )
}

@Composable
private fun TextDialog(title: String, initial: String, secret: Boolean, onSave: (String) -> Unit, onDismiss: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    var text by remember { mutableStateOf(initial) }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = cs.surface,
        title = { Text(title) },
        text = {
            OutlinedTextField(
                text, { text = it }, singleLine = true,
                visualTransformation = if (secret) PasswordVisualTransformation() else VisualTransformation.None
            )
        },
        confirmButton = { TextButton(onClick = { onSave(text.trim()); onDismiss() }) { Text("Save") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } }
    )
}

@Composable
private fun SettingsScreen(b: Browser) {
    val cs = MaterialTheme.colorScheme
    val p = b.prefs
    var dialog by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize()) {
        ScreenHeader("Settings", { b.screen = Screen.Browser })
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(bottom = 32.dp)) {
            SectionTitle("PRIVACY")
            SwitchRow("Block ads and trackers", "${"%,d".format(b.blocker.count)} domains · ${p.blocklistInfo.ifBlank { "built-in list" }}", p.blockTrackers) { p.blockTrackers = it }
            SwitchRow("HTTPS only", "Open secure versions of sites; ask before using plain http", p.httpsOnly) { p.httpsOnly = it }
            SwitchRow("Remove tracking from links", "Strips utm_*, fbclid, gclid and similar from addresses", p.stripParams) { p.stripParams = it }
            ActionRow("Update blocklist", "Downloads the newest public list from GitHub", enabled = !b.busy) { b.updateBlocklist() }
            SwitchRow("Hide leftover ad boxes", "Hides the empty spaces ads leave behind (EasyList ${b.filters.version})", p.hideAds) { p.hideAds = it; b.refreshContentScripts() }
            SwitchRow("Reject cookie banners", "Answers “Reject all” or “Only necessary” for you, and hides the banner", p.rejectCookies) { p.rejectCookies = it; b.refreshContentScripts() }
            SwitchRow("Clear everything when Hush closes", "Cookies, site data, cache and history", p.clearOnExit) { p.clearOnExit = it }
            ActionRow("Clear browsing data now", "Cookies, site data, cache and history") { b.clearBrowsingData() }

            SectionTitle("BROWSING")
            ValueRow("Search engine", Engine.byId(p.engine).label) { dialog = "engine" }
            SwitchRow("Desktop sites by default", "New tabs ask sites for the desktop version", p.desktopDefault) { p.desktopDefault = it }
            ActionRow("Make Hush the default browser", "Opens Android's default apps screen") { b.activity.openDefaultBrowserSettings() }

            SectionTitle("TABS")
            ValueRow("Put unused tabs to sleep after", sleepLabel(p.sleepMinutes)) { dialog = "sleep" }
            ActionRow("Hidden elements", b.hiddenSites().let { if (it.isEmpty()) "Nothing hidden yet" else "${it.size} site${if (it.size == 1) "" else "s"} · tap to show them again" }) { dialog = "hidden" }

            SectionTitle("APPEARANCE")
            ValueRow("Theme", when (p.theme) { "day" -> "Day"; "night" -> "Night"; else -> "Follow phone" }) { dialog = "theme" }
            SwitchRow("Bookmarks bar", "Your bookmarks and folders in a row under the address bar", p.bookmarksBar) { p.bookmarksBar = it }
            SwitchRow("Darken web pages in Night mode", "For pages that don't have their own dark design", p.darkPages) {
                p.darkPages = it
                b.applyDarkEverywhere()
            }

            SectionTitle("BOOKMARK SYNC")
            ValueRow("GitHub token", if (p.gistToken.isBlank()) "Not set" else "••••••••") { dialog = "token" }
            ValueRow("Sync gist ID", p.gistId.ifBlank { "Created on first sync" }) { dialog = "gist" }
            ValueRow("Passphrase", if (p.syncPass.isBlank()) "Off — bookmarks are stored as plain text in the gist" else "On — encrypted end-to-end") { dialog = "pass" }
            ActionRow("Import from another browser", "From your PC through sync, or from a bookmarks file") { dialog = "import" }
            ActionRow("Sync now", if (b.syncStatus.isNotBlank()) b.syncStatus else if (p.lastSync.isNotBlank()) "Last synced ${p.lastSync}" else "Uses a secret gist in your GitHub account", enabled = !b.busy) { b.syncNow() }

            SectionTitle("TROUBLESHOOTING")
            ActionRow("Site log", "What each page opened, blocked or failed on — share it when a site won't open") { b.screen = Screen.Log }

            SectionTitle("ABOUT")
            Text(
                "Hush has no account, no analytics and no telemetry. Your tabs, bookmarks and history stay on this device. " +
                    "Hush only talks to the sites you open — and to GitHub if you press Update blocklist or Sync now.",
                Modifier.padding(horizontal = 20.dp, vertical = 8.dp), color = cs.onSurfaceVariant, fontSize = 13.sp
            )
        }
    }
    when (dialog) {
        "engine" -> ChoiceDialog("Search engine", Engine.values().map { it.id to it.label }, p.engine, { p.engine = it }, { dialog = "" })
        "theme" -> ChoiceDialog("Theme", listOf("system" to "Follow phone", "day" to "Day", "night" to "Night"), p.theme, { b.activity.applyTheme(it) }, { dialog = "" })
        "token" -> TextDialog("GitHub token (gist scope)", p.gistToken, true, { p.gistToken = it }, { dialog = "" })
        "gist" -> TextDialog("Sync gist ID", p.gistId, false, { p.gistId = it }, { dialog = "" })
        "import" -> ImportDialog(b) { dialog = "" }
        "sleep" -> ChoiceDialog(
            "Put unused tabs to sleep after",
            listOf("0" to "Never", "5" to "5 minutes", "15" to "15 minutes", "30" to "30 minutes", "60" to "1 hour", "180" to "3 hours"),
            p.sleepMinutes, { p.sleepMinutes = it }, { dialog = "" }
        )
        "pass" -> TextDialog("Sync passphrase — the same on every device (leave empty for none)", p.syncPass, true, { p.syncPass = it }, { dialog = "" })
        "hidden" -> HiddenDialog(b) { dialog = "" }
    }
}

@Composable
private fun ImportDialog(b: Browser, onDismiss: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = cs.surface,
        title = { Text("Import bookmarks") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Android keeps every browser's bookmarks private, so no app can read Chrome's or Firefox's bookmarks on this phone. Two easy ways round it:", color = cs.onSurface)
                Text("1.  On your Windows PC, open Hush → menu → Import bookmarks. It reads Chrome, Edge, Firefox, Brave, Opera and Vivaldi directly. Then tap Sync on both devices.", color = cs.onSurfaceVariant)
                Text("2.  Or export a bookmarks file (bookmarks.html) from any browser on a computer, put it on this phone, and choose it below. Chrome's own \"Bookmarks\" file works too.", color = cs.onSurfaceVariant)
                Text("Your other browser's bookmarks bar becomes Hush's bookmarks bar; everything else keeps its folder. Pages you already have are skipped.", color = cs.onSurfaceVariant, fontSize = 13.sp)
            }
        },
        confirmButton = { TextButton(onClick = { onDismiss(); b.activity.importBookmarks() }) { Text("Choose file") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Close") } }
    )
}

@Composable
private fun LogScreen(b: Browser) {
    val cs = MaterialTheme.colorScheme
    @Suppress("UNUSED_VARIABLE") val v = SiteLog.version.intValue
    val lines = remember(v) { SiteLog.snapshot() }
    val state = rememberLazyListState()
    LaunchedEffect(Unit) { if (lines.isNotEmpty()) state.scrollToItem(lines.size - 1) }
    Column(Modifier.fillMaxSize()) {
        ScreenHeader("Site log", { b.screen = Screen.Settings }) {
            IconButton(onClick = { b.shareLog() }) { Icon(Icons.Filled.Share, "Share", tint = cs.onBackground) }
            var more by remember { mutableStateOf(false) }
            Box {
                IconButton(onClick = { more = true }) { Icon(Icons.Filled.MoreVert, "More", tint = cs.onBackground) }
                DropdownMenu(expanded = more, onDismissRequest = { more = false }) {
                    DropdownMenuItem(text = { Text("Copy") }, onClick = { more = false; b.copyLog() })
                    DropdownMenuItem(text = { Text("Clear") }, onClick = { more = false; SiteLog.clear() })
                }
            }
        }
        Text(
            "Every page Hush opens, what it upgraded to https or blocked, and the exact error when something fails. Newest at the bottom. It stays on this phone until you share it.",
            Modifier.padding(horizontal = 20.dp, vertical = 4.dp), color = cs.onSurfaceVariant, fontSize = 13.sp
        )
        LazyColumn(Modifier.fillMaxSize().padding(horizontal = 12.dp), state = state) {
            items(lines.size) { i ->
                val line = lines[i]
                val bad = line.contains(" ERROR ") || line.contains(" CERT ") || line.contains(" CRASH ") || line.contains(" HTTP 4") || line.contains(" HTTP 5") || line.contains(" HTTPS ")
                Text(
                    line,
                    color = if (bad) cs.error else if (line.contains(" BLOCKED ")) cs.onSurfaceVariant else cs.onBackground,
                    fontSize = 11.sp,
                    lineHeight = 15.sp,
                    fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace,
                    modifier = Modifier.padding(vertical = 2.dp)
                )
            }
        }
    }
}

@Composable
private fun SearchWithDialog(b: Browser, text: String) {
    val cs = MaterialTheme.colorScheme
    val tab = b.current
    fun go(url: String) {
        b.searchPick = null
        b.newTab(url, parent = tab)
    }
    AlertDialog(
        onDismissRequest = { b.searchPick = null },
        containerColor = cs.surface,
        title = { Text("Search with", fontSize = 20.sp) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                Text("“${if (text.length > 60) text.take(60) + "…" else text}”", color = cs.onSurfaceVariant, fontSize = 14.sp, modifier = Modifier.padding(bottom = 8.dp))
                for (e in Engine.values()) {
                    Text(e.label, color = cs.onSurface, fontSize = 16.sp, modifier = Modifier.fillMaxWidth().clickable { go(e.searchUrl(text)) }.padding(vertical = 12.dp))
                }
                HorizontalDivider(Modifier.padding(vertical = 4.dp))
                for (site in SearchSite.values()) {
                    Text(site.label, color = cs.onSurface, fontSize = 16.sp, modifier = Modifier.fillMaxWidth().clickable { go(site.searchUrl(text)) }.padding(vertical = 12.dp))
                }
            }
        },
        confirmButton = {},
        dismissButton = { TextButton(onClick = { b.searchPick = null }) { Text("Cancel") } }
    )
}

private val PrivateColor = Color(0xFF7E5FC4)

private fun sleepLabel(v: String) = when (v) {
    "0" -> "Never"; "5" -> "5 minutes"; "15" -> "15 minutes"; "60" -> "1 hour"; "180" -> "3 hours"; else -> "30 minutes"
}

private val ReaderIcon = pathIcon(
    "Reader",
    "M21,5c-1.11,-0.35 -2.33,-0.5 -3.5,-0.5 -1.95,0 -4.05,0.4 -5.5,1.5 -1.45,-1.1 -3.55,-1.5 -5.5,-1.5S2.45,4.9 1,6v14.65c0,0.25 0.25,0.5 0.5,0.5 0.1,0 0.15,-0.05 0.25,-0.05C3.1,20.45 5.05,20 6.5,20c1.95,0 4.05,0.4 5.5,1.5 1.35,-0.85 3.8,-1.5 5.5,-1.5 1.65,0 3.35,0.3 4.75,1.05 0.1,0.05 0.15,0.05 0.25,0.05 0.25,0 0.5,-0.25 0.5,-0.5V6c-0.6,-0.45 -1.25,-0.75 -2,-1zM21,18.5c-1.1,-0.35 -2.3,-0.5 -3.5,-0.5 -1.7,0 -4.15,0.65 -5.5,1.5V8c1.35,-0.85 3.8,-1.5 5.5,-1.5 1.2,0 2.4,0.15 3.5,0.5v11.5z"
)

private val PipIcon = pathIcon(
    "Pip",
    "M19,7h-8v6h8L19,7zM21,3L3,3c-1.1,0 -2,0.9 -2,2v14c0,1.1 0.9,1.98 2,1.98h18c1.1,0 2,-0.88 2,-1.98L23,5c0,-1.1 -0.9,-2 -2,-2zM21,19.01L3,19.01L3,4.98h18v14.03z"
)

private val FireIcon = pathIcon(
    "Fire",
    "M13.5,0.67s0.74,2.65 0.74,4.8c0,2.06 -1.35,3.73 -3.41,3.73 -2.07,0 -3.63,-1.67 -3.63,-3.73l0.03,-0.36C5.21,7.51 4,10.62 4,14c0,4.42 3.58,8 8,8s8,-3.58 8,-8C20,8.61 17.41,3.8 13.5,0.67zM11.71,19c-1.78,0 -3.22,-1.4 -3.22,-3.14 0,-1.62 1.05,-2.76 2.81,-3.12 1.77,-0.36 3.6,-1.21 4.62,-2.58 0.39,1.29 0.59,2.65 0.59,4.04 0,2.65 -2.15,4.8 -4.8,4.8z"
)

@Composable
private fun FireDialog(b: Browser) {
    val cs = MaterialTheme.colorScheme
    AlertDialog(
        onDismissRequest = { b.fireAsk = false },
        containerColor = cs.surface,
        title = { Text("Fire") },
        text = { Text("Close every tab and erase all history, cookies, cache, saved site data and the site log? Your bookmarks and settings are kept.", color = cs.onSurfaceVariant) },
        confirmButton = { TextButton(onClick = { b.fireAsk = false; b.fire() }) { Text("Erase everything", color = cs.error) } },
        dismissButton = { TextButton(onClick = { b.fireAsk = false }) { Text("Cancel") } }
    )
}

@Composable
private fun HiddenDialog(b: Browser, onDismiss: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    var tick by remember { mutableIntStateOf(0) }
    val sites = remember(tick) { b.hiddenSites() }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = cs.surface,
        title = { Text("Hidden elements") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                if (sites.isEmpty()) Text("Nothing hidden yet. Use the shield or the menu → Hide an element… on any page.", color = cs.onSurfaceVariant)
                for ((site, n) in sites) {
                    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(site, color = cs.onSurface, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text("$n hidden", color = cs.onSurfaceVariant, fontSize = 12.sp)
                        }
                        TextButton(onClick = { b.unhide(site); tick++ }) { Text("Show again") }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Done") } }
    )
}

// ------------------------------------------------------------------------------------ bookmark folders

private sealed interface TreeNode
private data class FolderNode(val path: String, val depth: Int, val open: Boolean, val count: Int) : TreeNode
private data class MarkNode(val mark: Bookmark, val depth: Int, val showFolder: Boolean = false) : TreeNode

/** Folders and bookmarks in your own order; a folder sits where its first bookmark is. */
private fun bookmarkTree(live: List<Bookmark>, open: Set<String>): List<TreeNode> {
    val rows = ArrayList<TreeNode>()
    fun level(path: String, depth: Int) {
        val seen = HashSet<String>()
        for (m in live) {
            if (m.folder == path) rows.add(MarkNode(m, depth))
            else {
                val child = BookmarkStore.childOf(path, m.folder) ?: continue
                if (!seen.add(child)) continue
                val isOpen = child in open
                rows.add(FolderNode(child, depth, isOpen, live.count { it.folder == child || BookmarkStore.isUnder(child, it.folder) }))
                if (isOpen) level(child, depth + 1)
            }
        }
    }
    level("", 0)
    return rows
}

private val FolderIcon = pathIcon(
    "Folder",
    "M10,4H4c-1.1,0 -1.99,0.9 -1.99,2L2,18c0,1.1 0.9,2 2,2h16c1.1,0 2,-0.9 2,-2V8c0,-1.1 -0.9,-2 -2,-2h-8l-2,-2z"
)

@Composable
private fun FolderLine(b: Browser, r: FolderNode, onToggle: () -> Unit, onRename: () -> Unit, onDelete: () -> Unit) {
    val cs = MaterialTheme.colorScheme
    var menu by remember { mutableStateOf(false) }
    Box {
        Row(
            Modifier.fillMaxWidth().combinedClickable(onClick = onToggle, onLongClick = { menu = true })
                .padding(start = (12 + r.depth * 20).dp, top = 10.dp, bottom = 10.dp, end = 16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(if (r.open) Icons.Filled.KeyboardArrowDown else Icons.Filled.KeyboardArrowRight, null, tint = cs.onSurfaceVariant, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(4.dp))
            Icon(FolderIcon, null, tint = cs.primary, modifier = Modifier.size(22.dp))
            Spacer(Modifier.width(12.dp))
            Text(BookmarkStore.lastSegment(r.path), Modifier.weight(1f), color = cs.onBackground, fontSize = 16.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text("${r.count}", color = cs.onSurfaceVariant, fontSize = 13.sp)
        }
        DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
            DropdownMenuItem(text = { Text("Open all in new tabs") }, onClick = {
                menu = false
                b.bookmarks.under(r.path).filter { it.folder == r.path }.forEachIndexed { i, m -> b.newTab(m.url, activate = i == 0) }
                b.screen = Screen.Browser
            })
            DropdownMenuItem(text = { Text("Rename folder") }, onClick = { menu = false; onRename() })
            DropdownMenuItem(text = { Text("Delete folder", color = cs.error) }, onClick = { menu = false; onDelete() })
        }
    }
}
