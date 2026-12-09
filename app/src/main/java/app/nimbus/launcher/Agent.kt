package app.nimbus.launcher

import android.content.SharedPreferences
import org.json.JSONObject
import kotlin.concurrent.thread

/** Runs the chosen AI CLI headless inside the guest and streams what it does as UI events. */
class Agent(
    private val linux: Linux,
    private val prefs: SharedPreferences,
    private val mcpUrl: () -> String,
    private val tools: () -> List<Tool>,
    private val emit: (String, JSONObject) -> Unit,
    private val openUrl: (String) -> Unit,
) {
    @Volatile private var run: Process? = null
    @Volatile private var login: LoginSession? = null

    val isRunning get() = run != null || LocalProvider.busy

    /** The provider in use: the saved choice, else the first one that is signed in. Offline AI only when chosen. */
    val provider: Provider?
        get() = Providers.byId(prefs.getString(KEY_PROVIDER, null))
            ?: Providers.all.firstOrNull { it !== LocalProvider && it.isInstalled(linux) && it.isConnected(linux, prefs) }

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
        if (isRunning) return
        if (p === LocalProvider) return LocalProvider.ask(linux, tools(), prompt, fresh) { emit("agent", it) }
        p.prepare(linux, mcpUrl())
        if (p is CliProvider && p.interactive) {
            return emit("agent", JSONObject().put("type", "terminal").put("command", p.terminalCommand(prompt)).put("provider", p.id))
        }
        val sessionKey = "session_${p.id}"
        val session = if (fresh) null else prefs.getString(sessionKey, null)

        thread(name = "agent") {
            val proc = linux.start(p.command(session, prompt), p.env(prefs))
            run = proc
            emit("agent", JSONObject().put("type", "begin").put("prompt", prompt).put("provider", p.id))
            var finished = false
            try {
                proc.outputStream.use { if (p.promptOnStdin) it.write(prompt.toByteArray()) }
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
                // Plain-text CLIs have no result event: a clean exit is the end of the answer
                if (!finished) emit("agent", JSONObject().put("type", "done").put("ok", rc == 0)
                    .put("text", when (rc) { 0 -> ""; 143, 137 -> "Stopped"; else -> "Agent exited ($rc)" }))
            } catch (e: Exception) {
                emit("agent", JSONObject().put("type", "done").put("ok", false).put("text", e.message ?: "Agent failed"))
            } finally {
                run = null
            }
        }
    }

    fun cancel() {
        run?.let { p -> kotlin.concurrent.thread(name = "cancel") { ProcessTree.kill(p) } }
        LocalProvider.cancel()
    }

    fun forgetSession() {
        provider?.let { prefs.edit().remove("session_${it.id}").apply() }
        LocalProvider.forget()
    }

    fun signOut(id: String) {
        val p = Providers.byId(id) ?: return
        p.signOut(linux, prefs)
        prefs.edit().remove("session_${p.id}").apply()
    }

    fun startLogin(id: String) {
        val p = Providers.byId(id) ?: return
        login?.cancel()
        login = p.login(linux, prefs, { e ->
            if (e.optString("stage") != "url" && e.optString("stage") != "device") login = null
            // Switch only once signed in, so a failed sign-in leaves the working AI active
            if (e.optString("stage") == "done") select(p.id)
            emit("login", e.put("provider", p.id))
        }, openUrl)
    }

    /** For CLIs signed in through the terminal: the user says they are done, we check what we can. */
    fun checkLogin(id: String) {
        val p = Providers.byId(id) as? CliProvider ?: return
        val ok = p.confirmLogin(linux, prefs)
        if (ok) select(id)
        emit("login", JSONObject().put("provider", id).put("stage", if (ok) "done" else "error")
            .put("text", if (ok) "" else "Not signed in yet. Finish signing in in the terminal, then tap Done."))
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
