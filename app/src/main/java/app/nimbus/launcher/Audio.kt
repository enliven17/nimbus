package app.nimbus.launcher

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.audiofx.Visualizer
import org.json.JSONObject
import kotlin.math.hypot
import kotlin.math.ln
import kotlin.math.min

/**
 * Loudness of what the phone is playing, in three bands, for backgrounds that move with the music.
 * Uses the output mix (session 0), which needs the microphone permission even though nothing is recorded.
 */
class Audio(private val ctx: Context, private val emit: (String, JSONObject) -> Unit, private val changed: () -> Unit = {}) {
    private var viz: Visualizer? = null
    private var smooth = FloatArray(3)

    val running get() = viz != null
    val allowed get() = ctx.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    @Synchronized
    fun start(): Boolean {
        if (viz != null) return true
        if (!allowed) return false
        return runCatching {
            val v = Visualizer(0)
            v.captureSize = Visualizer.getCaptureSizeRange()[0].coerceAtLeast(256)
            v.setDataCaptureListener(object : Visualizer.OnDataCaptureListener {
                override fun onWaveFormDataCapture(v: Visualizer?, waveform: ByteArray?, rate: Int) {}
                override fun onFftDataCapture(v: Visualizer?, fft: ByteArray?, rate: Int) { fft?.let { send(bands(it)) } }
            }, min(Visualizer.getMaxCaptureRate(), 20_000), false, true)
            viz = v
            changed()
            v.enabled = true
            true
        }.getOrDefault(false)
    }

    @Synchronized
    fun stop() {
        val v = viz ?: return
        v.runCatching { enabled = false; release() }
        viz = null
        smooth = FloatArray(3)
        changed()
    }

    private fun send(b: FloatArray) {
        // Fast attack, slow release, so the motion reads as pulses rather than jitter
        for (i in 0..2) smooth[i] = if (b[i] > smooth[i]) b[i] else smooth[i] * 0.82f + b[i] * 0.18f
        emit("audio", JSONObject().put("bass", r(smooth[0])).put("mid", r(smooth[1])).put("high", r(smooth[2])))
    }

    private fun r(f: Float) = Math.round(f * 100) / 100.0

    companion object {
        /** FFT bytes (re, im pairs) -> bass, mid, high in 0..1 on a log scale. */
        fun bands(fft: ByteArray): FloatArray {
            val n = fft.size / 2
            if (n < 8) return FloatArray(3)
            fun mag(k: Int) = hypot(fft[2 * k].toFloat(), fft[2 * k + 1].toFloat())
            fun avg(from: Int, to: Int): Float {
                var s = 0f
                for (k in from until to) s += mag(k)
                return s / (to - from).coerceAtLeast(1)
            }
            val bass = avg(1, maxOf(2, n / 32))
            val mid = avg(n / 32, n / 6)
            val high = avg(n / 6, n / 2)
            fun norm(x: Float) = (ln(1f + x) / ln(1f + 90f)).coerceIn(0f, 1f)
            return floatArrayOf(norm(bass), norm(mid), norm(high))
        }
    }
}
