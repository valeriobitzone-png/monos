package app.monos.launcher

import android.Manifest
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.media.MediaMetadata
import android.media.audiofx.Visualizer
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Handler
import android.os.Looper
import android.graphics.Bitmap
import android.graphics.Color
import android.os.SystemClock
import kotlin.math.abs

/**
 * Il brano in riproduzione, letto dalle sessioni multimediali del sistema (serve l'accesso alle notifiche, lo stesso della home).
 * Le onde sono VERE o non ci sono: arrivano dal Visualizer di Android solo se la persona le ha attivate e dà il permesso;
 * senza segnale la striscia mostra l'avanzamento reale del brano, mai un'animazione finta.
 */
object Musica {
    class Brano(
        val titolo: String, val artista: String, val inRiproduzione: Boolean, val durataMs: Long,
        private val posBase: Long, private val aggiornato: Long, private val velocita: Float, val apri: PendingIntent?,
        /** Colore dominante della copertina (se il lettore la dà e ha colore), altrimenti `null`. */
        val colore: Int? = null,
    ) {
        /** Posizione adesso in ms, o -1 se il lettore non la dice. */
        fun posizione(): Long {
            if (posBase < 0) return -1
            val p = if (inRiproduzione) posBase + ((SystemClock.elapsedRealtime() - aggiornato) * velocita).toLong() else posBase
            return if (durataMs > 0) p.coerceIn(0, durataMs) else p.coerceAtLeast(0)
        }
    }

    const val BARRE = 48
    private val ui = Handler(Looper.getMainLooper())
    private var gestore: MediaSessionManager? = null
    private var controller: MediaController? = null
    var ascolto: (() -> Unit)? = null
    var ondeAggiornate: (() -> Unit)? = null
    /** Un colpo di ritmo VERO (energia del segnale sopra la sua media recente). Mai invocato senza segnale. */
    var alRitmo: (() -> Unit)? = null
    private var mediaLenta = 0f; private var ultimoColpo = 0L

    private val cb = object : MediaController.Callback() {
        override fun onPlaybackStateChanged(state: PlaybackState?) { cambiato() }
        override fun onMetadataChanged(metadata: MediaMetadata?) { cambiato() }
        override fun onSessionDestroyed() { ui.post { scegli(gestore?.let { try { it.getActiveSessions(componente!!) } catch (e: Exception) { null } }.orEmpty()) } }
    }
    private var componente: ComponentName? = null
    private val sessioni = MediaSessionManager.OnActiveSessionsChangedListener { l -> scegli(l.orEmpty()) }

    private fun cambiato() { ui.post { ascolto?.invoke() } }

    fun collega(ctx: Context, comp: ComponentName) {
        componente = comp
        val g = ctx.getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager
        gestore = g
        ui.post {
            try {
                g.addOnActiveSessionsChangedListener(sessioni, comp, ui)
                scegli(g.getActiveSessions(comp))
            } catch (e: SecurityException) { /* accesso alle notifiche tolto nel frattempo */ }
        }
    }

    fun scollega() {
        ui.post {
            try { gestore?.removeOnActiveSessionsChangedListener(sessioni) } catch (e: Exception) { }
            controller?.unregisterCallback(cb); controller = null; gestore = null
            fermaOnde(); ascolto?.invoke()
        }
    }

    private fun scegli(l: List<MediaController>) {
        val nuovo = l.firstOrNull { it.playbackState?.state == PlaybackState.STATE_PLAYING }
            ?: l.firstOrNull { it.playbackState?.state == PlaybackState.STATE_PAUSED && it.metadata != null }
        if (nuovo?.sessionToken != controller?.sessionToken) {
            controller?.unregisterCallback(cb)
            controller = nuovo
            nuovo?.registerCallback(cb, ui)
        }
        ascolto?.invoke()
    }

