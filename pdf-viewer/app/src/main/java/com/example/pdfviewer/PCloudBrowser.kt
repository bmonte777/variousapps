package com.example.pdfviewer

import android.text.format.Formatter
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.DateFormat
import java.util.Date

/**
 * Full-screen pCloud picker: sign in once, then browse folders and pick a PDF.
 * [onOpen] gets the chosen PDF and the folder it is in (the viewer downloads it).
 */
@Composable
fun PCloudBrowser(cloud: PCloud, onDismiss: () -> Unit, onOpen: (CloudItem, Long) -> Unit) {
    var signedIn by remember { mutableStateOf(cloud.signedIn) }
    var notice by remember { mutableStateOf<String?>(null) }
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false),
    ) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surface) {
            if (signedIn) {
                FolderPane(
                    cloud = cloud,
                    onDismiss = onDismiss,
                    onOpen = onOpen,
                    onSignedOut = { message ->
                        notice = message
                        signedIn = false
                    },
                )
            } else {
                SignInPane(cloud, notice, onDismiss) {
                    notice = null
                    signedIn = true
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SignInPane(cloud: PCloud, notice: String?, onDismiss: () -> Unit, onSignedIn: () -> Unit) {
    val scope = rememberCoroutineScope()
    var email by remember { mutableStateOf(cloud.email.orEmpty()) }
    var password by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var needed by remember { mutableStateOf<CodeNeeded?>(null) }
    var working by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf(notice) }
    var info by remember { mutableStateOf<String?>(null) }

    fun handle(result: Result<Unit>) {
        result.onSuccess {
            password = ""
            onSignedIn()
        }.onFailure { e ->
            when (e) {
                is CodeNeeded -> {
                    needed = e
                    code = ""
                    error = if (e.rejected) "pCloud didn't accept that code (${e.pcloudMessage}). Check it, or send a new one." else null
                }
                is PCloudException -> error = when (e.code) {
                    2000 -> "Wrong e-mail or password."
                    4000 -> "Too many tries. Wait a few minutes and try again."
                    else -> "${e.message ?: "pCloud refused the sign-in."} (pCloud error ${e.code})"
                }
                else -> error = "Couldn't reach pCloud. Check the connection."
            }
        }
    }

    fun submit() {
        if (working) return
        val pending = needed
        if (pending == null && (email.isBlank() || password.isEmpty())) return
        if (pending != null && code.isBlank()) return
        working = true
        error = null
        info = null
        scope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    when {
                        pending == null -> cloud.signIn(email.trim(), password)
                        pending.tfaToken != null -> cloud.finishTwoFactor(pending, email.trim(), code)
                        else -> cloud.signIn(email.trim(), password, code, onlyHost = pending.host)
                    }
                }
            }
            working = false
            handle(result)
        }
    }

    /** Signs in again without a code, so pCloud sends a fresh one. */
    fun resend() {
        if (working) return
        working = true
        error = null
        scope.launch {
            val result = withContext(Dispatchers.IO) { runCatching { cloud.signIn(email.trim(), password, onlyHost = needed?.host) } }
            working = false
            handle(result)
            if (result.exceptionOrNull() is CodeNeeded) info = "Asked pCloud for a new code."
        }
    }

    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding()) {
        TopAppBar(
            title = { Text("pCloud") },
            navigationIcon = { IconButton(onClick = onDismiss) { Icon(Icons.Default.Close, contentDescription = "Close") } },
        )
        Column(
            Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Icon(InkIcons.Cloud, contentDescription = null, Modifier.size(56.dp), tint = MaterialTheme.colorScheme.primary)
            Text(
                if (needed == null) "Sign in to your pCloud account to open your PDFs from it."
                else if (needed?.tfaToken != null) "Your account uses two-step sign-in. Type the code from your authenticator app, text message or pCloud notification."
                else "pCloud wants to confirm it's you signing in on this device. It sends a code to your e-mail (${email.trim()}) — check your inbox and spam folder, then type the code here.",
                textAlign = TextAlign.Center,
                style = MaterialTheme.typography.bodyLarge,
            )
            val fieldWidth = Modifier.fillMaxWidth().widthIn(max = 480.dp)
            if (needed == null) {
                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it },
                    label = { Text("E-mail") },
                    singleLine = true,
                    enabled = !working,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
                    modifier = fieldWidth,
                )
                OutlinedTextField(
                    value = password,
                    onValueChange = { password = it },
                    label = { Text("Password") },
                    singleLine = true,
                    enabled = !working,
                    visualTransformation = PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
                    keyboardActions = KeyboardActions(onDone = { submit() }),
                    modifier = fieldWidth,
                )
            } else {
                OutlinedTextField(
                    value = code,
                    onValueChange = { code = it },
                    label = { Text("Code") },
                    singleLine = true,
                    enabled = !working,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Ascii, imeAction = ImeAction.Done),
                    keyboardActions = KeyboardActions(onDone = { submit() }),
                    modifier = fieldWidth,
                )
            }
            error?.let { Text(it, color = MaterialTheme.colorScheme.error, textAlign = TextAlign.Center) }
            info?.let { Text(it, color = MaterialTheme.colorScheme.primary, textAlign = TextAlign.Center) }
            if (working) {
                CircularProgressIndicator()
            } else {
                Button(onClick = ::submit, modifier = fieldWidth) { Text(if (needed == null) "Sign in" else "Confirm") }
                if (needed != null) {
                    TextButton(onClick = ::resend) { Text("Send a new code") }
                    TextButton(onClick = { needed = null; code = ""; error = null; info = null }) { Text("Back") }
                }
            }
            Text(
                "Your password goes straight to pCloud and isn't stored; the app keeps only pCloud's sign-in key on this device.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
            )
        }
    }
}

