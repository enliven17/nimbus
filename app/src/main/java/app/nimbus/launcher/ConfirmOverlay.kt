package app.nimbus.launcher

import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject

/**
 * The confirmation card drawn over whatever app is in front, through the accessibility service's own
 * overlay window (no extra permission). Used when Nimbus itself is not on screen.
 */
object ConfirmOverlay {
    private val main = Handler(Looper.getMainLooper())

    /** Shows the card; [answer] gets the user's choice. Returns a function that removes the card without answering. */
    fun show(s: PhoneControl, details: JSONObject, answer: (Boolean) -> Unit): () -> Unit {
        val wm = s.getSystemService(WindowManager::class.java) ?: run { answer(false); return {} }
        var view: View? = null
        val dismiss = { ok: Boolean ->
            view?.let { v -> runCatching { wm.removeView(v) } }
            view = null
            answer(ok)
        }
        main.post {
            runCatching {
                val v = card(s, details, dismiss)
                val lp = WindowManager.LayoutParams(
                    WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.WRAP_CONTENT,
                    WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_DIM_BEHIND,
                    PixelFormat.TRANSLUCENT,
                ).apply { gravity = Gravity.BOTTOM; dimAmount = 0.35f }
                wm.addView(v, lp)
                view = v
            }.onFailure { answer(false) }
        }
        return { main.post { view?.let { v -> runCatching { wm.removeView(v) } }; view = null } }
    }

    private fun card(s: PhoneControl, d: JSONObject, done: (Boolean) -> Unit): View {
        fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), s.resources.displayMetrics).toInt()
        val dark = (s.resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) ==
            android.content.res.Configuration.UI_MODE_NIGHT_YES
        val bg = if (dark) Color.rgb(28, 28, 32) else Color.rgb(250, 248, 245)
        val ink = if (dark) Color.WHITE else Color.rgb(24, 22, 20)
        val soft = Color.argb(150, Color.red(ink), Color.green(ink), Color.blue(ink))
        fun text(t: String, size: Float, color: Int) = TextView(s).apply { this.text = t; textSize = size; setTextColor(color) }

        val box = LinearLayout(s).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(22), dp(20), dp(22), dp(16))
            background = GradientDrawable().apply { setColor(bg); cornerRadius = dp(28).toFloat() }
        }
        box.addView(text("Nimbus: " + d.optString("title", "Go ahead?"), 18f, ink))
        d.optJSONArray("rows")?.let { rows ->
            for (i in 0 until rows.length()) {
                val r = rows.optJSONArray(i) ?: continue
                box.addView(text("${r.optString(0)}   ${r.optString(1)}", 15f, soft).apply { setPadding(0, dp(6), 0, 0) })
            }
        }
        d.optString("text").takeIf { it.isNotBlank() && it != "null" }?.let {
            box.addView(text(it, 15f, ink).apply {
                setPadding(dp(14), dp(10), dp(14), dp(10))
                background = GradientDrawable().apply { setColor(Color.argb(14, Color.red(ink), Color.green(ink), Color.blue(ink))); cornerRadius = dp(16).toFloat() }
                (layoutParams as? LinearLayout.LayoutParams)?.topMargin = dp(10)
            }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(10) })
        }
        val buttons = LinearLayout(s).apply { gravity = Gravity.END; setPadding(0, dp(14), 0, 0) }
        fun button(label: String, filled: Boolean, ok: Boolean) = Button(s).apply {
            text = label
            isAllCaps = false
            textSize = 15f
            setTextColor(if (filled) bg else soft)
            background = GradientDrawable().apply { setColor(if (filled) ink else Color.TRANSPARENT); cornerRadius = dp(22).toFloat() }
            minHeight = dp(44)
            setPadding(dp(20), 0, dp(20), 0)
            setOnClickListener { done(ok) }
        }
        buttons.addView(button("Cancel", false, false))
        buttons.addView(button(d.optString("button", "Yes"), true, true), LinearLayout.LayoutParams(-2, -2).apply { marginStart = dp(8) })
        box.addView(buttons)

        return LinearLayout(s).apply {
            setPadding(dp(12), 0, dp(12), dp(28))
            addView(box, LinearLayout.LayoutParams(-1, -2))
        }
    }
}
