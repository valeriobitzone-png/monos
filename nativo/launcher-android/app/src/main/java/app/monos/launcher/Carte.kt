package app.monos.launcher

import android.app.Activity
import android.content.Intent
import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.provider.Settings
import android.text.TextUtils
import android.text.format.DateFormat
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import java.util.Calendar
import java.util.Date
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/** Le schede della home sotto la faccina: notifiche a fumetto e brano in riproduzione. Tutte nascoste quando non c'è nulla da dire. */
class Carte(
    private val act: Activity, private val prefs: Prefs, private val feedback: Feedback, private val apps: Apps,
    private val doto: Typeface, private val alNuovoFumetto: () -> Unit,
) {
    val vista = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }
    private val suggerimento = LinearLayout(act)
    /** Schede che MONOS «dice»: saluto, risposte, promemoria scaduti, chiamata in arrivo, meteo, impegni. */
    private val schede = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }
    private val detto = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL; visibility = View.GONE }
    private val chiamata = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL; visibility = View.GONE }
    private val ricordi = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }
    private val meteo = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL; visibility = View.GONE }
    private val impegni = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL; visibility = View.GONE }
    private val bolle = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }
    private val ui = android.os.Handler(android.os.Looper.getMainLooper())
    private val togliDetto = Runnable { detto.visibility = View.GONE }
    /** In sera si vede una sola notifica; di notte o con Non disturbare un puntino col conto (si apre con un tocco). */
    var contesto = Contesto.NORMALE
    /** I fumetti delle notifiche escono dalla testa di MONOS: li disegna lo strato sopra la home. */
    /** Ogni fumetto nuovo, anche con la home dietro un'altra app (serve per leggerlo ad alta voce in auto). Non di notte né con Non disturbare. */
    var alFumetto: ((Fumetto) -> Unit)? = null
    var strato: StratoFumetti? = null
    private var apertoDiNotte = false
    /** Il colore della copertina (o `null`) e se il brano sta suonando: la home tinge la cornice della faccina. */
    var alColoreMusica: ((Int?, Boolean) -> Unit)? = null
    private val musica = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL; visibility = View.GONE }
    private val titolo = TextView(act)
    private val artista = TextView(act)
    private val tastoPlay = TastoView(act, Tasto.PLAY)
    private val onda = OndaView(act)
    private var inPrimoPiano = false

    private fun dp(v: Number) = (v.toFloat() * act.resources.displayMetrics.density).toInt()
    private fun testo(t: String, sp: Float, colore: Int, grassetto: Boolean = false) = TextView(act).apply {
        text = t; setTextSize(TypedValue.COMPLEX_UNIT_SP, sp); setTextColor(colore); maxLines = 1; ellipsize = TextUtils.TruncateAt.END
        if (grassetto) typeface = Typeface.DEFAULT_BOLD
    }

    init {
        vista.addView(suggerimento, LinearLayout.LayoutParams(-1, -2))
        schede.addView(detto, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) })
        schede.addView(chiamata, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) })
        schede.addView(ricordi, LinearLayout.LayoutParams(-1, -2))
        schede.addView(meteo, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) })
        schede.addView(impegni, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) })
        vista.addView(schede, LinearLayout.LayoutParams(-1, -2))
        vista.addView(bolle, LinearLayout.LayoutParams(-1, -2))
        costruisciMusica()
        vista.addView(musica, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(10) })
        Notifiche.ascolto = { nuovo -> aggiornaBolle(); if (nuovo != null && inPrimoPiano) fumettoNuovo(); if (nuovo != null && !silenzio()) alFumetto?.invoke(nuovo) }
        Musica.ascolto = { aggiornaMusica() }
        Musica.ondeAggiornate = { if (inPrimoPiano) onda.postInvalidate() }
    }

    // ---------- musica ----------
    private fun costruisciMusica() {
        musica.background = Temi.vetro(dp(24).toFloat()); musica.setPadding(dp(16), dp(12), dp(12), dp(10))
        val riga = LinearLayout(act).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        val colonna = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }
        titolo.apply { setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f); setTextColor(Temi.TESTO); typeface = Typeface.DEFAULT_BOLD; maxLines = 1; ellipsize = TextUtils.TruncateAt.END }
        artista.apply { setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f); setTextColor(Temi.TESTO_2); maxLines = 1; ellipsize = TextUtils.TruncateAt.END }
        colonna.addView(titolo); colonna.addView(artista)
        colonna.setOnClickListener { Musica.brano()?.apri?.let { try { it.send() } catch (e: Exception) { } } }
        riga.addView(colonna, LinearLayout.LayoutParams(0, -2, 1f))
        val indietro = TastoView(act, Tasto.INDIETRO).apply { contentDescription = "Brano precedente"; setOnClickListener { feedback.suona("tocco"); Musica.comanda(AzioneMusica.INDIETRO) } }
        val avanti = TastoView(act, Tasto.AVANTI).apply { contentDescription = "Brano successivo"; setOnClickListener { feedback.suona("tocco"); Musica.comanda(AzioneMusica.AVANTI) } }
        tastoPlay.setOnClickListener { feedback.suona("tocco"); Musica.playPausa() }
        riga.addView(indietro, LinearLayout.LayoutParams(dp(44), dp(44)))
        riga.addView(tastoPlay, LinearLayout.LayoutParams(dp(52), dp(52)))
        riga.addView(avanti, LinearLayout.LayoutParams(dp(44), dp(44)))
        musica.addView(riga, LinearLayout.LayoutParams(-1, -2))
        musica.addView(onda, LinearLayout.LayoutParams(-1, dp(36)).apply { topMargin = dp(6); marginEnd = dp(4) })
    }

    fun aggiornaMusica() {
        val b = Musica.brano()
        if (b == null) { musica.visibility = View.GONE; onda.attiva = false; if (Musica.ondeAttive()) Musica.fermaOnde(); alColoreMusica?.invoke(null, false); return }
        musica.visibility = View.VISIBLE
        titolo.text = b.titolo; artista.text = b.artista; artista.visibility = if (b.artista.isEmpty()) View.GONE else View.VISIBLE
        tastoPlay.tipo = if (b.inRiproduzione) Tasto.PAUSA else Tasto.PLAY
        tastoPlay.contentDescription = if (b.inRiproduzione) "Pausa" else "Riproduci"; tastoPlay.invalidate()
        onda.colore = b.colore ?: Temi.accento(Temi.tutti[prefs.tema].colore)
        alColoreMusica?.invoke(b.colore, b.inRiproduzione)
        onda.brano = b; onda.attiva = b.inRiproduzione && inPrimoPiano; onda.invalidate()
        if (prefs.onde && b.inRiproduzione && inPrimoPiano) Musica.avviaOnde(act) else if (Musica.ondeAttive()) Musica.fermaOnde()
    }

    // ---------- fumetti ----------
    /** Di notte (dalle 23 alle 6) o con Non disturbare attivo i fumetti restano muti. */
    fun silenzio(): Boolean {
        val ora = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
        val nm = act.getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
        val dnd = nm.currentInterruptionFilter.let { it != android.app.NotificationManager.INTERRUPTION_FILTER_ALL && it != android.app.NotificationManager.INTERRUPTION_FILTER_UNKNOWN }
        return ora >= 23 || ora < 6 || dnd
    }

    private fun fumettoNuovo() {
        if (!silenzio()) { feedback.suona("notifica"); alNuovoFumetto() }
    }

    fun aggiornaBolle() {
        bolle.removeAllViews()
        // finché non c'è l'accesso alle notifiche, un solo invito discreto (si può nascondere per sempre)
        suggerimento.removeAllViews()
        if (!Notifiche.collegato && prefs.suggerimentoNotifiche && !accessoAttivo(act)) {
            suggerimento.apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; background = Temi.vetro(dp(22).toFloat()); setPadding(dp(16), dp(8), dp(8), dp(8)) }
            suggerimento.addView(testo("Mostra qui le notifiche", 14f, Temi.TESTO).apply { setOnClickListener { apriAccesso(act) } }, LinearLayout.LayoutParams(0, dp(44), 1f).also { it.gravity = Gravity.CENTER_VERTICAL })
            suggerimento.addView(testo("Nascondi", 13f, Temi.TESTO_2).apply { gravity = Gravity.CENTER; setPadding(dp(14), 0, dp(14), 0); setOnClickListener { prefs.suggerimentoNotifiche = false; aggiornaBolle() } }, LinearLayout.LayoutParams(-2, dp(44)))
            suggerimento.visibility = View.VISIBLE
        } else suggerimento.visibility = View.GONE

        val tutte = Notifiche.elenco()
        strato?.mostra(emptyList(), 0, false)
        if (silenzio() && !apertoDiNotte) {
            // di notte o con Non disturbare: solo un puntino col conto, nessun fumetto
            if (tutte.isNotEmpty()) bolle.addView(testo("●  ${tutte.size} " + if (tutte.size == 1) "notifica" else "notifiche", 14f, Temi.TESTO_2).apply {
                setPadding(dp(16), dp(10), dp(16), dp(10)); background = Temi.vetro(dp(22).toFloat()); setOnClickListener { apertoDiNotte = true; aggiornaBolle() }
            }, LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(8) })
            return
        }
        val quante = if (contesto == Contesto.SERA) 1 else 3
        strato?.mostra(tutte.take(quante), maxOf(0, tutte.size - quante), tutte.count { it.cancellabile } > 1)
    }

    // ---------- schede di MONOS ----------
    private fun scheda(l: LinearLayout, accento: Int? = null) {
        l.background = Temi.vetro(dp(22).toFloat(), accento ?: 0x33FFFFFF); l.setPadding(dp(16), dp(12), dp(16), dp(12))
    }

    private fun bottone(t: String, f: () -> Unit) = testo(t, 13f, Temi.TESTO).apply {
        gravity = Gravity.CENTER; setPadding(dp(14), 0, dp(14), 0); setOnClickListener { f() }
    }

    /** MONOS dice qualcosa: una scheda con il testo, che si toglie da sola dopo un po' (o con «Chiudi»). */
    fun mostraDetto(titolo: String?, corpo: String, durataMs: Long = 25_000, azione: Pair<String, () -> Unit>? = null) {
        detto.removeAllViews(); scheda(detto, Temi.accento(Temi.tutti[prefs.tema].colore))
        if (titolo != null) detto.addView(testo(titolo, 14f, Temi.TESTO, true))
        detto.addView(TextView(act).apply { text = corpo; setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f); setTextColor(Temi.TESTO); setPadding(0, dp(2), 0, dp(4)) })
        val tasti = LinearLayout(act).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.END }
        if (azione != null) tasti.addView(bottone(azione.first) { detto.visibility = View.GONE; azione.second() }, LinearLayout.LayoutParams(-2, dp(40)))
        tasti.addView(bottone("Chiudi") { detto.visibility = View.GONE }, LinearLayout.LayoutParams(-2, dp(40)))
        detto.addView(tasti, LinearLayout.LayoutParams(-1, -2))
        detto.visibility = View.VISIBLE; alNuovoFumetto()
        ui.removeCallbacks(togliDetto); ui.postDelayed(togliDetto, durataMs)
    }

    /** Chi sta chiamando (o `null` per togliere la scheda). */
    fun mostraChiamata(chi: String?, rispondi: (() -> Unit)?, rifiuta: (() -> Unit)?) {
        chiamata.removeAllViews()
        if (chi == null) { chiamata.visibility = View.GONE; return }
        scheda(chiamata, Temi.accento(Temi.tutti[prefs.tema].colore))
        chiamata.addView(testo("Chiamata in arrivo", 13f, Temi.TESTO_2))
        chiamata.addView(testo(chi, 20f, Temi.TESTO, true))
        if (rispondi != null && rifiuta != null) {
            val riga = LinearLayout(act).apply { orientation = LinearLayout.HORIZONTAL }
            riga.addView(bottone("Rispondi") { rispondi() }, LinearLayout.LayoutParams(0, dp(44), 1f))
            riga.addView(bottone("Rifiuta") { rifiuta() }, LinearLayout.LayoutParams(0, dp(44), 1f))
            chiamata.addView(riga, LinearLayout.LayoutParams(-1, -2))
        }
        chiamata.visibility = View.VISIBLE
    }

    /** I promemoria scaduti, uno per scheda, con «Fatto». */
    fun mostraRicordi(l: List<Ricordo>, fatto: (Long) -> Unit) {
        ricordi.removeAllViews()
        l.take(3).forEach { r ->
            val c = LinearLayout(act).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
            scheda(c, Temi.accento(Temi.tutti[prefs.tema].colore))
            val col = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }
            col.addView(testo("Promemoria", 12f, Temi.TESTO_2))
            col.addView(TextView(act).apply { text = r.testo; setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f); setTextColor(Temi.TESTO); typeface = Typeface.DEFAULT_BOLD })
            c.addView(col, LinearLayout.LayoutParams(0, -2, 1f))
            c.addView(bottone("Fatto") { feedback.suona("consenso"); fatto(r.id) }, LinearLayout.LayoutParams(-2, dp(44)))
            ricordi.addView(c, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) })
        }
    }

    /** La scheda del meteo: oggi in grande e i prossimi giorni. `aiuto` è il testo quando manca il luogo. */
    fun mostraMeteo(esito: Meteo.Esito?, espansa: Boolean, alTocco: () -> Unit, nascondiAiuto: () -> Unit) {
        meteo.removeAllViews()
        when (esito) {
            null, Meteo.Esito.NessunaRete -> { meteo.visibility = View.GONE; return }
            Meteo.Esito.SenzaLuogo, Meteo.Esito.CittaNonTrovata -> {
                if (!prefs.meteoSuggerimento) { meteo.visibility = View.GONE; return }
                scheda(meteo)
                meteo.addView(testo(if (esito == Meteo.Esito.CittaNonTrovata) "Città non trovata" else "Meteo: scegli la città o dai la posizione", 14f, Temi.TESTO))
                val riga = LinearLayout(act).apply { orientation = LinearLayout.HORIZONTAL }
                riga.addView(bottone("Scegli") { alTocco() }, LinearLayout.LayoutParams(-2, dp(44)))
                riga.addView(bottone("Nascondi") { nascondiAiuto() }, LinearLayout.LayoutParams(-2, dp(44)))
                meteo.addView(riga)
                meteo.visibility = View.VISIBLE; return
            }
            is Meteo.Esito.Ok -> {
                val d = esito.dati
                scheda(meteo); meteo.setOnClickListener { alTocco() }
                val riga = LinearLayout(act).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
                riga.addView(testo(Meteo.gradi(d.temperatura), 34f, Temi.TESTO).apply { typeface = doto }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(14) })
                val col = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }
                col.addView(testo(Meteo.descrizione(d.codice) + (d.luogo.takeIf { it != "Qui" }?.let { " · $it" } ?: ""), 15f, Temi.TESTO, true))
                d.giorni.firstOrNull()?.let { g -> col.addView(testo("min ${Meteo.gradi(g.minima)} · max ${Meteo.gradi(g.massima)}" + (g.pioggia?.let { " · pioggia $it%" } ?: ""), 13f, Temi.TESTO_2)) }
                riga.addView(col, LinearLayout.LayoutParams(0, -2, 1f))
                meteo.addView(riga)
                if (espansa) d.giorni.drop(1).forEachIndexed { i, g ->
                    val r = LinearLayout(act).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, dp(6), 0, 0) }
                    r.addView(testo(Meteo.nomeGiorno(g.data, i + 1), 13f, Temi.TESTO), LinearLayout.LayoutParams(0, -2, 1f))
                    r.addView(testo(Meteo.descrizione(g.codice), 13f, Temi.TESTO_2), LinearLayout.LayoutParams(0, -2, 1.3f))
                    r.addView(testo("${Meteo.gradi(g.minima)} / ${Meteo.gradi(g.massima)}", 13f, Temi.TESTO), LinearLayout.LayoutParams(-2, -2))
                    meteo.addView(r)
                }
                // L'attribuzione di Open-Meteo (CC BY 4.0) sta nelle Impostazioni, non sulla home.
                if (esito.vecchio) meteo.addView(testo("Senza rete, dati vecchi", 11f, Temi.TESTO_2).apply { setPadding(0, dp(6), 0, 0) })
                meteo.visibility = View.VISIBLE
            }
        }
    }

    /** Gli impegni di un giorno (righe già formattate), oppure nulla se non ce ne sono: la scheda sparisce. */
    fun mostraImpegni(titolo: String, righe: List<String>) {
        impegni.removeAllViews()
        if (righe.isEmpty()) { impegni.visibility = View.GONE; return }
        scheda(impegni)
        impegni.addView(testo(titolo, 14f, Temi.TESTO, true))
        righe.take(5).forEach { impegni.addView(testo(it, 14f, Temi.TESTO_2).apply { setPadding(0, dp(3), 0, 0) }) }
        impegni.visibility = View.VISIBLE
    }

    // ---------- ciclo di vita ----------
    fun riprendi() { inPrimoPiano = true; aggiornaBolle(); aggiornaMusica() }
    fun pausa() { inPrimoPiano = false; onda.attiva = false; Musica.fermaOnde(); apertoDiNotte = false }

    fun chiudi() { alColoreMusica = null; Notifiche.ascolto = null; Musica.ascolto = null; Musica.ondeAggiornate = null; Musica.fermaOnde() }

    companion object {
        fun accessoAttivo(c: Context): Boolean = androidx.core.app.NotificationManagerCompat.getEnabledListenerPackages(c).contains(c.packageName)

        /** Porta alla pagina di Android dove si dà l'accesso. */
        fun apriAccesso(c: Context) {
            val intento = if (android.os.Build.VERSION.SDK_INT >= 30)
                Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, Notifiche.nomeComponente(c).flattenToString())
            else Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
            try { c.startActivity(intento) } catch (e: Exception) { try { c.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) } catch (e2: Exception) { } }
        }
    }
}

