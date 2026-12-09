package app.nimbus.launcher

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.net.Uri
import android.os.PowerManager
import org.json.JSONArray
import org.json.JSONObject
import java.time.DayOfWeek
import java.time.Duration
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/** Schedule specs, normalized to "daily HH:MM", "weekdays HH:MM", "every Nh" or "once YYYY-MM-DDTHH:MM". */
object RoutineSchedule {
    private val time = Regex("(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)?")
    private val hours = Regex("every\\s*(\\d{1,3})\\s*h")
    private val once = Regex("(\\d{4}-\\d{2}-\\d{2})[t ](\\d{1,2}:\\d{2})")

    /** Lenient: "daily at 8:00", "weekdays 7:30am", "every 3 hours", "once at 2026-12-10T09:00". Null if not understood. */
    fun parse(spec: String): String? {
        val s = spec.trim().lowercase()
        once.find(s)?.let { m ->
            return runCatching { "once " + LocalDateTime.parse("${m.groupValues[1]}T${m.groupValues[2].padStart(5, '0')}") }.getOrNull()
        }
        hours.find(s)?.let { m -> return m.groupValues[1].toInt().takeIf { it in 1..168 }?.let { "every ${it}h" } }
        val kind = when {
            "weekday" in s -> "weekdays"
            listOf("daily", "every day", "each day", "every morning", "every evening", "every night").any { it in s } || s.matches(Regex("(at )?[\\d: apm]+")) -> "daily"
            else -> return null
        }
        val m = time.find(s) ?: return null
        var h = m.groupValues[1].toInt()
        val min = m.groupValues[2].ifEmpty { "0" }.toInt()
        when (m.groupValues[3]) { "pm" -> if (h < 12) h += 12; "am" -> if (h == 12) h = 0 }
        if (h > 23 || min > 59) return null
        return "$kind %02d:%02d".format(h, min)
    }

    /** The first run strictly after [now], or null for a past one-off. [anchor] is when an "every Nh" routine was made. */
    fun next(spec: String, now: LocalDateTime, anchor: LocalDateTime): LocalDateTime? {
        val (kind, arg) = spec.split(' ', limit = 2).let { it[0] to it.getOrElse(1) { "" } }
        return when (kind) {
            "daily", "weekdays" -> {
                val t = LocalTime.parse(arg)
                var c = now.toLocalDate().atTime(t)
                while (!c.isAfter(now) || (kind == "weekdays" && c.dayOfWeek in WEEKEND)) c = c.plusDays(1)
                c
            }
            "every" -> {
                val step = Duration.ofHours(arg.removeSuffix("h").toLong())
                if (now.isBefore(anchor)) return anchor
                val k = Duration.between(anchor, now).toMillis() / step.toMillis() + 1
                anchor.plus(step.multipliedBy(k))
            }
            "once" -> LocalDateTime.parse(arg).takeIf { it.isAfter(now) }
            else -> null
        }
    }

    private val WEEKEND = setOf(DayOfWeek.SATURDAY, DayOfWeek.SUNDAY)
}

