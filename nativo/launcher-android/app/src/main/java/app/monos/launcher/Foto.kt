package app.monos.launcher

import android.content.ContentUris
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.provider.MediaStore
import android.util.Size
import java.util.Calendar

/** Le foto di un giorno dalla galleria del tablet (sola lettura). */
object Foto {
    /** 0 oggi, 1 ieri, 2 l'altro ieri. Al massimo 60, le più recenti prima. Serve il permesso delle foto. */
    fun del(ctx: Context, giorno: Int): List<Uri> {
        val c = Calendar.getInstance().apply { add(Calendar.DAY_OF_YEAR, -giorno); set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0) }
        val da = c.timeInMillis; val a = da + 24L * 3600_000
        val col = MediaStore.Images.Media.EXTERNAL_CONTENT_URI
        val sel = "(${MediaStore.Images.Media.DATE_TAKEN} >= ? AND ${MediaStore.Images.Media.DATE_TAKEN} < ?) OR (${MediaStore.Images.Media.DATE_TAKEN} IS NULL AND ${MediaStore.Images.Media.DATE_ADDED} >= ? AND ${MediaStore.Images.Media.DATE_ADDED} < ?)"
        val args = arrayOf(da.toString(), a.toString(), (da / 1000).toString(), (a / 1000).toString())
        return try {
            ctx.contentResolver.query(col, arrayOf(MediaStore.Images.Media._ID), sel, args, "${MediaStore.Images.Media.DATE_TAKEN} DESC, ${MediaStore.Images.Media.DATE_ADDED} DESC")?.use { cur ->
                val l = ArrayList<Uri>()
                while (cur.moveToNext() && l.size < 60) l.add(ContentUris.withAppendedId(col, cur.getLong(0)))
                l
            } ?: emptyList()
        } catch (e: Exception) { emptyList() }
    }

    fun miniatura(ctx: Context, uri: Uri, lato: Int): Bitmap? = try {
        if (android.os.Build.VERSION.SDK_INT >= 29) ctx.contentResolver.loadThumbnail(uri, Size(lato, lato), null)
        else ctx.contentResolver.openInputStream(uri)?.use { s ->
            val o = BitmapFactory.Options().apply { inSampleSize = 4 }
            BitmapFactory.decodeStream(s, null, o)
        }
    } catch (e: Exception) { null }
}
