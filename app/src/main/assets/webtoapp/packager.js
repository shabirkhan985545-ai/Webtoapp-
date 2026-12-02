window.WebToAppPackager = (() => {
  const PACKAGE_REGEX = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
  const VERSION_REGEX = /^\d+\.\d+(\.\d+)?(-[a-zA-Z0-9.]+)?$/;

  function validatePackageId(pkg) {
    return PACKAGE_REGEX.test((pkg || '').trim());
  }

  function validateVersion(ver) {
    return VERSION_REGEX.test((ver || '').trim());
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getConsoleShimScript() {
    return `<script>
(function() {
  var send = function(level, args) {
    try {
      var text = Array.prototype.slice.call(args).map(function(item) {
        if (item instanceof Error) return item.stack || item.message;
        if (typeof item === 'object' && item !== null) {
          try { return JSON.stringify(item); } catch (e) { return String(item); }
        }
        return String(item);
      }).join(' ');
      window.parent.postMessage({ source: 'webtoapp-preview', level: level, message: text }, '*');
    } catch (_) {}
  };
  ['log', 'info', 'warn', 'error'].forEach(function(fn) {
    var orig = console[fn];
    console[fn] = function() {
      send(fn, arguments);
      if (orig) orig.apply(console, arguments);
    };
  });
  window.addEventListener('error', function(e) {
    send('error', [(e.message || 'Script error') + (e.lineno ? ' (line ' + e.lineno + ')' : '')]);
  });
  window.addEventListener('unhandledrejection', function(e) {
    send('error', ['Unhandled Promise Rejection: ' + (e.reason && e.reason.message ? e.reason.message : String(e.reason))]);
  });
})();
</script>`;
  }

  function compilePreviewHtml(project) {
    const cfg = project.config;
    const safeTitle = escapeHtml(cfg.appName || 'WebToApp Preview');
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="theme-color" content="${escapeHtml(cfg.themeColor || '#06B6D4')}" />
  <title>${safeTitle}</title>
  ${getConsoleShimScript()}
  <style>${project.css || ''}</style>
</head>
<body>
${project.html || ''}
<script>
${project.js || ''}
</script>
</body>
</html>`;
  }

  function generateManifestObject(project) {
    const cfg = project.config;
    const icons = [];
    if (cfg.icon192DataUrl) {
      icons.push({ src: cfg.icon192DataUrl, sizes: '192x192', type: 'image/png', purpose: 'any maskable' });
    }
    if (cfg.icon512DataUrl) {
      icons.push({ src: cfg.icon512DataUrl, sizes: '512x512', type: 'image/png', purpose: 'any maskable' });
    }
    return {
      name: cfg.appName || 'Offline WebApp',
      short_name: (cfg.appName || 'WebApp').slice(0, 12),
      id: cfg.packageId || 'com.example.app',
      start_url: './',
      display: 'standalone',
      orientation: cfg.orientation === 'landscape' ? 'landscape' : 'portrait',
      background_color: '#0B0F14',
      theme_color: cfg.themeColor || '#06B6D4',
      icons
    };
  }

  function generateServiceWorkerCode(project) {
    const cacheName = `webtoapp-${(project.config.packageId || 'app').replace(/[^a-z0-9]/gi, '-')}-v${project.config.version || '1.0.0'}`;
    return `const CACHE_NAME = '${cacheName}';
const ASSETS = ['./', './index.html', './manifest.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
`;
  }

  function compileStandaloneHtml(project, manifestObj) {
    const cfg = project.config;
    const safeTitle = escapeHtml(cfg.appName || 'Offline App');
    const manifestJson = JSON.stringify(manifestObj);
    const manifestDataUrl = 'data:application/manifest+json;charset=utf-8,' + encodeURIComponent(manifestJson);
    const iconTag = cfg.icon192DataUrl
      ? `<link rel="icon" type="image/png" sizes="192x192" href="${cfg.icon192DataUrl}" />\n  <link rel="apple-touch-icon" href="${cfg.icon192DataUrl}" />`
      : '';

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="theme-color" content="${escapeHtml(cfg.themeColor || '#06B6D4')}" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <title>${safeTitle}</title>
  ${iconTag}
  <link rel="manifest" href="${manifestDataUrl}" />
  <style>${project.css || ''}</style>
</head>
<body>
${project.html || ''}
<script>
${project.js || ''}
</script>
</body>
</html>`;
  }

  function generateAndroidSnippets(project) {
    const cfg = project.config;
    const pkg = validatePackageId(cfg.packageId) ? cfg.packageId.trim() : 'com.example.app';
    const appName = (cfg.appName || 'My WebApp').replace(/"/g, '\\"');
    const version = (cfg.version || '1.0.0').trim();
    const orientationAttr = cfg.orientation === 'landscape' ? 'landscape' : 'portrait';
    const orientationConst = cfg.orientation === 'landscape'
      ? 'ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE'
      : 'ActivityInfo.SCREEN_ORIENTATION_PORTRAIT';
    const themeColorHex = (cfg.themeColor || '#06B6D4').replace('#', '');

    const perms = cfg.permissions || {};
    const manifestPermissions = [];
    const runtimePermissions = [];

    if (perms.camera) {
      manifestPermissions.push('    <uses-permission android:name="android.permission.CAMERA" />');
      runtimePermissions.push('Manifest.permission.CAMERA');
    }
    if (perms.microphone) {
      manifestPermissions.push('    <uses-permission android:name="android.permission.RECORD_AUDIO" />');
      runtimePermissions.push('Manifest.permission.RECORD_AUDIO');
    }
    if (perms.bluetooth) {
      manifestPermissions.push('    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />');
      runtimePermissions.push('Manifest.permission.BLUETOOTH_CONNECT');
    }
    manifestPermissions.push('    <!-- Strictly NO GPS / Location permissions included -->');
    manifestPermissions.push('    <!-- Required only for sideloaded APK Installer bridge: -->');
    manifestPermissions.push('    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />');

    const runtimePermBlock = runtimePermissions.length
      ? `    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { /* Permissions handled gracefully */ }`
      : '    // No dangerous runtime permissions requested';

    const requestPermCall = runtimePermissions.length
      ? `        permissionLauncher.launch(arrayOf(\n            ${runtimePermissions.join(',\n            ')}\n        ))`
      : '        // Zero runtime permissions required at launch';

    const kotlinMain = `package ${pkg}

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.ActivityInfo
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import java.io.File

class MainActivity : ComponentActivity() {
    private lateinit var webView: WebView
    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.OpenMultipleDocuments()
    ) { uris ->
        fileUploadCallback?.onReceiveValue(uris.toTypedArray())
        fileUploadCallback = null
    }

${runtimePermBlock}

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        requestedOrientation = ${orientationConst}
        window.statusBarColor = Color.parseColor("#${themeColorHex}")

${requestPermCall}

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.allowFileAccess = true
            webViewClient = WebViewClient()
            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest) {
                    request.grant(request.resources)
                }

                override fun onShowFileChooser(
                    view: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>,
                    params: FileChooserParams
                ): Boolean {
                    fileUploadCallback = filePathCallback
                    fileChooserLauncher.launch(arrayOf("*/*"))
                    return true
                }
            }
            addJavascriptInterface(NativeApkBridge(), "AndroidBridge")
            loadUrl("file:///android_asset/index.html")
        }
        setContentView(webView)
    }

    inner class NativeApkBridge {
        @JavascriptInterface
        fun installApk(apkFileName: String) {
            val apkFile = File(filesDir, apkFileName)
            if (apkFile.exists()) {
                launchApkInstaller(apkFile)
            }
        }
    }

    private fun launchApkInstaller(apkFile: File) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
            val settingsIntent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:\$packageName")
            )
            startActivity(settingsIntent)
            return
        }
        val apkUri = FileProvider.getUriForFile(this, "\${packageName}.fileprovider", apkFile)
        val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(apkUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startActivity(installIntent)
    }
}
`;

    const manifestXml = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="${pkg}"
    android:versionName="${version}">

${manifestPermissions.join('\n')}

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="${appName}"
        android:theme="@android:style/Theme.DeviceDefault.NoActionBar">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:screenOrientation="${orientationAttr}"
            android:configChanges="orientation|screenSize|keyboardHidden">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>
    </application>
</manifest>
`;

    const installerSnippet = `// res/xml/file_paths.xml
// <paths xmlns:android="http://schemas.android.com/apk/res/android">
//     <files-path name="apk_files" path="." />
//     <cache-path name="apk_cache" path="." />
// </paths>

package ${pkg}

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import java.io.File

object ApkInstallerBridge {
    fun installApkPackage(context: Context, apkFile: File) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !context.packageManager.canRequestPackageInstalls()
        ) {
            val permIntent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:\${context.packageName}")
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(permIntent)
            return
        }

        val contentUri: Uri = FileProvider.getUriForFile(
            context,
            "\${context.packageName}.fileprovider",
            apkFile
        )

        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(contentUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }
}
`;

    const javaOrientation = cfg.orientation === 'landscape'
      ? 'ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE'
      : 'ActivityInfo.SCREEN_ORIENTATION_PORTRAIT';

    const workflowPermLines = [];
    if (perms.camera) workflowPermLines.push('              <uses-permission android:name="android.permission.CAMERA" />');
    if (perms.microphone) workflowPermLines.push('              <uses-permission android:name="android.permission.RECORD_AUDIO" />');
    if (perms.bluetooth) workflowPermLines.push('              <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />');
    const workflowPermsBlock = workflowPermLines.length ? '\n' + workflowPermLines.join('\n') : '';

    const pkgPath = pkg.replace(/\./g, '/');
    const githubWorkflowYml = `name: Build ${appName} APK

on:
  push:
    branches: [ "main" ]
  workflow_dispatch:

jobs:
  build:
    runs-on: ubuntu-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: "17"

      - name: Set up Android SDK
        uses: android-actions/setup-android@v3

      - name: Setup Android Project
        run: |
          set -e
          mkdir -p android-wrapper/app/src/main/java/${pkgPath}
          mkdir -p android-wrapper/app/src/main/res/values
          mkdir -p android-wrapper/app/src/main/assets

          if [ -f index.html ]; then
            cp index.html android-wrapper/app/src/main/assets/index.html
          else
            echo "<h1>${appName}</h1>" > android-wrapper/app/src/main/assets/index.html
          fi

          cat << 'EOF' > android-wrapper/settings.gradle
          rootProject.name = "${appName.replace(/[^a-zA-Z0-9_-]/g, '') || 'WebToApp'}"
          include ':app'
          EOF

          cat << 'EOF' > android-wrapper/build.gradle
          buildscript {
              repositories {
                  google()
                  mavenCentral()
              }
              dependencies {
                  classpath 'com.android.tools.build:gradle:8.3.2'
              }
          }
          allprojects {
              repositories {
                  google()
                  mavenCentral()
              }
          }
          EOF

          cat << 'EOF' > android-wrapper/app/build.gradle
          plugins {
              id 'com.android.application'
          }

          android {
              namespace '${pkg}'
              compileSdk 34

              defaultConfig {
                  applicationId "${pkg}"
                  minSdk 24
                  targetSdk 34
                  versionCode 1
                  versionName "${version}"
              }

              buildTypes {
                  release { minifyEnabled false }
                  debug { minifyEnabled false }
              }

              compileOptions {
                  sourceCompatibility JavaVersion.VERSION_17
                  targetCompatibility JavaVersion.VERSION_17
              }
          }

          dependencies {
              implementation 'androidx.appcompat:appcompat:1.6.1'
          }
          EOF

          cat << 'EOF' > android-wrapper/gradle.properties
          org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
          android.useAndroidX=true
          android.nonTransitiveRClass=true
          EOF

          cat << 'EOF' > android-wrapper/app/src/main/AndroidManifest.xml
          <?xml version="1.0" encoding="utf-8"?>
          <manifest xmlns:android="http://schemas.android.com/apk/res/android">${workflowPermsBlock}
              <application
                  android:allowBackup="true"
                  android:label="${appName}"
                  android:supportsRtl="true"
                  android:theme="@style/Theme.AppCompat.DayNight.NoActionBar">
                  <activity
                      android:name=".MainActivity"
                      android:exported="true"
                      android:screenOrientation="${orientationAttr}"
                      android:configChanges="orientation|screenSize|keyboardHidden">
                      <intent-filter>
                          <action android:name="android.intent.action.MAIN" />
                          <category android:name="android.intent.category.LAUNCHER" />
                      </intent-filter>
                  </activity>
              </application>
          </manifest>
          EOF

          cat << 'EOF' > android-wrapper/app/src/main/res/values/strings.xml
          <resources>
              <string name="app_name">${appName}</string>
          </resources>
          EOF

          cat << 'EOF' > android-wrapper/app/src/main/java/${pkgPath}/MainActivity.java
          package ${pkg};

          import android.content.pm.ActivityInfo;
          import android.graphics.Color;
          import android.os.Bundle;
          import android.webkit.WebSettings;
          import android.webkit.WebView;
          import android.webkit.WebViewClient;
          import androidx.appcompat.app.AppCompatActivity;

          public class MainActivity extends AppCompatActivity {
              @Override
              protected void onCreate(Bundle savedInstanceState) {
                  super.onCreate(savedInstanceState);
                  setRequestedOrientation(${javaOrientation});
                  getWindow().setStatusBarColor(Color.parseColor("#${themeColorHex}"));

                  WebView webView = new WebView(this);
                  setContentView(webView);

                  WebSettings settings = webView.getSettings();
                  settings.setJavaScriptEnabled(true);
                  settings.setDomStorageEnabled(true);
                  settings.setAllowFileAccess(true);
                  settings.setCacheMode(WebSettings.LOAD_DEFAULT);

                  webView.setWebViewClient(new WebViewClient());
                  webView.loadUrl("file:///android_asset/index.html");
              }
          }
          EOF

      - name: Install Gradle & Build Debug APK
        run: |
          set -e
          GRADLE_VER="8.6"
          curl -fsSL "https://services.gradle.org/distributions/gradle-\${GRADLE_VER}-bin.zip" -o gradle.zip
          unzip -q gradle.zip -d /opt/gradle
          export PATH="/opt/gradle/gradle-\${GRADLE_VER}/bin:\$PATH"
          cd android-wrapper
          gradle assembleDebug --no-daemon

      - name: Upload APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: WebToApp-Debug-APK
          path: android-wrapper/app/build/outputs/apk/debug/app-debug.apk
`;

    return { kotlinMain, manifestXml, installerSnippet, githubWorkflowYml };
  }

  // Pure Vanilla JS Zero-Dependency ZIP Builder (Store + IEEE CRC-32)
  const crcTable = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) {
      crc = crcTable[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function dataUrlToUint8Array(dataUrl) {
    if (!dataUrl || !dataUrl.includes(',')) return new Uint8Array(0);
    const b64 = dataUrl.split(',')[1];
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      arr[i] = bin.charCodeAt(i);
    }
    return arr;
  }

  function buildZipUint8Array(entries) {
    const encoder = new TextEncoder();
    const now = new Date();
    const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF;
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;

    const localChunks = [];
    const centralChunks = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = encoder.encode(entry.name);
      const dataBytes = entry.bytes instanceof Uint8Array ? entry.bytes : encoder.encode(String(entry.content || ''));
      const crc = crc32(dataBytes);

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034B50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      localChunks.push(localHeader, dataBytes);

      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014B50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, dataBytes.length, true);
      cv.setUint32(24, dataBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      centralHeader.set(nameBytes, 46);

      centralChunks.push(centralHeader);
      offset += localHeader.length + dataBytes.length;
    }

    const cdSize = centralChunks.reduce((sum, c) => sum + c.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054B50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const totalSize = offset + cdSize + eocd.length;
    const output = new Uint8Array(totalSize);
    let cursor = 0;
    for (const chunk of localChunks) {
      output.set(chunk, cursor);
      cursor += chunk.length;
    }
    for (const chunk of centralChunks) {
      output.set(chunk, cursor);
      cursor += chunk.length;
    }
    output.set(eocd, cursor);
    return output;
  }

  function uint8ToBase64(bytes) {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const slice = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode.apply(null, slice);
    }
    return btoa(binary);
  }

  function textToBase64(text) {
    return uint8ToBase64(new TextEncoder().encode(text));
  }

  return {
    validatePackageId,
    validateVersion,
    compilePreviewHtml,
    generateManifestObject,
    generateServiceWorkerCode,
    compileStandaloneHtml,
    generateAndroidSnippets,
    dataUrlToUint8Array,
    buildZipUint8Array,
    uint8ToBase64,
    textToBase64
  };
})();
