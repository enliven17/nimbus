package app.nimbus.launcher

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.concurrent.ConcurrentHashMap

data class AppEntry(val label: String, val pkg: String, val category: String)

class Apps(private val ctx: Context) {
    private val icons = ConcurrentHashMap<String, ByteArray>()
    /** Reading every label costs tens of ms; the page asks on each return home, so keep it until a package changes. */
    @Volatile private var cached: List<AppEntry>? = null

    init {
        val changed = object : android.content.BroadcastReceiver() {
            override fun onReceive(c: Context, i: Intent) {
                cached = null
                i.data?.schemeSpecificPart?.let { icons.remove(it); monos.remove(it) }
            }
        }
        val pkgs = android.content.IntentFilter().apply {
            addAction(Intent.ACTION_PACKAGE_ADDED); addAction(Intent.ACTION_PACKAGE_REMOVED); addAction(Intent.ACTION_PACKAGE_CHANGED)
            addDataScheme("package")
        }
        ctx.registerReceiver(changed, pkgs)
        ctx.registerReceiver(changed, android.content.IntentFilter(Intent.ACTION_LOCALE_CHANGED))
    }

    fun list(): List<AppEntry> = cached ?: load().also { cached = it }

    private fun load(): List<AppEntry> {
        val pm = ctx.packageManager
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        return pm.queryIntentActivities(intent, 0)
            .map { AppEntry(it.loadLabel(pm).toString(), it.activityInfo.packageName, category(it.activityInfo.applicationInfo)) }
            .filter { it.pkg != ctx.packageName }
            .distinctBy { it.pkg }
            .sortedBy { it.label.lowercase() }
    }

    fun json(): String = JSONArray(list().map { JSONObject().put("label", it.label).put("pkg", it.pkg).put("category", it.category) }).toString()

    /** Android's own app category, for automatic folders. */
    private fun category(info: android.content.pm.ApplicationInfo) = when (info.category) {
        android.content.pm.ApplicationInfo.CATEGORY_GAME -> "games"
        android.content.pm.ApplicationInfo.CATEGORY_AUDIO -> "music"
        android.content.pm.ApplicationInfo.CATEGORY_VIDEO -> "video"
        android.content.pm.ApplicationInfo.CATEGORY_IMAGE -> "photos"
        android.content.pm.ApplicationInfo.CATEGORY_SOCIAL -> "social"
        android.content.pm.ApplicationInfo.CATEGORY_NEWS -> "news"
        android.content.pm.ApplicationInfo.CATEGORY_MAPS -> "travel"
        android.content.pm.ApplicationInfo.CATEGORY_PRODUCTIVITY -> "work"
        android.content.pm.ApplicationInfo.CATEGORY_ACCESSIBILITY -> "tools"
        else -> if (info.flags and android.content.pm.ApplicationInfo.FLAG_SYSTEM != 0) "system" else "other"
    }

    /** Exact package, then exact label, then the shortest label containing the query. */
    fun find(query: String): AppEntry? {
        val q = query.trim().lowercase()
        val all = list()
        return all.firstOrNull { it.pkg.lowercase() == q }
            ?: all.firstOrNull { it.label.lowercase() == q }
            ?: all.filter { it.label.lowercase().contains(q) }.minByOrNull { it.label.length }
    }

    fun launch(pkg: String): Boolean {
        val intent = ctx.packageManager.getLaunchIntentForPackage(pkg) ?: return false
        ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        return true
    }

    fun iconPng(pkg: String): ByteArray? = icons[pkg] ?: runCatching {
        val d = ctx.packageManager.getApplicationIcon(pkg)
        val size = 144
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        d.setBounds(0, 0, size, size)
        d.draw(Canvas(bmp))
        ByteArrayOutputStream().also { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
    }.getOrNull()?.also { remember(icons, pkg, it) }

    private val monos = ConcurrentHashMap<String, ByteArray>()

    /**
     * A one-colour glyph (white on transparent) the page tints with the theme: the app's themed-icon
     * layer when it has one (Android 13+), else the adaptive foreground's silhouette, else the icon's dark parts.
     */
    fun monoPng(pkg: String): ByteArray? = monos[pkg] ?: runCatching {
        val d = ctx.packageManager.getApplicationIcon(pkg)
        val size = 144
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        val adaptive = d as? android.graphics.drawable.AdaptiveIconDrawable
        val layer = if (android.os.Build.VERSION.SDK_INT >= 33) adaptive?.monochrome else null
        val glyph = layer ?: adaptive?.foreground
        if (glyph != null) {
            // Adaptive layers are 108dp with the visible part in the middle 72dp: draw 1.5x so that part fills
            val pad = size / 4
            glyph.setBounds(-pad, -pad, size + pad, size + pad)
            glyph.draw(canvas)
            whiten(bmp, byLuminance = false)
        } else {
            d.setBounds(0, 0, size, size)
            d.draw(canvas)
            whiten(bmp, byLuminance = true)
        }
        ByteArrayOutputStream().also { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
    }.getOrNull()?.also { remember(monos, pkg, it) }

    /** Turns pixels white, keeping alpha (or, for flat icons, using darkness as alpha so the logo shows). */
    private fun whiten(bmp: Bitmap, byLuminance: Boolean) {
        val px = IntArray(bmp.width * bmp.height)
        bmp.getPixels(px, 0, bmp.width, 0, 0, bmp.width, bmp.height)
        for (i in px.indices) {
            val c = px[i]
            val a = c ushr 24
            val alpha = if (!byLuminance) a else {
                val lum = (0.299 * ((c shr 16) and 255) + 0.587 * ((c shr 8) and 255) + 0.114 * (c and 255)) / 255.0
                (a * (1.0 - lum)).toInt().coerceIn(0, 255)
            }
            px[i] = (alpha shl 24) or 0xFFFFFF
        }
        bmp.setPixels(px, 0, bmp.width, 0, 0, bmp.width, bmp.height)
    }

    fun forgetIcons() { icons.clear(); monos.clear() }

    // shortcut: drops the whole map at the cap instead of LRU; the WebView's own image cache (max-age) covers most hits anyway
    private fun remember(map: ConcurrentHashMap<String, ByteArray>, pkg: String, png: ByteArray) {
        if (map.size >= MAX_ICONS) map.clear()
        map[pkg] = png
    }

    private companion object {
        /** About 15 KB each: a few MB at most per map. */
        const val MAX_ICONS = 200
    }
}