enum class Tasto { PLAY, PAUSA, AVANTI, INDIETRO }

/** Tasti del lettore disegnati a mano: triangoli e barre, nessuna immagine. */
class TastoView(c: Context, var tipo: Tasto) : View(c) {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Temi.TESTO }
    private val percorso = Path()
    init { isClickable = true; isFocusable = true }

    override fun onDraw(canvas: Canvas) {
        val cx = width / 2f; val cy = height / 2f; val r = min(width, height) * 0.22f
        percorso.reset()
        when (tipo) {
            Tasto.PLAY -> { percorso.moveTo(cx - r * 0.7f, cy - r); percorso.lineTo(cx + r, cy); percorso.lineTo(cx - r * 0.7f, cy + r); percorso.close(); canvas.drawPath(percorso, p) }
            Tasto.PAUSA -> { canvas.drawRoundRect(RectF(cx - r, cy - r, cx - r * 0.25f, cy + r), 3f, 3f, p); canvas.drawRoundRect(RectF(cx + r * 0.25f, cy - r, cx + r, cy + r), 3f, 3f, p) }
            Tasto.AVANTI -> { percorso.moveTo(cx - r, cy - r * 0.8f); percorso.lineTo(cx + r * 0.5f, cy); percorso.lineTo(cx - r, cy + r * 0.8f); percorso.close(); canvas.drawPath(percorso, p); canvas.drawRoundRect(RectF(cx + r * 0.6f, cy - r * 0.8f, cx + r, cy + r * 0.8f), 3f, 3f, p) }
            Tasto.INDIETRO -> { percorso.moveTo(cx + r, cy - r * 0.8f); percorso.lineTo(cx - r * 0.5f, cy); percorso.lineTo(cx + r, cy + r * 0.8f); percorso.close(); canvas.drawPath(percorso, p); canvas.drawRoundRect(RectF(cx - r, cy - r * 0.8f, cx - r * 0.6f, cy + r * 0.8f), 3f, 3f, p) }
        }
    }
}

