package com.bmonte.hush

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val Day = lightColorScheme(
    primary = Color(0xFF1E6F63), onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFFD6EAE5), onPrimaryContainer = Color(0xFF0E3A33),
    secondary = Color(0xFF6B6E72), onSecondary = Color(0xFFFFFFFF),
    background = Color(0xFFF7F6F3), onBackground = Color(0xFF1C1D1F),
    surface = Color(0xFFFFFFFF), onSurface = Color(0xFF1C1D1F),
    surfaceVariant = Color(0xFFEDEBE6), onSurfaceVariant = Color(0xFF6B6E72),
    surfaceContainerLow = Color(0xFFFFFFFF), surfaceContainer = Color(0xFFFFFFFF), surfaceContainerHigh = Color(0xFFFFFFFF),
    outline = Color(0xFFD6D3CC), outlineVariant = Color(0xFFE4E1DA),
    error = Color(0xFFB3261E)
)

private val Night = darkColorScheme(
    primary = Color(0xFF63C5B2), onPrimary = Color(0xFF0B1F1B),
    primaryContainer = Color(0xFF1F4A42), onPrimaryContainer = Color(0xFFCDEDE6),
    secondary = Color(0xFF9AA0A6), onSecondary = Color(0xFF111315),
    background = Color(0xFF17191B), onBackground = Color(0xFFE8E9EA),
    surface = Color(0xFF202326), onSurface = Color(0xFFE8E9EA),
    surfaceVariant = Color(0xFF2A2E32), onSurfaceVariant = Color(0xFF9AA0A6),
    surfaceContainerLow = Color(0xFF202326), surfaceContainer = Color(0xFF202326), surfaceContainerHigh = Color(0xFF202326),
    outline = Color(0xFF3A3F44), outlineVariant = Color(0xFF2E3236),
    error = Color(0xFFF2877E)
)

@Composable
fun HushTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = if (isSystemInDarkTheme()) Night else Day, content = content)
}
