package app.monos.launcher

import android.animation.TimeInterpolator
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.service.dreams.DreamService
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.animation.OvershootInterpolator
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/**
 * Lo schermo di riposo di MONOS: sempre la testa, l'ora, il giorno e il meteo, su fondo nero.
 * Un tocco sulla testa apre a ventaglio le prime cinque app del dock; un tocco altrove lo chiude (o, a ventaglio chiuso, esce dal riposo).
 * Lo usano due cose: la modalità comodino della home e il salvaschermo di Android (`RiposoSogno`).
 */
class SchermoRiposo(
    ctx: Context, private val prefs: Prefs, private val apps: Apps, private val doto: Typeface,
    private val apri: (ComponentName) -> Unit, private val esci: () -> Unit,
) : ViewGroup(ctx) {
    private val ui = Handler(Looper.getMainLooper())
    private val d = ctx.resources.displayMetrics.density
    private fun dp(v: Number) = (v.toFloat() * d).toInt()

    private val ora = TextView(ctx).apply { setTextSize(TypedValue.COMPLEX_UNIT_SP, 104f); typeface = doto; gravity = Gravity.CENTER; includeFontPadding = false }
    private val giorno = TextView(ctx).apply { setTextSize(TypedValue.COMPLEX_UNIT_SP, 24f); gravity = Gravity.CENTER }
    private val meteo = TextView(ctx).apply { setTextSize(TypedValue.COMPLEX_UNIT_SP, 19f); gravity = Gravity.CENTER; maxLines = 2; ellipsize = TextUtils.TruncateAt.END }
    /** Una riga in più per il comodino: sveglia e batteria. */
    val nota = TextView(ctx).apply { setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f); gravity = Gravity.CENTER }
    private val colonna = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL }
    private val velo = View(ctx).apply { setBackgroundColor(0xB0000000.toInt()); visibility = GONE; alpha = 0f }
    val faccina: FaccinaView
    private var larghezzaTesta = 0
    private var ventaglioAperto = false
    private val icone = ArrayList<LinearLayout>()
    private var componenti: List<ComponentName> = emptyList()
    private var attiva = false

    private val tic = object : Runnable { override fun run() { aggiornaOra(); ui.postDelayed(this, 15_000) } }
    private val tempo = object : Runnable { override fun run() { caricaMeteo(); ui.postDelayed(this, 30 * 60_000L) } }

    init {
        setBackgroundColor(Color.BLACK)
        val forma = Occhi.formaDa(Occhi.leggiForma(ctx.assets.open("monos/eyes_shape.json").bufferedReader().use { it.readText() }), prefs.forma)
        val clips = Occhi.leggiClip(ctx.assets.open("monos/eyes_animations.json").bufferedReader().use { it.readText() })
        faccina = FaccinaView(ctx, forma, clips)
        colonna.addView(ora); colonna.addView(giorno); colonna.addView(meteo, LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(10) })
        colonna.addView(nota, LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(6) })
        addView(colonna); addView(velo); addView(faccina)
        faccina.contentDescription = "MONOS: tocca per aprire le app del dock"
        faccina.setOnClickListener { if (ventaglioAperto) chiudiVentaglio() else apriVentaglio() }
        velo.setOnClickListener { chiudiVentaglio() }
        setOnClickListener { if (ventaglioAperto) chiudiVentaglio() else esci() }
        colori(false)
    }

    /** Di notte i colori si abbassano: il comodino sta accanto al letto. */
    private fun colori(notte: Boolean) {
        ora.setTextColor(if (notte) 0xFF59606E.toInt() else 0xFFE4E7F0.toInt())
        giorno.setTextColor(if (notte) 0xFF4A505C.toInt() else 0xFFA7ADBC.toInt())
        meteo.setTextColor(if (notte) 0xFF4A505C.toInt() else 0xFFA7ADBC.toInt())
        nota.setTextColor(if (notte) 0xFF3E434E.toInt() else 0xFF858B9A.toInt())
    }

    /** La testa col suo colore, nel suo aspetto (vetro, lucida o visiera). Senza immagini restano gli occhi soli, come in home. */
    private fun caricaTesta() {
        val a = prefs.aspetto; val tema = prefs.tema
        Thread {
            val dis = Testa.carica(context, a, tema)
            ui.post {
                faccina.impostaDisegno(dis, Temi.tutti[tema.coerceIn(0, Temi.tutti.lastIndex)].colore)
                richiediMisura(dis)
            }
        }.start()
    }

    private var proporzione = 0.70f
    private fun richiediMisura(dis: Testa.Disegno?) {
        proporzione = if (dis == null) 0.70f else dis.altezza.toFloat() / dis.larghezza
        requestLayout()
    }

    // ---------- vita ----------
    /** Si vede: parte l'orologio, si prende il meteo (da una copia di mezz'ora al massimo), la testa si anima. */
    fun mostra() {
        if (attiva) return
        attiva = true
        val h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
        val notte = h >= 22 || h < 7
        colori(notte)
        faccina.impostaUmore(if (notte) Umore.NOTTE else Umore.NORMALE)
        caricaTesta()
        aggiornaOra(); ui.postDelayed(tic, 15_000)
        tempo.run()
        faccina.riprendi()
    }

    /** Non si vede più (o la schermata va in secondo piano): tutto fermo, niente consumo. */
    fun nascondi() {
        attiva = false
        ui.removeCallbacks(tic); ui.removeCallbacks(tempo)
        faccina.pausa()
        if (ventaglioAperto) chiudiVentaglio(subito = true)
    }

    private fun aggiornaOra() {
        val adesso = Date()
        ora.text = SimpleDateFormat("HH:mm", Locale.ITALIAN).format(adesso)
        giorno.text = SimpleDateFormat("EEEE d MMMM", Locale.ITALIAN).format(adesso).replaceFirstChar { it.uppercase() }
    }

    private fun caricaMeteo() {
        Meteo.carica(context, prefs.citta) { e ->
            ui.post {
                if (!attiva) return@post
                // senza dati veri non si scrive nulla: niente meteo inventato
                meteo.text = (e as? Meteo.Esito.Ok)?.dati?.let { dd ->
                    val g = dd.giorni.firstOrNull()
                    Meteo.gradi(dd.temperatura) + " · " + Meteo.descrizione(dd.codice) + (g?.let { "  ·  min ${Meteo.gradi(it.minima)}  max ${Meteo.gradi(it.massima)}" } ?: "")
                } ?: ""
            }
        }
    }

    // ---------- ventaglio ----------
    /** Le prime cinque app del dock, come nella home: quelle scelte, o le app di uso comune già installate. */
    private fun appDelDock(): List<Pair<ComponentName, String>> {
        val pm = context.packageManager
        val base = prefs.dock ?: apps.predefinite()
        return base.mapNotNull { cn ->
            try { cn to pm.getActivityInfo(cn, 0).loadLabel(pm).toString() } catch (e: PackageManager.NameNotFoundException) { null }
        }.take(5)
    }

    private fun apriVentaglio() {
        val voci = appDelDock()
        if (voci.isEmpty()) return
        icone.forEach { removeView(it) }; icone.clear()
        componenti = voci.map { it.first }
        val px = dp(60)
        voci.forEach { (cn, nome) ->
            val riga = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL; contentDescription = nome }
            val iv = ImageView(context).apply {
                setPadding(dp(10), dp(10), dp(10), dp(10))
                background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(0x33FFFFFF); setStroke(dp(1), 0x55FFFFFF) }
            }
            apps.icona(App(cn, nome), px) { iv.setImageBitmap(it) }
            riga.addView(iv, LinearLayout.LayoutParams(px + dp(20), px + dp(20)))
            riga.addView(TextView(context).apply { text = nome; setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f); setTextColor(0xFFE4E7F0.toInt()); gravity = Gravity.CENTER; maxLines = 1; ellipsize = TextUtils.TruncateAt.END },
                LinearLayout.LayoutParams(dp(92), -2).apply { topMargin = dp(4) })
            riga.setOnClickListener { chiudiVentaglio(subito = true); apri(cn) }
            addView(riga); icone.add(riga)
        }
        ventaglioAperto = true
        velo.visibility = VISIBLE; velo.animate().alpha(1f).setDuration(180).start()
        requestLayout()
        post {
            val (cx, cy) = centroTesta()
            val curva: TimeInterpolator = OvershootInterpolator(1.4f)
            icone.forEachIndexed { i, v ->
                v.pivotX = v.width / 2f; v.pivotY = v.height / 2f
                v.translationX = cx - (v.left + v.width / 2f); v.translationY = cy - (v.top + v.height / 2f)
                v.scaleX = 0.2f; v.scaleY = 0.2f; v.alpha = 0f
                v.animate().translationX(0f).translationY(0f).scaleX(1f).scaleY(1f).alpha(1f).setStartDelay(i * 35L).setDuration(320).setInterpolator(curva).start()
            }
        }
    }

    private fun chiudiVentaglio(subito: Boolean = false) {
        if (!ventaglioAperto) return
        ventaglioAperto = false
        val (cx, cy) = centroTesta()
        velo.animate().cancel()
        if (subito) { velo.alpha = 0f; velo.visibility = GONE; icone.forEach { removeView(it) }; icone.clear(); return }
        velo.animate().alpha(0f).setDuration(160).withEndAction { velo.visibility = GONE }.start()
        val lista = ArrayList(icone)
        lista.forEachIndexed { i, v ->
            v.animate().translationX(cx - (v.left + v.width / 2f)).translationY(cy - (v.top + v.height / 2f)).scaleX(0.2f).scaleY(0.2f).alpha(0f)
                .setStartDelay(i * 20L).setDuration(200).withEndAction { removeView(v); icone.remove(v) }.start()
        }
    }

    private fun centroTesta(): Pair<Float, Float> = (faccina.left + faccina.width / 2f) to (faccina.top + faccina.height / 2f)

    // ---------- misure e posizioni ----------
    override fun onMeasure(wSpec: Int, hSpec: Int) {
        val w = MeasureSpec.getSize(wSpec); val h = MeasureSpec.getSize(hSpec)
        setMeasuredDimension(w, h)
        val orizzontale = w > h
        larghezzaTesta = if (orizzontale) (min(w * 0.34f, h * 0.62f)).toInt() else (w * 0.56f).toInt()
        faccina.measure(MeasureSpec.makeMeasureSpec(larghezzaTesta, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec((larghezzaTesta * proporzione).toInt(), MeasureSpec.EXACTLY))
        val larghezzaColonna = if (orizzontale) (w * 0.52f).toInt() else w - dp(40)
        colonna.measure(MeasureSpec.makeMeasureSpec(larghezzaColonna, MeasureSpec.AT_MOST), MeasureSpec.makeMeasureSpec(h, MeasureSpec.AT_MOST))
        velo.measure(MeasureSpec.makeMeasureSpec(w, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(h, MeasureSpec.EXACTLY))
        icone.forEach { it.measure(MeasureSpec.makeMeasureSpec(dp(100), MeasureSpec.AT_MOST), MeasureSpec.makeMeasureSpec(h, MeasureSpec.AT_MOST)) }
    }

    override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
        val w = r - l; val h = b - t
        val orizzontale = w > h
        velo.layout(0, 0, w, h)
        val fw = faccina.measuredWidth; val fh = faccina.measuredHeight
        val cxTesta: Int; val cyTesta: Int
        if (orizzontale) {
            cxTesta = (w * 0.27f).toInt(); cyTesta = h / 2
            val cx = (w * 0.73f).toInt()
            colonna.layout(cx - colonna.measuredWidth / 2, (h - colonna.measuredHeight) / 2, cx + colonna.measuredWidth / 2, (h + colonna.measuredHeight) / 2)
        } else {
            cxTesta = w / 2; cyTesta = (h * 0.68f).toInt()
            val alto = (h * 0.10f).toInt()
            colonna.layout((w - colonna.measuredWidth) / 2, alto, (w + colonna.measuredWidth) / 2, alto + colonna.measuredHeight)
        }
        faccina.layout(cxTesta - fw / 2, cyTesta - fh / 2, cxTesta + fw / 2, cyTesta + fh / 2)
        // le cinque app sull'arco sopra la testa, da sinistra a destra
        val n = icone.size
        if (n > 0) {
            val mezzo = icone[0].measuredHeight / 2
            val raggio = min(larghezzaTesta * 0.80f, (cyTesta - mezzo - dp(16)).toFloat()).coerceAtLeast(larghezzaTesta * 0.55f)
            val apertura = if (orizzontale) 60.0 else 68.0
            icone.forEachIndexed { i, v ->
                val a = Math.toRadians(if (n == 1) 0.0 else -apertura + 2 * apertura * i / (n - 1))
                val x = cxTesta + (raggio * sin(a)).toFloat(); val y = cyTesta - (raggio * cos(a)).toFloat()
                val vw = v.measuredWidth; val vh = v.measuredHeight
                val sx = (x - vw / 2).toInt().coerceIn(dp(4), (w - vw - dp(4)).coerceAtLeast(dp(4)))
                val sy = (y - vh / 2).toInt().coerceIn(dp(8), (h - vh - dp(8)).coerceAtLeast(dp(8)))
                v.layout(sx, sy, sx + vw, sy + vh)
            }
        }
    }
}

/**
 * Il salvaschermo di Android: lo stesso schermo di riposo. Si sceglie in Impostazioni → Schermo → Salvaschermo.
 * È interattivo: toccando una delle cinque app, il salvaschermo si chiude e l'app si apre; toccando altrove si esce.
 */
class RiposoSogno : DreamService() {
    private var vista: SchermoRiposo? = null

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        isInteractive = true; isFullscreen = true; isScreenBright = false
        val prefs = Prefs(this)
        val doto = resources.getFont(R.font.doto)
        val v = SchermoRiposo(this, prefs, Apps(this), doto, { cn ->
            try { startActivity(android.content.Intent(android.content.Intent.ACTION_MAIN).addCategory(android.content.Intent.CATEGORY_LAUNCHER).setComponent(cn).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: Exception) { }
            finish()
        }, { finish() })
        vista = v
        setContentView(v)
    }

    override fun onDreamingStarted() { super.onDreamingStarted(); vista?.mostra() }
    override fun onDreamingStopped() { vista?.nascondi(); super.onDreamingStopped() }
    override fun onDetachedFromWindow() { vista?.nascondi(); vista = null; super.onDetachedFromWindow() }
}
