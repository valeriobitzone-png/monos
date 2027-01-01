package app.monos.launcher

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import org.json.JSONObject

/**
 * La testa di MONOS come cartoon lucido, dall'immagine di riferimento di Valerio (`prove/launcher_testa_rif.py`), una per colore, e la sola visiera.
 * La visiera arriva svuotata degli occhi: `FaccinaView` ci disegna sopra, dentro il suo contorno (`visiera`), i puntini e gli occhi animati.
 */
object Testa {
    val IDS = listOf("pearl_white", "electric_blue", "crimson_red", "vermilion", "golden_yellow", "emerald_green", "vivid_violet", "coral_red", "warm_amber", "onyx_black", "storm_grey")
    val ASPETTI = listOf("vetro" to "Vetro", "testa" to "Lucida", "visiera" to "Visiera")

    /** `bitmap` è l'immagine; `visiera` sono le coppie x,y del contorno nello spazio dell'immagine (`larghezza` × `altezza`). */
    class Disegno(val bitmap: Bitmap?, val larghezza: Int, val altezza: Int, val visiera: FloatArray)

    fun leggiContorno(json: String, quale: String): Disegno? = try {
        val o = JSONObject(json).getJSONObject(quale)
        val a = o.getJSONArray("visiera")
        val v = FloatArray(a.length() * 2)
        for (i in 0 until a.length()) { val p = a.getJSONArray(i); v[2 * i] = p.getDouble(0).toFloat(); v[2 * i + 1] = p.getDouble(1).toFloat() }
        Disegno(null, o.getInt("w"), o.getInt("h"), v)
    } catch (e: Exception) { null }

    /** `null` se l'immagine o il contorno mancano: la faccina torna agli occhi soli, senza inventare niente. */
    fun carica(ctx: Context, aspetto: String, tema: Int): Disegno? = try {
        val d = leggiContorno(ctx.assets.open("monos/testa_mappa.json").bufferedReader().use { it.readText() }, if (aspetto == "visiera") "visiera" else "testa")
        if (d == null) null
        else {
            val id = IDS[tema.coerceIn(0, IDS.lastIndex)]
            val file = when (aspetto) { "visiera" -> "visiera.png"; "vetro" -> "vetro_$id.png"; else -> "testa_$id.png" }
            val bmp = ctx.assets.open("monos/$file").use { BitmapFactory.decodeStream(it) }
            if (bmp == null) null else Disegno(bmp, d.larghezza, d.altezza, d.visiera)
        }
    } catch (e: Exception) { null }
}
