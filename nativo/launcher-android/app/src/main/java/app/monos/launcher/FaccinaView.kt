package app.monos.launcher

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.view.Choreographer
import android.view.View
import kotlin.math.abs
import kotlin.math.exp
import kotlin.random.Random

enum class Umore { NORMALE, TRISTE, NOTTE, CARICA }

/**
 * La faccina MONOS in 2D: visiera nera e occhi bianchi, disegnati con Canvas (niente 3D, niente sfocatura in tempo reale).
 * Comportamento della scheda: segue il dito e ci resta circa 3 secondi, poi ondeggia; ammicca ogni 2,4–6,4 s; un tocco la stupisce;
 * dopo tre minuti senza attività si addormenta; con batteria bassa o in carica fa un'espressione breve (poi torna normale), di notte è assonnata.
 * Il ciclo di animazione gira solo quando qualcosa si muove, e si ferma quando la schermata non si vede.
 */
class FaccinaView(ctx: Context, private var forma: Forma, private val clips: Map<String, Clip>) : View(ctx) {
    private val ui = Handler(Looper.getMainLooper())
    private val coreografo = Choreographer.getInstance()

    // stato
    private var clip: Clip? = null
    private var clipT = 0.0
    private var clipFino = 0.0                         // la clip si ferma qui (per tenere un'espressione)
    private var gx = 0.0; private var gy = 0.0        // sguardo attuale, -1..1
    private var tx = 0.0; private var ty = 0.0        // sguardo desiderato
    private var ultimoFrame = 0L
    private var dorme = false
    private var umore = Umore.NORMALE
    private var visibile = false
    private var animazioni = true
    private var ultimaAttivita = SystemClock.uptimeMillis()
    private var ciclo = false
    private var disegno: Testa.Disegno? = null
    private var tuta = Temi.tutti[0].colore
    private val destinazione = RectF()
    // liquid glass: lo sfondo della home, sfocato e un po' più luminoso, si vede attraverso il vetro della testa
    private var fondo: android.graphics.Bitmap? = null
    private var scalaFondo = 1f; private var fondoX = 0f; private var fondoY = 0f
    private var fondoComposto: android.graphics.Bitmap? = null
    private val lente = Paint(Paint.FILTER_BITMAP_FLAG).apply {
        colorFilter = android.graphics.ColorMatrixColorFilter(android.graphics.ColorMatrix().apply {
            setSaturation(1.25f)
            postConcat(android.graphics.ColorMatrix(floatArrayOf(1.08f, 0f, 0f, 0f, 12f, 0f, 1.08f, 0f, 0f, 12f, 0f, 0f, 1.08f, 0f, 12f, 0f, 0f, 0f, 1f, 0f)))
        })
    }
    private val sagoma = Paint(Paint.FILTER_BITMAP_FLAG).apply { xfermode = android.graphics.PorterDuffXfermode(android.graphics.PorterDuff.Mode.DST_IN) }

    /** Lo sfondo sfocato della home (`scala` = sua misura rispetto allo schermo) e dove sta la faccina nella home (`x`, `y`). `null` = niente vetro. */
    fun impostaFondo(b: android.graphics.Bitmap?, scala: Float, x: Float, y: Float) {
        if (b === fondo && x == fondoX && y == fondoY && scala == scalaFondo) return
        fondo = b; scalaFondo = scala; fondoX = x; fondoY = y; fondoComposto = null; invalidate()
    }

