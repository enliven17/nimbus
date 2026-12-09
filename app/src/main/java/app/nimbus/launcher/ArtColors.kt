package app.nimbus.launcher

import android.graphics.Bitmap
import android.graphics.Color

/** The two most characterful colours of an album cover, for the "Album" theme. */
object ArtColors {
    fun pick(bmp: Bitmap): List<String> {
        val small = Bitmap.createScaledBitmap(bmp, 24, 24, true)
        val px = IntArray(24 * 24).also { small.getPixels(it, 0, 24, 0, 0, 24, 24) }
        return pick(px).map { String.format("#%06X", 0xFFFFFF and it) }
    }

    /** Buckets pixels by hue, scores buckets by count x saturation, returns the best two (or one twice). */
    fun pick(pixels: IntArray): List<Int> {
        val hsv = FloatArray(3)
        val score = DoubleArray(12)
        val sum = Array(12) { DoubleArray(3) }
        val n = IntArray(12)
        for (p in pixels) {
            Color.colorToHSV(p, hsv)
            if (hsv[2] < 0.18f || hsv[1] < 0.12f) continue
            val b = (hsv[0] / 30f).toInt().coerceIn(0, 11)
            score[b] += (hsv[1] * (0.4f + hsv[2])).toDouble()
            sum[b][0] += Color.red(p).toDouble(); sum[b][1] += Color.green(p).toDouble(); sum[b][2] += Color.blue(p).toDouble()
            n[b]++
        }
        val best = (0 until 12).filter { n[it] > 0 }.sortedByDescending { score[it] }
        if (best.isEmpty()) return listOf(Color.rgb(140, 140, 150), Color.rgb(90, 90, 100))
        fun mean(b: Int) = Color.rgb((sum[b][0] / n[b]).toInt(), (sum[b][1] / n[b]).toInt(), (sum[b][2] / n[b]).toInt())
        val a = mean(best[0])
        // Prefer a second colour from a different part of the wheel
        val second = best.drop(1).firstOrNull { kotlin.math.abs(it - best[0]) in 2..10 } ?: best.getOrNull(1)
        return listOf(a, second?.let { mean(it) } ?: a)
    }
}
