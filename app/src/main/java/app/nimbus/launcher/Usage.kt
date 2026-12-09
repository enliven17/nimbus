package app.nimbus.launcher

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/** The Claude plan's rolling limits (5 hour and weekly), as Claude Code's /usage shows them. */
class Usage(private val token: () -> String?, private val emit: (String, JSONObject) -> Unit) {
    @Volatile private var last: JSONObject? = null
    @Volatile private var fetchedAt = 0L
    @Volatile private var busy = false
    /** After a 429 the endpoint asks us to wait: no calls before this time, even when forced. */
    @Volatile private var blockedUntil = 0L

    /** Emits a `usage` event; served from a one minute cache unless forced. */
    fun refresh(force: Boolean) {
        val cached = last
        val now = System.currentTimeMillis()
        if (now < blockedUntil || (!force && cached != null && now - fetchedAt < 5 * 60_000)) {
            return emit("usage", cached ?: JSONObject().put("available", false).put("error", "Usage is busy, try again later"))
        }
        val t = token() ?: return emit("usage", JSONObject().put("available", false))
        if (busy) return
        busy = true
        thread(name = "usage") {
            val result = runCatching { parse(fetch(t)) }.getOrElse {
                // Keep showing the last good numbers instead of hiding the widget
                last?.let { good -> JSONObject(good.toString()).put("stale", true) }
                    ?: JSONObject().put("available", false).put("error", it.message ?: "Usage unavailable")
            }
            if (result.optBoolean("available")) { last = result; fetchedAt = System.currentTimeMillis() }
            busy = false
            emit("usage", result)
        }
    }

    private fun fetch(t: String): String {
        val conn = URL(URL_USAGE).openConnection() as HttpURLConnection
        conn.connectTimeout = 10_000
        conn.readTimeout = 10_000
        conn.setRequestProperty("Authorization", "Bearer $t")
        conn.setRequestProperty("anthropic-beta", "oauth-2025-04-20")
        conn.setRequestProperty("Accept", "application/json")
        try {
            val code = conn.responseCode
            if (code == 429) {
                val wait = conn.getHeaderField("retry-after")?.toLongOrNull()?.coerceIn(60, 3600) ?: 600
                blockedUntil = System.currentTimeMillis() + wait * 1000
            }
            if (code != 200) error("HTTP $code")
            return conn.inputStream.bufferedReader().readText()
        } finally {
            conn.disconnect()
        }
    }

    companion object {
        private const val URL_USAGE = "https://api.anthropic.com/api/oauth/usage"

        /** {five_hour:{utilization,resets_at}, seven_day:{...}} -> {available, session:{percent, resetsAt}, week:{...}} */
        fun parse(body: String): JSONObject {
            val j = JSONObject(body)
            fun window(key: String) = j.optJSONObject(key)?.let {
                JSONObject().put("percent", it.optDouble("utilization", 0.0)).put("resetsAt", it.optString("resets_at"))
            } ?: JSONObject.NULL
            return JSONObject().put("available", true).put("session", window("five_hour")).put("week", window("seven_day"))
        }
    }
}
