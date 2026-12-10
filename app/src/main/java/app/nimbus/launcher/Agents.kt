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
import android.os.BatteryManager
import android.os.PowerManager
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDateTime
import java.time.ZoneId
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * The user's background agents: each has a name, an avatar, a job ("find remote React jobs") and a schedule,
 * and runs on the user's own AI provider. Runs are woken by inexact alarms (no always-on service, so no
 * battery drain between runs); each run sees its recent findings so it reports only what is new.
 */
class Agents(
    private val ctx: Context,
    private val prefs: SharedPreferences,
    private val agent: () -> Agent,
    private val emit: (String, String) -> Unit,
) {
    private val retry = Executors.newSingleThreadScheduledExecutor()
    private val running = java.util.Collections.synchronizedSet(HashSet<String>())

    private fun load(): MutableList<JSONObject> = JSONArray(prefs.getString(KEY, "[]")).let { a -> MutableList(a.length()) { a.getJSONObject(it) } }

    private fun save(list: List<JSONObject>) {
        prefs.edit().putString(KEY, JSONArray(list).toString()).apply()
        changed()
    }

    private fun changed() = emit("agents", all().toString())

    fun all(): JSONArray = JSONArray(load().map { a ->
        JSONObject(a.toString()).put("next", nextMillis(a) ?: JSONObject.NULL).put("running", a.optString("id") in running)
    })

    /** [json]: {name, avatar, role, schedule}. Returns an error to show, or "" when saved. */
    fun add(json: String): String = runCatching {
        val a = validated(JSONObject(json)) ?: return "Give it a name, a job and a schedule like \"daily 9:00\" or \"every 3 hours\"."
        val now = System.currentTimeMillis()
        a.put("id", UUID.randomUUID().toString()).put("created", now).put("anchor", now).put("history", JSONArray())
        synchronized(this) { save(load() + a) }
        schedule(a)
        ""
    }.getOrElse { it.message ?: "Couldn't save it" }

    fun update(id: String, json: String): String = runCatching {
        val patch = validated(JSONObject(json)) ?: return "Give it a name, a job and a schedule like \"daily 9:00\" or \"every 3 hours\"."
        val a = change(id) { a ->
            if (a.optString("schedule") != patch.optString("schedule")) a.put("anchor", System.currentTimeMillis())
            listOf("name", "avatar", "role", "schedule").forEach { a.put(it, patch.opt(it)) }
        } ?: return "That agent is gone"
        schedule(a)
        ""
    }.getOrElse { it.message ?: "Couldn't save it" }

    fun remove(id: String) {
        synchronized(this) { save(load().filterNot { it.optString("id") == id }) }
        alarms().cancel(intent(id))
    }

    fun setPaused(id: String, paused: Boolean) { change(id) { it.put("paused", paused) }?.let { schedule(it) } }

    fun seen(id: String) { change(id) { it.put("unread", false) } }

    fun runNow(id: String) { load().firstOrNull { it.optString("id") == id }?.let { run(it, 0, manual = true) } }

    /** Alarms are lost on reboot and app updates; the launcher starts at boot, so this runs from Hub.init. */
    fun scheduleAll() = load().forEach { schedule(it) }

    /** Called by the alarm. */
    fun fire(id: String) {
        val a = load().firstOrNull { it.optString("id") == id } ?: return
        if (a.optBoolean("paused")) return
        change(id) { it.put("lastRun", System.currentTimeMillis()) }?.let { schedule(it) }
        run(a, 0, manual = false)
    }

    private fun validated(j: JSONObject): JSONObject? {
        val name = j.optString("name").trim().take(40)
        val role = j.optString("role").trim().take(2000)
        val schedule = AgentSchedule.parse(j.optString("schedule")) ?: return null
        if (name.isEmpty() || role.isEmpty()) return null
        return JSONObject().put("name", name).put("role", role).put("schedule", schedule).put("avatar", j.optString("avatar").take(40))
    }

    private fun run(a: JSONObject, attempt: Int, manual: Boolean) {
        val id = a.optString("id")
        if (id in running) return
        if (!manual) skipReason()?.let { return record(a, false, "Skipped: $it.") }
        val power = ctx.getSystemService(PowerManager::class.java)
        val wake = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "nimbus:agent")
        wake.acquire(RUN_LIMIT_MS)
        running += id
        changed()
        val problem = agent().runHeadless(prompt(a)) { ok, text ->
            if (wake.isHeld) wake.release()
            running -= id
            record(a, ok, if (ok) text.ifBlank { "Nothing new." } else "Didn't finish: ${text.ifBlank { "the AI stopped" }}")
        }
        if (problem == null) return
        if (wake.isHeld) wake.release()
        running -= id
        // Busy with something the user asked, or another agent: try again a little later
        if (problem == Agent.BUSY && attempt < 6) { changed(); retry.schedule({ run(a, attempt + 1, manual) }, 5, TimeUnit.MINUTES) }
        else record(a, false, "Didn't run: $problem")
    }

    /** Scheduled runs wait for a better moment instead of draining a low battery. */
    private fun skipReason(): String? {
        if (ctx.getSystemService(PowerManager::class.java).isPowerSaveMode) return "battery saver was on"
        val bm = ctx.getSystemService(BatteryManager::class.java)
        if (bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) in 1 until LOW_BATTERY && !bm.isCharging) return "battery was low"
        return null
    }

    private fun prompt(a: JSONObject): String {
        val past = a.optJSONArray("history") ?: JSONArray()
        val recent = (0 until minOf(past.length(), 3)).mapNotNull { past.optJSONObject(it) }.filter { it.optBoolean("ok") }
            .joinToString("\n---\n") { it.optString("text").take(900) }
        return buildString {
            append("[You are \"${a.optString("name")}\", one of the user's background agents on their phone. ")
            append("Now: ${LocalDateTime.now().withNano(0)}. The user is not watching: don't ask questions. ")
            append("Don't send messages, call, post, pay or delete anything unless your job says exactly that. ")
            append("Use web search when your job needs fresh information. Report only what is new since your earlier reports; ")
            append("if nothing is new, say so in one line. Your final reply is what the user reads: keep it short and scannable, with links.]\n\n")
            append("Your job:\n").append(a.optString("role"))
            if (recent.isNotEmpty()) append("\n\nYour earlier reports (newest first):\n").append(recent)
        }
    }

    private fun record(a: JSONObject, ok: Boolean, text: String) {
        val entry = JSONObject().put("at", System.currentTimeMillis()).put("ok", ok).put("text", text.take(4000))
        change(a.optString("id")) { x ->
            val old = x.optJSONArray("history") ?: JSONArray()
            x.put("history", JSONArray(listOf(entry) + (0 until minOf(old.length(), HISTORY - 1)).map { old.get(it) }))
            if (ok) x.put("unread", true)
        }
        if (ok) notify(a, text) else changed()
    }

    private fun notify(a: JSONObject, text: String) {
        if (android.os.Build.VERSION.SDK_INT >= 33 &&
            ctx.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, "Agents", NotificationManager.IMPORTANCE_DEFAULT))
        val open = PendingIntent.getActivity(ctx, 0, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val title = a.optString("name")
        nm.notify(a.optString("id").hashCode(), Notification.Builder(ctx, CHANNEL).setSmallIcon(R.drawable.ic_orb).setContentTitle(title)
            .setContentText(text).setStyle(Notification.BigTextStyle().bigText(text)).setContentIntent(open).setAutoCancel(true).build())
    }

    private fun change(id: String, edit: (JSONObject) -> Unit): JSONObject? = synchronized(this) {
        val list = load()
        val a = list.firstOrNull { it.optString("id") == id } ?: return null
        edit(a)
        save(list)
        a
    }

    private fun schedule(a: JSONObject) {
        val pi = intent(a.optString("id"))
        val at = nextMillis(a) ?: return alarms().cancel(pi)
        alarms().setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
    }

    private fun nextMillis(a: JSONObject): Long? {
        if (a.optBoolean("paused")) return null
        val zone = ZoneId.systemDefault()
        val anchor = LocalDateTime.ofInstant(java.time.Instant.ofEpochMilli(a.optLong("anchor")), zone)
        return AgentSchedule.next(a.optString("schedule"), LocalDateTime.now(), anchor)?.atZone(zone)?.toInstant()?.toEpochMilli()
    }

    private fun alarms() = ctx.getSystemService(AlarmManager::class.java)

    private fun intent(id: String) = PendingIntent.getBroadcast(
        ctx, 0, Intent(ctx, AgentReceiver::class.java).setData(Uri.parse("nimbus://agent/$id")),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    private companion object {
        const val KEY = "agents"
        const val CHANNEL = "agents"
        const val HISTORY = 15
        const val LOW_BATTERY = 20
        const val RUN_LIMIT_MS = 8 * 60_000L
    }
}