    private fun componiFondo(f: android.graphics.Bitmap, testa: android.graphics.Bitmap): android.graphics.Bitmap {
        val bw = (testa.width / 2).coerceAtLeast(1); val bh = (testa.height / 2).coerceAtLeast(1)
        val out = android.graphics.Bitmap.createBitmap(bw, bh, android.graphics.Bitmap.Config.ARGB_8888)
        val c = Canvas(out)
        // rifrazione: lo sfondo visto attraverso la cupola è un po' ingrandito (come in una lente), non uguale a quello dietro
        val ingrandimento = 1.14f
        val cx = (fondoX + destinazione.centerX()) * scalaFondo; val cy = (fondoY + destinazione.centerY()) * scalaFondo
        val mw = destinazione.width() * scalaFondo / ingrandimento / 2f; val mh = destinazione.height() * scalaFondo / ingrandimento / 2f
        val src = android.graphics.Rect((cx - mw).toInt(), (cy - mh).toInt(), (cx + mw).toInt(), (cy + mh).toInt())
        c.drawBitmap(f, src, android.graphics.Rect(0, 0, bw, bh), lente)
        c.drawBitmap(testa, null, android.graphics.Rect(0, 0, bw, bh), sagoma)
        return out
    }
    private val pennelloImmagine = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val puntino = Paint(Paint.ANTI_ALIAS_FLAG).apply { strokeCap = Paint.Cap.ROUND; style = Paint.Style.STROKE }
    private val puntiFondo = Array(3) { FloatArray(0) }
    private val formaVisiera = Path()
    private val zonaVisiera = RectF()
    private val regione = android.graphics.Region()
    private val ritaglio = android.graphics.Region()
    // ampiezza massima dello sguardo, letta dalle clip «guarda_*» (non è un numero scelto qui)
    private val maxX: Double = clips.filterKeys { it.startsWith("guarda_") }.values.maxOfOrNull { c -> c.tracce["lookX"]?.maxOf { kotlin.math.abs(it[1]) } ?: 0.0 } ?: 0.0
    private val maxY: Double = clips.filterKeys { it.startsWith("guarda_") }.values.maxOfOrNull { c -> c.tracce["lookY"]?.maxOf { kotlin.math.abs(it[1]) } ?: 0.0 } ?: 0.0

