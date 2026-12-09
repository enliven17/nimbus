package app.nimbus.launcher

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import org.json.JSONObject
import java.util.Locale

/** Speech to text through the system recognizer, text to speech through the system engine. */
class Voice(private val ctx: Context, private val emit: (String, JSONObject) -> Unit) {
    private val main = Handler(Looper.getMainLooper())
    private var recognizer: SpeechRecognizer? = null
    private var tts: TextToSpeech? = null
    @Volatile private var ttsReady = false

    val canListen get() = SpeechRecognizer.isRecognitionAvailable(ctx)

    fun listen(language: String?) = main.post {
        recognizer?.destroy()
        val r = SpeechRecognizer.createSpeechRecognizer(ctx)
        recognizer = r
        r.setRecognitionListener(listener)
        r.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, language?.takeIf { it.isNotBlank() } ?: Locale.getDefault().toLanguageTag())
        })
    }

    fun stopListening() = main.post { recognizer?.stopListening() }

    fun cancelListening() = main.post {
        recognizer?.destroy()
        recognizer = null
        emit("voice", JSONObject().put("type", "end"))
    }

    fun speak(text: String) {
        val engine = tts
        if (engine != null && ttsReady) return say(engine, text)
        tts = TextToSpeech(ctx) { status ->
            ttsReady = status == TextToSpeech.SUCCESS
            tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(id: String?) { emit("voice", JSONObject().put("type", "speaking")) }
                override fun onDone(id: String?) { emit("voice", JSONObject().put("type", "spoken")) }
                @Deprecated("Deprecated in Java")
                override fun onError(id: String?) { emit("voice", JSONObject().put("type", "spoken")) }
            })
            if (ttsReady) tts?.let { say(it, text) }
        }
    }

    fun stopSpeaking() {
        tts?.stop()
        emit("voice", JSONObject().put("type", "spoken"))
    }

    private fun say(engine: TextToSpeech, text: String) {
        engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, "reply")
    }

    private val listener = object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) { emit("voice", JSONObject().put("type", "listening")) }
        override fun onRmsChanged(rmsdB: Float) {
            emit("voice", JSONObject().put("type", "level").put("level", ((rmsdB + 2f) / 12f).coerceIn(0f, 1f).toDouble()))
        }
        override fun onPartialResults(partial: Bundle?) { text(partial)?.let { emit("voice", JSONObject().put("type", "partial").put("text", it)) } }
        override fun onResults(results: Bundle?) {
            emit("voice", JSONObject().put("type", "final").put("text", text(results) ?: ""))
            emit("voice", JSONObject().put("type", "end"))
        }
        override fun onError(error: Int) {
            val msg = when (error) {
                SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "Didn't catch that"
                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission needed"
                SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "Speech needs a connection"
                else -> "Voice input failed"
            }
            emit("voice", JSONObject().put("type", "error").put("text", msg))
            emit("voice", JSONObject().put("type", "end"))
        }
        override fun onBeginningOfSpeech() {}
        override fun onBufferReceived(buffer: ByteArray?) {}
        override fun onEndOfSpeech() {}
        override fun onEvent(eventType: Int, params: Bundle?) {}

        private fun text(b: Bundle?) = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
    }
}
