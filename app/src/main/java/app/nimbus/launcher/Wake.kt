package app.nimbus.launcher

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import org.json.JSONObject
import org.vosk.Model
import org.vosk.Recognizer
import org.vosk.android.RecognitionListener
import org.vosk.android.SpeechService
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors
import java.util.zip.ZipInputStream
import kotlin.concurrent.thread

/**
 * "Hey Nimbus": offline keyword spotting with Vosk, only on home or while charging.
 * All audio stays in this process; the model is downloaded once into app files.
 */
class Wake(
    private val ctx: Context,
    private val prefs: SharedPreferences,
    private val emit: (String, JSONObject) -> Unit,
    private val micBusy: () -> Boolean,
    private val onHeard: () -> Unit,
) {
    private val dir = File(ctx.filesDir, "vosk")
    private val modelDir = File(dir, MODEL_NAME)
    private val marker = File(dir, "$MODEL_NAME.ok")
    private val worker = Executors.newSingleThreadExecutor()
    private val power = ctx.getSystemService(PowerManager::class.java)

    @Volatile var homeVisible = false
        set(v) { field = v; update() }
    @Volatile var serviceRunning = false
        set(v) { field = v; update() }
    @Volatile private var charging = Battery.read(ctx).optBoolean("charging")
    @Volatile private var screenOn = power.isInteractive
    @Volatile private var progress: Int? = null
    @Volatile private var error: String? = null
    private var model: Model? = null
    private var speech: SpeechService? = null
    private var rec: Recognizer? = null
    private var lastHit = 0L
    private var lastState = ""

    val enabled get() = prefs.getBoolean(KEY, false)
    private val permission get() = ctx.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    init {
        val f = IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_ON); addAction(Intent.ACTION_SCREEN_OFF)
            addAction(Intent.ACTION_POWER_CONNECTED); addAction(Intent.ACTION_POWER_DISCONNECTED)
            addAction(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED)
        }
        ctx.registerReceiver(object : BroadcastReceiver() {
            override fun onReceive(c: Context, i: Intent) {
                when (i.action) {
                    Intent.ACTION_SCREEN_ON -> screenOn = true
                    Intent.ACTION_SCREEN_OFF -> screenOn = false
                    Intent.ACTION_POWER_CONNECTED -> charging = true
                    Intent.ACTION_POWER_DISCONNECTED -> charging = false
                }
                update()
            }
        }, f)
    }

    fun state(): JSONObject = JSONObject()
        .put("enabled", enabled)
        .put("ready", marker.exists())
        .put("progress", progress ?: JSONObject.NULL)
        .put("error", error ?: JSONObject.NULL)
        .put("listening", speech != null)

    fun setEnabled(on: Boolean) {
        prefs.edit().putBoolean(KEY, on).apply()
        error = null
        if (on && !marker.exists()) download() else update()
    }

    /** Re-evaluates the rules off the main thread (loading the model takes a moment). */
    fun update() = worker.execute(::reconcile)

    /** Memory is short: free the model unless it is listening right now (it reloads on the next start). */
    fun trim() = worker.execute { synchronized(this) { if (speech == null) { model?.close(); model = null } } }

    /** Command listening starts now: release the mic before the system recognizer opens it. */
    @Synchronized fun stopNow() = stopSpeech()

    @Synchronized private fun reconcile() {
        val i = WakeRules.Inputs(enabled, permission, marker.exists(), homeVisible, charging, screenOn,
            power.isPowerSaveMode, micBusy(), serviceRunning)
        val want = WakeRules.wantService(i)
        // A microphone service may only start while we are in front (Android 14 rules), so home starts it
        if (want && !serviceRunning && homeVisible) runCatching { ctx.startForegroundService(Intent(ctx, WakeService::class.java)) }
        if (!want && serviceRunning) ctx.stopService(Intent(ctx, WakeService::class.java))
        if (WakeRules.shouldListen(i)) startSpeech() else stopSpeech()
        // Free the model's memory once nothing can bring listening back soon
        if (speech == null && !(homeVisible || serviceRunning) || !enabled) { model?.close(); model = null }
        emitState()
    }

    private fun startSpeech() {
        if (speech != null) return
        runCatching {
            val m = model ?: Model(modelDir.path).also { model = it }
            val r = Recognizer(m, 16000f, WakeRules.GRAMMAR).also { rec = it }
            SpeechService(r, 16000f).also {
                it.startListening(listener)
                speech = it
                error = null
            }
        }.onFailure { error = "Hey Nimbus could not start"; rec?.close(); rec = null }
    }

    private fun stopSpeech() {
        val s = speech ?: return
        speech = null
        runCatching { s.cancel(); s.shutdown() }
        rec?.close()
        rec = null
        emitState()
    }

    private fun emitState() {
        val s = state()
        if (s.toString() == lastState) return
        lastState = s.toString()
        emit("wake", s)
    }

    private val listener = object : RecognitionListener {
        override fun onPartialResult(h: String?) { if (h != null && WakeRules.heard(h, partial = true)) hit() }
        override fun onResult(h: String?) { if (h != null && WakeRules.heard(h, partial = false)) hit() }
        override fun onFinalResult(h: String?) { if (h != null && WakeRules.heard(h, partial = false)) hit() }
        // No automatic retry, so a busy mic cannot spin; the next home visit tries again
        override fun onError(e: Exception?) { error = "Hey Nimbus lost the microphone"; worker.execute { stopNow() } }
        override fun onTimeout() {}
    }

    private fun hit() {
        val now = System.currentTimeMillis()
        if (!WakeRules.cooledDown(lastHit, now)) return
        lastHit = now
        worker.execute { stopNow() }
        runCatching { ctx.getSystemService(Vibrator::class.java).vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_CLICK)) }
        onHeard()
    }

    private fun download() {
        if (progress != null) return
        progress = 0
        emitState()
        thread(name = "vosk-model") {
            val zip = File(dir, "$MODEL_NAME.zip.part")
            try {
                dir.mkdirs()
                check(dir.usableSpace > MODEL_BYTES * 3) { "Not enough space for Hey Nimbus" }
                val md5 = MessageDigest.getInstance("MD5")
                val conn = URL(MODEL_URL).openConnection() as HttpURLConnection
                conn.connectTimeout = 15_000
                conn.readTimeout = 30_000
                var got = 0L
                conn.inputStream.use { input ->
                    zip.outputStream().use { out ->
                        val buf = ByteArray(64 * 1024)
                        while (true) {
                            val n = input.read(buf)
                            if (n < 0) break
                            out.write(buf, 0, n)
                            md5.update(buf, 0, n)
                            got += n
                            val p = (got * 100 / MODEL_BYTES).toInt().coerceAtMost(99)
                            if (p != progress) { progress = p; emitState() }
                        }
                    }
                }
                val hex = md5.digest().joinToString("") { "%02x".format(it) }
                check(got == MODEL_BYTES && hex == MODEL_MD5) { "Download was damaged, try again" }
                unzip(zip, dir)
                marker.createNewFile()
            } catch (e: Exception) {
                error = if (e is IllegalStateException) e.message else "Download failed, check your connection"
                prefs.edit().putBoolean(KEY, false).apply()
                modelDir.deleteRecursively()
            } finally {
                zip.delete()
                progress = null
                update()
            }
        }
    }

    private fun unzip(zip: File, into: File) {
        val root = into.canonicalPath + File.separator
        ZipInputStream(zip.inputStream().buffered()).use { z ->
            while (true) {
                val e = z.nextEntry ?: break
                val f = File(into, e.name)
                check(f.canonicalPath.startsWith(root)) { "Download was damaged, try again" }
                if (e.isDirectory) f.mkdirs() else { f.parentFile?.mkdirs(); f.outputStream().use { z.copyTo(it) } }
            }
        }
    }

    companion object {
        const val KEY = "wake"
        // Published in https://alphacephei.com/vosk/models/model-list.json
        const val MODEL_NAME = "vosk-model-small-en-us-0.15"
        const val MODEL_URL = "https://alphacephei.com/vosk/models/$MODEL_NAME.zip"
        const val MODEL_BYTES = 41_205_931L
        const val MODEL_MD5 = "09ab50ccd62b674cbaa231b825f9c1cb"
    }
}
