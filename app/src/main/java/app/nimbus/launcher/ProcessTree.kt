package app.nimbus.launcher

import android.system.Os
import android.system.OsConstants
import java.io.File

/**
 * proot ignores SIGTERM and the programs it runs outlive a SIGKILL sent to proot alone,
 * so stopping a guest command means killing proot's whole process tree, children first.
 */
object ProcessTree {
    fun kill(p: Process) {
        val root = pid(p)
        if (root != null) {
            val parents = parentsMap()
            descendants(root, parents).reversed().forEach { runCatching { Os.kill(it, OsConstants.SIGKILL) } }
        }
        p.destroyForcibly()
    }

    /** All descendants of [root], parents before children. */
    fun descendants(root: Int, parentOf: Map<Int, Int>): List<Int> {
        val children = parentOf.entries.groupBy({ it.value }, { it.key })
        val out = mutableListOf<Int>()
        val queue = ArrayDeque(listOf(root))
        while (queue.isNotEmpty()) {
            val next = children[queue.removeFirst()].orEmpty()
            out += next
            queue += next
        }
        return out
    }

    private fun parentsMap(): Map<Int, Int> =
        File("/proc").listFiles().orEmpty().mapNotNull { dir ->
            val pid = dir.name.toIntOrNull() ?: return@mapNotNull null
            // stat is "pid (comm) state ppid ..."; comm may contain spaces, so read after the last ')'
            val stat = runCatching { File(dir, "stat").readText() }.getOrNull() ?: return@mapNotNull null
            val ppid = stat.substringAfterLast(')').trim().split(' ').getOrNull(1)?.toIntOrNull() ?: return@mapNotNull null
            pid to ppid
        }.toMap()

    // shortcut: Process.pid() is not on Android, so read the implementation's private field; falls back to destroy only
    private fun pid(p: Process): Int? = runCatching {
        p.javaClass.getDeclaredField("pid").apply { isAccessible = true }.getInt(p)
    }.getOrNull()
}
