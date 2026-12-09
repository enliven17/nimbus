package app.nimbus.launcher

import android.app.Notification
import android.content.Context
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject

/** The phone's current notifications, read through the notification listener the user allowed. */
object Notifs {
    @Volatile var service: MediaListener? = null
    var emit: ((JSONArray) -> Unit)? = null
    private lateinit var ctx: Context

    fun init(context: Context, onChange: (JSONArray) -> Unit) {
        ctx = context.applicationContext
        emit = onChange
    }

    fun changed() { emit?.invoke(list()) }

    /** Newest first; skips ongoing ones (media, downloads), group summaries and our own. */
    fun list(limit: Int = 30): JSONArray {
        val all = runCatching { service?.activeNotifications }.getOrNull() ?: return JSONArray()
        val out = JSONArray()
        all.filter { useful(it) }.sortedByDescending { it.postTime }.take(limit).forEach { out.put(json(it)) }
        return out
    }

    fun open(key: String): Boolean {
        val sbn = find(key) ?: return false
        return runCatching { sbn.notification.contentIntent?.send(); true }.getOrDefault(false)
    }

    fun dismiss(key: String): Boolean {
        val s = service ?: return false
        return runCatching { s.cancelNotification(key); true }.getOrDefault(false)
    }

    private fun find(key: String) = runCatching { service?.activeNotifications }.getOrNull()?.firstOrNull { it.key == key }

    private fun useful(s: StatusBarNotification): Boolean {
        val n = s.notification
        if (s.packageName == ctx.packageName || s.isOngoing) return false
        if (n.flags and Notification.FLAG_GROUP_SUMMARY != 0) return false
        val title = text(n, Notification.EXTRA_TITLE)
        val body = text(n, Notification.EXTRA_TEXT)
        if (n.category == Notification.CATEGORY_TRANSPORT || n.category == Notification.CATEGORY_SERVICE) return false
        if (body.isEmpty() && looksInternal(title)) return false
        return title.isNotEmpty() || body.isNotEmpty()
    }

    private fun json(s: StatusBarNotification): JSONObject {
        val n = s.notification
        val label = runCatching {
            ctx.packageManager.getApplicationLabel(ctx.packageManager.getApplicationInfo(s.packageName, 0)).toString()
        }.getOrDefault(s.packageName)
        return JSONObject()
            .put("key", s.key).put("pkg", s.packageName).put("app", label)
            .put("title", text(n, Notification.EXTRA_TITLE))
            .put("text", text(n, Notification.EXTRA_BIG_TEXT).ifEmpty { text(n, Notification.EXTRA_TEXT) })
            .put("time", s.postTime)
            .put("clearable", s.isClearable)
    }

    private fun text(n: Notification, key: String) = n.extras?.getCharSequence(key)?.toString()?.trim() ?: ""

    /** System placeholders like "MediaOngoingActivity": one CamelCase word naming a component, no message. */
    fun looksInternal(title: String) =
        title.isNotEmpty() && title.none { it.isWhitespace() } &&
            listOf("Activity", "Service", "Receiver", "Provider").any { title.endsWith(it) }
}
