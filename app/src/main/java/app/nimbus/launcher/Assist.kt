package app.nimbus.launcher

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.service.voice.VoiceInteractionService
import android.service.voice.VoiceInteractionSession
import android.service.voice.VoiceInteractionSessionService
import android.speech.RecognitionListener
import android.speech.RecognitionService
import android.speech.SpeechRecognizer

/**
 * Nimbus as the phone's digital assistant: long press home or power, or the corner swipe,
 * brings home to front listening. Costs nothing until the system shows a session.
 */
class AssistService : VoiceInteractionService() {
    // We never read the screen, so don't let the system capture it for us
    override fun onReady() {
        super.onReady()
        setDisabledShowContext(VoiceInteractionSession.SHOW_WITH_ASSIST or VoiceInteractionSession.SHOW_WITH_SCREENSHOT)
    }
}

class AssistSessionService : VoiceInteractionSessionService() {
    override fun onNewSession(args: Bundle?) = object : VoiceInteractionSession(this) {
        override fun onShow(args: Bundle?, showFlags: Int) {
            super.onShow(args, showFlags)
            Hub.init(context)
            Hub.assist(context)
            hide()
        }
    }
}

/**
 * The assistant must name a recognition service, and the system then makes it the phone's default
 * recognizer. So this forwards every request to the real one, and other apps' voice input keeps working.
 */
class AssistRecognitionService : RecognitionService() {
    private var inner: SpeechRecognizer? = null

    override fun onStartListening(intent: Intent, cb: Callback) {
        inner?.destroy()
        val target = Recognizers.pick(this) ?: return cb.error(SpeechRecognizer.ERROR_CLIENT)
        inner = SpeechRecognizer.createSpeechRecognizer(this, target).apply {
            setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(p: Bundle?) = cb.readyForSpeech(p ?: Bundle())
                override fun onBeginningOfSpeech() = cb.beginningOfSpeech()
                override fun onRmsChanged(rms: Float) = cb.rmsChanged(rms)
                override fun onBufferReceived(b: ByteArray?) { b?.let(cb::bufferReceived) }
                override fun onEndOfSpeech() = cb.endOfSpeech()
                override fun onError(e: Int) = cb.error(e)
                override fun onResults(r: Bundle?) = cb.results(r ?: Bundle())
                override fun onPartialResults(r: Bundle?) = cb.partialResults(r ?: Bundle())
                override fun onEvent(t: Int, p: Bundle?) {}
            })
            startListening(intent)
        }
    }

    override fun onStopListening(cb: Callback) { inner?.stopListening() }
    override fun onCancel(cb: Callback) { inner?.cancel() }
    override fun onDestroy() {
        inner?.destroy()
        super.onDestroy()
    }
}

/** The speech recognizer to use, never our own forwarding service. */
object Recognizers {
    fun pick(ctx: Context): ComponentName? {
        val default = runCatching { Settings.Secure.getString(ctx.contentResolver, "voice_recognition_service") }
            .getOrNull()?.let(ComponentName::unflattenFromString)
        if (default != null && default.packageName != ctx.packageName) return default
        return ctx.packageManager.queryIntentServices(Intent(RecognitionService.SERVICE_INTERFACE), 0)
            .map { ComponentName(it.serviceInfo.packageName, it.serviceInfo.name) }
            .filter { it.packageName != ctx.packageName }
            .maxByOrNull { it.packageName.startsWith("com.google.") }
    }
}
