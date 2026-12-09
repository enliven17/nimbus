package app.nimbus.launcher

import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** Home-screen cards the agent pins with show_card. */
class Cards(private val prefs: SharedPreferences, private val onChange: (JSONArray) -> Unit) {
    @Synchronized
    fun all(): JSONArray = JSONArray(prefs.getString(KEY, "[]"))

    /** Takes show_card's arguments as they come; only known fields are kept. */
    @Synchronized
    fun add(args: JSONObject): String {
        val id = UUID.randomUUID().toString().take(8)
        val card = JSONObject()
            .put("id", id)
            .put("title", args.optString("title"))
            .put("time", System.currentTimeMillis())
        FIELDS.forEach { k -> args.opt(k)?.takeIf { it != JSONObject.NULL && it.toString().isNotEmpty() }?.let { card.put(k, it) } }
        if (!card.has("icon")) card.put("icon", "sparkles")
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
        private val FIELDS = listOf("subtitle", "body", "kind", "icon", "when", "url", "items", "facts")
    }
}
