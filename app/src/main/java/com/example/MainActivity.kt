package com.example

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.viewinterop.AndroidView
import com.example.ui.theme.ObsidianCanvas
import com.example.ui.theme.WebToAppTheme

class MainActivity : ComponentActivity() {
  private var webViewRef: WebView? = null
  private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
  private var pendingExportBytes: ByteArray? = null

  private val openDocumentsLauncher =
    registerForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
      fileChooserCallback?.onReceiveValue(uris.toTypedArray())
      fileChooserCallback = null
    }

  private val createDocumentLauncher =
    registerForActivityResult(ActivityResultContracts.CreateDocument("*/*")) { uri ->
      val bytes = pendingExportBytes
      pendingExportBytes = null
      if (uri != null && bytes != null) {
        contentResolver.openOutputStream(uri)?.use { out -> out.write(bytes) }
      }
    }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    if (handlePinnedAppIntent(intent)) {
      return
    }

    enableEdgeToEdge(
      statusBarStyle = SystemBarStyle.dark(Color.parseColor("#0B0F14")),
      navigationBarStyle = SystemBarStyle.dark(Color.parseColor("#121821")),
    )

    val bridge =
      WebToAppBridge(this) { filename, _, bytes ->
        pendingExportBytes = bytes
        createDocumentLauncher.launch(filename)
      }

    setContent {
      WebToAppTheme {
        StudioHostScreen(
          bridge = bridge,
          onOpenFileChooser = { callback, mimeTypes ->
            fileChooserCallback?.onReceiveValue(null)
            fileChooserCallback = callback
            openDocumentsLauncher.launch(mimeTypes)
          },
          onWebViewCreated = { webViewRef = it },
          onBackPressed = {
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

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    handlePinnedAppIntent(intent)
  }

  private fun handlePinnedAppIntent(intent: Intent?): Boolean {
    if (intent?.action == WebToAppBridge.ACTION_OPEN_PINNED_APP) {
      val projectId = intent.getStringExtra(WebToAppBridge.EXTRA_PINNED_PROJECT_ID)
      if (!projectId.isNullOrBlank()) {
        val viewerIntent =
          Intent(this, StandaloneWebAppActivity::class.java).apply {
            putExtra(WebToAppBridge.EXTRA_PINNED_PROJECT_ID, projectId)
          }
        startActivity(viewerIntent)
        finish()
        return true
      }
    }
    return false
  }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun StudioHostScreen(
  bridge: WebToAppBridge,
  onOpenFileChooser: (ValueCallback<Array<Uri>>, Array<String>) -> Unit,
  onWebViewCreated: (WebView) -> Unit,
  onBackPressed: () -> Unit,
) {
  BackHandler(onBack = onBackPressed)

  Box(
    modifier =
      Modifier.fillMaxSize().background(ObsidianCanvas).windowInsetsPadding(WindowInsets.safeDrawing)
  ) {
    AndroidView(
      modifier = Modifier.fillMaxSize().testTag("studio_webview"),
      factory = { context ->
        WebView(context).apply {
          setBackgroundColor(Color.parseColor("#0B0F14"))
          settings.javaScriptEnabled = true
          settings.domStorageEnabled = true
          settings.databaseEnabled = true
          settings.allowFileAccess = true

          webViewClient =
            object : WebViewClient() {
              override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?,
              ): WebResourceResponse? {
                return WebAppAssetInterceptor.intercept(context, request?.url)
              }
            }

          webChromeClient =
            object : WebChromeClient() {
              override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>,
                fileChooserParams: FileChooserParams?,
              ): Boolean {
                val acceptTypes = fileChooserParams?.acceptTypes.orEmpty()
                val mimeTypes =
                  if (acceptTypes.any { it.startsWith("image/") }) {
                    arrayOf("image/*")
                  } else {
                    arrayOf("*/*")
                  }
                onOpenFileChooser(filePathCallback, mimeTypes)
                return true
              }
            }

          addJavascriptInterface(bridge, "WebToAppAndroid")
          loadUrl(WebAppAssetInterceptor.STUDIO_ENTRY_URL)
          onWebViewCreated(this)
        }
      },
    )
  }
}
