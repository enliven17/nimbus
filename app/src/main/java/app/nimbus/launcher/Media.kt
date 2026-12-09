package app.nimbus.launcher

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.util.Base64
import org.json.JSONObject
import java.io.ByteArrayOutputStream

/** Notification access: lets us see other apps' media sessions and list notifications on the home screen. */
class MediaListener : NotificationListenerService() {
    override fun onListenerConnected() {
        Notifs.service = this
        Hub.media.refresh()
        Notifs.changed()
    }
    override fun onListenerDisconnected() { Notifs.service = null }
    override fun onNotificationPosted(sbn: android.service.notification.StatusBarNotification?) = Notifs.changed()
    override fun onNotificationRemoved(sbn: android.service.notification.StatusBarNotification?) = Notifs.changed()
}

/** The phone's current media session (Spotify, YouTube Music, podcasts...) for the player widget and the agent. */
class Media(private val ctx: Context, private val emit: (String, JSONObject) -> Unit) {
    private val main = Handler(Looper.getMainLooper())
    private val manager = ctx.getSystemService(MediaSessionManager::class.java)
    private val component = ComponentName(ctx, MediaListener::class.java)
    private var controller: MediaController? = null
    private var listening = false
    private var artKey: String? = null
    private var artData: String? = null
    private var artColors: org.json.JSONArray? = null

    val hasAccess: Boolean
        get() = Settings.Secure.getString(ctx.contentResolver, "enabled_notification_listeners")
            ?.contains(component.flattenToString()) == true

    fun requestAccess() {
        ctx.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    fun refresh() = main.post {
        if (!hasAccess) return@post emit("media", JSONObject().put("access", false))
        if (!listening) {
            listening = true
            runCatching { manager.addOnActiveSessionsChangedListener({ pick(it) }, component, main) }
        }
        pick(runCatching { manager.getActiveSessions(component) }.getOrNull())
    }

    fun state(): JSONObject {
        val c = controller ?: return JSONObject().put("access", hasAccess).put("active", false)
        val meta = c.metadata
        val pb = c.playbackState
        return JSONObject()
            .put("access", true).put("active", meta != null)
            .put("app", c.packageName)
            .put("title", meta?.getString(MediaMetadata.METADATA_KEY_TITLE) ?: "")
            .put("artist", meta?.getString(MediaMetadata.METADATA_KEY_ARTIST) ?: meta?.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST) ?: "")
            .put("album", meta?.getString(MediaMetadata.METADATA_KEY_ALBUM) ?: "")
            .put("duration", meta?.getLong(MediaMetadata.METADATA_KEY_DURATION) ?: 0)
            .put("position", pb?.position ?: 0)
            .put("updated", pb?.lastPositionUpdateTime ?: 0)
            .put("speed", pb?.playbackSpeed?.toDouble() ?: 0.0)
            .put("playing", pb?.state == PlaybackState.STATE_PLAYING)
            .put("art", art(meta) ?: JSONObject.NULL)
            .put("colors", artColors ?: JSONObject.NULL)
    }

    /** play, pause, toggle, next, previous */
    fun control(action: String): Boolean {
        val t = controller?.transportControls ?: return false
        when (action) {
            "play" -> t.play()
            "pause" -> t.pause()
            "toggle" -> if (controller?.playbackState?.state == PlaybackState.STATE_PLAYING) t.pause() else t.play()
            "next" -> t.skipToNext()
            "previous" -> t.skipToPrevious()
            else -> return false
        }
        return true
    }

    fun seek(ms: Long) = controller?.transportControls?.seekTo(ms)

    private val callback = object : MediaController.Callback() {
        override fun onMetadataChanged(metadata: MediaMetadata?) = push()
        override fun onPlaybackStateChanged(state: PlaybackState?) = push()
        override fun onSessionDestroyed() { refresh() }
    }

    private fun pick(sessions: List<MediaController>?) {
        // Prefer whatever is playing, else the most recent session
        val next = sessions?.firstOrNull { it.playbackState?.state == PlaybackState.STATE_PLAYING } ?: sessions?.firstOrNull()
        if (next?.sessionToken != controller?.sessionToken) {
            controller?.unregisterCallback(callback)
            controller = next
            next?.registerCallback(callback, main)
        }
        push()
    }

    private fun push() = emit("media", state())

    /** Cached per track, but only once a picture was found: players often send the art in a second update. */
    private fun art(meta: MediaMetadata?): String? {
        meta ?: return null
        val key = meta.getString(MediaMetadata.METADATA_KEY_TITLE) + "|" + meta.getString(MediaMetadata.METADATA_KEY_ALBUM)
        if (key == artKey && artData != null) return artData
        if (key != artKey) { artKey = key; artData = null; artColors = null }
        val bmp = bitmap(meta) ?: return null
        val w = 256
        val scaled = Bitmap.createScaledBitmap(bmp, w, (w * bmp.height / bmp.width.coerceAtLeast(1)).coerceAtLeast(1), true)
        val out = ByteArrayOutputStream()
        scaled.compress(Bitmap.CompressFormat.JPEG, 82, out)
        artData = "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        artColors = org.json.JSONArray(ArtColors.pick(scaled))
        return artData
    }

    private fun bitmap(meta: MediaMetadata): Bitmap? {
        listOf(MediaMetadata.METADATA_KEY_ALBUM_ART, MediaMetadata.METADATA_KEY_ART, MediaMetadata.METADATA_KEY_DISPLAY_ICON)
            .firstNotNullOfOrNull { meta.getBitmap(it) }?.let { return it }
        // Some players only give a content:// URI
        val uri = listOf(MediaMetadata.METADATA_KEY_ALBUM_ART_URI, MediaMetadata.METADATA_KEY_ART_URI, MediaMetadata.METADATA_KEY_DISPLAY_ICON_URI)
            .firstNotNullOfOrNull { meta.getString(it)?.takeIf { u -> u.startsWith("content:") || u.startsWith("file:") || u.startsWith("android.resource:") } }
            ?: return null
        return runCatching {
            ctx.contentResolver.openInputStream(android.net.Uri.parse(uri))?.use { android.graphics.BitmapFactory.decodeStream(it) }
        }.getOrNull()
    }
}
