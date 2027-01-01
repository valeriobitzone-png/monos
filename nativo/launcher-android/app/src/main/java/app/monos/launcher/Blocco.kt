package app.monos.launcher

import android.app.WallpaperManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.os.Build

/**
 * Lo sfondo MONOS per il blocco schermo: lo stesso fondo della home (velo del colore della tuta, scritta MONOS tono su tono)
 * con la testa di vetro, con gli occhi, nella parte bassa. Il blocco schermo resta quello di Android/Samsung (orologio, notifiche):
 * un launcher non lo può sostituire, può solo dargli lo sfondo. La testa sta sotto la zona dell'orologio e delle notifiche.
 */
object Blocco {
    /** Immagine nella forma dello schermo in verticale; Android la ritaglia da solo se il tablet è girato. */
    fun crea(ctx: Context, tema: Int): Bitmap {
        val dm = ctx.resources.displayMetrics
        val w = minOf(dm.widthPixels, dm.heightPixels); val h = maxOf(dm.widthPixels, dm.heightPixels)
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val fondo = SfondoMonos(ctx, Temi.tutti[tema.coerceIn(0, Temi.tutti.lastIndex)].colore)
        fondo.setBounds(0, 0, w, h); fondo.draw(c)
        val id = Testa.IDS[tema.coerceIn(0, Testa.IDS.lastIndex)]
        try {
            val testa = ctx.assets.open("monos/blocco_$id.png").use { BitmapFactory.decodeStream(it) }
            if (testa != null) {
                val lt = w * 0.56f; val at = lt * testa.height / testa.width
                val cx = w / 2f; val cy = h * 0.70f
                val p = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
                c.drawBitmap(testa, null, android.graphics.RectF(cx - lt / 2, cy - at / 2, cx + lt / 2, cy + at / 2), p)
            }
        } catch (e: Exception) { /* senza la testa resta il fondo con la scritta: niente viene inventato */ }
        return bmp
    }

    /** Mette l'immagine come sfondo del blocco schermo. Ritorna `false` se Android non lo permette. */
    fun applica(ctx: Context, tema: Int): Boolean = try {
        val wm = WallpaperManager.getInstance(ctx)
        if (Build.VERSION.SDK_INT >= 24 && !wm.isWallpaperSupported) false
        else { wm.setBitmap(crea(ctx, tema), null, true, WallpaperManager.FLAG_LOCK); true }
    } catch (e: Exception) { false }

    /** Toglie lo sfondo del blocco messo da MONOS: Android torna al suo sfondo predefinito. */
    fun togli(ctx: Context): Boolean = try {
        WallpaperManager.getInstance(ctx).clear(WallpaperManager.FLAG_LOCK); true
    } catch (e: Exception) { false }
}
