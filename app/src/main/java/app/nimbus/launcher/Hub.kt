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
    private lateinit var tools: PhoneTools
    private lateinit var mcp: PhoneMcp

    /** Delivers an event to the page; set by the activity while it is alive. */
    @Volatile var sink: ((String, String) -> Unit)? = null

    @Volatile private var installing = false
    @Volatile private var installStep: JSONObject? = null
    @Volatile private var installError: String? = null

    fun init(context: Context) {
        if (::linux.isInitialized) return
        val ctx = context.applicationContext
        val prefs = ctx.getSharedPreferences("nimbus", Context.MODE_PRIVATE)
        linux = Linux(ctx)
        apps = Apps(ctx)
        cards = Cards(prefs) { emit("cards", it) }
        media = Media(ctx, ::emit)
        audio = Audio(ctx, ::emit)
        Notifs.init(ctx) { emit("notifications", it) }
        usage = Usage({ ClaudeProvider.token(prefs) }, ::emit)
        voice = Voice(ctx, ::emit)
        terminal = Terminal(linux, ::emit)
        tools = PhoneTools(ctx, apps, cards) { media }
        mcp = PhoneMcp(McpHandler({ tools.all })).also { it.start() }
        agent = Agent(
            linux, prefs,
            mcpUrl = { mcp.url },
            tools = { tools.all },
            emit = ::emit,
            openUrl = { url ->
                ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            },
        )
    }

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