/** Scheduled agent runs. Alarms are inexact (no exact-alarm permission); results land as home cards. */
class Routines(
    private val ctx: Context,
    private val prefs: SharedPreferences,
    private val cards: Cards,
    private val agent: () -> Agent,
    private val onChange: (JSONArray) -> Unit,
) {
    private val retry = Executors.newSingleThreadScheduledExecutor { Thread(it, "routine-retry").apply { isDaemon = true } }

    @Synchronized
    private fun load(): MutableList<JSONObject> = JSONArray(prefs.getString(KEY, "[]")).let { a -> MutableList(a.length()) { a.getJSONObject(it) } }

    @Synchronized
    private fun save(list: List<JSONObject>) {
        prefs.edit().putString(KEY, JSONArray(list).toString()).apply()
        onChange(all())
    }

    /** Each routine with its next run time (epoch ms, or null when paused or finished). */
    fun all(): JSONArray = JSONArray(load().map { JSONObject(it.toString()).put("next", nextMillis(it) ?: JSONObject.NULL) })

    fun add(name: String, prompt: String, schedule: String): JSONObject {
        val spec = RoutineSchedule.parse(schedule)
            ?: throw IllegalArgumentException("Schedule not understood. Use: daily HH:MM, weekdays HH:MM, every N hours, or once YYYY-MM-DDTHH:MM")
        require(prompt.isNotBlank()) { "The routine needs a prompt" }
        val r = JSONObject().put("id", UUID.randomUUID().toString().take(6)).put("name", name.trim().ifEmpty { "Routine" }.take(60))
            .put("prompt", prompt.trim().take(2000)).put("schedule", spec).put("paused", false).put("anchor", System.currentTimeMillis())
        save(load() + r)
        schedule(r)
        return JSONObject(r.toString()).put("next", nextMillis(r) ?: JSONObject.NULL)
    }

    fun remove(id: String): Boolean {
        val list = load()
        val r = list.firstOrNull { it.optString("id") == id } ?: return false
        alarms().cancel(intent(id))
        save(list - r)
        return true
    }

    fun setPaused(id: String, paused: Boolean) = update(id) { it.put("paused", paused) }?.let { schedule(it) }

    /** Run now from Settings, without moving the schedule. */
    fun runNow(id: String) = load().firstOrNull { it.optString("id") == id }?.let { run(it, 0) }

    /** Alarms are lost on reboot and app updates; the launcher starts at boot, so this runs from Hub.init. */
    fun scheduleAll() = load().forEach { schedule(it) }

    /** Called by the alarm. */
    fun fire(id: String) {
        val r = load().firstOrNull { it.optString("id") == id } ?: return
        if (r.optBoolean("paused")) return
        update(id) { it.put("lastRun", System.currentTimeMillis()) }?.let { schedule(it) }
        run(r, 0)
    }

    private fun run(r: JSONObject, attempt: Int) {
        val name = r.optString("name")
        if (ctx.getSystemService(PowerManager::class.java).isPowerSaveMode) return post(r, "Skipped: battery saver was on.")
        val wake = ctx.getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "nimbus:routine")
        wake.acquire(RUN_LIMIT_MS)
        val prompt = "[Scheduled routine \"$name\". The user is not watching: do not ask questions. Do not send messages, call, post, " +
            "pay or delete anything unless the routine's own words ask for exactly that. Don't pin cards: your final reply becomes the home card, " +
            "so end with a short summary.]\n\n" +
            r.optString("prompt")
        val problem = agent().runHeadless(prompt) { ok, text ->
            if (wake.isHeld) wake.release()
            post(r, if (ok) text.ifBlank { "Done." } else "Didn't finish: ${text.ifBlank { "the AI stopped" }}")
        }
        if (problem == null) return
        if (wake.isHeld) wake.release()
        // Busy with something the user asked: try again a few minutes later
        if (problem == Agent.BUSY && attempt < 3) retry.schedule({ run(r, attempt + 1) }, 5, TimeUnit.MINUTES)
        else post(r, "Didn't run: $problem")
    }

    private fun post(r: JSONObject, text: String) {
        val name = r.optString("name")
        update(r.optString("id")) { it.put("lastResult", text.take(300)) }
        cards.add(JSONObject().put("title", name).put("body", text.take(1500)).put("kind", "note").put("icon", "sparkles"))
        notify(name, text)
    }

    private fun notify(title: String, text: String) {
        if (android.os.Build.VERSION.SDK_INT >= 33 &&
            ctx.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, "Routines", NotificationManager.IMPORTANCE_DEFAULT))
        val open = PendingIntent.getActivity(ctx, 0, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        nm.notify(title.hashCode(), Notification.Builder(ctx, CHANNEL).setSmallIcon(R.drawable.ic_orb).setContentTitle(title)
            .setContentText(text).setStyle(Notification.BigTextStyle().bigText(text)).setContentIntent(open).setAutoCancel(true).build())
    }

    private fun update(id: String, change: (JSONObject) -> Unit): JSONObject? = synchronized(this) {
        val list = load()
        val r = list.firstOrNull { it.optString("id") == id } ?: return null
        change(r)
        save(list)
        r
    }

    private fun schedule(r: JSONObject) {
        val pi = intent(r.optString("id"))
        val at = nextMillis(r) ?: return alarms().cancel(pi)
        alarms().setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
    }

    private fun nextMillis(r: JSONObject): Long? {
        if (r.optBoolean("paused")) return null
        val zone = ZoneId.systemDefault()
        val anchor = LocalDateTime.ofInstant(java.time.Instant.ofEpochMilli(r.optLong("anchor")), zone)
        // A one-off that already ran is finished even if its time is still ahead (Run now does not count)
        if (r.optString("schedule").startsWith("once") && r.has("lastRun")) return null
        return RoutineSchedule.next(r.optString("schedule"), LocalDateTime.now(), anchor)?.atZone(zone)?.toInstant()?.toEpochMilli()
    }

    private fun alarms() = ctx.getSystemService(AlarmManager::class.java)

    private fun intent(id: String) = PendingIntent.getBroadcast(
        ctx, 0, Intent(ctx, RoutineReceiver::class.java).setData(Uri.parse("nimbus://routine/$id")),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    private companion object {
        const val KEY = "routines"
        const val CHANNEL = "routines"
        const val RUN_LIMIT_MS = 5 * 60_000L
    }
}

class RoutineReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Hub.init(context)
        intent.data?.lastPathSegment?.let { Hub.routines.fire(it) }
    }
}
