package app.monos.telefono

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.os.Handler
import android.os.Looper

/**
 * «Trova il telefono» chiesto dal Tab: suona come una sveglia (si sente anche in silenzioso), al volume massimo della sveglia, per un minuto al massimo.
 * Si ferma dal Tab, dalla notifica («L'ho trovato») o da solo. Il volume della sveglia torna com'era.
 */
object Suoneria {
    private const val CANALE = "trova"
    private const val ID = 7
    private val ui = Handler(Looper.getMainLooper())
    private var lettore: MediaPlayer? = null
    private var volumePrima = -1

    fun avvia(c: Context) = ui.post { parti(c.applicationContext) }
    fun ferma(c: Context) = ui.post { smetti(c.applicationContext) }

    private fun parti(c: Context) {
        if (lettore != null) return
        val am = c.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        volumePrima = am.getStreamVolume(AudioManager.STREAM_ALARM)
        try { am.setStreamVolume(AudioManager.STREAM_ALARM, am.getStreamMaxVolume(AudioManager.STREAM_ALARM), 0) } catch (e: Exception) { }
        val suono = RingtoneManager.getActualDefaultRingtoneUri(c, RingtoneManager.TYPE_ALARM) ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
        lettore = try {
            MediaPlayer().apply {
                setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                setDataSource(c, suono); isLooping = true; prepare(); start()
            }
        } catch (e: Exception) { null }
        notifica(c)
        ui.postDelayed({ smetti(c) }, 60_000)
    }

    private fun smetti(c: Context) {
        ui.removeCallbacksAndMessages(null)
        lettore?.let { try { it.stop(); it.release() } catch (e: Exception) { } }
        lettore = null
        if (volumePrima >= 0) { try { (c.getSystemService(Context.AUDIO_SERVICE) as AudioManager).setStreamVolume(AudioManager.STREAM_ALARM, volumePrima, 0) } catch (e: Exception) { }; volumePrima = -1 }
        (c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(ID)
    }

    private fun notifica(c: Context) {
        val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannel(NotificationChannel(CANALE, "Trova il telefono", NotificationManager.IMPORTANCE_HIGH).apply { setSound(null, null) })
        val stop = PendingIntent.getBroadcast(c, 0, Intent(c, FermaSuoneria::class.java), PendingIntent.FLAG_IMMUTABLE)
        try {
            nm.notify(ID, Notification.Builder(c, CANALE).setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle("MONOS: ti sto cercando").setContentText("Il Tab ha chiesto di far squillare il telefono")
                .setContentIntent(stop).addAction(Notification.Action.Builder(null, "L'ho trovato", stop).build())
                .setOngoing(true).setCategory(Notification.CATEGORY_ALARM).build())
        } catch (e: SecurityException) { }     // senza il permesso delle notifiche suona lo stesso: si ferma dal Tab o da solo dopo un minuto
    }
}

class FermaSuoneria : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) { Suoneria.ferma(c) }
}
