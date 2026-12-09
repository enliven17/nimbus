package app.nimbus.launcher

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.ComponentName
import android.content.Context
import android.graphics.Path
import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** "Nimbus phone control": the accessibility service that lets the agent read the screen, tap and type. It only acts on tool calls. */
class PhoneControl : AccessibilityService() {
    override fun onServiceConnected() { instance = this }
    override fun onAccessibilityEvent(event: AccessibilityEvent?) {}
    override fun onInterrupt() {}
    override fun onDestroy() {
        if (instance === this) instance = null
        super.onDestroy()
    }

    companion object {
        @Volatile var instance: PhoneControl? = null

        /** Turned on in system settings; the service may still be binding. */
        fun enabled(ctx: Context): Boolean {
            val me = ComponentName(ctx, PhoneControl::class.java).flattenToString()
            return Settings.Secure.getString(ctx.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES)
                ?.split(':')?.any { it.equals(me, ignoreCase = true) } == true
        }
    }
}

/** Pure rules for reading and matching the screen, kept apart for unit tests. */
object ScreenText {
    const val MAX_NODES = 120
    const val MAX_TEXT = 80

    /** How well a visible label matches what the agent asked to tap: 0 is no match. */
    fun score(query: String, label: String): Int {
        val q = query.trim().lowercase()
        val l = label.trim().lowercase()
        if (q.isEmpty() || l.isEmpty()) return 0
        return when {
            l == q -> 4
            l.startsWith(q) -> 3
            l.contains(q) -> 2
            q.split(Regex("\\s+")).all { it in l } -> 1
            else -> 0
        }
    }

    private val SETTINGS = setOf("com.android.settings", "com.samsung.android.settings", "com.google.android.settings.intelligence")
    private val GUARDED = setOf(
        "com.android.permissioncontroller", "com.google.android.permissioncontroller",
        "com.android.packageinstaller", "com.google.android.packageinstaller",
    )
    private val SECURITY = Regex(
        "(?i)(?<![\\p{L}\\p{N}])(security|screen lock|lock screen|password|pin|pattern|fingerprint|face unlock|biometric|accessibility|" +
            "device admin|unknown apps|developer options|encryption|credential|passkey)(?![\\p{L}\\p{N}])",
    )

    /** Why the agent may not act here, or null. [title] is the first few texts on screen, where the page title sits. */
    fun blocked(pkg: String, own: String, title: String): String? = when {
        pkg == own -> "$APP_NAME itself is in front. Open the app you want first, with open_app."
        pkg in GUARDED -> "This is a permission or install screen. Ask the user to decide it themselves."
        pkg in SETTINGS && SECURITY.containsMatchIn(title) -> "This is a security settings screen. Ask the user to change it themselves."
        else -> null
    }

    fun clip(s: String) = s.replace(Regex("\\s+"), " ").trim().let { if (it.length > MAX_TEXT) it.take(MAX_TEXT - 1) + "…" else it }
}

/** The screen tools. Every action answers with the new screen so the agent sees what happened. */
class Screen(private val ctx: Context) {
    @Volatile private var nodes: List<AccessibilityNodeInfo> = emptyList()

    private val off get() = "Phone control is off, so I can't see or tap the screen. Ask the user to turn on Phone control " +
        "(the card on the home screen, or Settings > Phone control), then try again."

    private fun service(): PhoneControl? = PhoneControl.instance.also { if (it == null) Hub.emit("control", "{\"needed\":true}") }

    private fun root(s: PhoneControl): AccessibilityNodeInfo? {
        repeat(10) { s.rootInActiveWindow?.let { return it }; Thread.sleep(150) }
        return null
    }

    fun read(): String {
        val s = service() ?: return off
        val root = root(s) ?: return "The screen can't be read right now (nothing in front, or it is locked)."
        val found = ArrayList<AccessibilityNodeInfo>()
        collect(root, found)
        nodes = found
        val pkg = root.packageName?.toString() ?: "?"
        val app = runCatching { ctx.packageManager.getApplicationLabel(ctx.packageManager.getApplicationInfo(pkg, 0)).toString() }.getOrDefault(pkg)
        val out = StringBuilder("App: $app ($pkg)\n")
        found.forEachIndexed { i, n -> out.append(i).append(' ').append(describe(n)).append('\n') }
        if (found.size >= ScreenText.MAX_NODES) out.append("(more below, scroll to see it)\n")
        if (found.isEmpty()) out.append("(nothing readable on screen)\n")
        return out.toString().trimEnd()
    }

