package app.orb.launcher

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
        val prefs = ctx.getSharedPreferences("orb", Context.MODE_PRIVATE)
        linux = Linux(ctx)
        apps = Apps(ctx)
        cards = Cards(prefs) { emit("cards", it) }
        tools = PhoneTools(ctx, apps, cards)
        mcp = PhoneMcp(McpHandler({ tools.all })).also { it.start() }
        agent = Agent(
            linux, prefs,
            mcpUrl = { mcp.url },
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
            agent.token == null -> "login"
            else -> "ready"
        })
        .put("step", installStep ?: JSONObject.NULL)
        .put("error", installError ?: JSONObject.NULL)
        .put("running", agent.isRunning)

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
