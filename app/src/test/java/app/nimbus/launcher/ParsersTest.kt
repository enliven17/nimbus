package app.nimbus.launcher

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ParsersTest {
    @Test fun init_starts_session() {
        val e = StreamParser.parse("""{"type":"system","subtype":"init","session_id":"abc"}""").single()
        assertEquals("start", e.getString("type"))
        assertEquals("abc", e.getString("session"))
    }

    @Test fun text_delta_streams() {
        val e = StreamParser.parse("""{"type":"stream_event","event":{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hi"}}}""").single()
        assertEquals("delta", e.getString("type"))
        assertEquals("Hi", e.getString("text"))
    }

    @Test fun assistant_keeps_only_tool_calls() {
        val line = """{"type":"assistant","message":{"content":[{"type":"text","text":"x"},{"type":"tool_use","id":"t1","name":"mcp__phone__open_app","input":{"app":"Maps"}}]}}"""
        val e = StreamParser.parse(line).single()
        assertEquals("tool", e.getString("type"))
        assertEquals("open_app", e.getString("name"))
        assertEquals("Maps", e.getJSONObject("input").getString("app"))
    }

    @Test fun tool_result_and_result() {
        val r = StreamParser.parse("""{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"t1","is_error":true}]}}""").single()
        assertEquals(false, r.getBoolean("ok"))
        val d = StreamParser.parse("""{"type":"result","subtype":"success","is_error":false,"result":"Done","session_id":"s","duration_ms":12}""").single()
        assertEquals("done", d.getString("type"))
        assertTrue(d.getBoolean("ok"))
        assertEquals("Done", d.getString("text"))
    }

    @Test fun non_json_is_log_and_blank_is_nothing() {
        assertEquals("log", StreamParser.parse("Error: boom").single().getString("type"))
        assertTrue(StreamParser.parse("   ").isEmpty())
    }

    @Test fun login_url_from_osc8_and_token() {
        val raw = "\u001B]8;id=x;https://claude.ai/oauth/authorize?code=1&x=2\u0007https://claude.ai/oauth/authorize?code=1\u001B]8;;\u0007"
        assertEquals("https://claude.ai/oauth/authorize?code=1&x=2", LoginParser.url(raw))
        assertNull(LoginParser.token(raw))
        val tok = "Your token: \u001B[1msk-ant-oat01-AbCdEf_123-xyzXYZ0123456789\u001B[0m\r\n"
        assertEquals("sk-ant-oat01-AbCdEf_123-xyzXYZ0123456789", LoginParser.token(tok))
    }

    @Test fun cursor_moves_become_spaces() {
        assertEquals("That doesn't  look", LoginParser.strip("That\u001B[1Cdoesn't\u001B[2Clook\u001B[0m"))
    }

    private val handler = McpHandler({
        listOf(
            Tool("echo", "Echo", JSONObject().put("type", "object")) { it.getString("v") },
            Tool("boom", "Fails", JSONObject().put("type", "object")) { error("nope") },
        )
    })

    @Test fun mcp_initialize_list_call() {
        val init = JSONObject(handler.handle("""{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18"}}""")!!)
        assertEquals("2025-06-18", init.getJSONObject("result").getString("protocolVersion"))
        assertNull(handler.handle("""{"jsonrpc":"2.0","method":"notifications/initialized"}"""))
        val list = JSONObject(handler.handle("""{"jsonrpc":"2.0","id":2,"method":"tools/list"}""")!!)
        assertEquals(2, list.getJSONObject("result").getJSONArray("tools").length())
        val call = JSONObject(handler.handle("""{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"echo","arguments":{"v":"hi"}}}""")!!)
        assertEquals("hi", call.getJSONObject("result").getJSONArray("content").getJSONObject(0).getString("text"))
        val failed = JSONObject(handler.handle("""{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"boom"}}""")!!)
        assertTrue(failed.getJSONObject("result").getBoolean("isError"))
        val unknown = JSONObject(handler.handle("""{"jsonrpc":"2.0","id":5,"method":"nope"}""")!!)
        assertEquals(-32601, unknown.getJSONObject("error").getInt("code"))
    }

    @Test fun codexEvents() {
        assertEquals("abc", CodexParser.parse("""{"type":"thread.started","thread_id":"abc"}""")[0].getString("session"))
        val tool = CodexParser.parse("""{"type":"item.started","item":{"id":"i1","type":"mcp_tool_call","server":"phone","tool":"set_alarm","arguments":{"hour":7},"status":"in_progress"}}""")[0]
        assertEquals("tool", tool.getString("type"))
        assertEquals("set_alarm", tool.getString("name"))
        assertEquals(7, tool.getJSONObject("input").getInt("hour"))
        val done = CodexParser.parse("""{"type":"item.completed","item":{"id":"i1","type":"mcp_tool_call","tool":"set_alarm","status":"failed"}}""")[0]
        assertEquals(false, done.getBoolean("ok"))
        assertEquals("Hi", CodexParser.parse("""{"type":"item.completed","item":{"id":"i2","type":"agent_message","text":"Hi"}}""")[0].getString("text"))
        assertEquals("boom", CodexParser.parse("""{"type":"turn.failed","error":{"message":"boom"}}""")[0].getString("text"))
        assertEquals("log", CodexParser.parse("plain line")[0].getString("type"))
    }

    @Test fun codexDeviceLogin() {
        val raw = "1. Open\n   \u001B[94mhttps://auth.openai.com/codex/device\u001B[0m\n2. Enter\n   \u001B[94mS6LR-NX8H9\u001B[0m"
        assertEquals("https://auth.openai.com/codex/device", CodexParser.deviceUrl(raw))
        assertEquals("S6LR-NX8H9", CodexParser.deviceCode(raw))
    }

    @Test fun genericShapes() {
        assertEquals("s1", GenericParser.parse("""{"type":"init","session_id":"s1"}""")[0].getString("session"))
        assertEquals("Hi", GenericParser.parse("""{"type":"message","role":"assistant","content":"Hi","delta":true}""")[0].getString("text"))
        assertEquals(0, GenericParser.parse("""{"type":"message","role":"user","content":"x"}""").size)
        val g = GenericParser.parse("""{"type":"tool_use","tool_name":"mcp__phone__open_app","tool_id":"t1","parameters":{"app":"Clock"}}""")[0]
        assertEquals("open_app", g.getString("name"))
        assertEquals(false, GenericParser.parse("""{"type":"tool_result","tool_id":"t1","status":"error"}""")[0].getBoolean("ok"))
        val oc = GenericParser.parse("""{"type":"tool_use","part":{"callID":"c1","tool":"phone_set_alarm","state":{"status":"completed","input":{"hour":7}}}}""")
        assertEquals(listOf("tool", "tool_done"), oc.map { it.getString("type") })
        assertEquals("ok", GenericParser.parse("""{"type":"text","part":{"text":"ok"}}""")[0].getString("text"))
        assertEquals("plain\n", GenericParser.parse("\u001B[1mplain\u001B[0m")[0].getString("text"))
        assertEquals("start", GenericParser.parse("""{"type":"system","subtype":"init","session_id":"x"}""")[0].getString("type"))
    }

    @Test fun usageWindows() {
        val u = Usage.parse("""{"five_hour":{"utilization":42.0,"resets_at":"2026-12-09T20:00:00Z"},"seven_day":{"utilization":7.5,"resets_at":"2026-12-14T00:00:00Z"},"seven_day_opus":null}""")
        assertEquals(42.0, u.getJSONObject("session").getDouble("percent"), 0.001)
        assertEquals("2026-12-14T00:00:00Z", u.getJSONObject("week").getString("resetsAt"))
        assertEquals(JSONObject.NULL, Usage.parse("{}").get("week"))
    }

    @Test fun audioBands() {
        val silent = Audio.bands(ByteArray(256))
        assertEquals(0f, silent[0], 0.0001f)
        val loudBass = ByteArray(256).also { for (k in 1..3) { it[2 * k] = 100; it[2 * k + 1] = 100 } }
        val b = Audio.bands(loudBass)
        assertTrue(b[0] > 0.5f && b[2] < 0.05f)
    }

    @Test fun hermes_stream_json() {
        assertEquals("start", HermesParser.parse("""{"type":"system","subtype":"init","model":"m","session_id":"s1"}""").single().getString("type"))
        assertEquals("Hi", HermesParser.parse("""{"type":"text","text":"Hi"}""").single().getString("text"))
        val t = HermesParser.parse("""{"type":"tool_use","name":"mcp__phone__set_timer","tool_call_id":"c1","input":{"seconds":60}}""").single()
        assertEquals("tool", t.getString("type"))
        assertEquals("set_timer", t.getString("name"))
        assertEquals("c1", t.getString("id"))
        val r = HermesParser.parse("""{"type":"tool_result","name":"mcp__phone__set_timer","tool_call_id":"c1","is_error":false}""").single()
        assertEquals("c1", r.getString("id"))
        assertTrue(r.getBoolean("ok"))
        // no tool_call_id: the name pairs start and end
        assertEquals("terminal", HermesParser.parse("""{"type":"tool_use","name":"terminal"}""").single().getString("id"))
        val d = HermesParser.parse("""{"type":"result","session_id":"s1","exit_code":0,"text":"Done","duration_ms":5}""").single()
        assertEquals("done", d.getString("type"))
        assertTrue(d.getBoolean("ok"))
        assertEquals("s1", d.getString("session"))
        val f = HermesParser.parse("""{"type":"result","session_id":"s1","exit_code":1,"text":"","error":"No API key"}""").single()
        assertEquals(false, f.getBoolean("ok"))
        assertEquals("No API key", f.getString("text"))
    }

    @Test fun processTreeOrder() {
        // 10 -> 11 -> 13, 10 -> 12; 20 unrelated
        val tree = ProcessTree.descendants(10, mapOf(11 to 10, 12 to 10, 13 to 11, 20 to 1))
        assertEquals(listOf(11, 12, 13), tree)
    }

    @Test fun posixTimeZone() {
        assertEquals("<+03>-3", posixTz(3 * 3600_000))
        assertEquals("<+0530>-5:30", posixTz(330 * 60_000))
        assertEquals("<-05>5", posixTz(-5 * 3600_000))
        assertEquals("<+00>0", posixTz(0))
    }

    @Test fun internalNotificationTitles() {
        assertTrue(Notifs.looksInternal("MediaOngoingActivity"))
        assertTrue(!Notifs.looksInternal("Ali"))
        assertTrue(!Notifs.looksInternal("New message from Activity club"))
    }

    @Test fun riskyButtons() {
        listOf("Send", "Gönder", "Post", "Paylaş", "Pay now", "Satın al", "Sil", "Delete chat", "Onayla", "Place order").forEach {
            assertTrue(it, Confirm.risky(it))
        }
        listOf("Search", "Settings", "Ali", "Chats", "Sending tips for better photos you should read today").forEach {
            assertTrue(it, !Confirm.risky(it))
        }
    }

    @Test fun streamRateLimitFillsUsage() {
        val line = """{"type":"rate_limit_event","rate_limit_info":{"status":"allowed","rateLimitType":"five_hour","utilization":0.42,"resetsAt":1765400000}}"""
        val e = StreamParser.parse(line).single()
        assertEquals("ratelimit", e.optString("type"))
        val u = Usage.merge(null, e.getJSONObject("info"))!!
        assertEquals(42.0, u.getJSONObject("session").getDouble("percent"), 0.01)
        assertTrue(u.isNull("week"))
        val both = Usage.merge(u, org.json.JSONObject("""{"rateLimitType":"seven_day","utilization":0.1}"""))!!
        assertEquals(10.0, both.getJSONObject("week").getDouble("percent"), 0.01)
        assertEquals(42.0, both.getJSONObject("session").getDouble("percent"), 0.01)
        assertEquals(null, Usage.merge(null, org.json.JSONObject("""{"rateLimitType":"five_hour","status":"allowed"}""")))
        // the shape current Claude Code sends (captured from the phone)
        val real = org.json.JSONObject("""{"status":"allowed","resetsAt":1796898000,"rateLimitType":"five_hour","unifiedWindows":{"five_hour":{"utilization":0.28,"resetsAt":1796898000,"status":"allowed"},"seven_day":{"utilization":0.46,"resetsAt":1797044400,"status":"allowed"}}}""")
        val r = Usage.merge(null, real)!!
        assertEquals(28.0, r.getJSONObject("session").getDouble("percent"), 0.01)
        assertEquals(46.0, r.getJSONObject("week").getDouble("percent"), 0.01)
    }
}
