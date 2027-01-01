package app.monos.telefono

import android.app.Notification
import android.app.NotificationManager
import android.app.RemoteInput
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import app.monos.ponte.Msg

/** Legge le notifiche del telefono e le passa al Tab. Quelle da non inoltrare (musica, avanzamenti, servizi, mute) restano qui. */
class NotificheTelefono : NotificationListenerService() {
    override fun onListenerConnected() {
        istanza = this
        Collegamento.avvia(applicationContext)
    }

    override fun onListenerDisconnected() { if (istanza === this) istanza = null }

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (!Impostazioni(this).inoltra) return
        val m = converti(this, sbn, try { currentRanking } catch (e: Exception) { null })
        if (m != null) Collegamento.invia(m)
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification) {
        Collegamento.invia(Msg.Tolta(sbn.key))
        if (sbn.notification?.category == Notification.CATEGORY_CALL) Chiamate.nomeDallaNotifica(null)
    }

    companion object {
        @Volatile var istanza: NotificheTelefono? = null

        fun converti(ctx: Context, sbn: StatusBarNotification, ranking: RankingMap?): Msg.Notifica? {
            if (sbn.packageName == ctx.packageName) return null
            val n = sbn.notification ?: return null
            // le chiamate le segue Chiamate (stato vero di Android); qui si usa solo il nome che la telefonata mostra
            if (n.category == Notification.CATEGORY_CALL) { Chiamate.nomeDallaNotifica(n.extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()); return null }
            val vietati = Notification.FLAG_ONGOING_EVENT or Notification.FLAG_GROUP_SUMMARY or Notification.FLAG_FOREGROUND_SERVICE
            if (n.flags and vietati != 0) return null
            when (n.category) {
                Notification.CATEGORY_TRANSPORT, Notification.CATEGORY_PROGRESS, Notification.CATEGORY_SERVICE, Notification.CATEGORY_STATUS, Notification.CATEGORY_SYSTEM -> return null
            }
            if (ranking != null) {
                val r = Ranking()
                if (ranking.getRanking(sbn.key, r) && r.importance <= NotificationManager.IMPORTANCE_LOW) return null
            }
            val e = n.extras
            val titolo = e.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty().trim()
            val testo = (e.getCharSequence(Notification.EXTRA_TEXT) ?: e.getCharSequence(Notification.EXTRA_BIG_TEXT))?.toString().orEmpty().trim()
            if (titolo.isEmpty() && testo.isEmpty()) return null
            val app = try { ctx.packageManager.getApplicationLabel(ctx.packageManager.getApplicationInfo(sbn.packageName, 0)).toString() } catch (x: Exception) { sbn.packageName }
            val imp = Impostazioni(ctx)
            imp.vista(sbn.packageName, app)
            if (sbn.packageName in imp.escluse) return null
            return Msg.Notifica(sbn.key, sbn.packageName, app, titolo, testo, if (sbn.postTime > 0) sbn.postTime else System.currentTimeMillis(), rispondibile(n) != null)
        }

        /** L'azione «rispondi» della notifica: quella con un campo di testo. */
        private fun rispondibile(n: Notification): Notification.Action? {
            val a = n.actions?.filter { it.remoteInputs?.isNotEmpty() == true }.orEmpty()
            return a.firstOrNull { it.semanticAction == Notification.Action.SEMANTIC_ACTION_REPLY } ?: a.firstOrNull()
        }

        fun istantanea(): List<Msg.Notifica> {
            val s = istanza ?: return emptyList()
            val ctx = s.applicationContext
            if (!Impostazioni(ctx).inoltra) return emptyList()
            return try {
                val r = s.currentRanking
                s.activeNotifications.mapNotNull { converti(ctx, it, r) }.sortedBy { it.quando }.takeLast(20)
            } catch (e: Exception) { emptyList() }
        }

        /** Scrive la risposta nel campo di testo della notifica, come farebbe la persona dal telefono. `false` se la notifica non c'è più o non si può rispondere. */
        fun rispondi(ctx: Context, chiave: String, testo: String): Boolean {
            val s = istanza ?: return false
            if (testo.isBlank()) return false
            val sbn = try { s.getActiveNotifications(arrayOf(chiave)).firstOrNull() } catch (e: Exception) { null } ?: return false
            val azione = rispondibile(sbn.notification) ?: return false
            val campi = azione.remoteInputs ?: return false
            return try {
                val intent = Intent().addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
                val dati = Bundle().also { b -> campi.forEach { b.putCharSequence(it.resultKey, testo) } }
                RemoteInput.addResultsToIntent(campi, intent, dati)
                azione.actionIntent.send(ctx, 0, intent)
                true
            } catch (e: Exception) { false }
        }
    }
}