private sealed interface Listing {
    data object Loading : Listing
    data class Failed(val message: String) : Listing
    data class Ready(val name: String, val parent: Long?, val items: List<CloudItem>) : Listing
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun FolderPane(
    cloud: PCloud,
    onDismiss: () -> Unit,
    onOpen: (CloudItem, Long) -> Unit,
    onSignedOut: (String?) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var folder by remember { mutableLongStateOf(cloud.lastFolder) }
    var reload by remember { mutableIntStateOf(0) }
    var listing by remember { mutableStateOf<Listing>(Listing.Loading) }
    var menu by remember { mutableStateOf(false) }

    LaunchedEffect(folder, reload) {
        listing = Listing.Loading
        val result = withContext(Dispatchers.IO) { runCatching { cloud.list(folder) } }
        result.onSuccess { (name, parent, items) ->
            cloud.lastFolder = folder
            listing = Listing.Ready(name, parent, items.filter { it.isFolder || it.isPdf })
        }.onFailure { e ->
            when {
                e is PCloudException && e.signedOut -> {
                    withContext(Dispatchers.IO) { cloud.signOut() }
                    onSignedOut("Your pCloud sign-in has expired. Please sign in again.")
                }
                e is PCloudException && e.code == 2005 && folder != 0L -> folder = 0L // folder deleted: start at the top
                else -> listing = Listing.Failed(
                    if (e is PCloudException) e.message ?: "pCloud error" else "Couldn't reach pCloud. Check the connection.",
                )
            }
        }
    }

    val ready = listing as? Listing.Ready
    val parent = ready?.parent
    BackHandler { if (parent != null) folder = parent else onDismiss() }

    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        TopAppBar(
            title = {
                Column {
                    Text(ready?.name ?: "pCloud", maxLines = 1, overflow = TextOverflow.Ellipsis)
                    cloud.email?.let {
                        Text(it, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
                    }
                }
            },
            navigationIcon = {
                if (parent != null) {
                    IconButton(onClick = { folder = parent }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Up one folder") }
                } else {
                    IconButton(onClick = onDismiss) { Icon(Icons.Default.Close, contentDescription = "Close") }
                }
            },
            actions = {
                IconButton(onClick = { reload++ }) { Icon(Icons.Default.Refresh, contentDescription = "Refresh") }
                Box {
                    IconButton(onClick = { menu = true }) { Icon(Icons.Default.MoreVert, contentDescription = "More") }
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                        if (folder != 0L) {
                            DropdownMenuItem(text = { Text("Go to the top folder") }, onClick = { menu = false; folder = 0L })
                        }
                        DropdownMenuItem(
                            text = { Text("Sign out of pCloud") },
                            onClick = {
                                menu = false
                                scope.launch {
                                    withContext(Dispatchers.IO) { cloud.signOut() }
                                    onSignedOut(null)
                                }
                            },
                        )
                    }
                }
            },
        )
        HorizontalDivider()
        Box(Modifier.fillMaxSize()) {
            when (val l = listing) {
                Listing.Loading -> CircularProgressIndicator(Modifier.align(Alignment.Center))
                is Listing.Failed -> Column(
                    Modifier.align(Alignment.Center).padding(32.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    Text(l.message, textAlign = TextAlign.Center)
                    Button(onClick = { reload++ }) { Text("Try again") }
                }
                is Listing.Ready -> if (l.items.isEmpty()) {
                    Text(
                        "No PDFs or folders here.",
                        Modifier.align(Alignment.Center).padding(32.dp),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                } else {
                    val dateFormat = remember { DateFormat.getDateInstance(DateFormat.MEDIUM) }
                    LazyColumn(Modifier.fillMaxSize().navigationBarsPadding()) {
                        items(l.items, key = { (if (it.isFolder) "d" else "f") + it.id }) { item ->
                            Row(
                                Modifier
                                    .fillMaxWidth()
                                    .clickable { if (item.isFolder) folder = item.id else onOpen(item, folder) }
                                    .padding(horizontal = 16.dp, vertical = 12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(16.dp),
                            ) {
                                Icon(
                                    if (item.isFolder) InkIcons.Folder else InkIcons.Pdf,
                                    contentDescription = null,
                                    tint = if (item.isFolder) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error,
                                )
                                Column(Modifier.weight(1f)) {
                                    Text(item.name, maxLines = 2, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodyLarge)
                                    if (!item.isFolder) {
                                        val date = if (item.modified > 0) " · " + dateFormat.format(Date(item.modified * 1000)) else ""
                                        Text(
                                            Formatter.formatShortFileSize(context, item.size) + date,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
