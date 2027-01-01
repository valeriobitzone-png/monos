package app.monos.launcher

import android.Manifest
import android.app.Activity
import android.app.ActivityManager
import androidx.appcompat.app.AlertDialog
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import android.app.NotificationManager
import android.app.SearchManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.net.Uri
import android.os.CountDownTimer
import android.os.Handler
import android.os.Looper
import android.provider.AlarmClock
import android.provider.CalendarContract
import android.provider.ContactsContract
import android.provider.ContactsContract.CommonDataKinds.Phone
import android.provider.MediaStore
import android.provider.Settings
import android.telephony.TelephonyManager
import android.view.KeyEvent
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

class Contatto(val nome: String, val numero: String)

/** Le note: restano in un file sul tablet, non vanno da nessuna parte. */
class Note(private val ctx: Context) {
    class Voce(val quando: Long, val testo: String)
    private val file get() = java.io.File(ctx.filesDir, "note.json")

    fun elenco(): List<Voce> = try {
        val a = JSONArray(file.readText())
        (0 until a.length()).map { a.getJSONObject(it).let { o -> Voce(o.getLong("t"), o.getString("x")) } }.sortedByDescending { it.quando }
    } catch (e: Exception) { emptyList() }

    private fun scrivi(l: List<Voce>) {
        val a = JSONArray(); l.forEach { a.put(JSONObject().put("t", it.quando).put("x", it.testo)) }
        file.writeText(a.toString())
    }

    fun aggiungi(testo: String) { scrivi(elenco() + Voce(System.currentTimeMillis(), testo)) }
    fun togli(quando: Long) { scrivi(elenco().filter { it.quando != quando }) }
    fun cerca(chiave: String): List<Voce> { val k = App.semplifica(chiave); return elenco().filter { k.isEmpty() || App.semplifica(it.testo).contains(k) } }
}

/** Quello che serve alle azioni dalla schermata principale (schede, modalità, voce). */
interface Ospite {
    fun mostraMeteo(luogo: String?)
    fun mostraImpegni(giorno: Int)
    fun mostraFoto(giorno: Int)
    fun mostraDetto(titolo: String?, testo: String, leggi: Boolean)
    fun leggiNotifiche(riassunto: Boolean)
    fun buongiorno()
    fun modalita(auto: Boolean?, comodino: Boolean?)
    fun espressione(nome: String)
    fun aggiornaPromemoria()
    fun rispondi(chi: String, testo: String?)
    fun trovaTelefono()
    fun gemini(domanda: String)
}

/**
 * Esegue i comandi. Ogni esito è vero: se qualcosa non c'è (contatto, app, permesso, servizio) lo si dice, non si finge.
 * Chiamate e messaggi: la chiamata parte da sola solo se il tablet ha una SIM pronta e il permesso; il messaggio WhatsApp parte da solo solo
 * con l'Accessibilità attiva, dopo un'anteprima di 3 secondi che si annulla con un tocco o dicendo «no».
 */
class Azioni(private val act: Activity, private val apps: Apps, private val feedback: Feedback, private val note: Note, private val prefs: Prefs) {
    companion object {
        const val RICHIESTA_CONTATTI = 10
        const val RICHIESTA_CALENDARIO = 12
        const val RICHIESTA_CHIAMATA = 13
        const val RICHIESTA_POSIZIONE = 14
        const val RICHIESTA_FOTO = 15
        const val RICHIESTA_NOTIFICHE_POST = 16
        const val RICHIESTA_POSIZIONE_SOTTOFONDO = 17
        private const val SECONDI_ANTEPRIMA = 3
    }

    lateinit var ospite: Ospite
    private val ui = Handler(Looper.getMainLooper())
    private val esecutore = Executors.newSingleThreadExecutor()
    private var inAttesa: Comando? = null
    private var anteprima: AlertDialog? = null
    private var conto: CountDownTimer? = null
    private val ascolto by lazy { Ascolto(act) }

    private fun dire(t: String) { Toast.makeText(act, t, Toast.LENGTH_LONG).show() }
    private fun errore(t: String) { feedback.suona("errore"); dire(t) }
    private fun ok(t: String? = null) { feedback.suona("consenso"); ospite.espressione("felice"); t?.let { dire(it) } }

