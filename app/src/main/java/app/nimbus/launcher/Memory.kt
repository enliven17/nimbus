package app.nimbus.launcher

import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** Short facts about the user, shared by every provider and bot. Stored as a JSON list through [read]/[write]. */
class Memory(
    private val read: () -> String?,
    private val write: (String) -> Unit,
    val enabled: () -> Boolean = { true },
    private val onChange: () -> Unit = {},
) {
    data class Fact(val id: String, val text: String, val time: Long)

    @Synchronized
    fun all(): List<Fact> = runCatching {
        val a = JSONArray(read() ?: "[]")
        (0 until a.length()).map { a.getJSONObject(it).let { o -> Fact(o.getString("id"), o.getString("text"), o.optLong("time")) } }
    }.getOrDefault(emptyList())

    /** Saves a fact; the same text again just refreshes it. Throws when it looks like a secret. */
    @Synchronized
    fun add(text: String, now: Long = System.currentTimeMillis()): Fact {
        val clean = text.trim().replace(Regex("\\s+"), " ").take(MAX_TEXT)
        require(clean.isNotEmpty()) { "Nothing to remember" }
        require(!looksSecret(clean)) { "That looks like a password, code or card number. Those are never saved." }
        val old = all().filter { !it.text.equals(clean, ignoreCase = true) }
        val fact = Fact(UUID.randomUUID().toString().take(6), clean, now)
        save((listOf(fact) + old).take(MAX_FACTS))
        return fact
    }

    @Synchronized
    fun remove(id: String): Boolean {
        val old = all()
        val next = old.filter { it.id != id }
        if (next.size == old.size) return false
        save(next)
        return true
    }

    @Synchronized
    fun clear() = save(emptyList())

    fun recall(query: String, limit: Int = 8) = rank(all(), query).take(limit)

    /** The block put in front of every prompt, or "" when memory is off or empty. */
    fun prefix(query: String): String {
        if (!enabled()) return ""
        val d = digest(all(), query, CAP_BYTES)
        return if (d.isEmpty()) "" else "[What you remember about the user, from $APP_NAME memory:\n$d]\n\n"
    }

    private fun save(facts: List<Fact>) {
        write(JSONArray(facts.map { JSONObject().put("id", it.id).put("text", it.text).put("time", it.time) }).toString())
        onChange()
    }

    fun json(): JSONObject = JSONObject().put("on", enabled())
        .put("facts", JSONArray(all().map { JSONObject().put("id", it.id).put("text", it.text).put("time", it.time) }))

    companion object {
        const val MAX_TEXT = 200
        const val MAX_FACTS = 200
        const val CAP_BYTES = 1500
        private val STOP = setOf("the", "a", "an", "and", "or", "to", "of", "in", "on", "at", "for", "is", "my", "me", "i", "you", "it", "what", "who", "do", "be", "with")
        private val SECRET = Regex(
            // Lookarounds instead of \b plus the unicode flag, which Android's regex engine rejects
            "(?i)(?<![\\p{L}\\p{N}])(password|passcode|passwd|pin code|pin|cvv|cvc|otp|one.time code|verification code|security code|2fa|şifre|parola)(?![\\p{L}\\p{N}])|\\d(?:[ -]?\\d){12,18}",
        )

        fun looksSecret(text: String) = SECRET.containsMatchIn(text)

        fun tokens(s: String) = s.lowercase().split(Regex("[^\\p{L}\\p{N}]+")).filter { it.length > 1 && it !in STOP }.toSet()

        /** Most shared words first, newest first among equals. Facts sharing no word go last, newest first. */
        fun rank(facts: List<Fact>, query: String): List<Fact> {
            val q = tokens(query)
            return facts.sortedWith(compareByDescending<Fact> { f -> tokens(f.text).count { it in q } }.thenByDescending { it.time })
        }

        /** Ranked facts as "- text" lines, stopping before [cap] bytes. */
        fun digest(facts: List<Fact>, query: String, cap: Int): String {
            val out = StringBuilder()
            for (f in rank(facts, query)) {
                val line = "- ${f.text}\n"
                if (out.toString().toByteArray().size + line.toByteArray().size > cap) break
                out.append(line)
            }
            return out.toString().trimEnd()
        }
    }
}
