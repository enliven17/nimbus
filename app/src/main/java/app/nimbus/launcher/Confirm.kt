package app.nimbus.launcher

import android.content.SharedPreferences
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

/**
 * Asks the user before the agent sends something on their behalf. Enforced here, in the tool,
 * so it does not depend on the model remembering to ask. "Don't ask" in Settings skips it.
 */
object Confirm {
    private const val KEY = "dont_ask"
    private const val TIMEOUT_S = 120L
    private lateinit var prefs: SharedPreferences
    private var emit: (String, JSONObject) -> Unit = { _, _ -> }
    private val pending = ConcurrentHashMap<String, CompletableFuture<Boolean>>()

    /** Set by MainActivity: whether Nimbus is the app on screen. */
    @Volatile var foreground = false

    fun init(p: SharedPreferences, e: (String, JSONObject) -> Unit) { prefs = p; emit = e }

    var dontAsk: Boolean
        get() = prefs.getBoolean(KEY, false)
        set(v) = prefs.edit().putBoolean(KEY, v).apply()

    /** Blocks the tool call until the user answers: true send, false cancel, null no answer in time. */
    fun request(details: JSONObject): Boolean? {
        if (dontAsk) return true
        val id = UUID.randomUUID().toString()
        val answer = CompletableFuture<Boolean>()
        pending[id] = answer
        val control = PhoneControl.instance
        // Nimbus behind another app: draw the card over that app instead, so the user sees it where they are
        val close = if (!foreground && control != null) ConfirmOverlay.show(control, details) { answer.complete(it) }
        else { emit("confirm", JSONObject(details.toString()).put("id", id)); null }
        return try {
            answer.get(TIMEOUT_S, TimeUnit.SECONDS)
        } catch (_: Exception) {
            null
        } finally {
            pending.remove(id)
            close?.invoke()
            emit("confirm", JSONObject().put("id", id).put("done", true))
        }
    }

    /** A confirmation card: [title] on top, label/value [rows], an optional quoted [text], and the yes button's word. */
    fun ask(title: String, rows: List<Pair<String, String>> = emptyList(), text: String? = null, button: String = "Yes"): Boolean? =
        request(
            JSONObject().put("title", title).put("button", button).put("text", text ?: JSONObject.NULL)
                .put("rows", org.json.JSONArray(rows.map { org.json.JSONArray(listOf(it.first, it.second)) }))
        )

    fun answer(id: String, ok: Boolean) { pending[id]?.complete(ok) }

    private val RISKY = listOf(
        "send", "post", "share", "publish", "pay", "buy", "purchase", "order", "checkout", "delete", "remove", "call",
        "confirm", "submit", "transfer", "subscribe", "book", "reply", "tweet",
        "gönder", "gonder", "paylaş", "paylas", "öde", "ode", "satın", "satin", "sipariş", "siparis", "sil", "kaldır",
        "ara", "onayla", "aktar", "abone", "yanıtla", "yayınla", "rezervasyon",
    )

    /** True when a button's label says it does something that can't be taken back. */
    fun risky(label: String): Boolean {
        val words = label.lowercase().split(Regex("[^\\p{L}]+")).filter { it.isNotEmpty() }
        return words.size <= 4 && words.any { it in RISKY }
    }

    /** The tool result the agent sees when nothing was sent. */
    fun refusal(ok: Boolean?) = if (ok == null) "The user did not confirm in time. Nothing was sent."
    else "The user cancelled. Nothing was sent. Do not try again unless they ask."
}
