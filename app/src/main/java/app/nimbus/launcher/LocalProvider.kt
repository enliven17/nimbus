package app.nimbus.launcher

import android.content.SharedPreferences
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.ServerSocket
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.concurrent.thread

/**
 * Offline AI: llama.cpp's llama-server (Alpine package) with a small Qwen model, both in the guest.
 * No account; the server starts on the first question and stops after [IDLE_SECONDS] without use.
 * The agent loop runs here in Kotlin and calls the phone tools directly.
 */
object LocalProvider : Provider {
    override val id = "local"
    override val name = "Offline AI"
    override val maker = "Qwen2.5 1.5B, on device, 1.1 GB download"
    override val installScript = "set -e; apk add --no-progress llama-server libggml-cpu"

    // Qwen2.5-1.5B-Instruct, Apache-2.0, pinned to a commit so the checksum stays valid
    private const val MODEL_URL = "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/" +
        "91cad51170dc346986eccefdc2dd33a9da36ead9/qwen2.5-1.5b-instruct-q4_k_m.gguf"
    private const val MODEL_SHA256 = "6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e"
    private const val MODEL_BYTES = 1_117_320_736L
    private const val MODEL = "root/.nimbus/models/qwen2.5-1.5b-instruct-q4_k_m.gguf"
    private const val KILL = "pkill -x llama-server; true"
    private const val KEY_FILE = "root/.nimbus/llama.key"
    private const val IDLE_SECONDS = 90L
    private const val MAX_STEPS = 6
    private const val HISTORY_TURNS = 4

    /** Short commands only: the full tool list costs a small model seconds of prompt reading. */
    private val SKIP_TOOLS = setOf("list_cards", "remove_card", "wait_for", "forget", "routine_list", "routine_remove")

    private val SYSTEM = """
        You are $APP_NAME, the assistant on the user's Android phone. You act through the tools.
        Act only on the latest message; never redo earlier actions unless asked. Greetings get a short reply, no tools.
        When the user asks for something a tool does, call the tool, then confirm in one short sentence.
        To message someone use send_message. In other apps: open_app, then screen, then tap or type, then check the result.
        send_message asks the user itself; if it says cancelled, stop. Ask before posting, paying, deleting or calling.
        Never type passwords. Use remember only for lasting facts the user tells you; never secrets.
        Otherwise answer in one or two short sentences. Plain text, no markdown.
    """.trimIndent()

    private val running = AtomicBoolean(false)
    val busy get() = running.get()
    @Volatile private var cancelled = false
    @Volatile private var conn: HttpURLConnection? = null
    private val history = ArrayDeque<Pair<String, String>>()

