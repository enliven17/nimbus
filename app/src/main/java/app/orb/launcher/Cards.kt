package app.orb.launcher

import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** Home-screen cards the agent pins with show_card. */
class Cards(private val prefs: SharedPreferences, private val onChange: (JSONArray) -> Unit) {
    @Synchronized
    fun all(): JSONArray = JSONArray(prefs.getString(KEY, "[]"))

    @Synchronized
    fun add(title: String, subtitle: String?, body: String?, icon: String?): String {
        val id = UUID.randomUUID().toString().take(8)
        val card = JSONObject()
            .put("id", id)
            .put("title", title)
            .put("subtitle", subtitle ?: "")
            .put("body", body ?: "")
            .put("icon", icon ?: "sparkles")
            .put("time", System.currentTimeMillis())
        val next = JSONArray().put(card)
        val old = all()
        for (i in 0 until minOf(old.length(), MAX - 1)) next.put(old.getJSONObject(i))
        save(next)
        return id
    }

    @Synchronized
    fun remove(id: String): Boolean {
        val old = all()
        val next = JSONArray()
        for (i in 0 until old.length()) old.getJSONObject(i).takeIf { it.optString("id") != id }?.let { next.put(it) }
        if (next.length() == old.length()) return false
        save(next)
        return true
    }

    private fun save(cards: JSONArray) {
        prefs.edit().putString(KEY, cards.toString()).apply()
        onChange(cards)
    }

    companion object {
        private const val KEY = "cards"
        private const val MAX = 20
    }
}