    /** Il brano da mostrare, oppure `null` (niente musica attiva: la scheda sparisce, non resta vuota). */
    fun brano(): Brano? {
        val c = controller ?: return null
        val st = c.playbackState ?: return null
        if (st.state != PlaybackState.STATE_PLAYING && st.state != PlaybackState.STATE_PAUSED && st.state != PlaybackState.STATE_BUFFERING) return null
        val m = c.metadata ?: return null
        val titolo = (m.getString(MediaMetadata.METADATA_KEY_TITLE) ?: m.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE)).orEmpty().trim()
        if (titolo.isEmpty()) return null
        val artista = (m.getString(MediaMetadata.METADATA_KEY_ARTIST) ?: m.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST) ?: m.getString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE)).orEmpty().trim()
        return Brano(titolo, artista, st.state == PlaybackState.STATE_PLAYING || st.state == PlaybackState.STATE_BUFFERING,
            m.getLong(MediaMetadata.METADATA_KEY_DURATION), st.position, st.lastPositionUpdateTime, st.playbackSpeed, c.sessionActivity, coloreCopertina(titolo + "|" + artista, m))
    }

    // ---------- colore della copertina ----------
    private var chiaveColore = ""
    private var ultimoColore: Int? = null

    private fun coloreCopertina(chiave: String, m: MediaMetadata): Int? {
        if (chiave == chiaveColore) return ultimoColore
        val b: Bitmap? = m.getBitmap(MediaMetadata.METADATA_KEY_ART) ?: m.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART) ?: m.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON)
        chiaveColore = chiave; ultimoColore = b?.let { dominante(it) }
        return ultimoColore
    }

    /** Il colore più «vivo» della copertina: media dei pixel pesata per saturazione e luminosità. `null` se è quasi tutta grigia. */
    fun dominante(b: Bitmap): Int? {
        val p = Bitmap.createScaledBitmap(b, 16, 16, true)
        var r = 0.0; var g = 0.0; var bl = 0.0; var peso = 0.0
        val hsv = FloatArray(3)
        for (y in 0 until 16) for (x in 0 until 16) {
            val c = p.getPixel(x, y); Color.colorToHSV(c, hsv)
            val w = (hsv[1] * hsv[2]).toDouble() + 0.001
            r += Color.red(c) * w; g += Color.green(c) * w; bl += Color.blue(c) * w; peso += w
        }
        if (p !== b) p.recycle()
        val rr = (r / peso).toInt(); val gg = (g / peso).toInt(); val bb = (bl / peso).toInt()
        Color.RGBToHSV(rr, gg, bb, hsv)
        return if (hsv[1] < 0.2f) null else Color.HSVToColor(floatArrayOf(hsv[0], hsv[1].coerceAtLeast(0.55f), hsv[2].coerceIn(0.7f, 1f)))
    }

    /** true se un lettore ha preso il comando. */
    fun comanda(a: AzioneMusica): Boolean {
        val t = controller?.transportControls ?: return false
        when (a) { AzioneMusica.PLAY -> t.play(); AzioneMusica.PAUSA -> t.pause(); AzioneMusica.AVANTI -> t.skipToNext(); AzioneMusica.INDIETRO -> t.skipToPrevious() }
        return true
    }

    fun playPausa() {
        val b = brano() ?: return
        comanda(if (b.inRiproduzione) AzioneMusica.PAUSA else AzioneMusica.PLAY)
    }

    // ---------- onde vere (facoltative) ----------
    private var vis: Visualizer? = null
    private val barre = FloatArray(BARRE)
    private var ultimoSegnale = 0L

    fun haPermessoOnde(ctx: Context) = ctx.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    /** true se il Visualizer è partito. Su alcuni tablet non dà segnale: allora `ondeValide()` resta falso e la striscia mostra l'avanzamento. */
    fun avviaOnde(ctx: Context): Boolean {
        if (vis != null) return true
        if (!haPermessoOnde(ctx)) return false
        return try {
            val v = Visualizer(0)
            val r = Visualizer.getCaptureSizeRange()
            v.setCaptureSize(512.coerceIn(r[0], r[1]))
            v.setDataCaptureListener(object : Visualizer.OnDataCaptureListener {
                override fun onWaveFormDataCapture(vz: Visualizer?, w: ByteArray?, f: Int) {
                    if (w == null || w.isEmpty()) return
                    var massimo = 0f
                    for (i in 0 until BARRE) {
                        val da = i * w.size / BARRE; val a = (i + 1) * w.size / BARRE
                        var s = 0f; for (k in da until a) s += abs((w[k].toInt() and 0xFF) - 128) / 128f
                        val val0 = s / (a - da).coerceAtLeast(1)
                        barre[i] = barre[i] * 0.4f + val0 * 0.6f
                        if (barre[i] > massimo) massimo = barre[i]
                    }
                    if (massimo > 0.02f) ultimoSegnale = SystemClock.elapsedRealtime()
                    val energia = barre.average().toFloat()
                    val ora = SystemClock.elapsedRealtime()
                    if (energia > 0.06f && energia > mediaLenta * 1.45f && ora - ultimoColpo > 260) { ultimoColpo = ora; alRitmo?.invoke() }
                    mediaLenta = mediaLenta * 0.92f + energia * 0.08f
                    ondeAggiornate?.invoke()
                }
                override fun onFftDataCapture(vz: Visualizer?, f: ByteArray?, r: Int) {}
            }, Visualizer.getMaxCaptureRate() / 2, true, false)
            v.setEnabled(true)
            vis = v; true
        } catch (e: Exception) { fermaOnde(); false }
    }

    fun fermaOnde() {
        try { vis?.setEnabled(false); vis?.release() } catch (e: Exception) { }
        vis = null; ultimoSegnale = 0; barre.fill(0f)
    }

    fun ondeAttive() = vis != null
    fun ondeValide() = vis != null && SystemClock.elapsedRealtime() - ultimoSegnale < 1500
    fun ampiezza(i: Int) = barre[i.coerceIn(0, BARRE - 1)]
}
