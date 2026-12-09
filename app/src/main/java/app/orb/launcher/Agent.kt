package app.orb.launcher

import android.content.SharedPreferences
import org.json.JSONObject
import kotlin.concurrent.thread

/** Runs the chosen AI CLI headless inside the guest and streams what it does as UI events. */
class Agent(
    private val linux: Linux,
    private val prefs: SharedPreferences,
    private val mcpUrl: () -> String,
    private val emit: (String, JSONObject) -> Unit,
    private val openUrl: (String) -> Unit,
) {
    @Volatile private var run: Process? = null
    @Volatile private var login: LoginSession? = null

    val isRunning get() = run != null

    /** The provider in use: the saved choice, else the first one that is signed in. */
    val provider: Provider?
        get() = Providers.byId(prefs.getString(KEY_PROVIDER, null))
            ?: Providers.all.firstOrNull { it.isInstalled(linux) && it.isConnected(linux, prefs) }

    val isConnected get() = provider?.let { it.isInstalled(linux) && it.isConnected(linux, prefs) } == true

    fun select(id: String) {
        if (Providers.byId(id) == null) return
        prefs.edit().putString(KEY_PROVIDER, id).apply()
    }

    fun providersJson() = org.json.JSONArray().apply {
        Providers.all.forEach { put(it.json(linux, prefs).put("selected", it.id == provider?.id)) }
    }

    fun ask(prompt: String, fresh: Boolean) {
        val p = provider
        if (p == null || !isConnected) return emit("agent", JSONObject().put("type", "error").put("text", "Connect an AI first"))
        if (run != null) return
        p.prepare(linux, mcpUrl())
        val sessionKey = "session_${p.id}"
        val session = if (fresh) null else prefs.getString(sessionKey, null)

        thread(name = "agent") {
            val proc = linux.start(p.command(session), p.env(prefs))
            run = proc
            emit("agent", JSONObject().put("type", "begin").put("prompt", prompt).put("provider", p.id))
            var finished = false
            try {
                proc.outputStream.use { it.write(prompt.toByteArray()) }
                proc.inputStream.bufferedReader().forEachLine { line ->
                    p.parse(line).forEach { e ->
                        when (e.optString("type")) {
                            "start" -> e.optString("session").takeIf { it.isNotEmpty() }?.let { prefs.edit().putString(sessionKey, it).apply() }
                            "done" -> {
                                finished = true
                                e.optString("session").takeIf { it.isNotEmpty() }?.let { prefs.edit().putString(sessionKey, it).apply() }
                            }
                        }
                        emit("agent", e)
                    }
                }
                val rc = proc.waitFor()
                if (!finished) emit("agent", JSONObject().put("type", "done").put("ok", false).put("text", if (rc == 143 || rc == 137) "Stopped" else "Agent exited ($rc)"))
            } catch (e: Exception) {
                emit("agent", JSONObject().put("type", "done").put("ok", false).put("text", e.message ?: "Agent failed"))
            } finally {
                run = null
            }
        }
    }

    fun cancel() {
        run?.destroy()
    }

    fun forgetSession() {
        provider?.let { prefs.edit().remove("session_${it.id}").apply() }
    }

    fun signOut(id: String) {
        val p = Providers.byId(id) ?: return
        p.signOut(linux, prefs)
        prefs.edit().remove("session_${p.id}").apply()
    }

    fun startLogin(id: String) {
        val p = Providers.byId(id) ?: return
        select(id)
        login?.cancel()
        login = p.login(linux, prefs, { e ->
            if (e.optString("stage") != "url" && e.optString("stage") != "device") login = null
            emit("login", e.put("provider", p.id))
        }, openUrl)
    }

    fun submitLoginCode(code: String) {
        login?.submit(code)
    }

    fun cancelLogin() {
        login?.cancel()
        login = null
    }

    companion object {
        private const val KEY_PROVIDER = "provider"
    }
}
