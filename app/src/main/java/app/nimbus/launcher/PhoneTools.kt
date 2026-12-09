package app.nimbus.launcher

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.provider.AlarmClock
import android.provider.CalendarContract
import android.provider.Settings
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.ZonedDateTime

class Tool(val name: String, val description: String, val schema: JSONObject, val run: (JSONObject) -> String)

/** What the agent can do on the phone. Exposed to the AI CLI over MCP. */
class PhoneTools(private val ctx: Context, private val apps: Apps, private val cards: Cards, private val media: () -> Media) {

    val all: List<Tool> = listOf(
        Tool("list_apps", "List installed apps, optionally filtered by a name query.", schema(opt("query", "Part of an app name"))) { a ->
            val q = a.optString("query").lowercase()
            apps.list().filter { q.isEmpty() || it.label.lowercase().contains(q) }
                .joinToString("\n") { "${it.label} (${it.pkg})" }.ifEmpty { "No matching apps" }
        },
        Tool("open_app", "Open an installed app by name or package name.", schema(req("app", "App name or package"))) { a ->
            val app = apps.find(a.getString("app")) ?: return@Tool "No app matches '${a.getString("app")}'"
            if (apps.launch(app.pkg)) "Opened ${app.label}" else "Could not open ${app.label}"
        },
        Tool("open_url", "Open a link: https web pages, maps (geo:), app deep links.", schema(req("url", "The URL to open"))) { a ->
            start(Intent(Intent.ACTION_VIEW, Uri.parse(a.getString("url"))))
            "Opened ${a.getString("url")}"
        },
        Tool(
            "set_alarm", "Set an alarm in the clock app.",
            schema(reqInt("hour", "0-23"), reqInt("minute", "0-59"), opt("label", "Alarm label")),
        ) { a ->
            start(
                Intent(AlarmClock.ACTION_SET_ALARM)
                    .putExtra(AlarmClock.EXTRA_HOUR, a.getInt("hour"))
                    .putExtra(AlarmClock.EXTRA_MINUTES, a.getInt("minute"))
                    .putExtra(AlarmClock.EXTRA_MESSAGE, a.optString("label"))
                    .putExtra(AlarmClock.EXTRA_SKIP_UI, true)
            )
            "Alarm set for %02d:%02d".format(a.getInt("hour"), a.getInt("minute"))
        },
        Tool("set_timer", "Start a countdown timer.", schema(reqInt("seconds", "Length in seconds, e.g. 120 for 2 minutes"), opt("label", "Timer label"))) { a ->
            start(
                Intent(AlarmClock.ACTION_SET_TIMER)
                    .putExtra(AlarmClock.EXTRA_LENGTH, a.getInt("seconds"))
                    .putExtra(AlarmClock.EXTRA_MESSAGE, a.optString("label"))
                    .putExtra(AlarmClock.EXTRA_SKIP_UI, true)
            )
            "Timer started for ${a.getInt("seconds")} seconds"
        },
        Tool(
            "add_calendar_event", "Open the calendar with a new event filled in for the user to save. Times are local, ISO format like 2026-12-10T15:00.",
            schema(req("title", "Event title"), req("start", "Local start time"), opt("end", "Local end time"), opt("location", "Where"), opt("description", "Notes")),
        ) { a ->
            val start = millis(a.getString("start"))
            val end = a.optString("end").takeIf { it.isNotEmpty() }?.let(::millis) ?: (start + 60 * 60 * 1000)
            start(
                Intent(Intent.ACTION_INSERT, CalendarContract.Events.CONTENT_URI)
                    .putExtra(CalendarContract.Events.TITLE, a.getString("title"))
                    .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, start)
                    .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, end)
                    .putExtra(CalendarContract.Events.EVENT_LOCATION, a.optString("location"))
                    .putExtra(CalendarContract.Events.DESCRIPTION, a.optString("description"))
            )
            "Calendar opened with '${a.getString("title")}', waiting for the user to save"
        },
        Tool("call", "Open the dialer with a number ready to call.", schema(req("number", "Phone number"))) { a ->
            start(Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + Uri.encode(a.getString("number")))))
            "Dialer opened for ${a.getString("number")}"
        },
        Tool("message", "Open the messages app with a text ready to send.", schema(req("number", "Phone number"), req("text", "Message"))) { a ->
            start(Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + Uri.encode(a.getString("number")))).putExtra("sms_body", a.getString("text")))
            "Message drafted to ${a.getString("number")}"
        },
        Tool(
            "open_settings", "Open a settings screen: wifi, bluetooth, display, sound, battery, apps, location, notifications, or main.",
            schema(req("page", "Which settings screen")),
        ) { a ->
            val action = SETTINGS[a.getString("page").lowercase()] ?: Settings.ACTION_SETTINGS
            start(Intent(action))
            "Opened ${a.getString("page")} settings"
        },
        Tool("device_status", "Battery, charging state, local time, time zone and phone model.", schema()) { _ ->
            val bm = ctx.getSystemService(BatteryManager::class.java)
            JSONObject()
                .put("battery_percent", bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY))
                .put("charging", bm.isCharging)
                .put("local_time", LocalDateTime.now().withNano(0).toString())
                .put("time_zone", ZoneId.systemDefault().id)
                .put("model", "${Build.MANUFACTURER} ${Build.MODEL}")
                .put("android", Build.VERSION.RELEASE)
                .toString()
        },
        Tool(
            "show_card",
            "Pin a card to the home screen, for results the user will want to glance at later. Pick the kind that fits: " +
                "event (a time and place), travel (flight, train, ride: put route and times in facts), reminder, list (items), " +
                "place (address, url to maps), music, note (body text), link (url).",
            schema(
                req("title", "Short title"), opt("subtitle", "One short line"), opt("body", "A few lines of detail"),
                opt("kind", "event, travel, reminder, list, place, music, note or link"),
                opt("icon", "One of: sparkles, plane, car, train, calendar, alarm, mail, cart, note, map, music, check, food, money"),
                opt("when", "ISO local date-time this card is about, if any"),
                opt("url", "Link opened when the card is tapped"),
                arr("items", "List entries, for kind list", JSONObject().put("type", "string")),
                arr("facts", "Label and value pairs shown as rows, e.g. From / To / Seat",
                    JSONObject().put("type", "object").put("properties", JSONObject()
                        .put("label", JSONObject().put("type", "string")).put("value", JSONObject().put("type", "string")))),
            ),
        ) { a ->
            "Card pinned (id ${cards.add(a)})"
        },
        Tool("media", "See what is playing and control music or podcasts: action is status, play, pause, toggle, next or previous.",
            schema(req("action", "status, play, pause, toggle, next or previous"))) { a ->
            val action = a.getString("action")
            when {
                !media().hasAccess -> "Media access is off. Ask the user to turn on media access for the launcher in its settings."
                action == "status" -> media().state().apply { remove("art") }.toString()
                media().control(action) -> "Done"
                else -> "Nothing is playing"
            }
        },
        Tool("notifications", "Read the phone's current notifications (app, title, text, time), newest first.", schema()) { _ ->
            if (!media().hasAccess) "Notification access is off. Ask the user to allow it from the card on the home screen."
            else Notifs.list(20).toString()
        },
        Tool("list_cards", "List the cards pinned to the home screen.", schema()) { _ -> cards.all().toString() },
        Tool("remove_card", "Remove a pinned home screen card.", schema(req("id", "Card id"))) { a ->
            if (cards.remove(a.getString("id"))) "Removed" else "No card with that id"
        },
    )

    fun call(name: String, args: JSONObject): String {
        val tool = all.firstOrNull { it.name == name } ?: throw IllegalArgumentException("Unknown tool $name")
        return tool.run(args)
    }

    private fun start(intent: Intent) = ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))

    private fun millis(local: String) = LocalDateTime.parse(local).let { ZonedDateTime.of(it, ZoneId.systemDefault()).toInstant().toEpochMilli() }

    private companion object {
        val SETTINGS = mapOf(
            "wifi" to Settings.ACTION_WIFI_SETTINGS,
            "bluetooth" to Settings.ACTION_BLUETOOTH_SETTINGS,
            "display" to Settings.ACTION_DISPLAY_SETTINGS,
            "sound" to Settings.ACTION_SOUND_SETTINGS,
            "battery" to Intent.ACTION_POWER_USAGE_SUMMARY,
            "apps" to Settings.ACTION_APPLICATION_SETTINGS,
            "location" to Settings.ACTION_LOCATION_SOURCE_SETTINGS,
            "notifications" to Settings.ACTION_ALL_APPS_NOTIFICATION_SETTINGS,
            "main" to Settings.ACTION_SETTINGS,
        )

        fun schema(vararg props: Triple<String, JSONObject, Boolean>): JSONObject {
            val p = JSONObject()
            val required = JSONArray()
            props.forEach { (name, spec, isRequired) -> p.put(name, spec); if (isRequired) required.put(name) }
            return JSONObject().put("type", "object").put("properties", p).put("required", required)
        }

        fun req(name: String, desc: String) = Triple(name, JSONObject().put("type", "string").put("description", desc), true)
        fun reqInt(name: String, desc: String) = Triple(name, JSONObject().put("type", "integer").put("description", desc), true)
        fun arr(name: String, desc: String, item: JSONObject) =
            Triple(name, JSONObject().put("type", "array").put("description", desc).put("items", item), false)
        fun opt(name: String, desc: String) = Triple(name, JSONObject().put("type", "string").put("description", desc), false)
    }
}
