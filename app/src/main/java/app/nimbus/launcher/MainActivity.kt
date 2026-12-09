package app.nimbus.launcher

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ApplicationInfo
import android.graphics.Color
import android.os.Bundle
import android.view.WindowInsets
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.ByteArrayInputStream

class MainActivity : Activity() {
    private lateinit var web: WebView
    private var insets = JSONObject().put("top", 0).put("bottom", 0)

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Phones stay upright like any home screen; tablets turn with the device
        requestedOrientation = if (resources.configuration.smallestScreenWidthDp >= 600)
            android.content.pm.ActivityInfo.SCREEN_ORIENTATION_FULL_USER
        else android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        // Hub setup (~150 ms of class loading) overlaps with WebView creation, the slowest part of a cold start
        val app = applicationContext
        val hub = kotlin.concurrent.thread(name = "hub-init") { Hub.init(app) }
        if (isAssist(intent)) Hub.requestAssist()
        window.setDecorFitsSystemWindows(false)

        if (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) WebView.setWebContentsDebuggingEnabled(true)

        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .addPathHandler("/icon/") { path ->
                val name = path.removeSuffix(".png")
                val bytes = if (name.endsWith(".mono")) Hub.apps.monoPng(name.removeSuffix(".mono")) else Hub.apps.iconPng(name)
                bytes?.let {
                    WebResourceResponse("image/png", null, ByteArrayInputStream(it)).apply {
                        responseHeaders = mapOf("Cache-Control" to "max-age=86400")
                    }
                }
            }
            .build()

        web = WebView(this).apply {
            setBackgroundColor(Color.TRANSPARENT)
            overScrollMode = WebView.OVER_SCROLL_NEVER
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.mediaPlaybackRequiresUserGesture = true
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) =
                    loader.shouldInterceptRequest(request.url)

                // The page's renderer was killed (low memory): rebuild instead of crashing the launcher
                override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
                    recreate()
                    return true
                }

                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    if (request.url.host == HOST) return false
                    runCatching { startActivity(Intent(Intent.ACTION_VIEW, request.url)) }
                    return true
                }
            }
            addJavascriptInterface(Bridge(this@MainActivity, this) { insets }, "Native")
        }
        web.setOnApplyWindowInsetsListener { v, wi ->
            val bars = wi.getInsets(WindowInsets.Type.systemBars())
            val ime = wi.getInsets(WindowInsets.Type.ime())
            val d = resources.displayMetrics.density
            insets = JSONObject()
                .put("top", (bars.top / d).toInt())
                .put("bottom", (bars.bottom / d).toInt())
                .put("ime", (ime.bottom / d).toInt())
            send("insets", insets.toString())
            v.onApplyWindowInsets(wi)
        }
        setContentView(web)
        // The page's bridge calls need the Hub
        hub.join()
        Hub.sink = ::send
        web.loadUrl("https://$HOST/assets/web/index.html")
    }

    private fun send(type: String, json: String) {
        val js = "window.__orb&&window.__orb(${JSONObject.quote(type)},$json)"
        web.post { web.evaluateJavascript(js, null) }
    }

    private var battery: android.content.BroadcastReceiver? = null

    override fun onResume() {
        super.onResume()
        Confirm.foreground = true
        web.removeCallbacks(idleTrim)
        web.onResume()
        web.resumeTimers()
        Hub.sink = ::send
        send("resume", "{}")
        // The keyboard inset can be stale after another app was in front: ask for fresh insets
        web.requestApplyInsets()
        Hub.media.refresh()
        if (battery == null) battery = Battery.watch(this) { send("battery", it.toString()) }
        Hub.wake.homeVisible = true
        // The page takes it with takeAssist(); a page still loading asks on its own at start
        send("assist", "{}")
    }

    // The page stops its animation loops while we are behind another app
    override fun onPause() {
        Confirm.foreground = false
        send("pause", "{}")
        closeKeyboard()
        Hub.audio.stop()
        Hub.wake.homeVisible = false
        battery?.let { unregisterReceiver(it) }
        battery = null
        // Freeze the page's timers and rendering while another app is in front; this is most of the idle battery cost
        web.onPause()
        web.pauseTimers()
        web.postDelayed(idleTrim, IDLE_TRIM_MS)
        super.onPause()
    }

    /** Long behind another app: the page lets go of what it can rebuild (the orb's WebGL context). */
    private val idleTrim = Runnable { send("trim", """{"reason":"idle"}""") }

    /** Leaving with the keyboard up would otherwise leave the prompt floating mid-screen on return. */
    private fun closeKeyboard() {
        web.evaluateJavascript("document.activeElement && document.activeElement.blur()", null)
        getSystemService(android.view.inputmethod.InputMethodManager::class.java).hideSoftInputFromWindow(web.windowToken, 0)
        insets = JSONObject(insets.toString()).put("ime", 0)
        send("insets", insets.toString())
    }

    @Deprecated("Deprecated in Java")
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, results)
        if (requestCode == Bridge.REQ_AUDIO) {
            if (results.firstOrNull() == PackageManager.PERMISSION_GRANTED) Hub.audio.start()
            return
        }
        if (requestCode == Bridge.REQ_WAKE) {
            if (results.firstOrNull() == PackageManager.PERMISSION_GRANTED) Hub.wake.setEnabled(true)
            else send("wake", Hub.wake.state().put("error", "Microphone permission needed").toString())
            return
        }
        if (requestCode != Bridge.REQ_MIC) return
        if (results.firstOrNull() == PackageManager.PERMISSION_GRANTED) Hub.voice.listen(null)
        else send("voice", """{"type":"error","text":"Microphone permission needed"}""")
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        // Home pressed while we are already in front: close whatever is open
        if (intent.hasCategory(Intent.CATEGORY_HOME)) send("home", "{}")
        if (isAssist(intent)) {
            Hub.requestAssist()
            send("assist", "{}")
        }
    }

    private fun isAssist(i: Intent?) = i != null &&
        (i.action == Intent.ACTION_ASSIST || i.action == Intent.ACTION_VOICE_COMMAND || i.getBooleanExtra(Hub.EXTRA_ASSIST, false))

    @Deprecated("Launcher handles back itself")
    override fun onBackPressed() = send("back", "{}")

    // Offline AI holds about a gigabyte while loaded; give it back when Android runs short, with every cache we can rebuild
    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level < TRIM_MEMORY_RUNNING_LOW || level == TRIM_MEMORY_UI_HIDDEN) return
        LocalProvider.onLowMemory()
        Hub.apps.forgetIcons()
        Hub.wake.trim()
        send("trim", """{"reason":"memory","level":$level}""")
    }

    override fun onDestroy() {
        web.removeCallbacks(idleTrim)
        if (Hub.sink == ::send) Hub.sink = null
        web.destroy()
        super.onDestroy()
    }

    companion object {
        const val HOST = WebViewAssetLoader.DEFAULT_DOMAIN
        const val IDLE_TRIM_MS = 30_000L
    }
}
