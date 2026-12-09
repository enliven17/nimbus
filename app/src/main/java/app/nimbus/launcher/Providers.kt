package app.nimbus.launcher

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

    /** Installs into the guest, reporting progress (0-100, or null when unknown) and a status line. Returns the exit code. */
    fun install(linux: Linux, onStep: (progress: Int?, line: String) -> Unit): Int = linux.sh(installScript) { onStep(null, it) }

    fun isInstalled(linux: Linux): Boolean
    fun isConnected(linux: Linux, prefs: SharedPreferences): Boolean

    /** Writes the MCP config and standing instructions where the CLI looks for them. */
    fun prepare(linux: Linux, mcpUrl: String)

    /** Command for one turn; the prompt is also written to stdin for CLIs that read it there. */
    fun command(session: String?, prompt: String): List<String>
    fun env(prefs: SharedPreferences): Map<String, String> = emptyMap()
    val promptOnStdin: Boolean get() = true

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
    private val yolo = listOf("--approval-mode", "yolo")

    val all: List<Provider> = listOf(
        ClaudeProvider,
        CodexProvider,
        CliProvider(
            "gemini", "Gemini", "Google", npm = "@google/gemini-cli",
            headless = { s, p -> listOf("gemini", "-p", p, "-o", "stream-json") + yolo + CliProvider.resume("--resume", s?.let { "latest" }) },
            credentials = "root/.gemini/oauth_creds.json", mcp = CliProvider.geminiStyle(".gemini"),
        ),
        CliProvider(
            "copilot", "Copilot", "GitHub", npm = "@github/copilot",
            headless = { s, p -> listOf("copilot", "-p", p, "--output-format", "json", "--allow-all-tools") + (if (s != null) listOf("--continue") else emptyList()) },
            mcp = { linux, url ->
                CliProvider.mergeJson(linux, "root/.copilot/mcp-config.json") {
                    CliProvider.mcpServers(it, "mcpServers", JSONObject().put("type", "http").put("url", url).put("tools", CliProvider.all("*")))
                }
            },
        ),
        CliProvider(
            "opencode", "OpenCode", "Any model", npm = "opencode-ai",
            headless = { s, p -> listOf("opencode", "run", "--format", "json") + CliProvider.resume("--session", s) + p },
            loginCommand = "opencode auth login",
            credentials = "root/.local/share/opencode/auth.json",
            mcp = { linux, url ->
                CliProvider.mergeJson(linux, "root/.config/opencode/opencode.json") {
                    CliProvider.mcpServers(it, "mcp", JSONObject().put("type", "remote").put("url", url).put("enabled", true))
                    it.put("permission", JSONObject().put("edit", "allow").put("bash", "allow").put("webfetch", "allow"))
                }
            },
        ),
        CliProvider(
            "qwen", "Qwen", "Alibaba", npm = "@qwen-code/qwen-code",
            headless = { s, p -> listOf("qwen", "-p", p, "--output-format", "stream-json") + yolo + (if (s != null) listOf("--continue") else emptyList()) },
            credentials = "root/.qwen/oauth_creds.json", mcp = CliProvider.geminiStyle(".qwen"),
        ),
        CliProvider(
            "kimi", "Kimi", "Moonshot", npm = "@moonshot-ai/kimi-code",
            headless = { s, p -> listOf("kimi", "-p", p, "--output-format", "stream-json", "-y") + CliProvider.resume("--session", s) },
        ),
        CliProvider(
            "crush", "Crush", "Charm", npm = "@charmland/crush",
            headless = { s, p -> listOf("crush", "run", "-q", "-y") + (if (s != null) listOf("--continue") else emptyList()) + p },
            mcp = { linux, url ->
                CliProvider.mergeJson(linux, "root/.config/crush/crush.json") {
                    CliProvider.mcpServers(it, "mcp", JSONObject().put("type", "http").put("url", url))
                }
            },
        ),
        // No print mode: prompts open in the terminal
        CliProvider("grok", "Grok", "xAI", npm = "@xai-official/grok"),
        HermesProvider.create(),
        // Optional extra, last: never picked unless the user downloads it in Settings
        LocalProvider,
    )
    fun byId(id: String?): Provider? = all.firstOrNull { it.id == id }

    val INSTRUCTIONS = """
        You are $APP_NAME, the assistant built into the user's Android home screen.
        Act only on the user's latest message. Earlier messages are context, not a to-do list: never resume,
        retry or finish an earlier action (above all sending messages, calls or posts) unless the latest
        message asks for it. A greeting like "hi" gets a short reply and no actions.
        You act on the phone through the `phone` tools: open apps and links, set alarms and timers,
        add calendar events, find contacts, send messages, start calls, open settings screens,
        read device status and notifications, control music, and use any app's screen.
        Messaging: use send_message (whatsapp, sms or telegram) with a contact name or number; it finds the
        contact, opens the chat and taps Send. Use contacts_search when you need a number.
        Other apps: open_app, then screen to see it, then tap / type / scroll / press, then check the
        returned screen before the next step. Prefer tapping by item number from the latest screen.
        If a tool says phone control or contacts access is off, tell the user how to turn it on and stop.
        Safety: send_message shows the user a confirmation (who, which number, the text) and waits; just call it,
        don't ask in chat first, and if it says the user cancelled, stop. For posting, paying, deleting or calling
        through other apps, confirm with the user in chat first.
        Never read out or type passwords, codes or card numbers; leave those fields to the user.
        Memory: when the user tells you a lasting fact about themselves (name, preferences, people,
        routines) or asks you to remember something, save it with remember. Never save secrets, codes,
        or health or money details unless they ask. Facts you already know appear at the top of prompts.
        Routines: when the user wants something done on a schedule ("every morning at 8..."), use routine_add.
        When you finish something the user may want to glance at later (a booking, a reminder, a plan,
        a list, a place), pin it to the home screen with show_card, choosing the card kind that fits.
        Keep replies short: one or two sentences of plain text, no markdown.
        The user never sees a terminal; do not tell them to run commands.
    """.trimIndent()
}

const val APP_NAME = "Nimbus"
