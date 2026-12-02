package com.example

import android.content.Context
import android.net.Uri
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.io.IOException

object WebAppAssetInterceptor {
  const val STUDIO_ORIGIN = "https://appassets.androidplatform.net"
  const val STUDIO_ENTRY_URL = "$STUDIO_ORIGIN/assets/webtoapp/index.html"

  fun intercept(context: Context, uri: Uri?): WebResourceResponse? {
    if (uri == null) return null
    if (uri.scheme != "https" || uri.host != "appassets.androidplatform.net") {
      return null
    }

    val rawPath = uri.path ?: return null
    if (!rawPath.startsWith("/assets/")) return null

    val assetPath = rawPath.removePrefix("/assets/")
    if (assetPath.contains("..")) return null

    return try {
      val inputStream = context.assets.open(assetPath)
      WebResourceResponse(mimeTypeFor(assetPath), "UTF-8", inputStream)
    } catch (_: IOException) {
      WebResourceResponse(
        "text/plain",
        "UTF-8",
        404,
        "Not Found",
        emptyMap(),
        ByteArrayInputStream(ByteArray(0)),
      )
    }
  }

  private fun mimeTypeFor(path: String): String {
    return when {
      path.endsWith(".html", ignoreCase = true) -> "text/html"
      path.endsWith(".css", ignoreCase = true) -> "text/css"
      path.endsWith(".js", ignoreCase = true) -> "application/javascript"
      path.endsWith(".json", ignoreCase = true) -> "application/json"
      path.endsWith(".png", ignoreCase = true) -> "image/png"
      path.endsWith(".jpg", ignoreCase = true) || path.endsWith(".jpeg", ignoreCase = true) ->
        "image/jpeg"
      path.endsWith(".svg", ignoreCase = true) -> "image/svg+xml"
      else -> "application/octet-stream"
    }
  }
}
