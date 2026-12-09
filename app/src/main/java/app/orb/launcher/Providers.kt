package app.orb.launcher

import android.content.SharedPreferences
import org.json.JSONObject

/** A running sign-in that may need input from the user. */
interface LoginSession {
    fun submit(code: String) {}
    fun cancel()
}

/** One AI agent CLI the launcher can install, sign in to and drive headless. */
interface Provider {
    val id: String
    val name: String
    val maker: String

    /** Shell script run in the guest to install the CLI. */
    val installScript: String

    fun isInstalled(linux: Linux): Boolean
    fun isConnected(linux: Linux, prefs: SharedPreferences): Boolean

    /** Writes the MCP config and standing instructions where the CLI looks for them. */
    fun prepare(linux: Linux, mcpUrl: String)

    /** Command for one turn; the prompt is written to stdin. */
    fun command(session: String?): List<String>
    fun env(prefs: SharedPreferences): Map<String, String> = emptyMap()

    /** One output line -> UI events (see StreamParser for the shapes). */
    fun parse(line: String): List<JSONObject>

    fun login(linux: Linux, prefs: SharedPreferences, emit: (JSONObject) -> Unit, openUrl: (String) -> Unit): LoginSession
    fun signOut(linux: Linux, prefs: SharedPreferences)

    fun json(linux: Linux, prefs: SharedPreferences): JSONObject = JSONObject()
        .put("id", id).put("name", name).put("maker", maker)
        .put("installed", isInstalled(linux))
        .put("connected", isInstalled(linux) && isConnected(linux, prefs))
}

object Providers {
    val all: List<Provider> = listOf(ClaudeProvider, CodexProvider)
    fun byId(id: String?): Provider? = all.firstOrNull { it.id == id }

    val INSTRUCTIONS = """
        You are $APP_NAME, the assistant built into the user's Android home screen.
        You act on the phone through the `phone` tools: open apps and links, set alarms and timers,
        add calendar events, start calls and messages, open settings screens, read device status
        and control music.
        When you finish something the user may want to glance at later (a booking, a reminder, a plan,
        a list, a place), pin it to the home screen with show_card, choosing the card kind that fits.
        Keep replies short: one or two sentences of plain text, no markdown.
        The user never sees a terminal; do not tell them to run commands.
    """.trimIndent()
}

const val APP_NAME = "Orb"
