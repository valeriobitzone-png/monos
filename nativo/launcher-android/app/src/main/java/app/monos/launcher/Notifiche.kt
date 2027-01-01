package app.monos.launcher

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.os.Handler
import android.os.Looper
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/** Una notifica come la mostra la home. Nulla di questo si salva né esce dal tablet: vive in memoria finché la notifica esiste. */
class Fumetto(
    val chiave: String, val pacchetto: String, val titolo: String, val testo: String, val quando: Long,
    val apri: PendingIntent?, val cancellabile: Boolean, val sparisceAlTocco: Boolean,
    /** Notifica arrivata dal telefono via Bluetooth (non è del tablet): il tocco apre la risposta, non l'app. */
    val daTelefono: Boolean = false, val puoRispondere: Boolean = false, val chiamata: Boolean = false, val appTelefono: String = "",
    /** Per le notifiche del Tab: l'azione «rispondi» dell'app (campo di testo di Android), se c'è. */
    val azioneRisposta: Notification.Action? = null,
)

/**
 * Elenco vivo delle notifiche del tablet. Lo riempie il servizio di ascolto (che la persona attiva dalle impostazioni di Android)
 * e lo legge la home. Tutto sul filo principale.
 */
object Notifiche {
    private val ui = Handler(Looper.getMainLooper())
    private val voci = LinkedHashMap<String, Fumetto>()
    private var servizio: NotificationListenerService? = null
    private var proprio = ""

    /** Chiamata a ogni cambiamento: col fumetto nuovo se ne è arrivato uno, `null` se è solo cambiato l'elenco. */
    var ascolto: ((Fumetto?) -> Unit)? = null

    val collegato: Boolean get() = servizio != null
    fun elenco(): List<Fumetto> = voci.values.sortedByDescending { it.quando }

    /** Quali notifiche merita la home: messaggi, mail, avvisi. Non servizi in primo piano, avanzamenti, musica (ha la sua scheda), notifiche mute. */
    fun daSbn(sbn: StatusBarNotification, ranking: NotificationListenerService.RankingMap?, proprio: String): Fumetto? {
        if (sbn.packageName == proprio) return null
        val n = sbn.notification ?: return null
        val vietati = Notification.FLAG_ONGOING_EVENT or Notification.FLAG_GROUP_SUMMARY or Notification.FLAG_FOREGROUND_SERVICE
        if (n.flags and vietati != 0) return null
        when (n.category) {
            Notification.CATEGORY_TRANSPORT, Notification.CATEGORY_PROGRESS, Notification.CATEGORY_SERVICE, Notification.CATEGORY_STATUS -> return null
        }
        if (ranking != null) {
            val r = NotificationListenerService.Ranking()
            if (ranking.getRanking(sbn.key, r) && r.importance <= NotificationManager.IMPORTANCE_LOW) return null
        }
        val e = n.extras
        val titolo = e.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty().trim()
        val testo = (e.getCharSequence(Notification.EXTRA_TEXT) ?: e.getCharSequence(Notification.EXTRA_BIG_TEXT))?.toString().orEmpty().trim()
        if (titolo.isEmpty() && testo.isEmpty()) return null
        val risposta = n.actions?.filter { it.remoteInputs?.any { r -> r.allowFreeFormInput } == true }.orEmpty()
            .let { a -> (if (android.os.Build.VERSION.SDK_INT >= 28) a.firstOrNull { it.semanticAction == Notification.Action.SEMANTIC_ACTION_REPLY } else null) ?: a.firstOrNull() }
        return Fumetto(sbn.key, sbn.packageName, titolo, testo, if (sbn.postTime > 0) sbn.postTime else System.currentTimeMillis(),
            n.contentIntent, sbn.isClearable, n.flags and Notification.FLAG_AUTO_CANCEL != 0, puoRispondere = risposta != null, azioneRisposta = risposta)
    }

    fun collega(s: NotificationListenerService) {
        servizio = s; proprio = s.packageName
        ui.post {
            voci.entries.removeAll { !it.value.daTelefono }
            try { s.activeNotifications?.forEach { sbn -> daSbn(sbn, s.currentRanking, proprio)?.let { voci[it.chiave] = it } } } catch (e: Exception) { }
            ascolto?.invoke(null)
        }
    }

    fun scollega(s: NotificationListenerService) {
        if (servizio === s) servizio = null
        ui.post { voci.entries.removeAll { !it.value.daTelefono }; ascolto?.invoke(null) }
    }

    fun arrivata(sbn: StatusBarNotification) {
        val s = servizio ?: return
        val f = daSbn(sbn, try { s.currentRanking } catch (e: Exception) { null }, proprio)
        ui.post {
            if (f == null) { if (voci.remove(sbn.key) != null) ascolto?.invoke(null); return@post }
            val prima = voci[f.chiave]
            voci[f.chiave] = f
            ascolto?.invoke(if (prima == null || prima.testo != f.testo || prima.titolo != f.titolo) f else null)
        }
    }

    fun tolta(chiave: String) { ui.post { if (voci.remove(chiave) != null) ascolto?.invoke(null) } }

