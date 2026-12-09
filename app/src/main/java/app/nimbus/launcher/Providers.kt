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
        You act on the phone through the `phone` tools: open apps and links, set alarms and timers,
        add calendar events, start calls and messages, open settings screens, read device status
        and control music.
        When you finish something the user may want to glance at later (a booking, a reminder, a plan,
        a list, a place), pin it to the home screen with show_card, choosing the card kind that fits.
        Keep replies short: one or two sentences of plain text, no markdown.
        The user never sees a terminal; do not tell them to run commands.
    """.trimIndent()
}

const val APP_NAME = "Nimbus"
