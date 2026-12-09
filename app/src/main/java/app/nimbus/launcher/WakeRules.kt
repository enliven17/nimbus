package app.nimbus.launcher

import org.json.JSONObject

/** When "Hey Nimbus" may listen, and what counts as hearing it. No Android types, so it is unit tested. */
object WakeRules {
    data class Inputs(
        val enabled: Boolean,
        val permission: Boolean,
        val modelReady: Boolean,
        /** Our home activity is resumed: no app in front, screen on. */
        val homeVisible: Boolean,
        val charging: Boolean,
        val screenOn: Boolean,
        val powerSave: Boolean,
        /** Command listening or the music visualizer holds audio; they win. */
        val micBusy: Boolean,
        /** The charging foreground service is up, so we may record while in the background. */
        val serviceRunning: Boolean,
    )

    const val GRAMMAR = """["hey nimbus", "[unk]"]"""
    const val COOLDOWN_MS = 2000L

    private fun armed(i: Inputs) = i.enabled && i.permission && i.modelReady && !i.powerSave

    /** The charging service should exist (it can only be started while home is in front). */
    fun wantService(i: Inputs) = armed(i) && i.charging

    fun shouldListen(i: Inputs) =
        armed(i) && !i.micBusy && (i.homeVisible && i.screenOn || i.charging && i.serviceRunning)

    /**
     * A Vosk result (`{"text": ...}`) or partial (`{"partial": ...}`) contains the wake phrase.
     * Partials only count once the decoder has moved past the phrase, so it is near final.
     */
    fun heard(json: String, partial: Boolean): Boolean {
        val text = runCatching { JSONObject(json).optString(if (partial) "partial" else "text") }.getOrDefault("")
        val words = text.lowercase().replace(Regex("[^a-z\\[\\] ]"), " ").split(' ').filter { it.isNotBlank() }
        val at = (0 until words.size - 1).firstOrNull { words[it] in HEY && words[it + 1] == "nimbus" } ?: return false
        return !partial || at + 2 < words.size
    }

    private val HEY = setOf("hey", "hay")

    fun cooledDown(lastHit: Long, now: Long) = now - lastHit >= COOLDOWN_MS
}