    private fun avvia(i: Intent, mancante: String): Boolean = try {
        act.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true
    } catch (e: ActivityNotFoundException) { errore(mancante); false } catch (e: SecurityException) { errore(mancante); false }

    fun esegui(c: Comando) {
        when (c) {
            is Comando.Chiama -> contatto(c, c.chi) { chiama(it) }
            is Comando.WhatsApp -> contatto(c, c.chi) { whatsapp(it, c.messaggio, c.invia) }
            is Comando.Vocale -> contatto(c, c.chi) { vocale(it) }
            is Comando.Naviga -> naviga(c.luogo)
            is Comando.Timer -> if (avvia(Intent(AlarmClock.ACTION_SET_TIMER).putExtra(AlarmClock.EXTRA_LENGTH, c.secondi).putExtra(AlarmClock.EXTRA_MESSAGE, "MONOS").putExtra(AlarmClock.EXTRA_SKIP_UI, false), "Nessuna app orologio per il timer")) ok()
            is Comando.Sveglia -> if (avvia(Intent(AlarmClock.ACTION_SET_ALARM).putExtra(AlarmClock.EXTRA_HOUR, c.ora).putExtra(AlarmClock.EXTRA_MINUTES, c.minuti).putExtra(AlarmClock.EXTRA_MESSAGE, "MONOS").putExtra(AlarmClock.EXTRA_SKIP_UI, false), "Nessuna app orologio per la sveglia")) ok()
            is Comando.Nota -> { note.aggiungi(c.testo); ok("Nota salvata") }
            is Comando.CercaNota -> cercaNota(c.chiave)
            Comando.MostraNote -> mostraNote(note.elenco(), "Note")
            Comando.Agenda -> agenda()
            is Comando.Impegni -> ospite.mostraImpegni(c.giorno)
            is Comando.Meteo -> ospite.mostraMeteo(c.luogo)
            is Comando.Musica -> musica(c.azione)
            is Comando.Spotify -> spotify(c.cosa)
            is Comando.Web -> web(c.ricerca)
            is Comando.CreaContatto -> creaContatto(c)
            is Comando.Volume -> volume(c)
            is Comando.Luminosita -> luminosita(c)
            is Comando.NonDisturbare -> nonDisturbare(c.attiva)
            Comando.Fotocamera -> if (avvia(Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA), "Nessuna fotocamera")) feedback.suona("apri")
            is Comando.Foto -> foto(c)
            is Comando.Scrivi -> scrivi(c.testo)
            is Comando.Vivavoce -> vivavoce()
            is Comando.ChiudiApp -> chiudiApp(c.nome)
            is Comando.Wifi -> interruttore("wi-fi", c.attiva, if (android.os.Build.VERSION.SDK_INT >= 29) Settings.Panel.ACTION_WIFI else Settings.ACTION_WIFI_SETTINGS)
            is Comando.Bluetooth -> interruttore("bluetooth", c.attiva, Settings.ACTION_BLUETOOTH_SETTINGS)
            is Comando.CollegaBluetooth -> collegaBluetooth(c.nome)
            is Comando.Promemoria -> promemoria(c)
            is Comando.PromemoriaLuogo -> promemoriaLuogo(c)
            Comando.MostraPromemoria -> mostraPromemoria()
            is Comando.ImpostaPosto -> segnaPosto(c.nome, c.nome.replaceFirstChar { it.uppercase() } + " segnato qui", c)
            Comando.HoParcheggiato -> segnaPosto("parcheggio", "Parcheggio segnato qui", c)
            Comando.DoveParcheggiato -> doveParcheggiato()
            Comando.LeggiNotifiche -> ospite.leggiNotifiche(false)
            Comando.Riassunto -> ospite.leggiNotifiche(true)
            Comando.Buongiorno -> ospite.buongiorno()
            is Comando.ModoAuto -> ospite.modalita(c.attiva, null)
            is Comando.Comodino -> ospite.modalita(null, c.attiva)
            is Comando.Rispondi -> ospite.rispondi(c.chi, c.testo)
            Comando.TrovaTelefono -> ospite.trovaTelefono()
            is Comando.Gemini -> ospite.gemini(c.domanda)
        }
    }

    // ---------- contatti ----------
    /** Nome → numero. Serve il permesso dei contatti, chiesto solo quando serve davvero. */
    private fun contatto(c: Comando, chi: String, poi: (Contatto) -> Unit) {
        Comandi.comeNumero(chi)?.let { poi(Contatto(chi, it)); return }
        if (act.checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
            inAttesa = c
            act.requestPermissions(arrayOf(Manifest.permission.READ_CONTACTS), RICHIESTA_CONTATTI)
            return
        }
        esecutore.execute {
            val trovati = cercaContatti(chi)
            ui.post {
                when {
                    trovati.isEmpty() -> errore("Nessun contatto «$chi»")
                    trovati.size == 1 -> poi(trovati[0])
                    else -> MaterialAlertDialogBuilder(act).setTitle("Chi?")
                        .setItems(trovati.map { "${it.nome} · ${it.numero}" }.toTypedArray()) { _, i -> poi(trovati[i]) }.show()
                }
            }
        }
    }

    private fun cercaContatti(chi: String): List<Contatto> {
        val k = App.semplifica(chi).split(' ').filter { it.isNotEmpty() }
        if (k.isEmpty()) return emptyList()
        val tutti = ArrayList<Contatto>()
        act.contentResolver.query(Phone.CONTENT_URI, arrayOf(Phone.DISPLAY_NAME, Phone.NUMBER), null, null, Phone.DISPLAY_NAME)?.use { cur ->
            while (cur.moveToNext() && tutti.size < 5000) tutti.add(Contatto(cur.getString(0) ?: "", cur.getString(1) ?: ""))
        }
        val unici = tutti.distinctBy { it.nome + it.numero.filter { c -> c.isDigit() } }
        val esatti = unici.filter { App.semplifica(it.nome) == k.joinToString(" ") }
        if (esatti.isNotEmpty()) return esatti.take(6)
        return unici.filter { val n = App.semplifica(it.nome); k.all { p -> n.contains(p) } }.take(6)
    }

    /** Da chiamare quando il sistema risponde alla richiesta di un permesso. */
    fun permesso(richiesta: Int, concesso: Boolean) {
        val c = inAttesa; inAttesa = null
        when (richiesta) {
            RICHIESTA_CONTATTI -> if (concesso && c != null) esegui(c) else if (!concesso) errore("Senza il permesso dei contatti posso usare solo numeri")
            RICHIESTA_CHIAMATA -> if (c != null) { if (concesso) esegui(c) else if (c is Comando.Chiama) contatto(c, c.chi) { composizione(it) } }
            RICHIESTA_POSIZIONE -> if (concesso && c != null) esegui(c) else if (!concesso) errore("Senza la posizione non posso segnare il posto")
            RICHIESTA_FOTO -> if (concesso && c is Comando.Foto) esegui(c) else if (!concesso) errore("Senza il permesso delle foto non posso mostrarle")
            RICHIESTA_NOTIFICHE_POST -> if (c != null) esegui(c)
            RICHIESTA_POSIZIONE_SOTTOFONDO -> if (c != null) esegui(c)
        }
    }

    // ---------- chiamate e messaggi ----------
    private fun simPronta(): Boolean {
        if (!act.packageManager.hasSystemFeature(PackageManager.FEATURE_TELEPHONY)) return false
        val tm = act.getSystemService(Context.TELEPHONY_SERVICE) as TelephonyManager
        return tm.simState == TelephonyManager.SIM_STATE_READY
    }

    private fun composizione(c: Contatto) {
        if (!avvia(Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + Uri.encode(c.numero))), "")) {
            // nessuna app telefono (tablet senza SIM): la chat WhatsApp permette di chiamare da lì
            dire("Questo tablet non ha un telefono: apro la chat WhatsApp di ${c.nome}"); whatsapp(c, null, false)
        }
    }

    /** Con una SIM pronta e il permesso la chiamata parte; senza SIM si apre la tastiera (o la chat WhatsApp se non c'è nemmeno quella). */
    private fun chiama(c: Contatto) {
        if (!simPronta()) { composizione(c); return }
        if (act.checkSelfPermission(Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED) {
            inAttesa = Comando.Chiama(c.numero)
            act.requestPermissions(arrayOf(Manifest.permission.CALL_PHONE), RICHIESTA_CHIAMATA); return
        }
        if (avvia(Intent(Intent.ACTION_CALL, Uri.parse("tel:" + Uri.encode(c.numero))), "Impossibile avviare la chiamata")) feedback.suona("apri")
    }

    private fun linkWhatsApp(numero: String, messaggio: String?): Uri {
        var cifre = numero.filter { it.isDigit() }
        if (numero.startsWith("00")) cifre = cifre.drop(2)
        else if (!numero.startsWith("+") && Locale.getDefault().country == "IT" && cifre.length in 9..10 && cifre.startsWith("3")) cifre = "39$cifre"
        return Uri.parse("https://wa.me/$cifre" + (messaggio?.let { "?text=" + Uri.encode(it) } ?: ""))
    }

    private fun apriWhatsApp(c: Contatto, messaggio: String?): Boolean {
        val uri = linkWhatsApp(c.numero, messaggio)
        for (pacchetto in listOf("com.whatsapp", "com.whatsapp.w4b")) {
            try { act.startActivity(Intent(Intent.ACTION_VIEW, uri).setPackage(pacchetto).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true } catch (e: ActivityNotFoundException) { }
        }
        errore("WhatsApp non è installato su questo tablet"); return false
    }

    private fun whatsapp(c: Contatto, messaggio: String?, invia: Boolean) {
        if (!invia || messaggio == null) { apriWhatsApp(c, messaggio); return }
        if (!AccessibilitaService.pronto()) {
            if (apriWhatsApp(c, messaggio)) dire("Messaggio pronto: premi tu Invia (attiva l'Accessibilità per farlo fare a MONOS)")
            return
        }
        anteprimaInvio(c, messaggio)
    }

    /** Per 3 secondi si vede a chi va e che cosa dice; un tocco su «Annulla» o dire «no» lo ferma. Poi apre la chat, scrive e preme Invia. */
    private fun anteprimaInvio(c: Contatto, messaggio: String) {
        anteprima?.dismiss(); conto?.cancel(); ascolto.ferma()
        fun testo(s: Int) = "A: ${c.nome}\\n«$messaggio»\\n\\nParte tra $s…".replace("\\n", "\n")
        val d = MaterialAlertDialogBuilder(act).setTitle("Invio WhatsApp").setMessage(testo(SECONDI_ANTEPRIMA))
            .setNegativeButton("Annulla") { _, _ -> fermaAnteprima(); feedback.suona("rifiuto") }.setCancelable(true).create()
        d.setOnCancelListener { fermaAnteprima() }
        anteprima = d; d.show(); feedback.suona("richiesta")
        conto = object : CountDownTimer(SECONDI_ANTEPRIMA * 1000L, 1000) {
            override fun onTick(rimasti: Long) { d.setMessage(testo(((rimasti + 999) / 1000).toInt())) }
            override fun onFinish() {
                if (anteprima !== d) return
                fermaAnteprima(); d.dismiss()
                if (apriWhatsApp(c, messaggio)) AccessibilitaService.inviaWhatsApp { riuscito ->
                    if (riuscito) ok("Messaggio inviato a ${c.nome}") else errore("Non trovo il pulsante Invia: premilo tu")
                }
            }
        }.start()
        if (act.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED && ascolto.disponibile) {
            ascolto.unaFrase { frase ->
                if (anteprima === d && frase != null && Regex("\\b(no|annulla|ferma|stop|aspetta)\\b", RegexOption.IGNORE_CASE).containsMatchIn(frase)) { fermaAnteprima(); d.dismiss(); feedback.suona("rifiuto") }
            }
        }
    }

    private fun fermaAnteprima() { conto?.cancel(); conto = null; anteprima = null; ascolto.ferma() }

    private fun vocale(c: Contatto) {
        if (!apriWhatsApp(c, null)) return
        if (!AccessibilitaService.pronto()) { dire("Tieni premuto il microfono (attiva l'Accessibilità per farlo fare a MONOS)"); return }
        AccessibilitaService.vocaleWhatsApp { riuscito -> if (riuscito) ok("Sto registrando: premi il lucchetto o invia quando hai finito") else errore("Non trovo il pulsante del vocale") }
    }

    // ---------- singoli comandi ----------
    private fun naviga(luogo: String) {
        val q = Uri.encode(luogo)
        try {
            act.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("google.navigation:q=$q")).setPackage("com.google.android.apps.maps").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: ActivityNotFoundException) {
            avvia(Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=$q")), "Nessuna app di mappe")
        }
    }

    private fun agenda() {
        try {
            act.startActivity(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_CALENDAR).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: ActivityNotFoundException) {
            avvia(Intent(Intent.ACTION_VIEW, CalendarContract.CONTENT_URI.buildUpon().appendPath("time").build()), "Nessuna app calendario")
        }
    }

    private fun web(ricerca: String) {
        try { act.startActivity(Intent(Intent.ACTION_WEB_SEARCH).putExtra(SearchManager.QUERY, ricerca).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
        catch (e: ActivityNotFoundException) { avvia(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/search?q=" + Uri.encode(ricerca))), "Nessun browser") }
    }

    /** Se c'è un lettore con accesso alle notifiche si comanda lui; altrimenti il tasto multimediale del sistema (nessun permesso). */
    private fun musica(a: AzioneMusica) {
        if (Musica.comanda(a)) return
        val codice = when (a) { AzioneMusica.PLAY -> KeyEvent.KEYCODE_MEDIA_PLAY; AzioneMusica.PAUSA -> KeyEvent.KEYCODE_MEDIA_PAUSE; AzioneMusica.AVANTI -> KeyEvent.KEYCODE_MEDIA_NEXT; AzioneMusica.INDIETRO -> KeyEvent.KEYCODE_MEDIA_PREVIOUS }
        val am = act.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        am.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, codice)); am.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_UP, codice))
    }

    /** Apre Spotify sulla ricerca/playlist chiesta e la fa partire; se Spotify manca, lo dice. */
    private fun spotify(cosa: String) {
        val i = Intent(MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH).setPackage("com.spotify.music")
            .putExtra(MediaStore.EXTRA_MEDIA_FOCUS, "vnd.android.cursor.item/*").putExtra(SearchManager.QUERY, cosa)
        try { act.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); feedback.suona("apri"); return } catch (e: ActivityNotFoundException) { }
        if (avvia(Intent(Intent.ACTION_VIEW, Uri.parse("spotify:search:" + Uri.encode(cosa))).setPackage("com.spotify.music"), "Spotify non è installato su questo tablet")) feedback.suona("apri")
    }

    private fun creaContatto(c: Comando.CreaContatto) {
        val i = Intent(ContactsContract.Intents.Insert.ACTION).setType(ContactsContract.RawContacts.CONTENT_TYPE)
            .putExtra(ContactsContract.Intents.Insert.NAME, c.nome)
        c.numero?.let { i.putExtra(ContactsContract.Intents.Insert.PHONE, it) }
        if (avvia(i, "Nessuna app Contatti")) feedback.suona("apri")
    }

    private fun volume(c: Comando.Volume) {
        val am = act.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        val nuovo = when {
            c.muto -> 0
            c.livello != null -> Math.round(max * c.livello / 100f)
            else -> (am.getStreamVolume(AudioManager.STREAM_MUSIC) + c.delta * maxOf(1, Math.round(max / 8f))).coerceIn(0, max)
        }
        try { am.setStreamVolume(AudioManager.STREAM_MUSIC, nuovo, AudioManager.FLAG_SHOW_UI); ok() } catch (e: SecurityException) { errore("Android non mi lascia cambiare il volume adesso") }
    }

    private fun luminosita(c: Comando.Luminosita) {
        if (!Settings.System.canWrite(act)) {
            dire("Serve il permesso di modificare le impostazioni di sistema: attivalo per MONOS e ripeti")
            avvia(Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, Uri.parse("package:" + act.packageName)), "Impossibile aprire le impostazioni"); return
        }
        val r = act.contentResolver
        val ora = Settings.System.getInt(r, Settings.System.SCREEN_BRIGHTNESS, 128)
        val nuova = (if (c.livello != null) c.livello * 255 / 100 else ora + c.delta * 51).coerceIn(5, 255)
        Settings.System.putInt(r, Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL)
        Settings.System.putInt(r, Settings.System.SCREEN_BRIGHTNESS, nuova); ok()
    }

    private fun nonDisturbare(attiva: Boolean) {
        val nm = act.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (!nm.isNotificationPolicyAccessGranted) {
            dire("Serve l'accesso a «Non disturbare» per MONOS: attivalo e ripeti")
            avvia(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS), "Impossibile aprire le impostazioni"); return
        }
        nm.setInterruptionFilter(if (attiva) NotificationManager.INTERRUPTION_FILTER_PRIORITY else NotificationManager.INTERRUPTION_FILTER_ALL); ok()
    }

    private fun foto(c: Comando.Foto) {
        if (c.giorno == null) {
            try { act.startActivity(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_GALLERY).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
            catch (e: ActivityNotFoundException) { avvia(Intent(Intent.ACTION_VIEW, MediaStore.Images.Media.EXTERNAL_CONTENT_URI), "Nessuna galleria") }
            return
        }
        val permesso = if (android.os.Build.VERSION.SDK_INT >= 33) Manifest.permission.READ_MEDIA_IMAGES else Manifest.permission.READ_EXTERNAL_STORAGE
        if (act.checkSelfPermission(permesso) != PackageManager.PERMISSION_GRANTED) { inAttesa = c; act.requestPermissions(arrayOf(permesso), RICHIESTA_FOTO); return }
        ospite.mostraFoto(c.giorno)
    }

    private fun scrivi(testo: String) {
        if (!AccessibilitaService.pronto()) { errore("Per scrivere nei campi serve l'Accessibilità: attivala dalle impostazioni di MONOS"); return }
        if (AccessibilitaService.scrivi(testo)) ok() else errore("Nessun campo di testo selezionato (o è un campo password)")
    }

    private fun vivavoce() {
        if (!AccessibilitaService.pronto()) { errore("Per il vivavoce serve l'Accessibilità: attivala dalle impostazioni di MONOS"); return }
        if (AccessibilitaService.vivavoce()) ok() else errore("Non trovo il pulsante del vivavoce: la chiamata è in corso?")
    }

    private fun chiudiApp(nome: String) {
        val k = App.semplifica(nome)
        val app = apps.carica().firstOrNull { it.chiave == k } ?: apps.carica().firstOrNull { it.chiave.contains(k) }
        if (app == null) { errore("Nessuna app «$nome»"); return }
        try { (act.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).killBackgroundProcesses(app.componente.packageName) } catch (e: Exception) { }
        if (!AccessibilitaService.pronto()) { dire("${app.nome}: fermata in secondo piano. Per toglierla dalle recenti serve l'Accessibilità"); return }
        AccessibilitaService.chiudiApp(app.nome) { riuscito -> if (riuscito) ok("${app.nome} chiusa") else dire("${app.nome} fermata, ma non l'ho trovata nelle recenti") }
    }

    private fun interruttore(parola: String, acceso: Boolean, pannello: String) {
        if (AccessibilitaService.pronto()) {
            AccessibilitaService.interruttoreRapido(parola, acceso) { riuscito ->
                if (riuscito) ok() else { dire("Non trovo l'interruttore nel pannello rapido: apro le impostazioni"); avvia(Intent(pannello), "Impossibile aprire le impostazioni") }
            }
        } else { dire("Android non permette di farlo da sola: tocca l'interruttore"); avvia(Intent(pannello), "Impossibile aprire le impostazioni") }
    }

    private fun collegaBluetooth(nome: String) {
        if (!avvia(Intent(Settings.ACTION_BLUETOOTH_SETTINGS), "Impossibile aprire il Bluetooth")) return
        if (!AccessibilitaService.pronto()) { dire("Tocca «$nome» nell'elenco (con l'Accessibilità lo farei io)"); return }
        AccessibilitaService.toccaDispositivo(nome) { riuscito -> if (riuscito) ok() else dire("Non trovo «$nome» tra i dispositivi abbinati") }
    }

    // ---------- note, promemoria, posti ----------
    private fun cercaNota(chiave: String) {
        val l = note.cerca(chiave)
        if (l.isEmpty()) dire(if (chiave.isEmpty()) "Nessuna nota" else "Nessuna nota su «$chiave»") else mostraNote(l, if (chiave.isEmpty()) "Note" else "Note su «$chiave»")
    }

    private fun mostraNote(l: List<Note.Voce>, titolo: String) {
        if (l.isEmpty()) { dire("Nessuna nota"); return }
        val f = SimpleDateFormat("d MMM HH:mm", Locale.getDefault())
        MaterialAlertDialogBuilder(act).setTitle(titolo)
            .setItems(l.map { "${f.format(Date(it.quando))} · ${it.testo}" }.toTypedArray()) { _, i ->
                MaterialAlertDialogBuilder(act).setMessage(l[i].testo).setPositiveButton("Chiudi", null)
                    .setNegativeButton("Togli") { _, _ -> note.togli(l[i].quando); feedback.suona("rifiuto") }.show()
            }.setPositiveButton("Chiudi", null).show()
    }

    private fun chiediNotifichePost(c: Comando): Boolean {
        if (android.os.Build.VERSION.SDK_INT >= 33 && act.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED && inAttesa == null) {
            inAttesa = c; act.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), RICHIESTA_NOTIFICHE_POST); return true
        }
        return false
    }

    private var postRichiesto = false
    private fun promemoria(c: Comando.Promemoria) {
        val adesso = System.currentTimeMillis()
        val quando = c.traSecondi?.let { adesso + it * 1000L } ?: Comandi.prossimaOra(adesso, c.ora ?: 0, c.minuti, c.domani)
        // il permesso delle notifiche si chiede una sola volta; i promemoria funzionano comunque (card nella home)
        if (!postRichiesto && chiediNotifichePost(c)) { postRichiesto = true; return }
        Promemoria.aggiungiOrario(act, quando, c.testo)
        ospite.aggiornaPromemoria()
        ok("Promemoria alle " + SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date(quando)))
    }

    private fun promemoriaLuogo(c: Comando.PromemoriaLuogo) {
        val nome = if (c.luogo == "lavoro") "ufficio" else c.luogo
        if (prefs.posto(nome) == null) { errore("Non so dov'è «$nome»: vai lì e di' «segna $nome qui»"); return }
        if (act.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            inAttesa = c; act.requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION), RICHIESTA_POSIZIONE); return
        }
        val (_, registrato) = Promemoria.aggiungiLuogo(act, prefs, nome, c.testo)
        ospite.aggiornaPromemoria()
        if (registrato) ok("Ti avviso quando arrivi a $nome")
        else {
            dire("Salvato, ma per avvisarti arrivando serve la posizione «sempre» per MONOS: nelle impostazioni dell'app scegli Autorizzazioni › Posizione › Sempre")
            avvia(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + act.packageName)), "")
        }
    }

    private fun mostraPromemoria() {
        val l = Promemoria.inAttesa(act)
        if (l.isEmpty()) { dire("Nessun promemoria in attesa"); return }
        val f = SimpleDateFormat("EEE d MMM HH:mm", Locale.getDefault())
        MaterialAlertDialogBuilder(act).setTitle("Promemoria")
            .setItems(l.map { (if (it.luogo != null) "Arrivando a ${it.luogo}" else f.format(Date(it.quando))) + " · " + it.testo }.toTypedArray()) { _, i ->
                MaterialAlertDialogBuilder(act).setMessage(l[i].testo).setPositiveButton("Chiudi", null)
                    .setNegativeButton("Togli") { _, _ -> Promemoria.togli(act, l[i].id); ospite.aggiornaPromemoria(); feedback.suona("rifiuto") }.show()
            }.setPositiveButton("Chiudi", null).show()
    }

    private fun segnaPosto(nome: String, messaggio: String, c: Comando) {
        if (act.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            inAttesa = c; act.requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION), RICHIESTA_POSIZIONE); return
        }
        val p = Meteo.posizione(act)
        if (p == null) { errore("Il tablet non conosce la posizione adesso: accendi la posizione e riprova"); return }
        prefs.salvaPosto(nome, p.latitude, p.longitude); ok(messaggio)
    }

    private fun doveParcheggiato() {
        val p = prefs.posto("parcheggio")
        if (p == null) { errore("Non hai segnato dove hai parcheggiato: di' «ho parcheggiato qui» quando scendi"); return }
        naviga("${p.first},${p.second}")
    }

    fun chiudi() { fermaAnteprima(); esecutore.shutdown() }
}
