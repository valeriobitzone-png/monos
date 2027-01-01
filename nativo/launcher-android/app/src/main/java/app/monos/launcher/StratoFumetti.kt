package app.monos.launcher

import android.app.Activity
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.Drawable
import android.text.TextUtils
import android.text.format.DateFormat
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.TextView
import java.util.Date
import kotlin.math.abs
import kotlin.math.min

/**
 * Il fumetto: corpo arrotondato nel colore della tuta di MONOS, con una codina che punta alla testa (o alla visiera),
 * e la scritta MONOS del logo originale dentro, tono su tono. `codaX` è l'ascissa della punta nel fumetto, `null` se non ha coda.
 */
class SagomaFumetto(private val fumetto: View, private val colore: Int, private val raggio: Float, private val altezzaCoda: Float) : Drawable() {
    var codaX: Float? = null
    var codaInAlto = false
    private val scritta = Scritta.percorso(fumetto.context)
    private val corpo = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = colore }
    private val bordo = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 2f; color = Temi.mescola(colore, if (chiaro(colore)) 0xFF000000.toInt() else 0xFFFFFFFF.toInt(), 0.30f) }
    private val segno = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Temi.mescola(colore, if (chiaro(colore)) 0xFF000000.toInt() else 0xFFFFFFFF.toInt(), 0.075f) }
    private val sagoma = Path()
    private val coda = Path()
    private val rc = RectF()

    override fun draw(canvas: Canvas) {
        val b = bounds
        rc.set(b.left + 1f, b.top + 1f, b.right - 1f, b.bottom - 1f)
        if (codaX != null) { if (codaInAlto) rc.top += altezzaCoda else rc.bottom -= altezzaCoda }
        sagoma.rewind(); sagoma.addRoundRect(rc, raggio, raggio, Path.Direction.CW)
        codaX?.let { x ->
            val larg = altezzaCoda * 1.5f
            val cx = x.coerceIn(rc.left + raggio + larg / 2f, rc.right - raggio - larg / 2f)
            coda.rewind()
            if (codaInAlto) { coda.moveTo(cx - larg / 2f, rc.top + 1f); coda.quadTo(cx - larg * 0.1f, rc.top - altezzaCoda * 0.2f, x, rc.top - altezzaCoda); coda.quadTo(cx + larg * 0.1f, rc.top - altezzaCoda * 0.3f, cx + larg / 2f, rc.top + 1f) }
            else { coda.moveTo(cx - larg / 2f, rc.bottom - 1f); coda.quadTo(cx - larg * 0.1f, rc.bottom + altezzaCoda * 0.2f, x, rc.bottom + altezzaCoda); coda.quadTo(cx + larg * 0.1f, rc.bottom + altezzaCoda * 0.3f, cx + larg / 2f, rc.bottom - 1f) }
            coda.close()
            sagoma.op(coda, Path.Op.UNION)
        }
        canvas.drawPath(sagoma, corpo)
        scritta?.let {
            canvas.save(); canvas.clipPath(sagoma)
            Scritta.disegna(canvas, it, rc, segno, riempi = true)
            canvas.restore()
        }
        canvas.drawPath(sagoma, bordo)
    }
    override fun setAlpha(alpha: Int) {}
    override fun setColorFilter(cf: ColorFilter?) {}
    @Deprecated("Deprecated in Java") override fun getOpacity() = PixelFormat.TRANSLUCENT

    companion object {
        fun chiaro(c: Int) = (0.299f * Color.red(c) + 0.587f * Color.green(c) + 0.114f * Color.blue(c)) / 255f > 0.55f
    }
}

/** Un fumetto sullo schermo: sa dov'è «a riposo» (`baseX`, `baseY`) e di quanto lo sta spostando il dito (`scarto`). */
class VistaFumetto(val act: Activity) : LinearLayout(act) {
    var baseX = 0f; var baseY = 0f; var scarto = 0f
    fun posa() { translationX = baseX + scarto; translationY = baseY }
}