/** Agent schedules: the routine forms, plus several times a day ("daily 09:00,18:00"). At most once an hour. */
object AgentSchedule {
    private val times = Regex("(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)?")

    fun parse(spec: String): String? {
        val s = spec.trim().lowercase()
        if (s.startsWith("once")) return null
        val kind = if ("weekday" in s) "weekdays" else "daily"
        // "daily 9:00, 18:00" / "9am and 6pm": more than one clock time
        if (Regex("every\\s*\\d").containsMatchIn(s).not()) {
            val found = times.findAll(s.replace(Regex("every day|daily|weekdays?|at|and|,"), " ")).mapNotNull { m ->
                var h = m.groupValues[1].toInt()
                val min = m.groupValues[2].ifEmpty { "0" }.toInt()
                when (m.groupValues[3]) { "pm" -> if (h < 12) h += 12; "am" -> if (h == 12) h = 0 }
                if (h > 23 || min > 59) null else "%02d:%02d".format(h, min)
            }.distinct().sorted().toList()
            if (found.size > 1) return "$kind ${found.take(6).joinToString(",")}"
        }
        return RoutineSchedule.parse(s)?.takeUnless { it.startsWith("once") }
    }

    fun next(spec: String, now: LocalDateTime, anchor: LocalDateTime): LocalDateTime? {
        val (kind, arg) = spec.split(' ', limit = 2).let { it[0] to it.getOrElse(1) { "" } }
        if (kind == "daily" || kind == "weekdays") return arg.split(',').mapNotNull { RoutineSchedule.next("$kind $it", now, anchor) }.minOrNull()
        return RoutineSchedule.next(spec, now, anchor)
    }
}

class AgentReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Hub.init(context)
        intent.data?.lastPathSegment?.let { Hub.agents.fire(it) }
    }
}
