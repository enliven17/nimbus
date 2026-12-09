package app.nimbus.launcher

import android.util.Base64
import org.json.JSONObject
import java.io.OutputStream
import kotlin.concurrent.thread

/** One interactive bash in the guest on a pty; bytes go to the page base64-encoded so UTF-8 can split anywhere. */
class Terminal(
    private val linux: Linux,
    private val emit: (String, JSONObject) -> Unit,
    /** Sign-in env of every connected AI, so `claude`, `codex`... work in the terminal without logging in again. */
    private val env: () -> Map<String, String> = { emptyMap() },
) {
    @Volatile private var proc: Process? = null
    @Volatile private var input: OutputStream? = null

    val isOpen get() = proc != null

    /** The latest output, replayed when the page builds a new view of a running session (closed sheets unmount). */
    private val tail = java.io.ByteArrayOutputStream()

    private fun data(bytes: ByteArray, n: Int) =
        emit("term", JSONObject().put("type", "data").put("data", Base64.encodeToString(bytes, 0, n, Base64.NO_WRAP)))

    /** Under one lock with the replay, so no chunk is shown twice or lost between them. */
    private fun forward(buf: ByteArray, n: Int) = synchronized(tail) {
        data(buf, n)
        tail.write(buf, 0, n)
        if (tail.size() > TAIL_BYTES * 2) {
            val keep = tail.toByteArray().let { it.copyOfRange(it.size - TAIL_BYTES, it.size) }
            tail.reset()
            tail.write(keep)
        }
    }

    fun open(cols: Int, rows: Int) {
        if (proc != null) {
            synchronized(tail) { if (tail.size() > 0) tail.toByteArray().let { data(it, it.size) } }
            return resize(cols, rows)
        }
        synchronized(tail) { tail.reset() }
        profile()
        val boot = "tty > $TTY_FILE; stty cols $cols rows $rows; cd /root; exec bash -l"
        val p = linux.start(listOf("script", "-q", "-c", boot, "/dev/null"), env())
        proc = p
        input = p.outputStream
        thread(name = "terminal") {
            val buf = ByteArray(8192)
            runCatching {
                val stream = p.inputStream
                while (true) {
                    val n = stream.read(buf)
                    if (n < 0) break
                    forward(buf, n)
                }
            }
            val rc = runCatching { p.waitFor() }.getOrDefault(-1)
            proc = null
            input = null
            emit("term", JSONObject().put("type", "exit").put("code", rc))
        }
    }

    /** Alpine's /etc/profile resets PATH for login shells, which hid ~/.local/bin (claude) from the terminal. */
    private fun profile() {
        runCatching {
            linux.guestFile("etc/profile.d/nimbus.sh").writeText(
                "export PATH=\"/root/.local/bin:/usr/local/bin:\$PATH\"\n" +
                    "export USE_BUILTIN_RIPGREP=0 DISABLE_AUTOUPDATER=1 NO_BROWSER=true\n"
            )
            // Skip Claude Code's first-run theme and login screens: the token comes from the env
            val cfg = linux.guestFile("root/.claude.json")
            val json = if (cfg.exists()) JSONObject(cfg.readText()) else JSONObject()
            val projects = json.optJSONObject("projects") ?: JSONObject()
            val home = projects.optJSONObject("/root") ?: JSONObject()
            if (!json.optBoolean("hasCompletedOnboarding") || !home.optBoolean("hasTrustDialogAccepted")) {
                if (!json.has("theme")) json.put("theme", "dark")
                // The terminal opens in /root, the user's own home: don't ask to trust it every time
                projects.put("/root", home.put("hasTrustDialogAccepted", true))
                cfg.writeText(json.put("hasCompletedOnboarding", true).put("projects", projects).toString())
            }
        }
    }

    fun write(text: String) {
        val out = input ?: return
        thread { runCatching { out.write(text.toByteArray()); out.flush() } }
    }

    /** `script` owns the pty master, so set the size on the slave; the kernel then signals the foreground job. */
    fun resize(cols: Int, rows: Int) {
        if (proc == null) return
        thread {
            val tty = runCatching { linux.guestFile(TTY_FILE).readText().trim() }.getOrNull() ?: return@thread
            if (tty.startsWith("/dev/pts/")) linux.sh("stty -F $tty cols $cols rows $rows")
        }
    }

    fun close() {
        proc?.destroy()
    }

    private companion object {
        const val TTY_FILE = "/tmp/.nimbus-tty"
        const val TAIL_BYTES = 64 * 1024
    }
}
