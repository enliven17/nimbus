package app.nimbus.launcher

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import org.json.JSONObject

/** Battery level and whether it is plugged in, from the sticky broadcast (isCharging is false on some phones while fast charging). */
object Battery {
    fun read(ctx: Context): JSONObject = from(ctx.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED)))

    fun from(i: Intent?): JSONObject {
        val level = i?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = i?.getIntExtra(BatteryManager.EXTRA_SCALE, 100)?.takeIf { it > 0 } ?: 100
        val status = i?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val plugged = (i?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0
        return JSONObject()
            .put("level", if (level < 0) 0 else level * 100 / scale)
            .put("charging", plugged || status == BatteryManager.BATTERY_STATUS_CHARGING)
            .put("full", status == BatteryManager.BATTERY_STATUS_FULL)
    }

    /** Pushes a `battery` event to the page whenever the level or plug state changes. */
    fun watch(ctx: Context, emit: (JSONObject) -> Unit): BroadcastReceiver {
        val r = object : BroadcastReceiver() {
            override fun onReceive(c: Context, intent: Intent) = emit(from(intent))
        }
        ctx.registerReceiver(r, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        return r
    }
}
