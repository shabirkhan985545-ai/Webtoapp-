package com.example.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable

private val WebToAppDarkColorScheme =
  darkColorScheme(
    primary = ElectricCyan,
    onPrimary = ObsidianCanvas,
    secondary = EmeraldSuccess,
    onSecondary = ObsidianCanvas,
    background = ObsidianCanvas,
    onBackground = CoolWhite,
    surface = SlateSurface,
    onSurface = CoolWhite,
    surfaceVariant = SlateElevated,
    onSurfaceVariant = MutedSlate,
  )

@Composable
fun WebToAppTheme(content: @Composable () -> Unit) {
  MaterialTheme(
    colorScheme = WebToAppDarkColorScheme,
    typography = Typography,
    content = content,
  )
}