    // ---------- notifiche del telefono (Bluetooth) ----------
    /** Una notifica o una chiamata arrivata dal telefono. Stesso elenco delle notifiche del tablet, stessa home. */
    fun daTelefono(f: Fumetto) {
        ui.post {
            val prima = voci[f.chiave]
            voci[f.chiave] = f
            ascolto?.invoke(if (prima == null || prima.testo != f.testo || prima.titolo != f.titolo) f else null)
        }
    }

    /** Il telefono dice che la notifica non c'è più (o la chiamata è finita): sparisce anche qui. */
    fun toltaDaTelefono(chiave: String) { ui.post { if (voci.remove(chiave) != null) ascolto?.invoke(null) } }

    /** Il telefono si è scollegato: i suoi fumetti non hanno più senso (non si potrebbe rispondere). */
    fun scollegatoTelefono() { ui.post { if (voci.entries.removeAll { it.value.daTelefono }) ascolto?.invoke(null) } }

    /** Toglie la notifica anche dal sistema (solo quelle che la persona potrebbe togliere a mano). Per quelle del telefono: solo da qui, sul telefono restano. */
    fun togli(f: Fumetto) {
        if (f.daTelefono) { voci.remove(f.chiave); ascolto?.invoke(null); return }
        if (!f.cancellabile) return
        try { servizio?.cancelNotification(f.chiave) } catch (e: Exception) { }
        voci.remove(f.chiave); ascolto?.invoke(null)
    }

    fun togliTutte() {
        elenco().filter { it.cancellabile }.forEach { if (!it.daTelefono) try { servizio?.cancelNotification(it.chiave) } catch (e: Exception) { }; voci.remove(it.chiave) }
        ascolto?.invoke(null)
    }

    /**
     * Apre la notifica: prima la sua schermata (il PendingIntent dell'app, con il permesso di partire da qui che Android 14+ chiede a chi lo invia);
     * se non c'è o il sistema l'ha ritirata, apre comunque l'app interessata. `false` solo se non si riesce ad aprire nulla.
     */
    fun apri(ctx: android.content.Context, f: Fumetto): Boolean {
        val p = f.apri
        if (p != null) {
            try {
                val opzioni = if (android.os.Build.VERSION.SDK_INT >= 34)
                    android.app.ActivityOptions.makeBasic().apply { setPendingIntentBackgroundActivityStartMode(android.app.ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED) }.toBundle()
                else null
                p.send(ctx, 0, null, null, null, null, opzioni)
                if (f.sparisceAlTocco && f.cancellabile) try { servizio?.cancelNotification(f.chiave) } catch (e: Exception) { }
                return true
            } catch (e: PendingIntent.CanceledException) { voci.remove(f.chiave); ascolto?.invoke(null) } catch (e: Exception) { }
        }
        return try {
            val i = ctx.packageManager.getLaunchIntentForPackage(f.pacchetto)?.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK) ?: return false
            ctx.startActivity(i); true
        } catch (e: Exception) { false }
    }

    /**
     * Risponde a un fumetto: se viene dal telefono la risposta parte dal telefono (Bluetooth), se è del Tab si scrive nel campo «rispondi» della notifica,
     * come farebbe la persona. `false` se non è partita (telefono scollegato, notifica sparita, app senza risposta).
     */
    fun rispondi(ctx: android.content.Context, f: Fumetto, testo: String): Boolean {
        if (testo.isBlank()) return false
        if (f.daTelefono) {
            val ok = PonteTablet.invia(app.monos.ponte.Msg.Risposta(f.chiave.removePrefix("tel:"), testo))
            if (ok) togli(f)
            return ok
        }
        val a = f.azioneRisposta ?: return false
        val campi = a.remoteInputs ?: return false
        return try {
            val i = android.content.Intent().addFlags(android.content.Intent.FLAG_RECEIVER_FOREGROUND)
            val dati = android.os.Bundle().also { b -> campi.forEach { b.putCharSequence(it.resultKey, testo) } }
            android.app.RemoteInput.addResultsToIntent(campi, i, dati)
            a.actionIntent.send(ctx, 0, i)
            true
        } catch (e: Exception) { false }
    }

    /** I fumetti a cui si può rispondere, dal più recente. */
    fun rispondibili(): List<Fumetto> = elenco().filter { it.puoRispondere && !it.chiamata }

    fun nomeComponente(c: android.content.Context) = ComponentName(c, NotificheService::class.java)
}

/** Il servizio che Android avvia quando la persona gli dà l'accesso alle notifiche. Senza quell'accesso la home non mostra né notifiche né musica. */
class NotificheService : NotificationListenerService() {
    override fun onListenerConnected() {
        Notifiche.collega(this)
        PonteTablet.avvia(applicationContext)
        Musica.collega(this, Notifiche.nomeComponente(this))
    }

    override fun onListenerDisconnected() {
        Notifiche.scollega(this)
        Musica.scollega()
    }

    override fun onNotificationPosted(sbn: StatusBarNotification) = Notifiche.arrivata(sbn)

    override fun onNotificationRemoved(sbn: StatusBarNotification) = Notifiche.tolta(sbn.key)
}