/**
 * La striscia. Onde: solo se il Visualizer di Android sta dando un segnale vero. Altrimenti una linea con l'avanzamento reale del brano.
 * Non c'è nessuna animazione di riempimento: se non c'è un dato, non si disegna.
 */
class OndaView(c: Context) : View(c) {
    var colore = Temi.TESTO
    var brano: Musica.Brano? = null
    var attiva = false
        set(v) { field = v; if (v) { removeCallbacks(giro); postDelayed(giro, 500) } else removeCallbacks(giro) }
    private val giro: Runnable = object : Runnable { override fun run() { if (attiva) { invalidate(); postDelayed(this, 500) } } }
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private fun dp(v: Float) = v * resources.displayMetrics.density

    override fun onDetachedFromWindow() { removeCallbacks(giro); super.onDetachedFromWindow() }

    override fun onDraw(canvas: Canvas) {
        val w = width.toFloat(); val h = height.toFloat(); val y = h / 2f
        if (Musica.ondeValide()) {
            p.color = colore; p.style = Paint.Style.FILL
            val passo = w / Musica.BARRE; val spessore = passo * 0.55f
            for (i in 0 until Musica.BARRE) {
                val alt = max(dp(3f), min(h, Musica.ampiezza(i) * h * 2.2f))
                val x = i * passo + passo / 2f
                canvas.drawRoundRect(RectF(x - spessore / 2, y - alt / 2, x + spessore / 2, y + alt / 2), spessore / 2, spessore / 2, p)
            }
            return
        }
        p.style = Paint.Style.STROKE; p.strokeCap = Paint.Cap.ROUND; p.strokeWidth = dp(3f)
        p.color = 0x33FFFFFF; canvas.drawLine(dp(4f), y, w - dp(4f), y, p)
        val b = brano ?: return
        val pos = b.posizione()
        if (b.durataMs > 0 && pos >= 0) {
            val x = dp(4f) + (w - dp(8f)) * (pos.toFloat() / b.durataMs)
            p.color = colore; canvas.drawLine(dp(4f), y, x, y, p)
            p.style = Paint.Style.FILL; canvas.drawCircle(x, y, dp(5f), p)
        }
    }
}
