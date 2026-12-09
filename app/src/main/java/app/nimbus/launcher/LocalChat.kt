package app.nimbus.launcher

import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException

/** The pure half of the on-device agent: OpenAI-style chat requests out, streamed answers in. */
object LocalChat {
    data class Call(val id: String, val name: String, val args: String)

    /** Phone tools as OpenAI function tools, reusing the MCP schemas. */
    fun tools(list: List<Tool>) = JSONArray(list.map {
        JSONObject().put("type", "function").put("function",
            JSONObject().put("name", it.name).put("description", it.description).put("parameters", it.schema))
    })

    fun messages(system: String, history: List<Pair<String, String>>, prompt: String) = JSONArray().apply {
        put(msg("system", system))
        history.forEach { (user, answer) -> put(msg("user", user)); put(msg("assistant", answer)) }
        put(msg("user", prompt))
    }

    fun assistant(text: String, calls: List<Call>): JSONObject = msg("assistant", text).put("tool_calls", JSONArray(calls.map {
        JSONObject().put("id", it.id).put("type", "function")
            .put("function", JSONObject().put("name", it.name).put("arguments", it.args))
    }))

    fun toolResult(call: Call, text: String): JSONObject = msg("tool", text).put("tool_call_id", call.id)

    fun request(messages: JSONArray, tools: JSONArray): JSONObject = JSONObject()
        .put("messages", messages).put("tools", tools).put("stream", true)
        .put("temperature", 0.2).put("max_tokens", 300)

    private fun msg(role: String, content: String) = JSONObject().put("role", role).put("content", content)

    /** Reads one streamed reply, line by line: text deltas come out of [feed], tool calls are pieced together. */
    class Stream {
        val text = StringBuilder()
        var done = false
            private set
        /** llama-server's speed report on the last chunk (prompt_per_second, predicted_per_second, ...). */
        var timings: JSONObject? = null
            private set
        private val parts = sortedMapOf<Int, Array<StringBuilder>>()

        /** Takes one SSE line and returns the new answer text in it, if any. */
        fun feed(line: String): String? {
            if (!line.startsWith("data:")) return null
            val data = line.removePrefix("data:").trim()
            if (data == "[DONE]") { done = true; return null }
            val j = JSONObject(data)
            j.optJSONObject("error")?.let { throw IOException(it.optString("message", "The offline model failed")) }
            j.optJSONObject("timings")?.let { timings = it }
            val delta = j.optJSONArray("choices")?.optJSONObject(0)?.optJSONObject("delta") ?: return null
            delta.optJSONArray("tool_calls")?.let { calls ->
                for (i in 0 until calls.length()) {
                    val c = calls.getJSONObject(i)
                    val (id, name, args) = parts.getOrPut(c.optInt("index", i)) { Array(3) { StringBuilder() } }
                    if (!c.isNull("id")) { id.setLength(0); id.append(c.getString("id")) }
                    val f = c.optJSONObject("function") ?: continue
                    if (!f.isNull("name")) name.append(f.getString("name"))
                    if (!f.isNull("arguments")) args.append(f.getString("arguments"))
                }
            }
            if (delta.isNull("content")) return null
            return delta.getString("content").takeIf { it.isNotEmpty() }?.also { text.append(it) }
        }

        fun calls() = parts.map { (i, p) -> Call(p[0].toString().ifEmpty { "call_$i" }, p[1].toString(), p[2].toString().ifBlank { "{}" }) }
    }
}
