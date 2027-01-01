package app.monos.launcher

import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

/** Parametri degli occhi: gli stessi di `src/lib/occhiMonos.ts` (apertura, scala, inclinazione, curvatura, sguardo, bagliore). */
class Parametri {
    var lookX = 0.0; var lookY = 0.0
    var openSx = 1.0; var openDx = 1.0
    var scale = 1.0; var tilt = 0.0; var bend = 0.0; var glow = 1.0

    fun imposta(nome: String, v: Double) {
        when (nome) {
            "lookX" -> lookX = v; "lookY" -> lookY = v
            "openSx" -> openSx = v; "openDx" -> openDx = v
            "scale" -> scale = v; "tilt" -> tilt = v; "bend" -> bend = v; "glow" -> glow = v
        }
    }
}

/** Una traccia è una lista di coppie [istante, valore]. */
class Clip(val durata: Double, val tracce: Map<String, List<DoubleArray>>)

class Poligono(val x: DoubleArray, val y: DoubleArray) {
    val cx: Double; val cy: Double; val hw: Double; val hh: Double
    init {
        val x0 = x.min(); val x1 = x.max(); val y0 = y.min(); val y1 = y.max()
        cx = (x0 + x1) / 2; cy = (y0 + y1) / 2; hw = (x1 - x0) / 2; hh = (y1 - y0) / 2
    }
}

/** «sx» e «dx» sono i lati dello SCHERMO, come nel Workspace. */
class Forma(val vb: DoubleArray, val occhi: List<Poligono>)

/** Il disegno degli occhi è quello di Valerio (`public/monos/eyes_shape.json`): qui si leggono e si trasformano, nessuna sagoma nuova. */
object Occhi {
    fun leggiForma(json: String): Forma {
        val o = JSONObject(json)
        val vb = o.getJSONArray("viewBox").let { DoubleArray(4) { i -> it.getDouble(i) } }
        val occhi = o.getJSONArray("eyes").let { arr ->
            (0 until arr.length()).map { k ->
                val pts = arr.getJSONObject(k).getJSONArray("pts")
                Poligono(DoubleArray(pts.length()) { pts.getJSONArray(it).getDouble(0) }, DoubleArray(pts.length()) { pts.getJSONArray(it).getDouble(1) })
            }
        }
        return Forma(vb, occhi)
    }

    fun leggiClip(json: String): Map<String, Clip> {
        val clips = JSONObject(json).getJSONObject("clips")
        val out = LinkedHashMap<String, Clip>()
        for (nome in clips.keys()) {
            val c = clips.getJSONObject(nome)
            val tr = c.getJSONObject("tracks")
            val tracce = LinkedHashMap<String, List<DoubleArray>>()
            for (k in tr.keys()) {
                val a = tr.getJSONArray(k)
                tracce[k] = (0 until a.length()).map { i -> doubleArrayOf(a.getJSONArray(i).getDouble(0), a.getJSONArray(i).getDouble(1)) }
            }
            out[nome] = Clip(c.getDouble("duration"), tracce)
        }
        return out
    }

    private fun ease(t: Double) = t * t * (3 - 2 * t)

    /** Il valore di ogni traccia all'istante `t` (interpolazione con ease), a partire dagli occhi naturali. */
    fun campiona(clip: Clip, t: Double): Parametri {
        val p = Parametri()
        for ((k, tr) in clip.tracce) {
            var i = 0
            while (i < tr.size - 1 && tr[i + 1][0] <= t) i++
            if (i >= tr.size - 1) { p.imposta(k, tr[tr.size - 1][1]); continue }
            val t0 = tr[i][0]; val v0 = tr[i][1]; val t1 = tr[i + 1][0]; val v1 = tr[i + 1][1]
            val u = ease(min(1.0, max(0.0, (t - t0) / (t1 - t0))))
            p.imposta(k, v0 + (v1 - v0) * u)
        }
        return p
    }

