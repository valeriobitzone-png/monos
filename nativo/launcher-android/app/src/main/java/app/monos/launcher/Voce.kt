package app.monos.launcher

import org.json.JSONObject
import org.vosk.Model
import org.vosk.Recognizer
import org.vosk.android.SpeechService
import org.vosk.android.RecognitionListener as VoskListener
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import java.text.Normalizer
import java.util.Locale

/** La voce di MONOS: sintesi vocale del sistema (italiano), nessun servizio esterno. */
class Voce(ctx: Context) {
    private var tts: TextToSpeech? = null
    var pronta = false; private set
    private var inCoda: String? = null

    init {
        tts = TextToSpeech(ctx.applicationContext) { stato ->
            val t = tts
            if (stato == TextToSpeech.SUCCESS && t != null) {
                val esito = t.setLanguage(Locale.ITALIAN)
                pronta = esito != TextToSpeech.LANG_MISSING_DATA && esito != TextToSpeech.LANG_NOT_SUPPORTED
                inCoda?.let { if (pronta) t.speak(it, TextToSpeech.QUEUE_FLUSH, null, "monos") }
            }
            inCoda = null
        }
    }

    /** true se la frase è partita (o è in coda perché il motore si sta ancora avviando). */
    fun parla(testo: String): Boolean {
        val t = tts ?: return false
        if (!pronta) { inCoda = testo; return false }
        return t.speak(testo, TextToSpeech.QUEUE_FLUSH, null, "monos") == TextToSpeech.SUCCESS
    }

    fun ferma() { tts?.stop() }
    fun chiudi() { tts?.stop(); tts?.shutdown(); tts = null; pronta = false }
}

/** Una sola frase ascoltata dal riconoscimento vocale del sistema, senza finestre. Serve il permesso del microfono. */
class Ascolto(private val ctx: Context) {
    private val ui = Handler(Looper.getMainLooper())
    private var rec: SpeechRecognizer? = null
    val disponibile get() = SpeechRecognizer.isRecognitionAvailable(ctx)

    /** Chiama `fine` con la frase o con `null` se non ha sentito nulla. Sempre sul filo principale. */
    fun unaFrase(parziale: ((String) -> Unit)? = null, fine: (String?) -> Unit) {
        ferma()
        if (!disponibile) { fine(null); return }
        val r = SpeechRecognizer.createSpeechRecognizer(ctx)
        rec = r
        var chiuso = false
        fun chiudi(t: String?) { if (chiuso) return; chiuso = true; ui.post { if (rec === r) ferma(); fine(t) } }
        r.setRecognitionListener(object : RecognitionListener {
            override fun onResults(b: Bundle?) { chiudi(b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()) }
            override fun onError(e: Int) { chiudi(null) }
            override fun onPartialResults(b: Bundle?) { b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.let { parziale?.invoke(it) } }
            override fun onReadyForSpeech(p: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(v: Float) {}
            override fun onBufferReceived(b: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onEvent(t: Int, b: Bundle?) {}
        })
        r.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "it-IT").putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, parziale != null))
    }

    fun ferma() { try { rec?.stopListening(); rec?.destroy() } catch (e: Exception) { }; rec = null }
}

/**
 * «Ehi MONOS»: ascolto continuo SOLO finché la home è in primo piano e la persona l'ha attivato. Gira tutto sul tablet con Vosk (Apache 2.0)
 * e il suo modello italiano piccolo: non usa il riconoscimento di sistema (che suonava e si riattivava a ogni rumore) e non manda audio da nessuna parte.
 * Il modello è limitato alla sola frase di richiamo: ignora il resto. Quando la sente, passa il microfono al riconoscimento di sistema per la richiesta.
 */
class ParolaRisveglio(private val ctx: Context, private val alRisveglio: (String) -> Unit) {
    companion object {
        private val CHIAMATA = Regex("(?:\\b(?:ehi|hey|hei|eh|ok|ciao|ei)\\s+mon[oòu]s?\\b|\\bmonos\\b)[,:]?\\s*(.*)")
        private const val GRAMMATICA = "[\"ehi mono\", \"ehi monos\", \"ei mono\", \"hey mono\", \"ok mono\", \"ciao mono\", \"[unk]\"]"
        private const val CAMPIONI = 16000f
        private const val URL_MODELLO = "https://alphacephei.com/vosk/models/vosk-model-small-it-0.22.zip"
        private fun semplice(s: String) = Normalizer.normalize(s.lowercase(), Normalizer.Form.NFD).replace(Regex("\\p{Mn}+"), "")

        /** Il resto della frase dopo «ehi monos», o `null` se la parola di richiamo non c'è. Funzione pura. */
        fun dopoLaChiamata(frase: String): String? = CHIAMATA.find(semplice(frase))?.groupValues?.get(1)?.trim()
    }

