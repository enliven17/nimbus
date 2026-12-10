package app.nimbus.launcher

import org.json.JSONArray
import org.json.JSONObject

/**
 * Turns one line of `claude -p --output-format stream-json --include-partial-messages`
 * into the small events the UI renders. Lines that are not JSON become "log" events.
 */
object StreamParser {
    fun parse(line: String): List<JSONObject> {
        val trimmed = line.trim()
        if (trimmed.isEmpty()) return emptyList()
        val msg = try {
            JSONObject(trimmed)
        } catch (_: Exception) {
            return listOf(event("log", "text" to trimmed))
        }
        // debug: which message kinds arrive (type, subtype and keys only, never content)
        if (msg.optString("type") !in setOf("stream_event")) android.util.Log.d("NimbusStream",
            "${msg.optString("type")}/${msg.optString("subtype")} keys=${msg.keys().asSequence().toList()}" +
                (msg.optJSONObject("rate_limit_info")?.let { " info=$it" } ?: ""))
        return when (msg.optString("type")) {
            // Plan limits ride along with every reply: the usage widget reads them here (the usage endpoint rate-limits hard)
            "rate_limit_event" -> msg.optJSONObject("rate_limit_info")?.let { listOf(event("ratelimit", "info" to it)) } ?: emptyList()

            "system" -> if (msg.optString("subtype") == "init") {
                listOf(event("start", "session" to msg.optString("session_id")))
            } else emptyList()

            "stream_event" -> {
                val e = msg.optJSONObject("event") ?: return emptyList()
                val delta = e.optJSONObject("delta")
                if (e.optString("type") == "content_block_delta" && delta?.optString("type") == "text_delta") {
                    listOf(event("delta", "text" to delta.optString("text")))
                } else emptyList()
            }

            // Text already arrived as deltas; only tool calls are taken from full messages.
            "assistant" -> blocks(msg).filter { it.optString("type") == "tool_use" }.map {
                event(
                    "tool",
                    "id" to it.optString("id"),
                    "name" to toolName(it.optString("name")),
                    "input" to (it.optJSONObject("input") ?: JSONObject()),
                )
            }

            "user" -> blocks(msg).filter { it.optString("type") == "tool_result" }.map {
                event("tool_done", "id" to it.optString("tool_use_id"), "ok" to !it.optBoolean("is_error"))
            }

            "result" -> listOf(
                event(
                    "done",
                    "ok" to (msg.optString("subtype") == "success" && !msg.optBoolean("is_error")),
                    "text" to msg.optString("result"),
                    "session" to msg.optString("session_id"),
                    "ms" to msg.optLong("duration_ms"),
                )
            )

            else -> emptyList()
        }
    }

    /** "mcp__phone__open_app" -> "open_app" */
    fun toolName(raw: String) = if (raw.startsWith("mcp__")) raw.substringAfterLast("__") else raw

    private fun blocks(msg: JSONObject): List<JSONObject> {
        val content: JSONArray = msg.optJSONObject("message")?.optJSONArray("content") ?: return emptyList()
        return (0 until content.length()).mapNotNull { content.optJSONObject(it) }
    }

    private fun event(type: String, vararg fields: Pair<String, Any>) =
        JSONObject().put("type", type).apply { fields.forEach { put(it.first, it.second) } }
}
