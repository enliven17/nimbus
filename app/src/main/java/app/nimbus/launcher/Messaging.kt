package app.nimbus.launcher

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import org.json.JSONObject
import android.provider.ContactsContract.CommonDataKinds.Phone
import android.telephony.PhoneNumberUtils
import android.telephony.TelephonyManager
import android.view.accessibility.AccessibilityNodeInfo
import java.util.Locale

/** Contacts lookup and sending messages through the user's own apps. */
class Messaging(private val ctx: Context, private val screen: Screen) {
    data class Contact(val name: String, val numbers: List<String>)

    private val noContacts = "Contacts access is off. I asked the user to allow it; once they do, try again. " +
        "Or ask the user for the phone number."

    private fun canReadContacts() = ctx.checkSelfPermission(Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED

    /** Matching contacts with their numbers, mobile numbers first. Null when permission is missing. */
    fun search(query: String, limit: Int = 8): List<Contact>? {
        if (!canReadContacts()) {
            Hub.emit("permission", "{\"name\":\"contacts\"}")
            return null
        }
        val byName = LinkedHashMap<String, MutableList<Pair<Int, String>>>()
        val uri = Uri.withAppendedPath(Phone.CONTENT_FILTER_URI, Uri.encode(query.trim()))
        ctx.contentResolver.query(uri, arrayOf(Phone.DISPLAY_NAME, Phone.NUMBER, Phone.TYPE), null, null, null)?.use { c ->
            while (c.moveToNext() && byName.size <= limit) {
                val name = c.getString(0) ?: continue
                val number = c.getString(1) ?: continue
                val list = byName.getOrPut(name) { mutableListOf() }
                if (list.none { digits(it.second) == digits(number) }) list.add(c.getInt(2) to number)
            }
        }
        return byName.entries.take(limit).map { (name, nums) -> Contact(name, nums.sortedBy { if (it.first == Phone.TYPE_MOBILE) 0 else 1 }.map { it.second }) }
    }

    fun searchText(query: String): String {
        val found = search(query) ?: return noContacts
        if (found.isEmpty()) return "No contact matches \"$query\"."
        return found.joinToString("\n") { "${it.name}: ${it.numbers.joinToString(", ")}" }
    }

    fun send(app: String, to: String, text: String): String {
        var name = to.trim()
        val number = if (isNumber(to)) to else {
            val found = search(to) ?: return noContacts
            val exact = found.filter { it.name.equals(to.trim(), ignoreCase = true) }
            val pick = exact.singleOrNull() ?: found.singleOrNull()
                ?: return if (found.isEmpty()) "No contact matches \"$to\". Ask the user for the number."
                else "Several contacts match \"$to\": ${found.joinToString("; ") { it.name }}. Ask the user which one, then use the exact name or number."
            name = pick.name
            pick.numbers.firstOrNull() ?: return "${pick.name} has no phone number."
        }
        val via = app.trim().lowercase().let { if (it.startsWith("wh") || it == "wa") "WhatsApp" else if (it.startsWith("tel")) "Telegram" else "SMS" }
        val ok = Confirm.ask("Send this message?", listOf("To" to name, "Number" to number, "App" to via), text, "Send")
        if (ok != true) return Confirm.refusal(ok)
        return when (app.trim().lowercase()) {
            "whatsapp", "wa", "whatsapp business" -> whatsapp(number, text)
            "sms", "text", "messages", "message" -> {
                open(Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + Uri.encode(number))).putExtra("sms_body", text))
                    ?: confirmSend(null, text, "Messages")
            }
            "telegram" -> {
                val pkg = installed("org.telegram.messenger", "org.telegram.messenger.web") ?: return "Telegram is not installed."
                open(Intent(Intent.ACTION_VIEW, Uri.parse("tg://resolve?phone=" + e164(number).removePrefix("+"))).setPackage(pkg))
                    ?: typeAndSend(pkg, text, "Telegram")
            }
            else -> "I can send with whatsapp, sms or telegram. For other apps use open_app, then screen, type and tap."
        }
    }

    private fun whatsapp(number: String, text: String): String {
        val pkg = installed("com.whatsapp", "com.whatsapp.w4b") ?: return "WhatsApp is not installed. Offer to send an SMS instead."
        val url = "https://wa.me/" + e164(number).removePrefix("+") + "?text=" + Uri.encode(text)
        return open(Intent(Intent.ACTION_VIEW, Uri.parse(url)).setPackage(pkg)) ?: confirmSend(pkg, text, "WhatsApp")
    }

    /** Starts the chat screen; returns an error message, or null when it opened. */
    private fun open(intent: Intent): String? = runCatching {
        ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        null
    }.getOrElse { "Couldn't open the app: ${it.message}" }

    /** The text is already in the box: tap Send if phone control is on, then check the box emptied. */
    private fun confirmSend(pkg: String?, text: String, app: String): String {
        val s = PhoneControl.instance ?: return "Opened $app with the message ready. Phone control is off, so the user must tap Send. Tell them."
        val send = waitForSend(s, pkg) ?: return "Opened $app with the message typed, but I couldn't find the Send button. " +
            "Use screen to look, or ask the user to tap Send.\n\n${screen.read()}"
        if (!screen.click(s, send)) return "Couldn't tap Send in $app. Ask the user to tap it.\n\n${screen.read()}"
        Thread.sleep(1500)
        return if (stillTyped(s, text)) "Tapped Send in $app but the message still looks unsent. Check the screen.\n\n${screen.read()}"
        else "Sent in $app.\n\n${screen.read()}"
    }

    /** For apps that open the chat but take no text: type it, then send. */
    private fun typeAndSend(pkg: String, text: String, app: String): String {
        val s = PhoneControl.instance ?: return "Opened the chat in $app. Phone control is off, so the user must type and send the message. Tell them."
        waitForSend(s, pkg, needSend = false)
        val typed = screen.type(null, text)
        if (!typed.startsWith("Typed")) return "Opened $app but couldn't type the message.\n\n$typed"
        return confirmSend(pkg, text, app)
    }

    private fun waitForSend(s: PhoneControl, pkg: String?, needSend: Boolean = true): AccessibilityNodeInfo? {
        val deadline = System.currentTimeMillis() + 8000
        while (System.currentTimeMillis() < deadline) {
            val root = s.rootInActiveWindow
            val inApp = root != null && (pkg == null || root.packageName == pkg) && root.packageName != ctx.packageName
            if (inApp) {
                if (!needSend) return root
                findSend(root!!)?.let { return it }
            }
            Thread.sleep(300)
        }
        return null
    }

    private fun findSend(root: AccessibilityNodeInfo): AccessibilityNodeInfo? {
        val all = ArrayList<AccessibilityNodeInfo>()
        fun walk(n: AccessibilityNodeInfo) { all.add(n); for (i in 0 until n.childCount) n.getChild(i)?.let(::walk) }
        walk(root)
        return all.firstOrNull { n ->
            n.isVisibleToUser && n.isEnabled && (n.viewIdResourceName?.substringAfter(":id/")?.let { it == "send" || it.startsWith("send_") } == true ||
                // Icon buttons carry "Send" as a description; message bubbles carry text, so text only counts on clickable nodes
                SEND_WORDS.any { w -> listOfNotNull(n.contentDescription, n.text.takeIf { n.isClickable }).any { it.toString().lowercase().startsWith(w) } })
        }
    }

    private fun stillTyped(s: PhoneControl, text: String): Boolean {
        val root = s.rootInActiveWindow ?: return false
        val field = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT) ?: return false
        return field.isEditable && field.text?.toString()?.trim() == text.trim()
    }

    private fun installed(vararg pkgs: String) = pkgs.firstOrNull {
        runCatching { ctx.packageManager.getPackageInfo(it, 0) }.isSuccess
    }

    /** International form for wa.me, using the SIM or network country for local numbers. */
    private fun e164(number: String): String {
        val tm = ctx.getSystemService(TelephonyManager::class.java)
        val country = listOf(tm?.simCountryIso, tm?.networkCountryIso, Locale.getDefault().country)
            .firstOrNull { !it.isNullOrBlank() }?.uppercase() ?: "US"
        return PhoneNumberUtils.formatNumberToE164(number, country) ?: ("+".takeIf { number.trim().startsWith("+") } ?: "") + digits(number)
    }

    companion object {
        private val SEND_WORDS = listOf("send", "gönder", "enviar", "senden", "envoyer", "invia", "отправ", "verstuur", "إرسال")
        fun digits(s: String) = s.filter { it.isDigit() }
        fun isNumber(s: String) = s.trim().matches(Regex("\\+?[0-9 ()\\-.]{5,}")) && digits(s).length >= 5
    }
}
