package com.example

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.webkit.JavascriptInterface
import androidx.core.content.FileProvider
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import java.io.File

class WebToAppBridge(
  private val context: Context,
  private val onRequestSaveFile: (filename: String, mimeType: String, bytes: ByteArray) -> Unit,
) {
  private val mainHandler = Handler(Looper.getMainLooper())

  @JavascriptInterface fun isAndroidHost(): Boolean = true

  @JavascriptInterface
  fun saveFile(filename: String, mimeType: String, base64Content: String) {
    val cleanName = sanitizeName(filename, "export.bin")
    val bytes = decodeBase64(base64Content)
    mainHandler.post { onRequestSaveFile(cleanName, mimeType, bytes) }
  }

  @JavascriptInterface
  fun shareFile(filename: String, mimeType: String, base64Content: String) {
    val cleanName = sanitizeName(filename, "export.zip")
    val bytes = decodeBase64(base64Content)
    val exportDir = File(context.cacheDir, "exports").apply { mkdirs() }
    val outFile = File(exportDir, cleanName)
    outFile.writeBytes(bytes)

    mainHandler.post {
      val uri =
        FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", outFile)
      val shareIntent =
        Intent(Intent.ACTION_SEND).apply {
          type = mimeType
          putExtra(Intent.EXTRA_STREAM, uri)
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
      val chooser =
        Intent.createChooser(shareIntent, "Share $cleanName").apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
      context.startActivity(chooser)
    }
  }

  @JavascriptInterface
  fun pinStandaloneApp(
    projectId: String,
    appName: String,
    themeColor: String,
    orientation: String,
    iconBase64: String,
    compiledHtmlBase64: String,
  ): Boolean {
    val safeId = sanitizeName(projectId, "webapp")
    savePinnedAppFiles(safeId, appName, themeColor, orientation, compiledHtmlBase64)

    if (!ShortcutManagerCompat.isRequestPinShortcutSupported(context)) {
      return false
    }

    val iconBytes = decodeBase64(iconBase64)
    val iconCompat =
      if (iconBytes.isNotEmpty()) {
        val bmp = BitmapFactory.decodeByteArray(iconBytes, 0, iconBytes.size)
        if (bmp != null) IconCompat.createWithBitmap(bmp)
        else IconCompat.createWithResource(context, R.mipmap.ic_launcher)
      } else {
        IconCompat.createWithResource(context, R.mipmap.ic_launcher)
      }

    val launchIntent =
      Intent(context, MainActivity::class.java).apply {
        action = ACTION_OPEN_PINNED_APP
        putExtra(EXTRA_PINNED_PROJECT_ID, safeId)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      }

    val shortcut =
      ShortcutInfoCompat.Builder(context, "webtoapp_$safeId")
        .setShortLabel(appName.ifBlank { "WebApp" }.take(24))
        .setLongLabel(appName.ifBlank { "WebApp" }.take(30))
        .setIcon(iconCompat)
        .setIntent(launchIntent)
        .build()

    return ShortcutManagerCompat.requestPinShortcut(context, shortcut, null)
  }

  @JavascriptInterface
  fun launchStandaloneApp(
    projectId: String,
    appName: String,
    themeColor: String,
    orientation: String,
    compiledHtmlBase64: String,
  ) {
    val safeId = sanitizeName(projectId, "webapp")
    savePinnedAppFiles(safeId, appName, themeColor, orientation, compiledHtmlBase64)
    mainHandler.post {
      val intent =
        Intent(context, StandaloneWebAppActivity::class.java).apply {
          putExtra(EXTRA_PINNED_PROJECT_ID, safeId)
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
      context.startActivity(intent)
    }
  }

  @JavascriptInterface
  fun copyToClipboard(label: String, text: String) {
    mainHandler.post {
      val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
      clipboard.setPrimaryClip(ClipData.newPlainText(label, text))
    }
  }

  private fun savePinnedAppFiles(
    safeId: String,
    appName: String,
    themeColor: String,
    orientation: String,
    compiledHtmlBase64: String,
  ) {
    val pinnedDir = File(context.filesDir, "pinned_apps").apply { mkdirs() }
    val htmlBytes = decodeBase64(compiledHtmlBase64)
    File(pinnedDir, "$safeId.html").writeBytes(htmlBytes)

    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().apply {
      putString("${safeId}_name", appName)
      putString("${safeId}_color", themeColor)
      putString("${safeId}_orient", orientation)
      apply()
    }
  }

  private fun decodeBase64(raw: String): ByteArray {
    if (raw.isBlank()) return ByteArray(0)
    val payload = if (raw.contains(",")) raw.substringAfter(",") else raw
    return try {
      Base64.decode(payload, Base64.DEFAULT)
    } catch (_: IllegalArgumentException) {
      ByteArray(0)
    }
  }

  private fun sanitizeName(raw: String, fallback: String): String {
    val cleaned = raw.replace(Regex("[^a-zA-Z0-9._-]"), "_")
    return cleaned.ifBlank { fallback }
  }

  companion object {
    const val ACTION_OPEN_PINNED_APP = "com.aistudio.webtoappstudio.OPEN_PINNED_APP"
    const val EXTRA_PINNED_PROJECT_ID = "pinned_project_id"
    const val PREFS_NAME = "webtoapp_pinned_apps"
  }
}