    // disegno
    private val punti = FloatArray(2 * 160 + 8)
    private val tracciato = Path()
    private val visiera = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Temi.VISIERA }
    private val bordo = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val alone = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeJoin = Paint.Join.ROUND }
    private val riempi = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFF2FAFF.toInt() }
    private val contorno = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeJoin = Paint.Join.ROUND; color = 0x99A9DEFF.toInt() }
    private val strati = arrayOf(Triple(0xFF1F7AFF.toInt(), 0.055f, 0.22f), Triple(0xFF39D6FF.toInt(), 0.030f, 0.30f), Triple(0xFF4FB6FF.toInt(), 0.014f, 0.45f))

    // ingombro degli occhi nello spazio SVG della forma: serve a farli stare nella visiera qualunque sia la sua forma
    private var occhiX0 = 0.0; private var occhiX1 = 1.0; private var occhiY0 = 0.0; private var occhiY1 = 1.0

    private val battito = object : Runnable {
        override fun run() {
            if (visibile && animazioni && !dorme && umore != Umore.NOTTE && clip == null) {
                gioca(if (Random.nextFloat() < 0.12f) "double_blink" else "blink")
            }
            ui.postDelayed(this, Random.nextLong(2400, 6401))
        }
    }
    private val sonno = Runnable { if (visibile && umore == Umore.NORMALE) { dorme = true; tx = 0.0; ty = 0.0; gioca("assonnato", fermaAlMassimo = true); invalidate() } }
    private val ondeggio = object : Runnable {
        override fun run() {
            if (visibile && animazioni && !dorme && SystemClock.uptimeMillis() - ultimaAttivita > TENUTA_SGUARDO) {
                tx = Random.nextDouble(-0.35, 0.35); ty = Random.nextDouble(-0.2, 0.2); avviaCiclo()
            }
            // ogni 5-9 s (prima 2,5): lo sguardo che vaga era la prima voce di consumo a home ferma
            ui.postDelayed(this, Random.nextLong(5000, 9001))
        }
    }

    init { aggiornaAnimazioni(); misuraOcchi() }

    private fun aggiornaAnimazioni() {
        animazioni = Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f
    }

    // ---------- API per la schermata ----------
    fun impostaForma(f: Forma) { forma = f; misuraOcchi(); invalidate() }

    private fun misuraOcchi() {
        occhiX0 = forma.occhi.minOf { it.x.min() }; occhiX1 = forma.occhi.maxOf { it.x.max() }
        occhiY0 = forma.occhi.minOf { it.y.min() }; occhiY1 = forma.occhi.maxOf { it.y.max() }
    }

    /** La testa vera in 2D (o la sola visiera) e il colore della tuta; `null` lascia gli occhi soli in una visiera tonda. */
    fun impostaDisegno(d: Testa.Disegno?, colore: Int) { disegno = d; fondoComposto = null; tuta = colore; formaVisiera.rewind(); puntiFondo.indices.forEach { puntiFondo[it] = FloatArray(0) }; invalidate() }
    fun impostaUmore(u: Umore) {
        if (u == umore) return
        umore = u
        when (u) { Umore.TRISTE -> gioca("triste"); Umore.NOTTE -> gioca("assonnato", true); Umore.CARICA -> gioca("felice"); Umore.NORMALE -> {} }
        invalidate()
    }

    /** Da chiamare quando la schermata torna in primo piano. */
    fun riprendi() {
        aggiornaAnimazioni(); visibile = true
        ui.removeCallbacks(battito); ui.removeCallbacks(ondeggio)
        ui.postDelayed(battito, Random.nextLong(2400, 6401)); ui.postDelayed(ondeggio, 2500)
        attivita(); invalidate()
    }

    /** Da chiamare quando un'altra app è in primo piano o lo schermo si spegne: la faccina sta ferma e non consuma. */
    fun pausa() {
        visibile = false
        ui.removeCallbacks(battito); ui.removeCallbacks(ondeggio); ui.removeCallbacks(sonno)
        coreografo.removeFrameCallback(fotogramma); ciclo = false
    }

    /** Un dito si muove sulla home: gli occhi lo seguono. `nx`, `ny` in -1..1 rispetto al centro della faccina. */
    fun guardaVerso(nx: Double, ny: Double) {
        if (!animazioni) return
        val x = nx.coerceIn(-1.0, 1.0); val y = ny.coerceIn(-1.0, 1.0)
        attivita()
        // piccoli tremolii (volto che respira, dito fermo) non muovono gli occhi: la testa non si ridisegna per niente
        if (abs(x - tx) < 0.08 && abs(y - ty) < 0.08) return
        tx = x; ty = y; avviaCiclo()
    }

    /** Un'espressione tra quelle delle clip (felice, sorpresa, concentrato, pensiero, ...). Sveglia la faccina. */
    fun espressione(nome: String) { attivita(); gioca(nome) }

    /** La persona se n'è andata: la faccina si addormenta solo dopo due minuti (non subito), e si sveglia appena qualcuno torna. */
    fun dormi() {
        if (dorme || dormiPrevisto) return
        dormiPrevisto = true
        ui.removeCallbacks(sonno); ui.postDelayed(sonno, TEMPO_ASSENZA)
    }
    private var dormiPrevisto = false

    /** «No» con la testa: gli occhi vanno a sinistra, a destra, a sinistra. */
    fun scuotiTesta() {
        attivita()
        gioca("guarda_sx")
        ui.postDelayed({ gioca("guarda_dx") }, 450); ui.postDelayed({ gioca("guarda_sx") }, 900)
    }

    /** Un saltello sul posto (a tempo con la musica, solo quando c'è un ritmo vero). */
    fun salta(px: Float) {
        if (!animazioni || !visibile) return
        animate().cancel(); animate().translationY(-px).setDuration(80).withEndAction { animate().translationY(0f).setDuration(120).start() }.start()
    }

    /** Un tocco sulla faccia: sorpresa. */
    fun tocca() { attivita(); gioca("sorpresa") }

    /** Qualunque attività sveglia la faccina e riparte il conto dei 16 secondi. */
    fun attivita() {
        ultimaAttivita = SystemClock.uptimeMillis()
        if (dorme) { dorme = false; invalidate() }
        dormiPrevisto = false
        ui.removeCallbacks(sonno)
        if (visibile) ui.postDelayed(sonno, TEMPO_SONNO)
    }

    // ---------- animazione ----------
    private fun gioca(nome: String, fermaAlMassimo: Boolean = false) {
        if (!animazioni) return
        val c = clips[nome] ?: return
        clip = c; clipT = 0.0; clipFino = if (fermaAlMassimo) Occhi.tempoPosa(c) else c.durata; avviaCiclo()
    }

    private fun avviaCiclo() {
        if (!ciclo && visibile) { ciclo = true; ultimoFrame = 0L; coreografo.postFrameCallback(fotogramma) }
    }

    private val fotogramma = object : Choreographer.FrameCallback {
        override fun doFrame(nanos: Long) {
            // 30 fotogrammi al secondo bastano agli occhi: un vsync sì e uno no, metà lavoro per CPU e GPU
            if (ultimoFrame != 0L && nanos - ultimoFrame < 30_000_000L) { coreografo.postFrameCallback(this); return }
            val dt = if (ultimoFrame == 0L) 0.033 else ((nanos - ultimoFrame) / 1e9).coerceAtMost(0.1)
            ultimoFrame = nanos
            clip?.let { clipT += dt; if (clipT >= clipFino) clip = null }
            val k = 1 - exp(-dt * 8)
            gx += (tx - gx) * k; gy += (ty - gy) * k
            invalidate()
            val inMoto = clip != null || abs(tx - gx) > 0.02 || abs(ty - gy) > 0.02
            if (inMoto && visibile) coreografo.postFrameCallback(this) else { ciclo = false; ultimoFrame = 0L }
        }
    }

    /** Posa tenuta ferma (finale di una clip) quando non c'è un'animazione in corso. */
    private fun posaFissa(): String? = when {
        umore == Umore.NOTTE || dorme -> "assonnato"
        else -> null
    }

    private fun parametri(): Parametri {
        val c = clip
        val base = when {
            c != null -> Occhi.campiona(c, clipT)
            else -> posaFissa()?.let { n -> clips[n]?.let { Occhi.campiona(it, Occhi.tempoPosa(it)) } } ?: Parametri()
        }
        val fermo = c == null && posaFissa() != null
        base.lookX += if (fermo) 0.0 else gx * maxX
        base.lookY += if (fermo) 0.0 else gy * maxY
        return base
    }

    // ---------- disegno ----------
    override fun onDraw(canvas: Canvas) {
        val p = parametri()
        val w = width.toFloat(); val h = height.toFloat()
        val d = disegno
        if (formaVisiera.isEmpty) {
            if (d == null) {
                val vw = w * 0.94f; val vh = minOf(h * 0.94f, vw * 0.62f)
                formaVisiera.addRoundRect((w - vw) / 2, (h - vh) / 2, (w + vw) / 2, (h + vh) / 2, vh * 0.28f, vh * 0.28f, Path.Direction.CW)
            } else {
                val sc = minOf(w / d.larghezza, h / d.altezza) * 0.98f
                val sx = (w - d.larghezza * sc) / 2f; val sy = (h - d.altezza * sc) / 2f
                destinazione.set(sx, sy, sx + d.larghezza * sc, sy + d.altezza * sc)
                val v = d.visiera
                val k = sc; val ox = sx; val oy = sy
                for (i in 0 until v.size / 2) { val x = ox + v[2 * i] * k; val y = oy + v[2 * i + 1] * k; if (i == 0) formaVisiera.moveTo(x, y) else formaVisiera.lineTo(x, y) }
                formaVisiera.close()
            }
            formaVisiera.computeBounds(zonaVisiera, true)
            ritaglio.set(0, 0, width, height); regione.setPath(formaVisiera, ritaglio)
        }
        val f = fondo; val b = d?.bitmap
        if (f != null && b != null) {
            val fc = fondoComposto ?: componiFondo(f, b).also { fondoComposto = it }
            canvas.drawBitmap(fc, null, destinazione, pennelloImmagine)
        }
        b?.let { canvas.drawBitmap(it, null, destinazione, pennelloImmagine) }
        disegnaVisiera(canvas, p)
    }

    /** La visiera nera (con la sua forma vera): puntini tono su tono, la fila sotto gli occhi e gli occhi animati, tutto dentro la visiera. */
    private fun disegnaVisiera(canvas: Canvas, p: Parametri) {
        val r = zonaVisiera
        val vw = r.width(); val vh = r.height()
        if (disegno?.bitmap == null) canvas.drawPath(formaVisiera, visiera)
        val tono = Temi.accento(tuta)
        bordo.strokeWidth = maxOf(1.5f, vw * 0.006f)
        bordo.color = Temi.mescola(Temi.VISIERA, tono, 0.30f)
        canvas.save(); canvas.clipPath(formaVisiera)

        // campo di puntini: più chiari verso i bordi, spenti dietro agli occhi
        val passo = vh * 0.085f
        if (puntiFondo[0].isEmpty()) costruisciPunti(r, passo)
        puntino.strokeWidth = passo * 0.36f
        val livelli = floatArrayOf(0.07f, 0.11f, 0.16f).map { Temi.mescola(Temi.VISIERA, tono, it) }
        for (i in 0..2) { puntino.color = livelli[i]; canvas.drawPoints(puntiFondo[i], puntino) }

        // gli occhi: nel loro ingombro vero, alti metà visiera, larghi al massimo l'84%
        val ox0 = occhiX0; val oy0 = occhiY0
        val k = minOf(vh * 0.56 / (occhiY1 - occhiY0), vw * 0.82 / (occhiX1 - occhiX0))
        val ew = k * forma.vb[2]
        val ox = (r.centerX() - k * ((occhiX0 + occhiX1) / 2 - forma.vb[0])).toFloat()
        val oy = (r.centerY() - vh * 0.03f - k * ((oy0 + occhiY1) / 2 - forma.vb[1])).toFloat()
        disegnaOcchi(canvas, p, ew, ox, oy, 1f)

        canvas.restore()
        if (disegno?.bitmap == null) canvas.drawPath(formaVisiera, bordo)
    }

    private fun costruisciPunti(r: RectF, passo: Float) {
        val liste = Array(3) { ArrayList<Float>() }
        val cx = r.centerX(); val cy = r.centerY(); val mx = r.width() / 2f; val my = r.height() / 2f
        val m = (passo * 1.1f).toInt()
        fun dentro(x: Float, y: Float) = regione.contains(x.toInt(), y.toInt())
        var y = r.top + passo; var riga = 0
        while (y < r.bottom - passo / 2) {
            var x = r.left + passo + (if (riga % 2 == 1) passo / 2f else 0f)
            while (x < r.right - passo / 2) {
                // dentro la visiera con un po' di margine, non dietro agli occhi
                val dx = (x - cx) / mx; val dy = (y - cy) / my
                val d = kotlin.math.sqrt(dx * dx + dy * dy)
                val interno = dentro(x, y) && dentro(x - m, y) && dentro(x + m, y) && dentro(x, y - m) && dentro(x, y + m)
                val dietroOcchi = kotlin.math.abs(dy) < 0.40f && kotlin.math.abs(dx) < 0.72f
                if (interno && !dietroOcchi && d > 0.35f) {
                    val l = when { d > 0.85f -> 2; d > 0.62f -> 1; else -> 0 }
                    liste[l].add(x); liste[l].add(y)
                }
                x += passo
            }
            y += passo * 0.9f; riga++
        }
        for (i in 0..2) puntiFondo[i] = liste[i].toFloatArray()
    }

    /** Gli occhi nello spazio della forma: `ew` è la larghezza della forma in pixel, (ox, oy) il suo angolo, `scalaY` lo stiramento verticale. */
    private fun disegnaOcchi(canvas: Canvas, p: Parametri, ew: Double, ox: Float, oy: Float, scalaY: Float) {
        canvas.save()
        canvas.translate(ox, oy)
        if (scalaY != 1f) canvas.scale(1f, scalaY)
        val glow = p.glow.coerceIn(0.0, 1.5).toFloat()
        forma.occhi.forEachIndexed { lato, po ->
            Occhi.trasforma(po, lato, p, ew, forma.vb, punti)
            tracciato.rewind()
            for (i in po.x.indices) if (i == 0) tracciato.moveTo(punti[0], punti[1]) else tracciato.lineTo(punti[2 * i], punti[2 * i + 1])
            tracciato.close()
            for ((colore, spessore, opacita) in strati) {
                alone.color = colore; alone.alpha = (255 * minOf(1f, opacita * glow)).toInt(); alone.strokeWidth = (ew * spessore).toFloat()
                canvas.drawPath(tracciato, alone)
            }
            canvas.drawPath(tracciato, riempi)
            contorno.strokeWidth = (ew * 0.007).toFloat()
            canvas.drawPath(tracciato, contorno)
        }
        canvas.restore()
    }

    override fun onSizeChanged(w: Int, h: Int, ow: Int, oh: Int) { formaVisiera.rewind(); puntiFondo.indices.forEach { puntiFondo[it] = FloatArray(0) }; super.onSizeChanged(w, h, ow, oh) }

    override fun onDetachedFromWindow() { pausa(); super.onDetachedFromWindow() }

    companion object {
        private const val TENUTA_SGUARDO = 3000L   // gli occhi restano sull'ultimo tocco circa 3 secondi
        private const val TEMPO_ASSENZA = 120000L   // nessuno davanti alla camera: due minuti prima di addormentarsi
        private const val TEMPO_SONNO = 180000L    // dopo tre minuti senza attività si addormenta
    }
}