    private var server: Process? = null
    private var guest: Linux? = null
    private var port = 0
    private val key = ByteArray(16).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }
    private val timer = Executors.newSingleThreadScheduledExecutor { Thread(it, "local-idle").apply { isDaemon = true } }
    private var idle: ScheduledFuture<*>? = null

    override fun isInstalled(linux: Linux) =
        linux.guestFile("usr/bin/llama-server").exists() && linux.guestFile(MODEL).exists()

    override fun isConnected(linux: Linux, prefs: SharedPreferences) = true

    /** The package, then the model: resumable, checked against its SHA-256, and only then put in place. */
    override fun install(linux: Linux, onStep: (Int?, String) -> Unit): Int {
        val rc = linux.sh(installScript) { onStep(null, it) }
        if (rc != 0) return rc
        val model = linux.guestFile(MODEL)
        if (model.exists()) return 0
        val part = File(model.path + ".part").apply { parentFile?.mkdirs() }
        val need = MODEL_BYTES - part.length()
        check(part.parentFile!!.usableSpace > need + 100_000_000) { "Offline AI needs ${gb(need + 100_000_000)} of free space" }
        // A finished part (the app stopped while checking it) would get HTTP 416 if asked for more
        if (part.length() < MODEL_BYTES) {
            onStep(0, "Downloading the model")
            linux.download(MODEL_URL, part, resume = true) { onStep(it, "Downloading the model, $it% of ${gb(MODEL_BYTES)}") }
        }
        onStep(null, "Checking the download")
        if (part.length() != MODEL_BYTES || sha256(part) != MODEL_SHA256) {
            part.delete()
            error("The model download was damaged, try again")
        }
        check(part.renameTo(model)) { "Could not save the model" }
        return 0
    }

    override fun prepare(linux: Linux, mcpUrl: String) {}
    override fun command(session: String?, prompt: String) = emptyList<String>()
    override fun parse(line: String) = emptyList<JSONObject>()

    override fun login(linux: Linux, prefs: SharedPreferences, emit: (JSONObject) -> Unit, openUrl: (String) -> Unit): LoginSession {
        emit(JSONObject().put("stage", "done"))
        return object : LoginSession { override fun cancel() {} }
    }

    /** Disconnect frees the space: the model is deleted and downloads again on the next Connect. */
    override fun signOut(linux: Linux, prefs: SharedPreferences) {
        stop()
        linux.guestFile(MODEL).delete()
        forget()
    }

    override fun json(linux: Linux, prefs: SharedPreferences) = super.json(linux, prefs)
        .put("login", "none").put("download", gb(MODEL_BYTES))

    fun forget() = synchronized(history) { history.clear() }

    fun cancel() {
        cancelled = true
        conn?.disconnect()
    }

    /** One question, answered on a background thread with the same events the CLI providers produce. */
    fun ask(
        linux: Linux, tools: List<Tool>, prompt: String, fresh: Boolean,
        memory: String = "", headless: Boolean = false, sink: (JSONObject) -> Unit,
    ) {
        val emit = sink
        if (!running.compareAndSet(false, true)) return
        cancelled = false
        if (fresh) forget()
        emit(JSONObject().put("type", "begin").put("prompt", prompt).put("provider", id))
        thread(name = "agent-local") {
            val started = System.currentTimeMillis()
            try {
                val answer = loop(linux, tools.filter { it.name !in SKIP_TOOLS }, prompt, memory, headless, emit)
                // A routine run stays out of the user's conversation
                if (!headless) synchronized(history) {
                    history.addLast(prompt to answer)
                    while (history.size > HISTORY_TURNS) history.removeFirst()
                }
                emit(done(true, "", started))
            } catch (e: Exception) {
                emit(done(false, if (cancelled) "Stopped" else e.message ?: "Offline AI failed", started))
            } finally {
                conn = null
                running.set(false)
                scheduleStop()
            }
        }
    }

    private fun loop(linux: Linux, tools: List<Tool>, prompt: String, memory: String, headless: Boolean, emit: (JSONObject) -> Unit): String {
        if (!isAlive()) {
            emit(JSONObject().put("type", "log").put("text", "Loading the offline model"))
            val t = System.currentTimeMillis()
            ensureServer(linux)
            emit(JSONObject().put("type", "log").put("text", "Model loaded in %.1f s".format((System.currentTimeMillis() - t) / 1000.0)))
        } else ensureServer(linux)
        val now = LocalDateTime.now().format(DateTimeFormatter.ofPattern("EEE yyyy-MM-dd HH:mm"))
        val past = if (headless) emptyList() else synchronized(history) { history.toList() }
        val messages = LocalChat.messages(SYSTEM + memory.trimEnd().let { if (it.isEmpty()) "" else "\n\n" + it }, past, "[$now] $prompt")
        val toolSpecs = LocalChat.tools(tools)
        val answer = StringBuilder()
        repeat(MAX_STEPS) {
            val reply = chat(LocalChat.request(messages, toolSpecs)) { emit(JSONObject().put("type", "delta").put("text", it)) }
            reply.timings?.let { emit(JSONObject().put("type", "log").put("text", speed(it))) }
            answer.append(reply.text)
            val calls = reply.calls()
            if (calls.isEmpty()) return answer.toString()
            messages.put(LocalChat.assistant(reply.text.toString(), calls))
            calls.forEach { call -> messages.put(LocalChat.toolResult(call, runTool(tools, call, emit))) }
        }
        return answer.toString()
    }

    private fun runTool(tools: List<Tool>, call: LocalChat.Call, emit: (JSONObject) -> Unit): String {
        val args = runCatching { JSONObject(call.args) }.getOrNull()
        emit(JSONObject().put("type", "tool").put("id", call.id).put("name", call.name).put("input", args ?: JSONObject()))
        val (text, ok) = try {
            val tool = tools.firstOrNull { it.name == call.name } ?: error("Unknown tool ${call.name}")
            tool.run(args ?: error("Arguments are not valid JSON")) to true
        } catch (e: Exception) {
            "Error: ${e.message ?: e.javaClass.simpleName}" to false
        }
        emit(JSONObject().put("type", "tool_done").put("id", call.id).put("ok", ok))
        return text.take(2000)
    }

    private fun chat(body: JSONObject, onText: (String) -> Unit): LocalChat.Stream {
        if (cancelled) error("Stopped")
        val c = URL("http://127.0.0.1:$port/v1/chat/completions").openConnection() as HttpURLConnection
        conn = c
        c.requestMethod = "POST"
        c.doOutput = true
        c.connectTimeout = 5_000
        c.readTimeout = 120_000
        c.setRequestProperty("Content-Type", "application/json")
        c.setRequestProperty("Authorization", "Bearer $key")
        try {
            c.outputStream.use { it.write(body.toString().toByteArray()) }
            if (c.responseCode != 200) error("Offline AI error (HTTP ${c.responseCode})")
            val stream = LocalChat.Stream()
            c.inputStream.bufferedReader().useLines { lines ->
                for (line in lines) {
                    stream.feed(line)?.let(onText)
                    if (stream.done) break
                }
            }
            return stream
        } finally {
            c.disconnect()
        }
    }

    @Synchronized private fun isAlive() = server?.isAlive == true

    @Synchronized private fun ensureServer(linux: Linux) {
        idle?.cancel(false)
        if (server?.isAlive == true) return
        guest = linux
        linux.sh(KILL) // one left behind by a crash would hold the memory and the model
        port = ServerSocket(0).use { it.localPort }
        // The key keeps other apps on the phone off the loopback port; a file in app storage, so it is not in argv
        linux.guestFile(KEY_FILE).writeText(key)
        val p = linux.start(listOf(
            "llama-server", "-m", "/$MODEL", "--host", "127.0.0.1", "--port", "$port", "--api-key-file", "/$KEY_FILE",
            "-c", "4096", "-t", "${bigCores()}", "-np", "1", "-cram", "0", "--no-webui", "--jinja",
        ))
        server = p
        val log = ArrayDeque<String>()
        thread(name = "llama-log", isDaemon = true) {
            runCatching { p.inputStream.bufferedReader().forEachLine { synchronized(log) { log.addLast(it); if (log.size > 5) log.removeFirst() } } }
        }
        val deadline = System.currentTimeMillis() + 180_000
        while (!healthy()) {
            if (!p.isAlive) { server = null; error("Offline AI did not start: " + synchronized(log) { log.joinToString(" ") }.takeLast(200)) }
            if (cancelled || System.currentTimeMillis() > deadline) { stop(); error(if (cancelled) "Stopped" else "Offline AI took too long to load") }
            Thread.sleep(250)
        }
    }

    private fun healthy() = runCatching {
        (URL("http://127.0.0.1:$port/health").openConnection() as HttpURLConnection).run {
            connectTimeout = 1_000
            readTimeout = 2_000
            try { responseCode == 200 } finally { disconnect() }
        }
    }.getOrDefault(false)

    @Synchronized private fun scheduleStop() {
        idle?.cancel(false)
        idle = timer.schedule({ if (!busy) stop() }, IDLE_SECONDS, TimeUnit.SECONDS)
    }

    /** Frees the model's memory. Also called when Android is short of memory. */
    @Synchronized fun stop() {
        idle?.cancel(false)
        val p = server ?: return
        server = null
        // proot ignores SIGTERM and its children outlive a SIGKILL, so the server is stopped from inside the guest
        guest?.sh(KILL)
        p.destroyForcibly()
    }

    /** Called on the main thread, so the stop runs elsewhere: it waits while the server is still loading. */
    fun onLowMemory() {
        timer.execute { if (!busy) stop() }
    }

    /**
     * Generation threads: the faster cores only, as little cores slow every step down to their pace.
     * Never all cores: the home screen keeps drawing, and on the emulator 4 of 4 threads ran 6x slower than 2.
     */
    private fun bigCores(): Int {
        val cores = Runtime.getRuntime().availableProcessors()
        val freqs = (0 until cores).mapNotNull {
            runCatching { File("/sys/devices/system/cpu/cpu$it/cpufreq/cpuinfo_max_freq").readText().trim().toLong() }.getOrNull()
        }
        val fast = freqs.count { it > (freqs.minOrNull() ?: 0) }
        return (if (fast in 1 until cores) fast else cores / 2).coerceIn(1, 4)
    }

    /** For the log line: how fast the phone read the prompt and wrote the answer. */
    fun speed(t: JSONObject) = "Read %d tokens at %.1f/s, wrote %d at %.1f/s".format(
        t.optInt("prompt_n"), t.optDouble("prompt_per_second"), t.optInt("predicted_n"), t.optDouble("predicted_per_second"))

    private fun done(ok: Boolean, text: String, started: Long) = JSONObject().put("type", "done").put("ok", ok)
        .put("text", text).put("ms", System.currentTimeMillis() - started)

    private fun sha256(f: File): String {
        val md = MessageDigest.getInstance("SHA-256")
        f.inputStream().use { input ->
            val buf = ByteArray(1 shl 20)
            while (true) { val n = input.read(buf); if (n < 0) break; md.update(buf, 0, n) }
        }
        return md.digest().joinToString("") { "%02x".format(it) }
    }

    private fun gb(bytes: Long) = "%.1f GB".format(bytes / 1e9)
}