    private fun collect(n: AccessibilityNodeInfo, out: MutableList<AccessibilityNodeInfo>) {
        if (out.size >= ScreenText.MAX_NODES || !n.isVisibleToUser) return
        val meaningful = label(n).isNotEmpty() || n.isEditable || n.isScrollable || (n.isClickable && n.childCount == 0) || n.isCheckable
        if (meaningful) out.add(n)
        for (i in 0 until n.childCount) n.getChild(i)?.let { collect(it, out) }
    }

    private fun label(n: AccessibilityNodeInfo): String {
        if (n.isPassword) return "[password field]"
        val parts = listOfNotNull(n.text, n.contentDescription, if (n.text.isNullOrEmpty()) n.hintText else null)
            .map { it.toString() }.filter { it.isNotBlank() }.distinct()
        return ScreenText.clip(parts.joinToString(" | "))
    }

    private fun describe(n: AccessibilityNodeInfo): String {
        val r = Rect().also { n.getBoundsInScreen(it) }
        val flags = buildList {
            if (n.isClickable) add("tap")
            if (n.isEditable) add("edit")
            if (n.isScrollable) add("scroll")
            if (n.isCheckable) add(if (n.isChecked) "on" else "off")
            if (n.isFocused) add("focused")
            if (!n.isEnabled) add("disabled")
        }
        val kind = n.className?.toString()?.substringAfterLast('.') ?: "View"
        val text = label(n).let { if (it.isEmpty()) "" else " \"$it\"" }
        return "$kind$text${if (flags.isEmpty()) "" else " " + flags.joinToString(",")} @${r.centerX()},${r.centerY()}"
    }

    private fun guard(s: PhoneControl): String? {
        val root = root(s) ?: return "The screen can't be read right now."
        val texts = ArrayList<AccessibilityNodeInfo>().also { collect(root, it) }.take(4).joinToString(" ") { label(it) }
        return ScreenText.blocked(root.packageName?.toString() ?: "", ctx.packageName, texts)
    }

    /** Taps a node from the last screen by id, else the best visible text match, else x,y. */
    fun tap(id: Int?, text: String?, x: Int?, y: Int?): String {
        val s = service() ?: return off
        guard(s)?.let { return it }
        if (id == null && text.isNullOrBlank()) {
            if (x == null || y == null) return "Give a node id, some visible text, or x and y."
            return after(if (gesture(s, x, y)) "Tapped $x,$y" else "The tap didn't go through")
        }
        val node = if (id != null) nodes.getOrNull(id) ?: return "No node $id. Call screen again for fresh ids."
        else findText(s, text!!) ?: return "Nothing on screen matches \"$text\".\n\n${read()}"
        val label = label(node).ifEmpty { "it" }
        if (Confirm.risky(label)) {
            val app = node.packageName?.toString()?.let { appName(s, it) } ?: "this app"
            val ok = Confirm.ask("Tap \"$label\"?", listOf("In" to app), button = "Tap")
            if (ok != true) return Confirm.refusal(ok)
        }
        return after(if (click(s, node)) "Tapped \"$label\"" else "Couldn't tap \"$label\"")
    }

    /** Clicks the node or its nearest clickable ancestor; falls back to a real tap on its center (Compose often hides clickability). */
    fun click(s: PhoneControl, node: AccessibilityNodeInfo): Boolean {
        val target = generateSequence(node) { it.parent }.take(6).firstOrNull { it.isClickable }
        if (target?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true) return true
        val r = Rect().also { node.getBoundsInScreen(it) }
        return gesture(s, r.centerX(), r.centerY())
    }

    fun findText(s: PhoneControl, query: String): AccessibilityNodeInfo? {
        val found = ArrayList<AccessibilityNodeInfo>()
        root(s)?.let { collect(it, found) }
        nodes = found
        return found.filter { !it.isPassword }.map { it to ScreenText.score(query, label(it)) }.filter { it.second > 0 }
            .maxWithOrNull(compareBy<Pair<AccessibilityNodeInfo, Int>> { it.second }.thenBy { it.first.isClickable })?.first
    }

