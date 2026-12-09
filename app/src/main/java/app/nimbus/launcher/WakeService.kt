package app.nimbus.launcher

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon

/** Keeps "Hey Nimbus" allowed to use the mic while charging, after you leave home or the screen turns off. */
class WakeService : Service() {
    override fun onBind(intent: Intent?) = null

    override fun onCreate() {
        super.onCreate()
        Hub.init(this)
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, "Hey Nimbus", NotificationManager.IMPORTANCE_LOW))
        val stop = PendingIntent.getService(this, 0, Intent(this, WakeService::class.java).setAction(STOP), PendingIntent.FLAG_IMMUTABLE)
        val n = Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_orb)
            .setContentTitle("Nimbus is listening for Hey Nimbus")
            .setContentText("Only while charging. Audio stays on this phone.")
            .setOngoing(true)
            .addAction(Notification.Action.Builder(Icon.createWithResource(this, R.drawable.ic_orb), "Stop", stop).build())
            .build()
        val ok = runCatching { startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE) }.isSuccess
        if (ok) Hub.wake.serviceRunning = true else stopSelf()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == STOP) {
            Hub.wake.setEnabled(false)
            stopSelf()
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        Hub.wake.serviceRunning = false
        super.onDestroy()
    }

    private companion object {
        const val CHANNEL = "wake"
        const val ID = 41
        const val STOP = "stop"
    }
}
