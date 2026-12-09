package app.orb.launcher

import android.app.Activity
import android.app.role.RoleManager
import android.content.Intent
import android.net.Uri
import android.os.BatteryManager
import android.provider.Settings
import android.view.HapticFeedbackConstants
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject

/** Everything the page can ask of the phone. Exposed as `window.Native`. */
class Bridge(private val activity: Activity, private val web: WebView, private val insets: () -> JSONObject) {

    @JavascriptInterface fun state() = Hub.state().toString()
    @JavascriptInterface fun insets() = insets.invoke().toString()

    @JavascriptInterface fun apps() = Hub.apps.json()
    @JavascriptInterface fun launch(pkg: String) = Hub.apps.launch(pkg)
    @JavascriptInterface fun appInfo(pkg: String) =
        start(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$pkg")))
    @JavascriptInterface fun openUrl(url: String) = start(Intent(Intent.ACTION_VIEW, Uri.parse(url)))

    @JavascriptInterface fun install() = Hub.install()
    @JavascriptInterface fun login() = Hub.agent.startLogin()
    @JavascriptInterface fun loginCode(code: String) = Hub.agent.submitLoginCode(code)
    @JavascriptInterface fun cancelLogin() = Hub.agent.cancelLogin()
    @JavascriptInterface fun signOut() {
        Hub.agent.signOut()
        Hub.emit("state", Hub.state())
    }

    @JavascriptInterface fun ask(prompt: String, fresh: Boolean) = Hub.agent.ask(prompt, fresh)
    @JavascriptInterface fun cancel() = Hub.agent.cancel()
    @JavascriptInterface fun newChat() = Hub.agent.forgetSession()

    @JavascriptInterface fun cards() = Hub.cards.all().toString()
    @JavascriptInterface fun removeCard(id: String) = Hub.cards.remove(id)

    @JavascriptInterface fun battery(): String {
        val bm = activity.getSystemService(BatteryManager::class.java)
        return JSONObject()
            .put("level", bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY))
            .put("charging", bm.isCharging).toString()
    }

    @JavascriptInterface fun isDefaultLauncher(): Boolean =
        activity.getSystemService(RoleManager::class.java).isRoleHeld(RoleManager.ROLE_HOME)

    @JavascriptInterface fun makeDefaultLauncher() {
        val rm = activity.getSystemService(RoleManager::class.java)
        activity.runOnUiThread {
            runCatching { activity.startActivityForResult(rm.createRequestRoleIntent(RoleManager.ROLE_HOME), 1) }
                .onFailure { start(Intent(Settings.ACTION_HOME_SETTINGS)) }
        }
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
}
