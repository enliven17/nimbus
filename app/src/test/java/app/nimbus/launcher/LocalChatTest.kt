package app.nimbus.launcher

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

class LocalChatTest {
    private fun chunk(delta: String) = """data: {"choices":[{"index":0,"delta":$delta}]}"""

    @Test fun text_deltas_stream_and_null_content_is_skipped() {
        val s = LocalChat.Stream()
        assertNull(s.feed(chunk("""{"role":"assistant","content":null}""")))
        assertEquals("Timer ", s.feed(chunk("""{"content":"Timer "}""")))
        assertEquals("set.", s.feed(chunk("""{"content":"set."}""")))
        assertNull(s.feed(""))
        s.feed("data: [DONE]")
        assertTrue(s.done)
        assertEquals("Timer set.", s.text.toString())
        assertTrue(s.calls().isEmpty())
    }

    // The shape llama-server streams: id and name once, then argument fragments
    @Test fun tool_call_fragments_are_joined() {
        val s = LocalChat.Stream()
        s.feed(chunk("""{"tool_calls":[{"index":0,"id":"abc","type":"function","function":{"name":"set_timer","arguments":"{"}}]}"""))
        s.feed(chunk("""{"tool_calls":[{"index":0,"function":{"arguments":"\"seconds\": 1"}}]}"""))
        s.feed(chunk("""{"tool_calls":[{"index":0,"function":{"arguments":"20}"}}]}"""))
        s.feed(chunk("""{"tool_calls":[{"index":1,"id":"def","function":{"name":"media","arguments":"{\"action\":\"pause\"}"}}]}"""))
        val calls = s.calls()
        assertEquals(2, calls.size)
        assertEquals(LocalChat.Call("abc", "set_timer", "{\"seconds\": 120}"), calls[0])
        assertEquals(120, JSONObject(calls[0].args).getInt("seconds"))
        assertEquals("media", calls[1].name)
    }

    @Test fun missing_id_and_args_get_defaults() {
        val s = LocalChat.Stream()
        s.feed(chunk("""{"tool_calls":[{"index":0,"function":{"name":"device_status"}}]}"""))
        assertEquals(LocalChat.Call("call_0", "device_status", "{}"), s.calls().single())
    }

    @Test(expected = IOException::class) fun stream_error_throws() {
        LocalChat.Stream().feed("""data: {"error":{"message":"context full"}}""")
    }

    @Test fun tools_reuse_the_mcp_schemas() {
        val schema = JSONObject().put("type", "object").put("properties", JSONObject())
        val t = LocalChat.tools(listOf(Tool("set_timer", "Start a timer.", schema) { "" })).getJSONObject(0)
        assertEquals("function", t.getString("type"))
        val f = t.getJSONObject("function")
        assertEquals("set_timer", f.getString("name"))
        assertEquals("Start a timer.", f.getString("description"))
        assertEquals("object", f.getJSONObject("parameters").getString("type"))
    }

    @Test fun messages_carry_history_and_tool_turns() {
        val m = LocalChat.messages("sys", listOf("hi" to "hello"), "pause music")
        assertEquals(listOf("system", "user", "assistant", "user"), (0 until m.length()).map { m.getJSONObject(it).getString("role") })
        assertEquals("pause music", m.getJSONObject(3).getString("content"))

        val call = LocalChat.Call("c1", "media", """{"action":"pause"}""")
        val a = LocalChat.assistant("", listOf(call))
        val fn = a.getJSONArray("tool_calls").getJSONObject(0)
        assertEquals("c1", fn.getString("id"))
        assertEquals("media", fn.getJSONObject("function").getString("name"))
        assertEquals("""{"action":"pause"}""", fn.getJSONObject("function").getString("arguments"))
        val r = LocalChat.toolResult(call, "Done")
        assertEquals("tool", r.getString("role"))
        assertEquals("c1", r.getString("tool_call_id"))

        val req = LocalChat.request(m, LocalChat.tools(emptyList()))
        assertTrue(req.getBoolean("stream"))
    }
}
