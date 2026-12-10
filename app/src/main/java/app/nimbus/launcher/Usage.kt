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

    /** A rate_limit_info from Claude Code's stream: {rateLimitType, utilization, resetsAt, status}. Updates the widget without a request. */
    fun fromStream(info: JSONObject?) {
        android.util.Log.d("NimbusUsage", "stream rate limit: $info")
        val merged = merge(last, info ?: return) ?: return
        last = merged
        fetchedAt = System.currentTimeMillis()
        emit("usage", merged)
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

        /** Folds one stream rate limit into the widget's {session, week}; null when it says nothing usable. */
        fun merge(prev: JSONObject?, info: JSONObject): JSONObject? {
            val key = when (info.optString("rateLimitType")) { "five_hour" -> "session"; "seven_day" -> "week"; else -> return null }
            if (!info.has("utilization")) return null
            val u = info.optDouble("utilization")
            // shortcut: utilization arrives as a 0..1 fraction in current Claude Code; treat >1 as a percent already
            val percent = if (u <= 1.0) u * 100 else u
            val resets = info.optLong("resetsAt").takeIf { it > 0 }?.let { java.time.Instant.ofEpochSecond(it).toString() } ?: ""
            val out = prev?.let { JSONObject(it.toString()) } ?: JSONObject().put("session", JSONObject.NULL).put("week", JSONObject.NULL)
            out.remove("stale")
            return out.put("available", true).put(key, JSONObject().put("percent", percent).put("resetsAt", resets))
        }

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