    private val ui = Handler(Looper.getMainLooper())
    private var modello: Model? = null
    private var servizio: SpeechService? = null
    private var attivo = false
    private var inCaricamento = false
    /** Se il modello non si carica o il microfono non parte: il testo dell'errore, per dirlo alla persona. */
    var errore: ((String) -> Unit)? = null
    /** Messaggi di avanzamento (lo scaricamento del modello la prima volta). */
    var avviso: ((String) -> Unit)? = null

    /**
     * Il modello italiano di Vosk non è più dentro l'app (pesava 70 MB su 75): si scarica una volta sola, solo se si accende «Ehi MONOS»,
     * e resta nei file del launcher. Da https://alphacephei.com (Apache 2.0).
     */
    private fun preparaModello(ok: (Model) -> Unit, ko: (String) -> Unit) {
        Thread({
            try {
                val dir = java.io.File(ctx.filesDir, "vosk-it")
                val pronto = java.io.File(dir, ".pronto")
                if (!pronto.exists()) {
                    ui.post { avviso?.invoke("Scarico la voce di «Ehi MONOS» (circa 48 MB), una volta sola…") }
                    dir.deleteRecursively(); dir.mkdirs()
                    val zip = java.io.File(ctx.cacheDir, "vosk-it.zip")
                    val c = java.net.URL(URL_MODELLO).openConnection() as java.net.HttpURLConnection
                    c.connectTimeout = 15_000; c.readTimeout = 30_000
                    try {
                        if (c.responseCode != 200) throw java.io.IOException("risposta ${c.responseCode} dal sito del modello")
                        c.inputStream.use { i -> zip.outputStream().use { o -> i.copyTo(o, 64 * 1024) } }
                    } finally { c.disconnect() }
                    val base = dir.canonicalPath + java.io.File.separator
                    java.util.zip.ZipInputStream(zip.inputStream().buffered()).use { z ->
                        while (true) {
                            val e = z.nextEntry ?: break
                            val nome = e.name.substringAfter('/', "")          // toglie la cartella «vosk-model-small-it-0.22/»
                            if (nome.isEmpty()) continue
                            val f = java.io.File(dir, nome)
                            if (!f.canonicalPath.startsWith(base)) throw java.io.IOException("archivio non valido")
                            if (e.isDirectory) f.mkdirs() else { f.parentFile?.mkdirs(); f.outputStream().use { o -> z.copyTo(o) } }
                        }
                    }
                    zip.delete()
                    if (!java.io.File(dir, "am").exists()) throw java.io.IOException("modello incompleto")
                    pronto.createNewFile()
                    ui.post { avviso?.invoke("Voce di «Ehi MONOS» pronta") }
                }
                val m = Model(dir.absolutePath)
                ui.post { ok(m) }
            } catch (e: Exception) {
                ui.post { ko("modello vocale non scaricato (serve internet la prima volta): ${e.message}") }
            }
        }, "monos-modello").start()
    }

    fun avvia() {
        if (attivo) return
        attivo = true
        val m = modello
        if (m != null) { parti(m); return }
        if (inCaricamento) return
        inCaricamento = true
        preparaModello(
            { mod -> inCaricamento = false; modello = mod; if (attivo) parti(mod) },
            { e -> inCaricamento = false; attivo = false; errore?.invoke(e) })
    }

    fun ferma() {
        attivo = false; ui.removeCallbacksAndMessages(null)
        chiudiServizio()
    }

    private fun chiudiServizio() {
        val s = servizio ?: return
        servizio = null
        try { s.stop(); s.shutdown() } catch (e: Exception) { }
    }

    private fun parti(m: Model) {
        if (!attivo || servizio != null) return
        try {
            val s = SpeechService(Recognizer(m, CAMPIONI, GRAMMATICA), CAMPIONI)
            servizio = s
            val ascoltatore = object : VoskListener {
                override fun onPartialResult(h: String?) { controlla(h, "partial") }
                override fun onResult(h: String?) { controlla(h, "text") }
                override fun onFinalResult(h: String?) { controlla(h, "text") }
                override fun onError(e: Exception?) { chiudiServizio(); if (attivo) ui.postDelayed({ parti(m) }, 3000) }
                override fun onTimeout() {}
            }
            if (!s.startListening(ascoltatore)) { chiudiServizio(); attivo = false; errore?.invoke("microfono occupato") }
        } catch (e: Exception) { chiudiServizio(); attivo = false; errore?.invoke("ascolto non partito: ${e.message}") }
    }

    private fun controlla(json: String?, chiave: String) {
        if (!attivo || json == null) return
        val t = try { JSONObject(json).optString(chiave) } catch (e: Exception) { "" }
        if (t.isEmpty() || dopoLaChiamata(t) == null) return
        attivo = false; chiudiServizio()       // chi riceve il richiamo riavvia l'ascolto con avvia() quando ha finito
        alRisveglio("")
    }
}
