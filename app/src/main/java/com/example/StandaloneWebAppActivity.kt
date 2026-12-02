package com.example

import android.annotation.SuppressLint
import android.content.pm.ActivityInfo
import android.graphics.Color
import android.os.Bundle
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.example.ui.theme.ObsidianCanvas
import com.example.ui.theme.WebToAppTheme
import java.io.File

class StandaloneWebAppActivity : ComponentActivity() {
  private var webViewRef: WebView? = null

  @SuppressLint("SetJavaScriptEnabled")
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    val projectId =
      intent.getStringExtra(WebToAppBridge.EXTRA_PINNED_PROJECT_ID) ?: "webapp"
    val prefs = getSharedPreferences(WebToAppBridge.PREFS_NAME, MODE_PRIVATE)
    val appName = prefs.getString("${projectId}_name", "WebApp") ?: "WebApp"
    val themeColorHex = prefs.getString("${projectId}_color", "#06B6D4") ?: "#06B6D4"
    val orientation = prefs.getString("${projectId}_orient", "portrait") ?: "portrait"

    requestedOrientation =
      if (orientation == "landscape") ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
      else ActivityInfo.SCREEN_ORIENTATION_PORTRAIT

    val statusColor =
      try {
        Color.parseColor(themeColorHex)
      } catch (_: IllegalArgumentException) {
        Color.parseColor("#0B0F14")
      }

    enableEdgeToEdge(
      statusBarStyle = SystemBarStyle.dark(statusColor),
      navigationBarStyle = SystemBarStyle.dark(Color.parseColor("#0B0F14")),
    )

    val htmlFile = File(File(filesDir, "pinned_apps"), "$projectId.html")
    val htmlContent =
      if (htmlFile.exists()) htmlFile.readText(Charsets.UTF_8)
      else "<html><body style='background:#0B0F14;color:#F3F4F6;font-family:sans-serif;display:grid;place-items:center;height:100vh'><h2>App bundle not found</h2></body></html>"

    setContent {
      WebToAppTheme {
        StandaloneViewerScreen(
          appName = appName,
          htmlContent = htmlContent,
          onWebViewCreated = { webViewRef = it },
          onExit = { finish() },
          onBack = {
            val wv = webViewRef
            if (wv != null && wv.canGoBack()) {
              wv.goBack()
            } else {
              finish()
            }
          },
        )
      }
    }
  }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun StandaloneViewerScreen(
  appName: String,
  htmlContent: String,
  onWebViewCreated: (WebView) -> Unit,
  onExit: () -> Unit,
  onBack: () -> Unit,
) {
  BackHandler(onBack = onBack)

  Box(
    modifier =
      Modifier.fillMaxSize().background(ObsidianCanvas).windowInsetsPadding(WindowInsets.safeDrawing)
  ) {
    AndroidView(
      modifier = Modifier.fillMaxSize().testTag("standalone_webview"),
      factory = { context ->
        WebView(context).apply {
          settings.javaScriptEnabled = true
          settings.domStorageEnabled = true
          settings.databaseEnabled = true
          webViewClient = WebViewClient()
          webChromeClient = WebChromeClient()
          loadDataWithBaseURL(
            WebAppAssetInterceptor.STUDIO_ORIGIN,
            htmlContent,
            "text/html",
            "UTF-8",
            null,
          )
          onWebViewCreated(this)
        }
      },
    )

    Surface(
      onClick = onExit,
      shape = RoundedCornerShape(999.dp),
      color = ObsidianCanvas.copy(alpha = 0.86f),
      tonalElevation = 4.dp,
      modifier =
        Modifier.align(Alignment.TopEnd)
          .padding(10.dp)
          .testTag("exit_standalone_button"),
    ) {
      Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
      ) {
        Icon(
          imageVector = Icons.AutoMirrored.Filled.ArrowBack,
          contentDescription = "Return to WebToApp Studio",
          tint = MaterialTheme.colorScheme.primary,
          modifier = Modifier.size(16.dp),
        )
        Spacer(modifier = Modifier.width(6.dp))
        Text(
          text = "Studio • $appName",
          style = MaterialTheme.typography.labelMedium,
          color = MaterialTheme.colorScheme.onSurface,
        )
      }
    }
  }
}
