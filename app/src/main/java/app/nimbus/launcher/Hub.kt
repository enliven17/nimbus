package app.nimbus.launcher

import android.content.Context
import android.content.Intent
import android.net.Uri
import org.json.JSONObject
import kotlin.concurrent.thread

/** Process-wide state, so setup and agent runs survive the activity being recreated. */
object Hub {
    lateinit var linux: Linux
    lateinit var apps: Apps
    lateinit var cards: Cards
    lateinit var agent: Agent
    lateinit var terminal: Terminal
    lateinit var voice: Voice
    lateinit var media: Media
    lateinit var usage: Usage
    lateinit var audio: Audio
    lateinit var wake: Wake
    lateinit var memory: Memory
    lateinit var routines: Routines
    lateinit var agents: Agents
    private lateinit var tools: PhoneTools
    private lateinit var mcp: PhoneMcp

    /** Delivers an event to the page; set by the activity while it is alive. */
    @Volatile var sink: ((String, String) -> Unit)? = null

    @Volatile private var installing = false
    @Volatile private var installStep: JSONObject? = null
    @Volatile private var installError: String? = null

    /** Synchronized: the activity starts this on a worker thread while the WebView loads, then waits for it. */
    @Synchronized fun init(context: Context) {
        if (::linux.isInitialized) return
        val ctx = context.applicationContext
        val prefs = ctx.getSharedPreferences("nimbus", Context.MODE_PRIVATE)
        linux = Linux(ctx).also { it.ensureTzdata() }
        apps = Apps(ctx)
        cards = Cards(prefs) { emit("cards", it) }
        media = Media(ctx, ::emit)
        audio = Audio(ctx, ::emit) { wake.stopNow(); wake.update() }
        Notifs.init(ctx) { emit("notifications", it) }
        Confirm.init(prefs, ::emit)
        usage = Usage({ ClaudeProvider.token(prefs) }, prefs, ::emit)
        voice = Voice(ctx, ::emit) { wake.stopNow(); wake.update() }
        wake = Wake(ctx, prefs, ::emit, micBusy = { voice.active || audio.running }) { assist(ctx) }
        terminal = Terminal(linux, ::emit) { Providers.all.filter { it.isInstalled(linux) }.fold(emptyMap()) { acc, p -> acc + p.env(prefs) } }
        memory = Memory({ prefs.getString("memory", null) }, { prefs.edit().putString("memory", it).apply() },
            enabled = { prefs.getBoolean("memory_on", true) }) { emit("memory", memory.json()) }
        routines = Routines(ctx, prefs, cards, { agent }) { emit("routines", it) }
        agents = Agents(ctx, prefs, { agent }) { t, d -> emit(t, d) }
        tools = PhoneTools(ctx, apps, cards, { media }, memory) { routines }
        mcp = PhoneMcp(McpHandler({ tools.all })).also { it.start() }
        agent = Agent(
            linux, prefs,
            mcpUrl = { mcp.url },
            tools = { tools.all },
            emit = ::emit,
            openUrl = { url ->
                ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            },
            memory = { memory },
        )
        routines.scheduleAll()
        agents.scheduleAll()
    }

    /** The page should open voice listening as soon as it can: set by the assistant gesture or "Hey Nimbus". */
    @Volatile private var assistPending = false

    fun assist(ctx: Context) {
        assistPending = true
        emit("assist", "{}")
        runCatching {
            ctx.startActivity(Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra(EXTRA_ASSIST, true))
        }
    }

    fun requestAssist() { assistPending = true }

    /** True once per request, so a late page load and a resume event never start listening twice. */
    fun takeAssist() = assistPending.also { assistPending = false }

    const val EXTRA_ASSIST = "assist"

    fun emit(type: String, payload: Any) {
        sink?.invoke(type, payload.toString())
    }

    fun state(): JSONObject = JSONObject()
        .put("phase", when {
            installing -> "installing"
            !linux.isReady -> "fresh"
            !agent.isConnected -> "login"
            else -> "ready"
        })
        .put("step", installStep ?: JSONObject.NULL)
        .put("error", installError ?: JSONObject.NULL)
        .put("running", agent.isRunning)
        .put("provider", agent.provider?.id ?: JSONObject.NULL)
        .put("providers", agent.providersJson())

    /** Installs one AI CLI into the guest, reported through the same install events as the base setup. */
    fun installProvider(id: String) {
        val p = Providers.byId(id) ?: return
        if (installing) return
        installing = true
        installError = null
        emit("state", state())
        thread(name = "install-${p.id}") {
            try {
                installStep = JSONObject().put("name", p.id)
                emit("install", installStep!!)
                val rc = p.install(linux) { progress, line ->
                    installStep = JSONObject().put("name", p.id).put("progress", progress ?: JSONObject.NULL).put("line", line)
                    emit("install", installStep!!)
                }
                check(rc == 0 && p.isInstalled(linux)) { "${p.name} install failed" }
                // Nothing to sign in to: downloading it in Settings is the user picking it
                if (p === LocalProvider) agent.select(p.id)
            } catch (e: Exception) {
                installError = e.message ?: "Install failed"
            } finally {
                installing = false
                installStep = null
                emit("state", state())
            }
        }
    }

    fun install() {
        if (installing) return
        installing = true
        installError = null
        emit("state", state())
        thread(name = "install") {
            // shortcut: runs on a plain thread, so Android may kill it if the user leaves for long; move to a foreground service if that bites
            try {
                linux.install { step, progress, line ->
                    installStep = JSONObject().put("name", step).put("progress", progress ?: JSONObject.NULL).put("line", line ?: JSONObject.NULL)
                    emit("install", installStep!!)
                }
            } catch (e: Exception) {
                installError = e.message ?: "Setup failed"
            } finally {
                installing = false
                installStep = null
                emit("state", state())
            }
        }
    }
}
