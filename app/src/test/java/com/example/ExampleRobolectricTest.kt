package com.example

import android.content.Context
import android.net.Uri
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ExampleRobolectricTest {

  @Test
  fun `read app name string from context`() {
    val context = ApplicationProvider.getApplicationContext<Context>()
    val appName = context.getString(R.string.app_name)
    assertEquals("WebToApp Studio", appName)
  }

  @Test
  fun `asset interceptor serves offline studio index and blocks traversal`() {
    val context = ApplicationProvider.getApplicationContext<Context>()
    val validResp =
      WebAppAssetInterceptor.intercept(
        context,
        Uri.parse(WebAppAssetInterceptor.STUDIO_ENTRY_URL),
      )
    assertNotNull(validResp)
    assertEquals("text/html", validResp?.mimeType)

    val traversalResp =
      WebAppAssetInterceptor.intercept(
        context,
        Uri.parse("https://appassets.androidplatform.net/assets/../secret"),
      )
    assertNull(traversalResp)
  }
}
