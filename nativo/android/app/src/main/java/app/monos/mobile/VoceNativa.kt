package app.monos.mobile

import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject
import java.util.Locale

/** Voce del telefono per la pagina: il WebView di Android non ha né il riconoscimento vocale né una voce affidabile, quindi si usano
 *  quelli di sistema (SpeechRecognizer, TextToSpeech). La pagina li trova come `window.MonosVoce`; gli eventi tornano a `window.__monosVoce(json)`. */
class VoceNativa(private val a: MainActivity, private val web: WebView, private val chiediMic: (() -> Unit) -> Unit) {
    private val ui = Handler(Looper.getMainLooper())
    private var tts: TextToSpeech? = null
    private var ttsPronto = false
    private var rec: SpeechRecognizer? = null

    private fun invia(o: JSONObject) { ui.post { web.evaluateJavascript("window.__monosVoce&&window.__monosVoce(${JSONObject.quote(o.toString())})", null) } }
    private fun evento(tipo: String, k: String? = null, v: String? = null) = invia(JSONObject().put("tipo", tipo).also { if (k != null) it.put(k, v) })

    @JavascriptInterface fun disponibile(): String = JSONObject()
        .put("stt", SpeechRecognizer.isRecognitionAvailable(a))
        .put("tts", true).toString()

    @JavascriptInterface fun parla(testo: String, lingua: String, velocita: Double) {
        ui.post {
            val vai = {
                tts?.apply { language = Locale.forLanguageTag(lingua); setSpeechRate(velocita.toFloat().coerceIn(0.5f, 2f)); stop(); speak(testo.take(3900), TextToSpeech.QUEUE_FLUSH, null, "monos") }
            }
            if (tts == null) tts = TextToSpeech(a) { st -> ttsPronto = st == TextToSpeech.SUCCESS; if (ttsPronto) vai() else evento("errore", "codice", "tts") } else if (ttsPronto) vai()
        }
    }

    @JavascriptInterface fun taci() { ui.post { tts?.stop() } }

    @JavascriptInterface fun ascolta(lingua: String) {
        ui.post {
            chiediMic {
                if (!SpeechRecognizer.isRecognitionAvailable(a)) { evento("errore", "codice", "non-disponibile"); return@chiediMic }
                rec?.destroy()
                val r = SpeechRecognizer.createSpeechRecognizer(a); rec = r
                r.setRecognitionListener(object : RecognitionListener {
                    override fun onResults(b: Bundle?) { evento("finale", "testo", b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull() ?: ""); evento("fine") }
                    override fun onPartialResults(b: Bundle?) { b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.let { evento("parziale", "testo", it) } }
                    override fun onError(e: Int) { evento("errore", "codice", when (e) { SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "nessun-parlato"; SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "permesso"; SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "rete"; else -> "errore-$e" }); evento("fine") }
                    override fun onReadyForSpeech(p: Bundle?) { evento("pronto") }
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(v: Float) {}
                    override fun onBufferReceived(b: ByteArray?) {}
                    override fun onEndOfSpeech() {}
                    override fun onEvent(t: Int, p: Bundle?) {}
                })
                r.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_LANGUAGE, lingua).putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true))
            }
        }
    }

    @JavascriptInterface fun ferma() { ui.post { rec?.stopListening() } }

    fun chiudi() { rec?.destroy(); tts?.shutdown() }
}
