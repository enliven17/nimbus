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
    private val memory: () -> Memory,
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
        val sink = { e: JSONObject -> emit("agent", e) }
        if (p === LocalProvider) return LocalProvider.ask(linux, tools(), prompt, fresh, memory().prefix(prompt), sink = sink)
        p.prepare(linux, mcpUrl())
        val full = memory().prefix(prompt) + prompt
        if (p is CliProvider && p.interactive) {
            return emit("agent", JSONObject().put("type", "terminal").put("command", p.terminalCommand(full)).put("provider", p.id))
        }
        val sessionKey = "session_${p.id}"
        val now = System.currentTimeMillis()
        // A chat left alone for a while starts over, so an old unfinished task is not picked up again
        val stale = now - prefs.getLong("${sessionKey}_at", 0L) > SESSION_IDLE_MS
        prefs.edit().putLong("${sessionKey}_at", now).apply()
        val resume = if (fresh || stale) null else prefs.getString(sessionKey, null)
        thread(name = "agent") { stream(p, resume, prompt, full, sessionKey, sink) }
    }

    /**
     * One prompt with nobody watching (routines): a fresh session that leaves the user's chat alone.
     * Returns why it could not start, or null once started; [done] gets the final answer.
     */
    fun runHeadless(prompt: String, done: (Boolean, String) -> Unit): String? {
        val p = provider
        if (p == null || !isConnected) return "no AI is connected"
        if (isRunning) return BUSY
        if (p is CliProvider && p.interactive) return "${p.name} only runs in the terminal"
        val out = StringBuilder()
        val sink = { e: JSONObject ->
            when (e.optString("type")) {
                "delta" -> out.append(e.optString("text"))
                "done" -> done(e.optBoolean("ok"), e.optString("text").ifBlank { out.toString() }.trim())
            }
        }
        if (p === LocalProvider) {
            LocalProvider.ask(linux, tools(), prompt, fresh = false, memory = memory().prefix(prompt), headless = true, sink = sink)
            return null
        }
        p.prepare(linux, mcpUrl())
        thread(name = "agent-routine") { stream(p, null, prompt, memory().prefix(prompt) + prompt, null, sink) }
        return null
    }

    /** Runs one CLI turn, turning its output into events; [sessionKey] null keeps the session out of the user's chat. */
    private fun stream(p: Provider, session: String?, shown: String, prompt: String, sessionKey: String?, sink: (JSONObject) -> Unit) {
        val proc = linux.start(p.command(session, prompt), p.env(prefs))
        run = proc
        sink(JSONObject().put("type", "begin").put("prompt", shown).put("provider", p.id))
        var finished = false
        try {
            proc.outputStream.use { if (p.promptOnStdin) it.write(prompt.toByteArray()) }
            proc.inputStream.bufferedReader().forEachLine { line ->
                p.parse(line).forEach { e ->
                    when (e.optString("type")) {
                        "start" -> saveSession(sessionKey, e)
                        "ratelimit" -> { Hub.usage.fromStream(e.optJSONObject("info")); return@forEach }
                        "done" -> { finished = true; saveSession(sessionKey, e) }
                    }
                    sink(e)
                }
            }
            val rc = proc.waitFor()
            // Plain-text CLIs have no result event: a clean exit is the end of the answer
            if (!finished) sink(JSONObject().put("type", "done").put("ok", rc == 0)
                .put("text", when (rc) { 0 -> ""; 143, 137 -> "Stopped"; else -> "Agent exited ($rc)" }))
        } catch (e: Exception) {
            if (!finished) sink(JSONObject().put("type", "done").put("ok", false).put("text", e.message ?: "Agent failed"))
        } finally {
            run = null
        }
    }

    private fun saveSession(key: String?, e: JSONObject) {
        if (key == null) return
        e.optString("session").takeIf { it.isNotEmpty() }?.let { prefs.edit().putString(key, it).apply() }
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
        /** Start a new chat after this much quiet. */
        const val SESSION_IDLE_MS = 20 * 60_000L
        const val BUSY = "busy with another request"
    }
}
