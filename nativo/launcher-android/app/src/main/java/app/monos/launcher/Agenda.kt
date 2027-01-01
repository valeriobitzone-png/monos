package app.monos.launcher

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.provider.CalendarContract

/** Il prossimo impegno dal calendario del tablet (sola lettura, nelle prossime 24 ore). Serve il permesso, chiesto dalle impostazioni. */
object Agenda {
    class Impegno(val titolo: String, val inizio: Long, val fine: Long, val tuttoGiorno: Boolean = false)

    fun haPermesso(ctx: Context) = ctx.checkSelfPermission(Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED

    fun prossimo(ctx: Context, adesso: Long = System.currentTimeMillis()): Impegno? {
        if (!haPermesso(ctx)) return null
        val b = CalendarContract.Instances.CONTENT_URI.buildUpon()
        ContentUris.appendId(b, adesso); ContentUris.appendId(b, adesso + 24L * 3600_000)
        return try {
            ctx.contentResolver.query(b.build(),
                arrayOf(CalendarContract.Instances.TITLE, CalendarContract.Instances.BEGIN, CalendarContract.Instances.END, CalendarContract.Instances.ALL_DAY),
                null, null, "begin ASC")?.use { c ->
                var trovato: Impegno? = null
                while (c.moveToNext() && trovato == null) {
                    if (c.getInt(3) == 1 || c.getLong(2) <= adesso) continue   // gli «tutto il giorno» non sono un orario
                    trovato = Impegno(c.getString(0).orEmpty(), c.getLong(1), c.getLong(2))
                }
                trovato
            }
        } catch (e: Exception) { null }
    }

    /** Gli impegni di un giorno (0 oggi, 1 domani, 2 dopodomani). Quelli «tutto il giorno» si riconoscono dalla data UTC, come li salva il calendario. */
    fun delGiorno(ctx: Context, giorno: Int): List<Impegno> {
        if (!haPermesso(ctx)) return emptyList()
        val loc = java.util.Calendar.getInstance().apply { add(java.util.Calendar.DAY_OF_YEAR, giorno); set(java.util.Calendar.HOUR_OF_DAY, 0); set(java.util.Calendar.MINUTE, 0); set(java.util.Calendar.SECOND, 0); set(java.util.Calendar.MILLISECOND, 0) }
        val da = loc.timeInMillis; val a = da + 24L * 3600_000
        val utc = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("UTC")).apply {
            clear(); set(loc.get(java.util.Calendar.YEAR), loc.get(java.util.Calendar.MONTH), loc.get(java.util.Calendar.DAY_OF_MONTH))
        }.timeInMillis
        val b = CalendarContract.Instances.CONTENT_URI.buildUpon(); ContentUris.appendId(b, da); ContentUris.appendId(b, a)
        return try {
            ctx.contentResolver.query(b.build(),
                arrayOf(CalendarContract.Instances.TITLE, CalendarContract.Instances.BEGIN, CalendarContract.Instances.END, CalendarContract.Instances.ALL_DAY),
                null, null, "begin ASC")?.use { c ->
                val l = ArrayList<Impegno>()
                while (c.moveToNext()) {
                    val tutto = c.getInt(3) == 1
                    if (tutto && c.getLong(1) != utc) continue
                    l.add(Impegno(c.getString(0).orEmpty(), c.getLong(1), c.getLong(2), tutto))
                }
                l
            } ?: emptyList()
        } catch (e: Exception) { emptyList() }
    }

    /** «Adesso · Titolo» se è già iniziato, altrimenti «15:30 · Titolo». Il formato dell'ora lo dà chi chiama (24 o 12 ore del tablet). */
    fun testo(i: Impegno, adesso: Long, ora: (Long) -> String): String {
        val t = i.titolo.ifBlank { "(senza titolo)" }
        return if (i.inizio <= adesso) "Adesso · $t" else "${ora(i.inizio)} · $t"
    }
}
