package app.orb.launcher

import android.content.SharedPreferences
import org.json.JSONObject
import java.io.OutputStream
import kotlin.concurrent.thread

/** Runs Claude Code headless inside the guest and streams what it does as UI events. */
class Agent(
    private val linux: Linux,
    private val prefs: SharedPreferences,
    private val mcpUrl: () -> String,
    private val emit: (String, JSONObject) -> Unit,
    private val openUrl: (String) -> Unit,
) {
    @Volatile private var run: Process? = null
    @Volatile private var login: Process? = null
    private var loginInput: OutputStream? = null

    val token: String? get() = prefs.getString(KEY_TOKEN, null)
    val isRunning get() = run != null

    fun ask(prompt: String, fresh: Boolean) {
        val token = token ?: return emit("agent", JSONObject().put("type", "error").put("text", "Connect Claude first"))
        if (run != null) return
        writeMcpConfig()
        val session = if (fresh) null else prefs.getString(KEY_SESSION, null)
        val args = mutableListOf(
            "claude", "-p",
            "--output-format", "stream-json", "--verbose", "--include-partial-messages",
            "--mcp-config", MCP_CONFIG, "--strict-mcp-config",
            "--append-system-prompt", SYSTEM_PROMPT,
            "--allowedTools", "mcp__phone", "WebSearch", "WebFetch",
        )
        if (session != null) args += listOf("--resume", session)

        thread(name = "agent") {
            val p = linux.start(args, mapOf("CLAUDE_CODE_OAUTH_TOKEN" to token))
            run = p
            emit("agent", JSONObject().put("type", "begin").put("prompt", prompt))
            var finished = false
            try {
                p.outputStream.use { it.write(prompt.toByteArray()) }
                p.inputStream.bufferedReader().forEachLine { line ->
                    StreamParser.parse(line).forEach { e ->
                        if (e.optString("type") == "done") {
                            finished = true
                            e.optString("session").takeIf { it.isNotEmpty() }?.let {
                                prefs.edit().putString(KEY_SESSION, it).apply()
                            }
                        }
                        emit("agent", e)
                    }
                }
                val rc = p.waitFor()
                if (!finished) emit("agent", JSONObject().put("type", "done").put("ok", false).put("text", if (rc == 143 || rc == 137) "Stopped" else "Agent exited ($rc)"))
            } catch (e: Exception) {
                emit("agent", JSONObject().put("type", "done").put("ok", false).put("text", e.message ?: "Agent failed"))
            } finally {
                run = null
            }
        }
    }

    fun cancel() {
        run?.destroy()
    }

    fun forgetSession() = prefs.edit().remove(KEY_SESSION).apply()

    fun signOut() = prefs.edit().remove(KEY_TOKEN).remove(KEY_SESSION).apply()

    /** Runs `claude setup-token` on a pty, hands the sign-in URL to the browser and picks up the token. */
    fun startLogin() {
        login?.destroy()
        thread(name = "login") {
            val p = linux.start(listOf("script", "-q", "-c", "stty cols 4000 rows 60; claude setup-token", "/dev/null"))
            login = p
            loginInput = p.outputStream
            val out = StringBuilder()
            var urlSent = false
            var tokenFound: String? = null
            try {
                val reader = p.inputStream.reader()
                val buf = CharArray(4096)
                while (true) {
                    val n = reader.read(buf)
                    if (n < 0) break
                    out.append(buf, 0, n)
                    if (!urlSent) LoginParser.url(out)?.let {
                        urlSent = true
                        emit("login", JSONObject().put("stage", "url").put("url", it))
                        openUrl(it)
                    }
                    LoginParser.token(out)?.let { if (tokenFound == null) tokenFound = it }
                    if (urlSent && tokenFound == null) emit("login", JSONObject().put("stage", "url").put("url", LoginParser.url(out) ?: "").put("text", LoginParser.tail(out)))
                    if (tokenFound != null) break
                }
            } catch (_: Exception) {
            }
            p.destroy()
            login = null
            loginInput = null
            val t = tokenFound
            if (t != null) {
                prefs.edit().putString(KEY_TOKEN, t).apply()
                emit("login", JSONObject().put("stage", "done"))
            } else {
                emit("login", JSONObject().put("stage", "error").put("text", LoginParser.tail(out)))
            }
        }
    }

    fun submitLoginCode(code: String) {
        val input = loginInput ?: return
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

    fun cancelLogin() {
        login?.destroy()
    }

    private fun writeMcpConfig() {
        val config = JSONObject().put(
            "mcpServers",
            JSONObject().put("phone", JSONObject().put("type", "http").put("url", mcpUrl())),
        )
        linux.guestFile(MCP_CONFIG).apply { parentFile?.mkdirs() }.writeText(config.toString())
    }

    companion object {
        private const val KEY_TOKEN = "claude_token"
        private const val KEY_SESSION = "claude_session"
        private const val MCP_CONFIG = "/root/.orb/mcp.json"

        private val SYSTEM_PROMPT = """
            You are Orb, the assistant built into the user's Android home screen.
            You act on the phone through the `phone` tools: open apps and links, set alarms and timers,
            add calendar events, start calls and messages, change settings screens, and read device status.
            When you finish something the user may want to glance at later (a booking, a reminder, a summary),
            pin it to the home screen with show_card. Keep replies short: one or two sentences, plain text.
            Never ask the user to use a terminal.
        """.trimIndent()
    }
}

/** Pulls the sign-in URL and the token out of raw pty output. */
object LoginParser {
    private val osc8 = Regex("\u001B]8;[^;]*;(https://[^\u0007\u001B]+)")
    private val plainUrl = Regex("https://claude\\.(?:ai|com)/oauth/authorize\\S+")
    private val tokenRe = Regex("sk-ant-oat\\d\\d-[A-Za-z0-9_\\-]{20,}")
    private val ansi = Regex("\u001B\\[[0-9;?]*[ -/]*[@-~]|\u001B][^\u0007]*\u0007|\u001B[()][A-Z0-9]")

    fun url(out: CharSequence): String? =
        osc8.find(out)?.groupValues?.get(1) ?: plainUrl.find(strip(out))?.value

    fun token(out: CharSequence): String? = tokenRe.find(strip(out))?.value

    private val cursorForward = Regex("\u001B\\[(\\d*)C")

    /** Drops escape codes; the CLI draws spaces as cursor moves, so those become spaces. */
    fun strip(out: CharSequence) =
        ansi.replace(cursorForward.replace(out) { " ".repeat(it.groupValues[1].toIntOrNull() ?: 1) }, "")

    fun tail(out: CharSequence) = strip(out).lines().map { it.trim() }.filter { it.isNotEmpty() }.takeLast(3).joinToString(" ")
}
