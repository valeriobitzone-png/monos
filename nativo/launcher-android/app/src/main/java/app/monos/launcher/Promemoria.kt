package app.monos.launcher

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.LocationManager
import org.json.JSONArray
import org.json.JSONObject

/** Un promemoria: a un'ora precisa (`quando` > 0) oppure quando si arriva in un posto (`luogo`). */
class Ricordo(val id: Long, val quando: Long, val testo: String, val luogo: String?, val scaduto: Boolean)

/**
 * I promemoria restano in un file sul tablet. A orario: `AlarmManager.setAlarmClock` (nessun permesso speciale, il sistema li riaccende
 * dopo il riavvio solo se li riprogrammiamo: lo fa `PromemoriaReceiver` al boot). Per luogo: avviso di prossimità del sistema,
 * che richiede la posizione anche in background e va provato sul tablet.
 */
object Promemoria {
    const val AZIONE = "app.monos.launcher.PROMEMORIA"
    const val AZIONE_LUOGO = "app.monos.launcher.PROMEMORIA_LUOGO"
    const val EXTRA_ID = "id"
    private const val CANALE = "promemoria"
    private const val RAGGIO_M = 150f

    /** Chiamato sul filo principale quando un promemoria scade mentre il launcher è vivo. */
    var ascolto: (() -> Unit)? = null

    private fun file(c: Context) = java.io.File(c.filesDir, "promemoria.json")

    @Synchronized fun elenco(c: Context): List<Ricordo> = try {
        val a = JSONArray(file(c).readText())
        (0 until a.length()).map { a.getJSONObject(it).let { o -> Ricordo(o.getLong("id"), o.getLong("t"), o.getString("x"), o.optString("l").ifEmpty { null }, o.optBoolean("s")) } }
    } catch (e: Exception) { emptyList() }

    @Synchronized private fun scrivi(c: Context, l: List<Ricordo>) {
        val a = JSONArray(); l.forEach { a.put(JSONObject().put("id", it.id).put("t", it.quando).put("x", it.testo).put("l", it.luogo ?: "").put("s", it.scaduto)) }
        file(c).writeText(a.toString())
    }

    fun inAttesa(c: Context) = elenco(c).filter { !it.scaduto }.sortedBy { if (it.quando > 0) it.quando else Long.MAX_VALUE }
    fun scaduti(c: Context) = elenco(c).filter { it.scaduto }

    private fun intentoOrario(c: Context, id: Long): PendingIntent =
        PendingIntent.getBroadcast(c, id.toInt(), Intent(c, PromemoriaReceiver::class.java).setAction(AZIONE).putExtra(EXTRA_ID, id), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    private fun intentoLuogo(c: Context, id: Long): PendingIntent =
        PendingIntent.getBroadcast(c, id.toInt(), Intent(c, PromemoriaReceiver::class.java).setAction(AZIONE_LUOGO).putExtra(EXTRA_ID, id), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE)

    fun haPosizioneInSottofondo(c: Context) = c.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED &&
        c.checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED

    /** Aggiunge un promemoria a orario e lo programma. */
    fun aggiungiOrario(c: Context, quando: Long, testo: String): Ricordo {
        val r = Ricordo(System.currentTimeMillis(), quando, testo, null, false)
        scrivi(c, elenco(c) + r); programma(c, r); return r
    }

    /** Aggiunge un promemoria per luogo. Vero se l'avviso di prossimità è stato registrato (serve posizione precisa e in background). */
    fun aggiungiLuogo(c: Context, prefs: Prefs, luogo: String, testo: String): Pair<Ricordo, Boolean> {
        val r = Ricordo(System.currentTimeMillis(), 0, testo, luogo, false)
        scrivi(c, elenco(c) + r)
        return r to programma(c, r, prefs)
    }

    fun programma(c: Context, r: Ricordo, prefs: Prefs? = null): Boolean {
        if (r.scaduto) return false
        if (r.luogo == null) {
            val am = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val mostra = PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
            am.setAlarmClock(AlarmManager.AlarmClockInfo(r.quando, mostra), intentoOrario(c, r.id))
            return true
        }
        val p = prefs ?: Prefs(c)
        val (lat, lon) = p.posto(r.luogo) ?: return false
        if (!haPosizioneInSottofondo(c)) return false
        return try {
            @Suppress("DEPRECATION")
            (c.getSystemService(Context.LOCATION_SERVICE) as LocationManager).addProximityAlert(lat, lon, RAGGIO_M, -1L, intentoLuogo(c, r.id))
            true
        } catch (e: SecurityException) { false } catch (e: Exception) { false }
    }

    /** Dopo un riavvio del tablet gli allarmi sono spariti: si riprogrammano quelli ancora in attesa. */
    fun riprogramma(c: Context) { inAttesa(c).forEach { if (it.luogo == null && it.quando > System.currentTimeMillis()) programma(c, it) else if (it.luogo != null) programma(c, it) } }

    fun togli(c: Context, id: Long) {
        val l = elenco(c)
        l.firstOrNull { it.id == id }?.let { r ->
            if (r.luogo == null) (c.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(intentoOrario(c, id))
            else try { @Suppress("DEPRECATION") (c.getSystemService(Context.LOCATION_SERVICE) as LocationManager).removeProximityAlert(intentoLuogo(c, id)) } catch (e: Exception) { }
        }
        scrivi(c, l.filter { it.id != id })
    }

    /** Un promemoria è scaduto (o si è arrivati nel posto): lo si segna e si avvisa, con una notifica e con la card della home. */
    fun scade(c: Context, id: Long) {
        val l = elenco(c)
        val r = l.firstOrNull { it.id == id && !it.scaduto } ?: return
        scrivi(c, l.map { if (it.id == id) Ricordo(it.id, it.quando, it.testo, it.luogo, true) else it })
        if (r.luogo != null) try { @Suppress("DEPRECATION") (c.getSystemService(Context.LOCATION_SERVICE) as LocationManager).removeProximityAlert(intentoLuogo(c, id)) } catch (e: Exception) { }
        notifica(c, r)
        android.os.Handler(android.os.Looper.getMainLooper()).post { ascolto?.invoke() }
    }

    private fun notifica(c: Context, r: Ricordo) {
        if (android.os.Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannel(NotificationChannel(CANALE, "Promemoria", NotificationManager.IMPORTANCE_HIGH))
        val apri = PendingIntent.getActivity(c, 1, Intent(c, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        nm.notify(r.id.toInt(), Notification.Builder(c, CANALE).setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle("Promemoria").setContentText(r.testo).setContentIntent(apri).setAutoCancel(true).setCategory(Notification.CATEGORY_REMINDER).build())
    }
}

class PromemoriaReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        when (i.action) {
            Promemoria.AZIONE, Promemoria.AZIONE_LUOGO -> {
                // l'avviso di prossimità arriva sia in entrata sia in uscita: contano solo le entrate
                if (i.action == Promemoria.AZIONE_LUOGO && !i.getBooleanExtra(LocationManager.KEY_PROXIMITY_ENTERING, true)) return
                Promemoria.scade(c, i.getLongExtra(Promemoria.EXTRA_ID, -1))
            }
            Intent.ACTION_BOOT_COMPLETED -> Promemoria.riprogramma(c)
        }
    }
}
