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
class PhoneTools(
    private val ctx: Context, private val apps: Apps, private val cards: Cards, private val media: () -> Media,
    private val memory: Memory, private val routines: () -> Routines,
) {
    private val screen = Screen(ctx)
    private val messaging = Messaging(ctx, screen)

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
        Tool("call", "Open the dialer with a number ready; the user presses call.", schema(req("to", "Contact name or phone number"))) { a ->
            val to = a.getString("to")
            val number = if (Messaging.isNumber(to)) to else messaging.search(to)?.let { found ->
                found.firstOrNull { it.name.equals(to, true) }?.numbers?.firstOrNull() ?: found.singleOrNull()?.numbers?.firstOrNull()
                    ?: return@Tool if (found.isEmpty()) "No contact matches \"$to\"" else "Several match: ${found.joinToString("; ") { it.name }}. Ask which one."
            } ?: return@Tool messaging.searchText(to)
            val ok = Confirm.ask("Call this number?", listOf("To" to to, "Number" to number), button = "Call")
            if (ok != true) return@Tool Confirm.refusal(ok)
            start(Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + Uri.encode(number))))
            "Dialer opened for $number. The user presses call."
        },
        Tool(
            "ask_user",
            "Ask the user to approve something before you do it (posting, paying, deleting, booking, changing settings...). " +
                "Shows a card with Yes/No and waits. send_message, call and taps on buttons like Send or Pay already ask by themselves.",
            schema(req("question", "Short question, e.g. Post this photo to Instagram?"), opt("details", "What exactly will happen")),
        ) { a ->
            val ok = Confirm.ask(a.getString("question"), text = a.optString("details").ifBlank { null })
            when (ok) { true -> "The user said yes."; false -> "The user said no. Don't do it."; null -> "No answer. Don't do it." }
        },
        Tool(
            "send_message",
            "Send a text message to a contact or number through whatsapp, sms or telegram. Finds the contact, opens the chat with the " +
                "text and taps Send when phone control is on, then says whether it was sent. Only use when the user asked to send exactly this.",
            schema(req("app", "whatsapp, sms or telegram"), req("to", "Contact name or phone number"), req("text", "The message")),
        ) { a -> messaging.send(a.getString("app"), a.getString("to"), a.getString("text")) },
        Tool("contacts_search", "Find contacts by name; returns names and phone numbers.", schema(req("query", "Name or part of it"))) { a ->
            messaging.searchText(a.getString("query"))
        },
        Tool(
            "screen",
            "Read what is on screen now: the app in front and a numbered list of visible items (text, type, tap/edit/scroll flags, " +
                "center x,y). Use the numbers with tap, type and scroll. Needs phone control.",
            schema(),
        ) { _ -> screen.read() },
        Tool(
            "tap", "Tap an item on screen: by its number from screen, or by its visible text, or by x and y. Returns the new screen.",
            schema(optInt("id", "Item number from screen"), opt("text", "Visible text or label to tap"), optInt("x", "Screen x"), optInt("y", "Screen y")),
        ) { a -> screen.tap(a.optIntOrNull("id"), a.optString("text").ifBlank { null }, a.optIntOrNull("x"), a.optIntOrNull("y")) },
        Tool(
            "type", "Type text into a text field (replaces what is there): the item number from screen, or the focused field. Never for passwords.",
            schema(req("text", "Text to type"), optInt("id", "Item number of the field")),
        ) { a -> screen.type(a.optIntOrNull("id"), a.getString("text")) },
        Tool("press", "Press a key: back, home, recents, notifications, or enter (submit the focused field).", schema(req("key", "back, home, recents, notifications or enter"))) { a ->
            screen.press(a.getString("key"))
        },
        Tool("scroll", "Scroll the list on screen up or down.", schema(req("direction", "up or down"), optInt("id", "Item number of a scrollable list"))) { a ->
            screen.scroll(a.getString("direction"), a.optIntOrNull("id"))
        },
        Tool("wait_for", "Wait until some text shows on screen (up to 30 seconds), then return the screen.",
            schema(req("text", "Text to wait for"), optInt("seconds", "How long, default 10"))) { a ->
            screen.waitFor(a.getString("text"), a.optInt("seconds", 10))
        },
        Tool(
            "remember", "Save a lasting fact about the user (name, preferences, people, routines) for future chats. Only things the user told you " +
                "or asked you to remember; never passwords, codes or card numbers.",
            schema(req("fact", "One short fact, e.g. 'Ali is the user's brother'")),
        ) { a ->
            if (!memory.enabled()) "Memory is off in Settings, so nothing was saved."
            else "Remembered (id ${memory.add(a.getString("fact")).id})"
        },
        Tool("recall", "Look up saved facts about the user.", schema(opt("query", "What to look for; empty lists the newest"))) { a ->
            memory.recall(a.optString("query"), 15).joinToString("\n") { "${it.id}: ${it.text}" }.ifEmpty { "Nothing saved yet" }
        },
        Tool("forget", "Delete a saved fact by its id (from recall).", schema(req("id", "Fact id"))) { a ->
            if (memory.remove(a.getString("id"))) "Forgotten" else "No fact with that id"
        },
        Tool(
            "routine_add",
            "Schedule a prompt to run by itself later, e.g. every morning summarize notifications. The result is pinned as a home card.",
            schema(req("name", "Short name"), req("prompt", "What to do each time, written as a request"),
                req("schedule", "daily HH:MM, weekdays HH:MM, every N hours, or once YYYY-MM-DDTHH:MM (local time)")),
        ) { a ->
            val r = routines().add(a.getString("name"), a.getString("prompt"), a.getString("schedule"))
            val next = r.optLong("next", 0).takeIf { it > 0 }?.let { java.time.Instant.ofEpochMilli(it).atZone(ZoneId.systemDefault()).toLocalDateTime().withSecond(0).withNano(0) }
            "Routine added (id ${r.getString("id")}, ${r.getString("schedule")}, next run ${next ?: "never"})"
        },
        Tool("routine_list", "List scheduled routines.", schema()) { _ -> routines().all().toString() },
        Tool("routine_remove", "Delete a scheduled routine by id.", schema(req("id", "Routine id"))) { a ->
            if (routines().remove(a.getString("id"))) "Removed" else "No routine with that id"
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
        fun optInt(name: String, desc: String) = Triple(name, JSONObject().put("type", "integer").put("description", desc), false)
        fun JSONObject.optIntOrNull(key: String) = if (has(key) && !isNull(key)) runCatching { getInt(key) }.getOrNull() else null
    }
}