/**
 * Le notifiche escono dalla testa di MONOS come fumetti del suo colore: il più recente sta attaccato alla testa con la codina,
 * gli altri gli si impilano dietro. Un tocco apre, scorrere di lato toglie. La pila sta sopra la testa se la testa è in basso, sotto se è in alto,
 * e segue la testa quando la si trascina.
 */
class StratoFumetti(
    private val act: Activity, private val prefs: Prefs, private val feedback: Feedback, private val apps: Apps,
) {
    val vista = FrameLayout(act).apply { clipChildren = false; clipToPadding = false }
    /** Il rettangolo della testa (o della visiera) in coordinate di questo strato; `null` se non ancora disposta. */
    var ancora: (() -> RectF?)? = null
    var colore = Temi.tutti[0].colore
    private val pila = ArrayList<VistaFumetto>()
    private var pillola: TextView? = null
    private val visti = HashSet<String>()
    private var inAlto = true

    private fun dp(v: Number) = (v.toFloat() * act.resources.displayMetrics.density).toInt()
    private fun testo(t: String, sp: Float, c: Int, grassetto: Boolean = false) = TextView(act).apply {
        text = t; setTextSize(TypedValue.COMPLEX_UNIT_SP, sp); setTextColor(c); maxLines = 1; ellipsize = TextUtils.TruncateAt.END
        if (grassetto) typeface = Typeface.DEFAULT_BOLD
    }

    /** `daMostrare`: i fumetti da disegnare, dal più recente; `altre`: quanti restano fuori; `tuttiTogliibili`: c'è più d'uno da poter togliere. */
    fun mostra(daMostrare: List<Fumetto>, altre: Int, tuttiTogliibili: Boolean) {
        vista.removeAllViews(); pila.clear(); pillola = null
        val nuovi = daMostrare.filter { it.chiave !in visti }.map { it.chiave }.toSet()
        visti.clear(); visti.addAll(daMostrare.map { it.chiave })
        if (daMostrare.isEmpty()) return
        // dal più lontano al più vicino, così il più vicino resta sopra gli altri
        daMostrare.forEachIndexed { i, f -> pila.add(costruisci(f, i == 0)) }
        pila.asReversed().forEach { vista.addView(it, FrameLayout.LayoutParams(-2, -2)) }
        if (altre > 0 || tuttiTogliibili) {
            val c = coloriTesto()
            val t = testo(if (altre > 0) "+$altre altre   ·   Togli tutte" else "Togli tutte", 13f, c.first).apply {
                gravity = Gravity.CENTER; setPadding(dp(16), 0, dp(16), 0)
                background = GradientDrawable().apply { cornerRadius = dp(18).toFloat(); setColor(Temi.mescola(colore, 0xFF000000.toInt(), 0.12f)) }
                setOnClickListener { feedback.suona("rifiuto"); Notifiche.togliTutte() }
            }
            pillola = t; vista.addView(t, FrameLayout.LayoutParams(-2, dp(36)))
        }
        riposiziona()
        // entrata: il fumetto nuovo «esce» dalla testa
        pila.forEachIndexed { i, v ->
            if (daMostrare[i].chiave in nuovi) {
                v.alpha = 0f; v.scaleX = 0.5f; v.scaleY = 0.5f
                v.post {
                    v.pivotX = v.width / 2f; v.pivotY = if (inAlto) v.height.toFloat() else 0f
                    v.animate().alpha(1f).scaleX(1f).scaleY(1f).setDuration(220).setInterpolator(android.view.animation.OvershootInterpolator(1.2f)).start()
                }
            }
        }
    }

    private fun coloriTesto(): Pair<Int, Int> = if (SagomaFumetto.chiaro(colore)) 0xFF14161C.toInt() to 0xFF3A3F4B.toInt() else 0xFFF7F9FC.toInt() to 0xCCFFFFFF.toInt()

    private fun lettera(nome: String, px: Int, colore: Int): android.graphics.Bitmap {
        val bmp = android.graphics.Bitmap.createBitmap(px, px, android.graphics.Bitmap.Config.ARGB_8888)
        val p = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { this.color = colore; textSize = px * 0.5f; textAlign = android.graphics.Paint.Align.CENTER; isFakeBoldText = true }
        Canvas(bmp).drawText(nome.take(1).uppercase(), px / 2f, px / 2f - (p.descent() + p.ascent()) / 2f, p)
        return bmp
    }

    private fun costruisci(f: Fumetto, vicino: Boolean): VistaFumetto {
        val (t1c, t2c) = coloriTesto()
        val riga = VistaFumetto(act).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        val sagoma = SagomaFumetto(riga, colore, dp(24).toFloat(), dp(16).toFloat())
        riga.background = sagoma
        val nomeApp = if (f.daTelefono) "${f.appTelefono.ifEmpty { "Telefono" }} dal telefono" else apps.etichettaPacchetto(f.pacchetto) ?: "Notifica"
        val icona = ImageView(act).apply {
            background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(if (SagomaFumetto.chiaro(colore)) 0x22000000 else 0x33FFFFFF) }
            setPadding(dp(3), dp(3), dp(3), dp(3)); importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
        apps.iconaPacchetto(f.pacchetto, dp(36)) { b ->
            // dal telefono, se il Tab non ha quell'app: la prima lettera del nome al posto dell'icona
            if (b != null) icona.setImageBitmap(b) else if (f.daTelefono) icona.setImageBitmap(lettera(f.appTelefono.ifEmpty { "T" }, dp(36), t1c))
        }
        riga.addView(icona, LinearLayout.LayoutParams(dp(40), dp(40)))
        val colonna = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }
        val mostra = prefs.testoNotifiche
        val titolo = if (mostra) f.titolo.ifEmpty { nomeApp } else nomeApp
        val corpo = if (mostra) f.testo else "Nuova notifica"
        colonna.addView(testo(titolo, 15f, t1c, true))
        if (corpo.isNotEmpty()) colonna.addView(testo(corpo, 13.5f, t2c))
        // risposte rapide: solo sul fumetto più vicino alla testa, solo se l'app accetta una risposta scritta
        if (vicino && f.puoRispondere && !f.chiamata) {
            val fila = LinearLayout(act).apply { orientation = LinearLayout.HORIZONTAL }
            fun chip(t: String, azione: () -> Unit) = testo(t, 13f, t1c, true).apply {
                gravity = Gravity.CENTER; setPadding(dp(12), dp(6), dp(12), dp(6)); minHeight = dp(36)
                background = GradientDrawable().apply { cornerRadius = dp(18).toFloat(); setColor(if (SagomaFumetto.chiaro(colore)) 0x1A000000 else 0x26FFFFFF); setStroke(dp(1), if (SagomaFumetto.chiaro(colore)) 0x33000000 else 0x55FFFFFF) }
                setOnClickListener { azione() }
            }
            for (r in Risposte.rapide(prefs.risposteRapide)) fila.addView(chip(r) {
                if (Notifiche.rispondi(act, f, r)) { feedback.suona("consenso"); android.widget.Toast.makeText(act, "Risposto: «$r»", android.widget.Toast.LENGTH_SHORT).show() }
                else { feedback.suona("errore"); android.widget.Toast.makeText(act, if (f.daTelefono) "Telefono non collegato" else "Non è partita", android.widget.Toast.LENGTH_SHORT).show() }
            }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(6) })
            fila.addView(chip("Scrivi…") { feedback.suona("apri"); PonteTablet.apriDialogo(act, f) }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(6) })
            if (prefs.gemini && mostra && f.testo.isNotBlank() && act is Ospite) fila.addView(chip("Gemini") { feedback.suona("apri"); (act as Ospite).gemini(Risposte.richiestaRisposta(f.titolo, f.testo)) }, LinearLayout.LayoutParams(-2, -2))
            colonna.addView(HorizontalScrollView(act).apply { isHorizontalScrollBarEnabled = false; addView(fila) }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) })
        }
        riga.addView(colonna, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = dp(12); marginEnd = dp(8) })
        riga.addView(testo(DateFormat.getTimeFormat(act).format(Date(f.quando)), 12f, t2c))
        riga.contentDescription = "$nomeApp: $titolo. $corpo. Tocca per aprire, scorri di lato per togliere."
        riga.tag = vicino
        riga.setOnClickListener {
            feedback.suona("apri")
            if (f.daTelefono) PonteTablet.apriDialogo(act, f) else if (!Notifiche.apri(act, f)) feedback.suona("errore")
        }

        val soglia = ViewConfiguration.get(act).scaledTouchSlop
        var x0 = 0f; var mosso = false
        riga.setOnTouchListener { v, e ->
            val r = v as VistaFumetto
            when (e.actionMasked) {
                MotionEvent.ACTION_DOWN -> { x0 = e.rawX; mosso = false; v.isPressed = true; v.animate().scaleX(0.97f).scaleY(0.97f).setDuration(80).start(); true }
                MotionEvent.ACTION_MOVE -> {
                    val dx = e.rawX - x0
                    if (abs(dx) > soglia) mosso = true
                    if (mosso) { v.parent?.requestDisallowInterceptTouchEvent(true); r.scarto = dx; r.posa(); v.alpha = 1f - min(1f, abs(dx) / v.width) }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    v.isPressed = false; v.animate().scaleX(1f).scaleY(1f).setDuration(100).start()
                    val dx = e.rawX - x0
                    if (mosso && abs(dx) > v.width * 0.4f && f.cancellabile) {
                        v.animate().translationX(r.baseX + (if (dx > 0) v.width.toFloat() else -v.width.toFloat())).alpha(0f).setDuration(140).withEndAction { feedback.suona("rifiuto"); Notifiche.togli(f) }.start()
                    } else {
                        r.scarto = 0f
                        v.animate().translationX(r.baseX).alpha(1f).setDuration(120).start()
                        if (!mosso) v.performClick() else if (!f.cancellabile && abs(dx) > v.width * 0.4f) feedback.suona("errore")
                    }
                    true
                }
                MotionEvent.ACTION_CANCEL -> { v.isPressed = false; v.animate().scaleX(1f).scaleY(1f).setDuration(100).start(); r.scarto = 0f; v.animate().translationX(r.baseX).alpha(1f).setDuration(120).start(); true }
                else -> false
            }
        }
        return riga
    }

    /** Dispone la pila rispetto alla testa. Si richiama a ogni spostamento della testa: muove solo le traslazioni. */
    fun riposiziona() {
        if (pila.isEmpty()) return
        val testa = ancora?.invoke() ?: return
        val larghezzaStrato = vista.width; val altezzaStrato = vista.height
        if (larghezzaStrato == 0 || altezzaStrato == 0) { vista.post { riposiziona() }; return }
        val margine = dp(12)
        val bw = min(larghezzaStrato - 2 * margine, dp(380))
        val x = (testa.centerX() - bw / 2f).coerceIn(margine.toFloat(), (larghezzaStrato - bw - margine).toFloat())
        inAlto = testa.centerY() > altezzaStrato * 0.5f      // testa in basso → fumetti sopra
        val codaH = dp(16)
        val punta = if (inAlto) testa.top + testa.height() * 0.10f else testa.bottom - testa.height() * 0.10f
        val spazio = dp(8)
        // il fumetto più vicino ha la coda e la sua punta tocca la testa; gli altri si impilano più lontano
        var cursore = punta
        pila.forEachIndexed { i, v ->
            val coda = i == 0
            val s = v.background as SagomaFumetto
            s.codaX = if (coda) testa.centerX() - x else null; s.codaInAlto = !inAlto
            v.setPadding(dp(14), dp(10) + (if (coda && !inAlto) codaH else 0), dp(14), dp(10) + (if (coda && inAlto) codaH else 0))
            v.layoutParams = (v.layoutParams as FrameLayout.LayoutParams).also { it.width = bw }
            v.measure(View.MeasureSpec.makeMeasureSpec(bw, View.MeasureSpec.EXACTLY), View.MeasureSpec.UNSPECIFIED)
            val h = v.measuredHeight
            val alto = if (inAlto) cursore - h else cursore
            v.baseX = x; v.baseY = alto; v.posa()
            cursore = if (inAlto) alto - spazio else alto + h + spazio
        }
        pillola?.let { p -> p.translationX = x; p.translationY = if (inAlto) cursore - dp(36) + spazio else cursore }
        vista.requestLayout()
    }
}
