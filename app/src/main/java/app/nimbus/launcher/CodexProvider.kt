package app.nimbus.launcher

import android.content.SharedPreferences
import org.json.JSONObject
import kotlin.concurrent.thread

/** OpenAI Codex CLI, signed in with a ChatGPT plan through device-code auth. */
object CodexProvider : Provider {
    override val id = "codex"
    override val name = "ChatGPT"
    override val maker = "OpenAI"
    override val installScript = """
        set -e
        curl -fsSL "https://github.com/openai/codex/releases/latest/download/codex-$(uname -m)-unknown-linux-musl.tar.gz" -o /tmp/codex.tgz
        tar -xzf /tmp/codex.tgz -C /tmp
        mv /tmp/codex-*-unknown-linux-musl /usr/local/bin/codex
        chmod +x /usr/local/bin/codex
        rm -f /tmp/codex.tgz
    """.trimIndent()

    override fun isInstalled(linux: Linux) = linux.guestFile("usr/local/bin/codex").exists()
    override fun isConnected(linux: Linux, prefs: SharedPreferences) = linux.guestFile("root/.codex/auth.json").exists()

    override fun prepare(linux: Linux, mcpUrl: String) {
        val config = """
            approval_policy = "never"
            sandbox_mode = "danger-full-access"

            [mcp_servers.phone]
            url = "$mcpUrl"
            default_tools_approval_mode = "approve"
        """.trimIndent()
        linux.guestFile("root/.codex").mkdirs()
        linux.guestFile("root/.codex/config.toml").writeText(config + "\n")
        // Codex reads standing instructions from AGENTS.md in the working directory
        linux.guestFile("root/AGENTS.md").writeText(Providers.INSTRUCTIONS + "\n")
    }

    // The guest is already the sandbox: Landlock and seccomp are not available under proot
    override fun command(session: String?, prompt: String) = buildList {
        addAll(listOf("codex", "exec", "--json", "--skip-git-repo-check", "--dangerously-bypass-approvals-and-sandbox", "--color", "never"))
        if (session != null) addAll(listOf("resume", session))
        add("-")
    }

    override fun parse(line: String) = CodexParser.parse(line)

    override fun json(linux: Linux, prefs: SharedPreferences) = super.json(linux, prefs).put("login", "device")

    override fun signOut(linux: Linux, prefs: SharedPreferences) {
        linux.guestFile("root/.codex/auth.json").delete()
    }

    override fun login(linux: Linux, prefs: SharedPreferences, emit: (JSONObject) -> Unit, openUrl: (String) -> Unit): LoginSession {
        val p = linux.start(listOf("codex", "login", "--device-auth"))
        thread(name = "codex-login") {
            val out = StringBuilder()
            var opened = false
            runCatching {
                val reader = p.inputStream.reader()
                val buf = CharArray(2048)
                while (true) {
                    val n = reader.read(buf)
                    if (n < 0) break
                    out.append(buf, 0, n)
                    val url = CodexParser.deviceUrl(out)
                    val code = CodexParser.deviceCode(out)
                    if (url != null && code != null) {
                        emit(JSONObject().put("stage", "device").put("url", url).put("code", code))
                        if (!opened) { opened = true; openUrl(url) }
                    }
                }
            }
            val ok = runCatching { p.waitFor() == 0 }.getOrDefault(false)
            if (ok && isConnected(linux, prefs)) emit(JSONObject().put("stage", "done"))
            else emit(JSONObject().put("stage", "error").put("text", LoginParser.tail(out)))
        }
        return object : LoginSession {
            override fun cancel() = p.destroy()
        }
    }
}

/** Maps `codex exec --json` events onto the same UI events StreamParser produces for Claude. */
object CodexParser {
    private val urlRe = Regex("https://auth\\.openai\\.com/\\S*device\\S*")
    private val codeRe = Regex("\\b[A-Z0-9]{4}-[A-Z0-9]{4,6}\\b")

    fun deviceUrl(out: CharSequence) = urlRe.find(LoginParser.strip(out))?.value
    fun deviceCode(out: CharSequence) = codeRe.find(LoginParser.strip(out))?.value

    fun parse(line: String): List<JSONObject> {
        val j = runCatching { JSONObject(line) }.getOrNull()
            ?: return listOf(JSONObject().put("type", "log").put("text", line))
        return when (j.optString("type")) {
            "thread.started" -> listOf(JSONObject().put("type", "start").put("session", j.optString("thread_id")))
            "item.started" -> item(j.optJSONObject("item"), started = true)
            "item.completed" -> item(j.optJSONObject("item"), started = false)
            "turn.completed" -> listOf(JSONObject().put("type", "done").put("ok", true))
            "turn.failed" -> listOf(JSONObject().put("type", "done").put("ok", false)
                .put("text", j.optJSONObject("error")?.optString("message") ?: "Turn failed"))
            "error" -> listOf(JSONObject().put("type", "log").put("text", j.optString("message")))
            else -> emptyList()
        }
    }

    private fun item(item: JSONObject?, started: Boolean): List<JSONObject> {
        item ?: return emptyList()
        val id = item.optString("id")
        return when (item.optString("type")) {
            // Codex does not stream message deltas in exec mode, so the whole reply arrives at once
            "agent_message" -> if (started) emptyList() else listOf(JSONObject().put("type", "delta").put("text", item.optString("text")))
            "mcp_tool_call" -> if (started) listOf(tool(id, item.optString("tool"), item.opt("arguments")))
                else listOf(done(id, item.optString("status") != "failed"))
            "command_execution" -> if (started) listOf(tool(id, "Bash", JSONObject().put("command", item.optString("command"))))
                else listOf(done(id, item.optInt("exit_code", 0) == 0))
            "web_search" -> if (started) listOf(tool(id, "WebSearch", JSONObject().put("query", item.optString("query"))))
                else listOf(done(id, true))
            "error" -> listOf(JSONObject().put("type", "log").put("text", item.optString("message")))
            else -> emptyList()
        }
    }

    private fun tool(id: String, name: String, input: Any?) = JSONObject().put("type", "tool").put("id", id).put("name", name)
        .put("input", when (input) {
            is JSONObject -> input
            is String -> runCatching { JSONObject(input) }.getOrDefault(JSONObject())
            else -> JSONObject()
        })

    private fun done(id: String, ok: Boolean) = JSONObject().put("type", "tool_done").put("id", id).put("ok", ok)
}
