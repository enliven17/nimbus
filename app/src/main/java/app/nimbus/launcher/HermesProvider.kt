package app.nimbus.launcher

import org.json.JSONObject

/**
 * Nous Research's Hermes Agent (Python, installed by its own script). Signed in by running
 * `hermes model` in the terminal; runs one-shot with `hermes chat -q ... --format stream-json`.
 */
object HermesProvider {
    /** The phone server's URL changes every launch, so config.yaml holds `${NIMBUS_MCP_URL}` and each run passes it. */
    @Volatile private var mcpUrl = ""

    fun create() = CliProvider(
        "hermes", "Hermes", "Nous Research",
        script = "set -e; apk add --no-progress bash curl git ca-certificates libstdc++ xz; " +
            "curl -fsSL https://hermes-agent.nousresearch.com/install.sh -o /tmp/hermes-install.sh; " +
            "bash /tmp/hermes-install.sh --skip-setup --skip-browser --skip-computer-use --no-gateway-service; " +
            "export PATH=\"/root/.local/bin:\$PATH\"; " +
            "hermes config set mcp_servers.phone.url '\${NIMBUS_MCP_URL}'",
        headless = { s, p ->
            listOf("hermes", "chat", "-q", p, "--format", "stream-json", "--yolo", "--source", "tool") +
                CliProvider.resume("--resume", s)
        },
        loginCommand = "hermes model",
        mcp = { _, url -> mcpUrl = url },
        parser = HermesParser::parse,
        environment = { mapOf("NIMBUS_MCP_URL" to mcpUrl) },
    )
}

/** Hermes' stream-json: Claude-like init and text, its own tool and result records. */
object HermesParser {
    fun parse(line: String): List<JSONObject> {
        val j = runCatching { JSONObject(line) }.getOrNull() ?: return GenericParser.parse(line)
        val id = j.optString("tool_call_id").ifEmpty { j.optString("name") }
        return when (j.optString("type")) {
            "tool_use" -> listOf(JSONObject().put("type", "tool").put("id", id)
                .put("name", StreamParser.toolName(j.optString("name"))).put("input", j.optJSONObject("input") ?: JSONObject()))
            "tool_result" -> listOf(JSONObject().put("type", "tool_done").put("id", id).put("ok", !j.optBoolean("is_error")))
            "result" -> {
                val ok = j.optInt("exit_code") == 0
                listOf(JSONObject().put("type", "done").put("ok", ok).put("session", j.optString("session_id"))
                    .put("text", if (ok) j.optString("text") else j.optString("error").ifEmpty { j.optString("text") })
                    .put("ms", j.optLong("duration_ms")))
            }
            else -> GenericParser.parse(line)
        }
    }
}
