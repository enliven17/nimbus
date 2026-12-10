package app.nimbus.launcher

import android.Manifest
import android.app.Activity
import android.app.role.RoleManager
import android.content.ClipboardManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.HapticFeedbackConstants
import android.view.WindowInsets
import android.view.inputmethod.InputMethodManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject
import java.util.concurrent.FutureTask

/** Everything the page can ask of the phone. Exposed as `window.Native`. */
class Bridge(private val activity: Activity, private val web: WebView, private val insets: () -> JSONObject) {

    @JavascriptInterface fun state() = Hub.state().toString()
    @JavascriptInterface fun insets() = insets.invoke().toString()

    @JavascriptInterface fun showKeyboard() {
        web.postOnAnimation {
            val keyboard = activity.getSystemService(InputMethodManager::class.java)
            keyboard.restartInput(web)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) web.windowInsetsController?.show(WindowInsets.Type.ime())
            else keyboard.showSoftInput(web, InputMethodManager.SHOW_IMPLICIT)
        }
    }

    @JavascriptInterface fun apps() = Hub.apps.json()
    @JavascriptInterface fun launch(pkg: String) = Hub.apps.launch(pkg)
    @JavascriptInterface fun appInfo(pkg: String) =
        start(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$pkg")))
    @JavascriptInterface fun openUrl(url: String) = start(Intent(Intent.ACTION_VIEW, Uri.parse(url)))

    /** Clipboard text, read on the main thread (Android only allows it while we have focus). */
    @JavascriptInterface fun clipboard(): String {
        val task = FutureTask {
            val cm = activity.getSystemService(ClipboardManager::class.java)
            cm.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(activity)?.toString() ?: ""
        }
        activity.runOnUiThread(task)
        return runCatching { task.get() }.getOrDefault("")
    }

    @JavascriptInterface fun install() = Hub.install()
    @JavascriptInterface fun providers() = Hub.agent.providersJson().toString()
    @JavascriptInterface fun selectProvider(id: String) {
        Hub.agent.select(id)
        Hub.emit("state", Hub.state())
    }
    @JavascriptInterface fun installProvider(id: String) = Hub.installProvider(id)
    @JavascriptInterface fun login(id: String) = Hub.agent.startLogin(id)
    @JavascriptInterface fun loginCheck(id: String) {
        Hub.agent.checkLogin(id)
        Hub.emit("state", Hub.state())
    }
    @JavascriptInterface fun loginCode(code: String) = Hub.agent.submitLoginCode(code)
    @JavascriptInterface fun cancelLogin() = Hub.agent.cancelLogin()
    @JavascriptInterface fun signOut(id: String) {
        Hub.agent.signOut(id)
        Hub.emit("state", Hub.state())
    }

    @JavascriptInterface fun termOpen(cols: Int, rows: Int) = Hub.terminal.open(cols, rows)
    @JavascriptInterface fun termWrite(text: String) = Hub.terminal.write(text)
    @JavascriptInterface fun termResize(cols: Int, rows: Int) = Hub.terminal.resize(cols, rows)
    @JavascriptInterface fun termClose() = Hub.terminal.close()

    @JavascriptInterface fun canListen() = Hub.voice.canListen
    @JavascriptInterface fun listen(language: String) {
        if (activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) Hub.voice.listen(language)
        else activity.runOnUiThread { activity.requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), REQ_MIC) }
    }
    @JavascriptInterface fun stopListening() = Hub.voice.stopListening()
    @JavascriptInterface fun cancelListening() = Hub.voice.cancelListening()
    @JavascriptInterface fun speak(text: String) = Hub.voice.speak(text)
    @JavascriptInterface fun stopSpeaking() = Hub.voice.stopSpeaking()

    @JavascriptInterface fun notificationAccess() = Hub.media.hasAccess
    @JavascriptInterface fun notifications() = Notifs.list().toString()
    @JavascriptInterface fun openNotification(key: String) = activity.hasWindowFocus() && Notifs.open(key)
    @JavascriptInterface fun dismissNotification(key: String) = Notifs.dismiss(key)
    /** Starts the music-reactive feed; asks for the microphone permission first if needed. */
    @JavascriptInterface fun audioStart(): Boolean {
        if (Hub.audio.allowed) return Hub.audio.start()
        activity.runOnUiThread { activity.requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), REQ_AUDIO) }
        return false
    }
    @JavascriptInterface fun audioStop() = Hub.audio.stop()
    /** Status and navigation bar icons in the opposite tone of the theme so they stay visible. */
    @JavascriptInterface fun statusBar(dark: Boolean) {
        activity.runOnUiThread {
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                val light = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or
                    android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                activity.window.insetsController?.setSystemBarsAppearance(if (dark) 0 else light, light)
            } else {
                @Suppress("DEPRECATION") run {
                    val v = activity.window.decorView
                    val light = android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
                    v.systemUiVisibility = if (dark) v.systemUiVisibility and light.inv() else v.systemUiVisibility or light
                }
            }
        }
    }

    /** Pulls down the system notification shade, as swiping down on a home screen does. */
    @JavascriptInterface fun expandNotifications() {
        runCatching {
            @Suppress("WrongConstant") val sb = activity.getSystemService("statusbar")
            sb.javaClass.getMethod("expandNotificationsPanel").invoke(sb)
        }
    }
    /** Battery saver on: the page drops to still backgrounds and no orb animation. */
    @JavascriptInterface fun powerSave() = activity.getSystemService(android.os.PowerManager::class.java).isPowerSaveMode
    @JavascriptInterface fun confirmAnswer(id: String, ok: Boolean) = Confirm.answer(id, ok)
    @JavascriptInterface fun dontAsk() = Confirm.dontAsk
    @JavascriptInterface fun setDontAsk(on: Boolean) { Confirm.dontAsk = on }
    @JavascriptInterface fun usage(force: Boolean) = Hub.usage.refresh(force)
    @JavascriptInterface fun media() = Hub.media.state().toString()
    @JavascriptInterface fun mediaRefresh() = Hub.media.refresh().let { }
    @JavascriptInterface fun mediaAccess() = Hub.media.requestAccess()
    @JavascriptInterface fun mediaControl(action: String) = Hub.media.control(action)
    @JavascriptInterface fun mediaSeek(ms: Double) = Hub.media.seek(ms.toLong()).let { }

    @JavascriptInterface fun ask(prompt: String, fresh: Boolean) = Hub.agent.ask(prompt, fresh)
    @JavascriptInterface fun cancel() = Hub.agent.cancel()
    @JavascriptInterface fun newChat() = Hub.agent.forgetSession()

    @JavascriptInterface fun cards() = Hub.cards.all().toString()
    @JavascriptInterface fun removeCard(id: String) = Hub.cards.remove(id)

    @JavascriptInterface fun phoneControl() = PhoneControl.enabled(activity)
    @JavascriptInterface fun openPhoneControl() = start(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
    @JavascriptInterface fun requestContacts() {
        if (activity.checkSelfPermission(Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED) return
        activity.runOnUiThread { activity.requestPermissions(arrayOf(Manifest.permission.READ_CONTACTS), REQ_CONTACTS) }
    }

    @JavascriptInterface fun memory() = Hub.memory.json().toString()
    @JavascriptInterface fun forgetFact(id: String) = Hub.memory.remove(id)
    @JavascriptInterface fun clearMemory() = Hub.memory.clear()
    @JavascriptInterface fun setMemoryOn(on: Boolean) {
        activity.getSharedPreferences("nimbus", android.content.Context.MODE_PRIVATE).edit().putBoolean("memory_on", on).apply()
        Hub.emit("memory", Hub.memory.json())
    }

    @JavascriptInterface fun agents() = Hub.agents.all().toString()
    @JavascriptInterface fun addAgent(json: String) = Hub.agents.add(json)
    @JavascriptInterface fun updateAgent(id: String, json: String) = Hub.agents.update(id, json)
    @JavascriptInterface fun removeAgent(id: String) = Hub.agents.remove(id)
    @JavascriptInterface fun pauseAgent(id: String, paused: Boolean) = Hub.agents.setPaused(id, paused)
    @JavascriptInterface fun runAgent(id: String) = Hub.agents.runNow(id)
    @JavascriptInterface fun agentSeen(id: String) = Hub.agents.seen(id)
    @JavascriptInterface fun parseSchedule(text: String) = AgentSchedule.parse(text) ?: ""
    @JavascriptInterface fun routines() = Hub.routines.all().toString()
    /** Returns "" when added, else what was wrong. */
    @JavascriptInterface fun addRoutine(name: String, prompt: String, schedule: String): String =
        runCatching { Hub.routines.add(name, prompt, schedule); "" }.getOrElse { it.message ?: "Couldn't add it" }
    @JavascriptInterface fun removeRoutine(id: String) = Hub.routines.remove(id)
    @JavascriptInterface fun pauseRoutine(id: String, paused: Boolean) { Hub.routines.setPaused(id, paused) }
    @JavascriptInterface fun runRoutine(id: String) { Hub.routines.runNow(id) }

    @JavascriptInterface fun battery() = Battery.read(activity).toString()

    @JavascriptInterface fun isDefaultLauncher(): Boolean =
        activity.getSystemService(RoleManager::class.java).isRoleHeld(RoleManager.ROLE_HOME)

    @JavascriptInterface fun makeDefaultLauncher() {
        val rm = activity.getSystemService(RoleManager::class.java)
        activity.runOnUiThread {
            runCatching { activity.startActivityForResult(rm.createRequestRoleIntent(RoleManager.ROLE_HOME), 1) }
                .onFailure { start(Intent(Settings.ACTION_HOME_SETTINGS)) }
        }
    }

    /** True once after the assistant gesture or "Hey Nimbus": the page should start listening. */
    @JavascriptInterface fun takeAssist() = Hub.takeAssist()

    @JavascriptInterface fun isAssistant(): Boolean =
        activity.getSystemService(RoleManager::class.java).isRoleHeld(RoleManager.ROLE_ASSISTANT)

    /** The assistant role can't be requested from an app, so open the system's chooser for it. */
    @JavascriptInterface fun openAssistantSettings() = activity.runOnUiThread {
        runCatching { activity.startActivity(Intent(Settings.ACTION_VOICE_INPUT_SETTINGS)) }
            .onFailure { start(Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)) }
    }

    @JavascriptInterface fun wakeState() = Hub.wake.state().toString()
    @JavascriptInterface fun setWake(on: Boolean) {
        val mic = activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        if (!on || mic) return Hub.wake.setEnabled(on)
        // The charging notification needs this on Android 13+; asked together so it is one prompt
        val perms = if (android.os.Build.VERSION.SDK_INT >= 33) arrayOf(Manifest.permission.RECORD_AUDIO, Manifest.permission.POST_NOTIFICATIONS)
        else arrayOf(Manifest.permission.RECORD_AUDIO)
        activity.runOnUiThread { activity.requestPermissions(perms, REQ_WAKE) }
    }

    @JavascriptInterface fun haptic(kind: String) = web.post {
        web.performHapticFeedback(
            when (kind) {
                "confirm" -> HapticFeedbackConstants.CONFIRM
                "reject" -> HapticFeedbackConstants.REJECT
                "long" -> HapticFeedbackConstants.LONG_PRESS
                else -> HapticFeedbackConstants.CLOCK_TICK
            }
        )
    }

    private fun start(intent: Intent) = activity.runOnUiThread {
        runCatching { activity.startActivity(intent) }
    }

    companion object {
        const val REQ_MIC = 7
        const val REQ_AUDIO = 8
        const val REQ_WAKE = 9
        const val REQ_CONTACTS = 10
    }
}
