package app.nimbus.launcher

import android.util.Base64
import org.json.JSONObject
import java.io.OutputStream
import kotlin.concurrent.thread

/** One interactive bash in the guest on a pty; bytes go to the page base64-encoded so UTF-8 can split anywhere. */
class Terminal(private val linux: Linux, private val emit: (String, JSONObject) -> Unit) {
    @Volatile private var proc: Process? = null
    @Volatile private var input: OutputStream? = null

    val isOpen get() = proc != null

    fun open(cols: Int, rows: Int) {
        if (proc != null) return resize(cols, rows)
        val boot = "tty > $TTY_FILE; stty cols $cols rows $rows; cd /root; exec bash -l"
        val p = linux.start(listOf("script", "-q", "-c", boot, "/dev/null"))
        proc = p
        input = p.outputStream
        thread(name = "terminal") {
            val buf = ByteArray(8192)
            runCatching {
                val stream = p.inputStream
                while (true) {
                    val n = stream.read(buf)
                    if (n < 0) break
                    emit("term", JSONObject().put("type", "data").put("data", Base64.encodeToString(buf, 0, n, Base64.NO_WRAP)))
                }
            }
            val rc = runCatching { p.waitFor() }.getOrDefault(-1)
            proc = null
            input = null
            emit("term", JSONObject().put("type", "exit").put("code", rc))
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
    }
}
