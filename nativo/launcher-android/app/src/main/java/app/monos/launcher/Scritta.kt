package app.monos.launcher

import android.content.Context
import android.graphics.Canvas
import android.graphics.ColorFilter
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.drawable.Drawable
import androidx.core.graphics.PathParser

/** La scritta MONOS del logo originale (`MONOS_logo_bianco.svg` del Workspace, viewBox 2172×724), come tracciato vettoriale. */
object Scritta {
    const val LARGHEZZA = 2172f
    const val ALTEZZA = 724f
    private var cache: Path? = null

    fun percorso(ctx: Context): Path? {
        cache?.let { return it }
        return try {
            val d = ctx.applicationContext.assets.open("monos/logo_monos.txt").bufferedReader().use { it.readText() }
            PathParser.createPathFromPathData(d)?.also { cache = it }
        } catch (e: Exception) { null }
    }

    /** Adatta la scritta al rettangolo `dentro` (centrata, senza deformarla) e la disegna col pennello dato. */
    fun disegna(canvas: Canvas, p: Path, dentro: RectF, pennello: Paint, riempi: Boolean = false) {
        val k = if (riempi) maxOf(dentro.width() / LARGHEZZA, dentro.height() / ALTEZZA) else minOf(dentro.width() / LARGHEZZA, dentro.height() / ALTEZZA)
        canvas.save()
        canvas.translate(dentro.centerX() - LARGHEZZA * k / 2f, dentro.centerY() - ALTEZZA * k / 2f)
        canvas.scale(k, k)
        canvas.drawPath(p, pennello)
        canvas.restore()
    }
}

/**
 * Lo sfondo della home e del cassetto: scuro, col velo del colore della tuta in alto, e la scritta MONOS grande,
 * tono su tono (il colore della tuta appena più chiaro dello sfondo).
 */
class SfondoMonos(ctx: Context, private val colore: Int) : Drawable() {
    private val scritta = Scritta.percorso(ctx)
    private val fondo = Paint()
    private val segno = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Temi.mescola(Temi.FONDO, Temi.accento(colore), 0.10f) }
    private val zona = RectF()

    override fun onBoundsChange(b: android.graphics.Rect) {
        fondo.shader = LinearGradient(0f, b.top.toFloat(), 0f, b.bottom.toFloat(),
            intArrayOf(Temi.mescola(Temi.FONDO, colore, 0.26f), Temi.mescola(Temi.FONDO, colore, 0.07f), Temi.FONDO), null, Shader.TileMode.CLAMP)
        // la scritta occupa quasi tutta la larghezza, nella parte bassa-centrale (sotto la testa, dietro schede e dock)
        val w = b.width() * 0.96f
        val h = w * Scritta.ALTEZZA / Scritta.LARGHEZZA
        val cy = b.top + b.height() * 0.60f
        zona.set(b.left + (b.width() - w) / 2f, cy - h / 2f, b.left + (b.width() + w) / 2f, cy + h / 2f)
    }

    override fun draw(canvas: Canvas) {
        canvas.drawRect(bounds, fondo)
        scritta?.let { Scritta.disegna(canvas, it, zona, segno) }
    }
    override fun setAlpha(alpha: Int) {}
    override fun setColorFilter(cf: ColorFilter?) {}
    @Deprecated("Deprecated in Java") override fun getOpacity() = PixelFormat.OPAQUE
}
