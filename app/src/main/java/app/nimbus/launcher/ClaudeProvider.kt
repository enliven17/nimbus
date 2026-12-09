package app.nimbus.launcher

import android.content.SharedPreferences
import org.json.JSONObject
import kotlin.concurrent.thread

/** Claude Code. Signs in with `claude setup-token`, which prints a token we keep and pass back in. */
object ClaudeProvider : Provider {
    override val id = "claude"
    override val name = "Claude"
    override val maker = "Anthropic"
    override val installScript = "curl -fsSL https://claude.ai/install.sh -o /tmp/install.sh && bash /tmp/install.sh"

    private const val KEY_TOKEN = "claude_token"

    fun token(prefs: SharedPreferences): String? = prefs.getString(KEY_TOKEN, null)
    private const val MCP_CONFIG = "/root/.nimbus/mcp.json"

    override fun isInstalled(linux: Linux) = linux.guestFile("root/.local/share/claude/versions").isDirectory
    override fun isConnected(linux: Linux, prefs: SharedPreferences) = prefs.getString(KEY_TOKEN, null) != null

    override fun prepare(linux: Linux, mcpUrl: String) {
        val config = JSONObject().put("mcpServers", JSONObject().put("phone", JSONObject().put("type", "http").put("url", mcpUrl)))
        linux.guestFile(MCP_CONFIG).apply { parentFile?.mkdirs() }.writeText(config.toString())
    }

    override fun command(session: String?, prompt: String) = buildList {
        addAll(listOf(
            "claude", "-p",
            "--output-format", "stream-json", "--verbose", "--include-partial-messages",
            "--mcp-config", MCP_CONFIG, "--strict-mcp-config",
            "--append-system-prompt", Providers.INSTRUCTIONS,
            "--allowedTools", "mcp__phone", "WebSearch", "WebFetch",
        ))
        if (session != null) addAll(listOf("--resume", session))
    }

    override fun env(prefs: SharedPreferences) =
        prefs.getString(KEY_TOKEN, null)?.let { mapOf("CLAUDE_CODE_OAUTH_TOKEN" to it) } ?: emptyMap()

    override fun parse(line: String) = StreamParser.parse(line)

    override fun json(linux: Linux, prefs: SharedPreferences) = super.json(linux, prefs).put("login", "code")

    override fun signOut(linux: Linux, prefs: SharedPreferences) = prefs.edit().remove(KEY_TOKEN).apply()

    /** `setup-token` needs a terminal, so it runs under `script`; the URL goes to the browser and the code comes back. */
    override fun login(linux: Linux, prefs: SharedPreferences, emit: (JSONObject) -> Unit, openUrl: (String) -> Unit): LoginSession {
        val p = linux.start(listOf("script", "-q", "-c", "stty cols 4000 rows 60; claude setup-token", "/dev/null"))
        val input = p.outputStream
        thread(name = "claude-login") {
            val out = StringBuilder()
            var url: String? = null
            var token: String? = null
            runCatching {
                val reader = p.inputStream.reader()
                val buf = CharArray(4096)
                while (token == null) {
                    val n = reader.read(buf)
                    if (n < 0) break
                    out.append(buf, 0, n)
                    if (url == null) LoginParser.url(out)?.let { url = it; openUrl(it) }
                    token = LoginParser.token(out)
                    if (url != null && token == null) emit(JSONObject().put("stage", "url").put("url", url).put("text", LoginParser.tail(out)))
                }
            }
            p.destroy()
            val t = token
            if (t != null) {
                prefs.edit().putString(KEY_TOKEN, t).apply()
                emit(JSONObject().put("stage", "done"))
            } else {
                emit(JSONObject().put("stage", "error").put("text", LoginParser.tail(out)))
            }
        }
        return object : LoginSession {
            override fun submit(code: String) {
                thread {
                    runCatching {
                        // Sent in one chunk the CLI treats the Enter as part of a paste, so press it separately
                        input.write(code.trim().toByteArray())
                        input.flush()
                        Thread.sleep(500)
                        input.write("\r".toByteArray())
                        input.flush()
                    }
                }
            }

            override fun cancel() = p.destroy()
        }
    }
}

/** Pulls the sign-in URL and the token out of raw pty output. */
object LoginParser {
    private val osc8 = Regex("\u001B]8;[^;]*;(https://[^\u0007\u001B]+)")
    private val plainUrl = Regex("https://claude\\.(?:ai|com)/oauth/authorize\\S+")
    private val tokenRe = Regex("sk-ant-oat\\d\\d-[A-Za-z0-9_\\-]{20,}")
    private val ansi = Regex("\u001B\\[[0-9;?]*[ -/]*[@-~]|\u001B][^\u0007]*\u0007|\u001B[()][A-Z0-9]")
    private val cursorForward = Regex("\u001B\\[(\\d*)C")

    fun url(out: CharSequence): String? =
        osc8.find(out)?.groupValues?.get(1) ?: plainUrl.find(strip(out))?.value

    fun token(out: CharSequence): String? = tokenRe.find(strip(out))?.value

    /** Drops escape codes; the CLI draws spaces as cursor moves, so those become spaces. */
    fun strip(out: CharSequence) =
        ansi.replace(cursorForward.replace(out) { " ".repeat(it.groupValues[1].toIntOrNull() ?: 1) }, "")

    fun tail(out: CharSequence) = strip(out).lines().map { it.trim() }.filter { it.isNotEmpty() }.takeLast(3).joinToString(" ")
}