    /** Puts text in a field: the given node, else the focused field, else the first one on screen. */
    fun type(id: Int?, text: String): String {
        val s = service() ?: return off
        guard(s)?.let { return it }
        val root = root(s) ?: return "The screen can't be read right now."
        val field = id?.let { nodes.getOrNull(it) ?: return "No node $id. Call screen again for fresh ids." }
            ?: root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)?.takeIf { it.isEditable }
            ?: ArrayList<AccessibilityNodeInfo>().also { collect(root, it) }.firstOrNull { it.isEditable }
            ?: return "There is no text field on screen.\n\n${read()}"
        if (field.isPassword) return "That is a password field. Never type passwords; ask the user to type it."
        if (!field.isEditable) return "Node ${id ?: ""} is not a text field."
        field.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
        val args = Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text) }
        return after(if (field.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)) "Typed it" else "Couldn't type there")
    }

    fun press(key: String): String {
        val s = service() ?: return off
        val ok = when (key.lowercase()) {
            "back" -> s.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
            "home" -> s.performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME)
            "recents" -> s.performGlobalAction(AccessibilityService.GLOBAL_ACTION_RECENTS)
            "notifications" -> s.performGlobalAction(AccessibilityService.GLOBAL_ACTION_NOTIFICATIONS)
            "enter" -> {
                guard(s)?.let { return it }
                if (Build.VERSION.SDK_INT < 30) return "Enter needs Android 11 or newer. Tap the send or search button instead."
                root(s)?.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)
                    ?.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.id) == true
            }
            else -> return "Unknown key. Use back, home, recents, notifications or enter."
        }
        return after(if (ok) "Pressed $key" else "Couldn't press $key")
    }

    fun scroll(direction: String, id: Int?): String {
        val s = service() ?: return off
        guard(s)?.let { return it }
        val root = root(s) ?: return "The screen can't be read right now."
        val target = id?.let { nodes.getOrNull(it) } ?: ArrayList<AccessibilityNodeInfo>().also { collect(root, it) }
            .filter { it.isScrollable }.maxByOrNull { Rect().also { r -> it.getBoundsInScreen(r) }.let { r -> r.width() * r.height() } }
            ?: return "Nothing on screen scrolls."
        val action = if (direction.lowercase() == "up") AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD else AccessibilityNodeInfo.ACTION_SCROLL_FORWARD
        return after(if (target.performAction(action)) "Scrolled $direction" else "Couldn't scroll further $direction")
    }

    fun waitFor(text: String, seconds: Int): String {
        val s = service() ?: return off
        val deadline = System.currentTimeMillis() + seconds.coerceIn(1, 30) * 1000L
        while (System.currentTimeMillis() < deadline) {
            if (findText(s, text) != null) return "Found \"$text\".\n\n${read()}"
            Thread.sleep(500)
        }
        return "Didn't see \"$text\" within $seconds s.\n\n${read()}"
    }

    /** Gives the app a moment to react, then shows the result. */
    private fun after(what: String): String {
        Thread.sleep(SETTLE_MS)
        return "$what.\n\n${read()}"
    }

    private fun gesture(s: PhoneControl, x: Int, y: Int): Boolean {
        val stroke = GestureDescription.StrokeDescription(Path().apply { moveTo(x.toFloat(), y.toFloat()) }, 0, 60)
        val done = CountDownLatch(1)
        var ok = false
        val sent = s.dispatchGesture(GestureDescription.Builder().addStroke(stroke).build(), object : AccessibilityService.GestureResultCallback() {
            override fun onCompleted(d: GestureDescription?) { ok = true; done.countDown() }
            override fun onCancelled(d: GestureDescription?) { done.countDown() }
        }, null)
        return sent && done.await(2, TimeUnit.SECONDS) && ok
    }

    companion object {
        const val SETTLE_MS = 800L
    }

    private fun appName(s: PhoneControl, pkg: String) = runCatching {
        s.packageManager.getApplicationLabel(s.packageManager.getApplicationInfo(pkg, 0)).toString()
    }.getOrDefault(pkg)
}