    /**
     * Le clip del Workspace sono «impulsi»: partono dagli occhi naturali, arrivano all'espressione, tornano naturali.
     * Per tenere ferma un'espressione (sonno, tristezza) serve l'istante in cui è al massimo: quello con più scarto dagli occhi naturali.
     */
    fun tempoPosa(clip: Clip): Double {
        val neutri = Parametri()
        fun scarto(p: Parametri) = kotlin.math.abs(p.lookX - neutri.lookX) + kotlin.math.abs(p.lookY - neutri.lookY) +
            kotlin.math.abs(p.openSx - neutri.openSx) + kotlin.math.abs(p.openDx - neutri.openDx) + kotlin.math.abs(p.scale - neutri.scale) +
            kotlin.math.abs(p.tilt - neutri.tilt) + kotlin.math.abs(p.bend - neutri.bend) + kotlin.math.abs(p.glow - neutri.glow)
        var migliore = 0.0; var max = -1.0
        for (t in clip.tracce.values.flatMap { tr -> tr.map { it[0] } }.distinct().sorted()) {
            val d = scarto(campiona(clip, t))
            if (d > max + 1e-9) { max = d; migliore = t }
        }
        return migliore
    }

    /** Forma scelta dall'utente: `nostri` è il disegno di Valerio, `tondi` e `capsula` sono generate sulla stessa scatola. */
    fun formaDa(base: Forma, tipo: String): Forma {
        if (tipo != "tondi" && tipo != "capsula") return base
        val n = 160
        return Forma(base.vb, base.occhi.map { e ->
            val xs = DoubleArray(n); val ys = DoubleArray(n)
            if (tipo == "tondi") {
                val r = min(e.hw, e.hh) * 0.95
                for (i in 0 until n) { val a = i.toDouble() / n * PI * 2; xs[i] = e.cx + r * cos(a); ys[i] = e.cy + r * sin(a) }
            } else {
                val hh = e.hh * 0.62; val hw = e.hw
                val l = 2 * (hw - hh); val arco = PI * hh; val per = 2 * (hw - hh) * 2 + 2 * PI * hh
                for (i in 0 until n) {
                    val d = i.toDouble() / n * per
                    when {
                        d < l -> { xs[i] = e.cx - (hw - hh) + d; ys[i] = e.cy - hh }
                        d < l + arco -> { val a = -PI / 2 + (d - l) / arco * PI; xs[i] = e.cx + (hw - hh) + hh * cos(a); ys[i] = e.cy + hh * sin(a) }
                        d < 2 * l + arco -> { xs[i] = e.cx + (hw - hh) - (d - l - arco); ys[i] = e.cy + hh }
                        else -> { val a = PI / 2 + (d - 2 * l - arco) / arco * PI; xs[i] = e.cx - (hw - hh) + hh * cos(a); ys[i] = e.cy + hh * sin(a) }
                    }
                }
            }
            Poligono(xs, ys)
        })
    }

    /** Punti dell'occhio `lato` (0 = sinistra dello schermo) in pixel, per un disegno largo `larghezza`: scrive x0,y0,x1,y1… in `out`. */
    fun trasforma(po: Poligono, lato: Int, p: Parametri, larghezza: Double, vb: DoubleArray, out: FloatArray) {
        val s = larghezza / vb[2]
        val open = if (lato == 0) p.openSx else p.openDx
        val rot = (if (lato == 0) 1 else -1) * p.tilt * PI / 180
        val cs = cos(rot); val sn = sin(rot)
        for (i in po.x.indices) {
            var u = po.x[i] - po.cx; var v = po.y[i] - po.cy
            v += p.bend * po.hh * (u / po.hw).pow(2)
            v *= open; u *= p.scale; v *= p.scale
            val ru = u * cs - v * sn; val rv = u * sn + v * cs
            out[2 * i] = ((po.cx + ru + p.lookX - vb[0]) * s).toFloat()
            out[2 * i + 1] = ((po.cy + rv + p.lookY - vb[1]) * s).toFloat()
        }
    }
}
