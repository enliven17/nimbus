package app.nimbus.launcher

import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

/**
 * An agent CLI driven from data: installed with npm (or its own script), signed in by running its own
 * login in the terminal, and run headless when it has a print mode. Ones without a print mode open
 * in the terminal with the prompt, like a plain coding agent.
 */
class CliProvider(
    override val id: String,
    override val name: String,
    override val maker: String,
    /** npm package, or null when [script] installs it. */
    private val npm: String? = null,
    private val script: String? = null,
    private val bin: String = id,
    /** Headless command for one turn (prompt on stdin), or null to run in the terminal instead. */
    private val headless: ((session: String?, prompt: String) -> List<String>)? = null,
    /** What the user runs in the terminal to sign in. */
    val loginCommand: String = bin,
    /** Guest file that exists once signed in; null when only the user can tell us. */
    private val credentials: String? = null,
    /** Writes MCP config pointing at the phone server. */
    private val mcp: ((Linux, String) -> Unit)? = null,
    private val parser: (String) -> List<JSONObject> = GenericParser::parse,
    private val environment: () -> Map<String, String> = { emptyMap() },
) : Provider {
    override val installScript: String
        get() = script ?: "set -e; command -v npm >/dev/null || apk add --no-progress nodejs npm; " +
            "npm install -g --no-fund --no-audit --allow-scripts=$npm $npm"

    val interactive get() = headless == null
    override val promptOnStdin get() = false

    override fun isInstalled(linux: Linux) =
        listOf("usr/local/bin/$bin", "usr/bin/$bin", "root/.local/bin/$bin").any { linux.guestFile(it).exists() }

    override fun isConnected(linux: Linux, prefs: SharedPreferences) =
        credentials?.let { linux.guestFile(it).exists() } ?: prefs.getBoolean("connected_$id", false)

    /** Called when the user says they finished signing in in the terminal. */
    fun confirmLogin(linux: Linux, prefs: SharedPreferences): Boolean {
        if (credentials == null) prefs.edit().putBoolean("connected_$id", true).apply()
        return isConnected(linux, prefs)
    }

    override fun prepare(linux: Linux, mcpUrl: String) {
        // Each CLI reads its standing instructions from a different file in the working directory
        listOf("AGENTS.md", "GEMINI.md", "QWEN.md", "CRUSH.md").forEach { linux.guestFile("root/$it").writeText(Providers.INSTRUCTIONS + "\n") }
        mcp?.invoke(linux, mcpUrl)
    }

    override fun command(session: String?, prompt: String) = headless?.invoke(session, prompt) ?: listOf(bin)

    /** The terminal line for one prompt, for providers without a print mode. */
    fun terminalCommand(prompt: String) = "$bin " + shellQuote(prompt)

    override fun parse(line: String) = parser(line)
    override fun env(prefs: SharedPreferences) = environment()

    override fun signOut(linux: Linux, prefs: SharedPreferences) {
        credentials?.let { linux.guestFile(it).delete() }
        prefs.edit().remove("connected_$id").apply()
    }

    override fun login(linux: Linux, prefs: SharedPreferences, emit: (JSONObject) -> Unit, openUrl: (String) -> Unit): LoginSession {
        emit(JSONObject().put("stage", "terminal").put("command", loginCommand))
        return object : LoginSession { override fun cancel() {} }
    }

    override fun json(linux: Linux, prefs: SharedPreferences) = super.json(linux, prefs)
        .put("login", "terminal").put("interactive", interactive)

    companion object {
        fun shellQuote(s: String) = "'" + s.replace("'", "'\\''") + "'"

        fun writeJson(linux: Linux, path: String, json: JSONObject) {
            linux.guestFile(path).apply { parentFile?.mkdirs() }.writeText(json.toString(2))
        }

        /** Merges our server into a settings file the CLI also writes to, keeping the user's own settings. */
        fun mergeJson(linux: Linux, path: String, change: (JSONObject) -> Unit) {
            val f = linux.guestFile(path)
            val json = runCatching { JSONObject(f.readText()) }.getOrDefault(JSONObject())
            change(json)
            writeJson(linux, path, json)
        }

        fun mcpServers(json: JSONObject, key: String, server: JSONObject) {
            val servers = json.optJSONObject(key) ?: JSONObject().also { json.put(key, it) }
            servers.put("phone", server)
        }

        fun geminiStyle(dir: String) = { linux: Linux, url: String ->
            mergeJson(linux, "root/$dir/settings.json") {
                mcpServers(it, "mcpServers", JSONObject().put("httpUrl", url).put("trust", true))
            }
        }

        fun resume(flag: String, session: String?) = if (session != null) listOf(flag, session) else emptyList()
        fun all(vararg tools: String) = JSONArray(tools.toList())
    }
}

/** Reads the event shapes the agent CLIs use (Claude-style, Gemini-style, OpenCode parts) and plain text. */
object GenericParser {
    private val claudeTypes = setOf("system", "assistant", "user", "result", "stream_event")

    fun parse(line: String): List<JSONObject> {
        if (line.isBlank()) return emptyList()
        val j = runCatching { JSONObject(line) }.getOrNull()
            ?: return listOf(JSONObject().put("type", "delta").put("text", LoginParser.strip(line) + "\n"))
        val type = j.optString("type")
        if (type in claudeTypes) return StreamParser.parse(line)
        return when (type) {
            "init" -> listOf(JSONObject().put("type", "start").put("session", j.optString("session_id")))
            "message" -> if (j.optString("role") == "assistant") text(j.optString("content")) else emptyList()
            "tool_use" -> {
                val part = j.optJSONObject("part")
                if (part != null) opencodeTool(part)
                else listOf(tool(j.optString("tool_id"), j.optString("tool_name"), j.optJSONObject("parameters")))
            }
            "tool_result" -> listOf(done(j.optString("tool_id"), j.optString("status") != "error"))
            "text" -> text(j.optJSONObject("part")?.optString("text") ?: j.optString("text"))
            "error" -> listOf(JSONObject().put("type", "log").put("text", j.optString("message", line)))
            else -> {
                val sid = j.optString("sessionID", j.optString("session_id"))
                if (sid.isNotEmpty() && type == "step_start") listOf(JSONObject().put("type", "start").put("session", sid)) else emptyList()
            }
        }
    }

    private fun opencodeTool(part: JSONObject): List<JSONObject> {
        val id = part.optString("callID", part.optString("id"))
        val state = part.optJSONObject("state")
        val t = tool(id, part.optString("tool"), state?.optJSONObject("input"))
        return when (state?.optString("status")) {
            "completed" -> listOf(t, done(id, true))
            "error" -> listOf(t, done(id, false))
            else -> listOf(t)
        }
    }

    private fun text(s: String) = if (s.isEmpty()) emptyList() else listOf(JSONObject().put("type", "delta").put("text", s))
    private fun tool(id: String, name: String, input: JSONObject?) = JSONObject().put("type", "tool").put("id", id)
        .put("name", StreamParser.toolName(name)).put("input", input ?: JSONObject())
    private fun done(id: String, ok: Boolean) = JSONObject().put("type", "tool_done").put("id", id).put("ok", ok)
}
