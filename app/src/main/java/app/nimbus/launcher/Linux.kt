package app.nimbus.launcher

import android.content.Context
import android.os.Build
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/** A minimal Alpine Linux under proot: runs the agent CLIs and the user's terminal. */
class Linux(ctx: Context) {
    private val lib = ctx.applicationInfo.nativeLibraryDir
    private val base = File(ctx.filesDir, "linux")
    private val tmp = File(ctx.cacheDir, "proot")
    val root = File(base, "rootfs")
    private val readyMarker = File(base, ".ready")

    private val arch = if (Build.SUPPORTED_ABIS.first().startsWith("arm64")) "aarch64" else "x86_64"

    val isReady get() = readyMarker.exists()

    /** Zone name when the guest has tzdata (Node/ICU tools need names for local time), else a fixed offset. */
    private fun tz(): String {
        val id = java.util.TimeZone.getDefault().id
        return if (guestFile("usr/share/zoneinfo/$id").exists()) id else posixTz()
    }

    /** Older installs predate tzdata in the base packages: add it once, in the background. */
    fun ensureTzdata() {
        if (!isReady || guestFile("usr/share/zoneinfo").exists()) return
        kotlin.concurrent.thread(name = "tzdata") { runCatching { sh("apk add -q tzdata") } }
    }

    fun command(args: List<String>, env: Map<String, String> = emptyMap()): List<String> = listOf(
        "$lib/libproot.so", "--kill-on-exit", "--link2symlink", "-0",
        "-r", root.path, "-b", "/dev", "-b", "/proc", "-b", "/sys", "-w", "/root",
        "/usr/bin/env", "-i",
        "HOME=/root", "TERM=xterm-256color", "LANG=C.UTF-8", "TMPDIR=/tmp", "TZ=${tz()}",
        "PATH=/root/.local/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
        "USE_BUILTIN_RIPGREP=0", "DISABLE_AUTOUPDATER=1", "NO_BROWSER=true",
    ) + env.map { "${it.key}=${it.value}" } + args

    fun start(args: List<String>, env: Map<String, String> = emptyMap(), mergeErr: Boolean = true): Process {
        tmp.mkdirs()
        return ProcessBuilder(command(args, env)).apply {
            redirectErrorStream(mergeErr)
            environment().apply {
                put("LD_LIBRARY_PATH", lib)
                put("PROOT_LOADER", "$lib/libproot-loader.so")
                put("PROOT_TMP_DIR", tmp.path)
            }
        }.start()
    }

    /** Runs a shell script in the guest, streaming each output line. Returns the exit code. */
    fun sh(script: String, onLine: (String) -> Unit = {}): Int {
        val p = start(listOf("/bin/sh", "-c", script))
        p.outputStream.close()
        p.inputStream.bufferedReader().forEachLine(onLine)
        return p.waitFor()
    }

    fun guestFile(path: String) = File(root, path.removePrefix("/"))

    /** Downloads and prepares the guest. Safe to call again after a failure: finished steps are skipped. */
    fun install(onStep: (step: String, progress: Int?, line: String?) -> Unit) {
        if (!guestFile("etc/alpine-release").exists()) {
            val tgz = File(base, "rootfs.tar.gz")
            base.mkdirs()
            onStep("download", 0, null)
            download(rootfsUrl(), tgz) { onStep("download", it, null) }
            onStep("extract", null, null)
            // rm -rf, not deleteRecursively: the guest's absolute symlinks would point into the host
            Runtime.getRuntime().exec(arrayOf("/system/bin/rm", "-rf", root.path)).waitFor()
            root.mkdirs()
            val rc = Runtime.getRuntime().exec(arrayOf("/system/bin/tar", "-xzf", tgz.path, "-C", root.path)).waitFor()
            if (rc != 0 || !guestFile("etc/alpine-release").exists()) error("Could not unpack Linux (tar exit $rc)")
            tgz.delete()
        }
        guestFile("etc/resolv.conf").writeText("nameserver 1.1.1.1\nnameserver 8.8.8.8\n")

        onStep("packages", null, null)
        val pkgs = "bash curl git nano less ncurses libgcc libstdc++ ripgrep ca-certificates util-linux-misc tzdata"
        check(sh("apk add --no-progress $pkgs") { onStep("packages", null, it) } == 0) { "Package install failed" }

        readyMarker.writeText(System.currentTimeMillis().toString())
    }

    private fun rootfsUrl() =
        "https://dl-cdn.alpinelinux.org/alpine/v$ALPINE_BRANCH/releases/$arch/alpine-minirootfs-$ALPINE_VERSION-$arch.tar.gz"

    /** Downloads to [to]; with [resume], a partial file left by an earlier try is continued. */
    fun download(url: String, to: File, resume: Boolean = false, onProgress: (Int) -> Unit) {
        val have = if (resume && to.exists()) to.length() else 0L
        val conn = URL(url).openConnection() as HttpURLConnection
        conn.connectTimeout = 20_000
        conn.readTimeout = 30_000
        if (have > 0) conn.setRequestProperty("Range", "bytes=$have-")
        try {
            val partial = conn.responseCode == 206
            if (conn.responseCode != 200 && !partial) error("Download failed (HTTP ${conn.responseCode})")
            var done = if (partial) have else 0L
            val total = conn.contentLengthLong.let { if (it > 0) it + done else it }
            var last = -1
            conn.inputStream.use { input ->
                java.io.FileOutputStream(to, partial).use { out ->
                    val buf = ByteArray(64 * 1024)
                    while (true) {
                        val n = input.read(buf)
                        if (n < 0) break
                        out.write(buf, 0, n)
                        done += n
                        val pct = if (total > 0) (done * 100 / total).toInt() else 0
                        if (pct != last) { last = pct; onProgress(pct) }
                    }
                }
            }
        } finally {
            conn.disconnect()
        }
    }

    companion object {
        const val ALPINE_BRANCH = "3.25"
        const val ALPINE_VERSION = "3.25.0"
    }
}

/** The phone's current UTC offset as a POSIX TZ string ("<+03>-3"); the guest has no tzdata, so no zone names. */
fun posixTz(offsetMs: Int = java.util.TimeZone.getDefault().getOffset(System.currentTimeMillis())): String {
    val total = offsetMs / 60_000
    val sign = if (total >= 0) "+" else "-"
    val h = kotlin.math.abs(total) / 60
    val m = kotlin.math.abs(total) % 60
    val label = "%s%02d%s".format(sign, h, if (m != 0) "%02d".format(m) else "")
    // POSIX counts hours west of UTC, so the sign flips
    val posix = (if (total > 0) "-" else "") + h + (if (m != 0) ":%02d".format(m) else "")
    return "<$label>$posix"
}
