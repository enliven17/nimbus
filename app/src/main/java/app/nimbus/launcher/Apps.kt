package app.nimbus.launcher

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.concurrent.ConcurrentHashMap

data class AppEntry(val label: String, val pkg: String)

class Apps(private val ctx: Context) {
    private val icons = ConcurrentHashMap<String, ByteArray>()

    fun list(): List<AppEntry> {
        val pm = ctx.packageManager
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        return pm.queryIntentActivities(intent, 0)
            .map { AppEntry(it.loadLabel(pm).toString(), it.activityInfo.packageName) }
            .filter { it.pkg != ctx.packageName }
            .distinctBy { it.pkg }
            .sortedBy { it.label.lowercase() }
    }

    fun json(): String = JSONArray(list().map { JSONObject().put("label", it.label).put("pkg", it.pkg) }).toString()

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
    }.getOrNull()?.also { icons[pkg] = it }

    fun forgetIcons() = icons.clear()
}
