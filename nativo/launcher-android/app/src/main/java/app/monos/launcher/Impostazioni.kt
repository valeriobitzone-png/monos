package app.monos.launcher

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.ActivityManager
import android.app.AlarmManager
import androidx.appcompat.app.AlertDialog
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import android.app.KeyguardManager
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.ContactsContract
import android.provider.Settings
import android.speech.RecognizerIntent
import android.telecom.TelecomManager
import android.telephony.TelephonyManager
import android.text.Editable
import android.text.InputType
import android.text.TextWatcher
import android.text.format.DateFormat
import android.util.LruCache
import android.util.TypedValue
import android.view.Gravity
import android.view.GestureDetector
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.view.animation.DecelerateInterpolator
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.BaseAdapter
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.GridView
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.SeekBar
import com.google.android.material.materialswitch.MaterialSwitch
import android.widget.TextClock
import android.widget.TextView
import android.widget.Toast
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors
import kotlin.math.min

/** Il pannello delle impostazioni del launcher e le scelte che apre (telefono, Bluetooth dell'auto). Separato da MainActivity per tenerla leggibile. */

// ---------- impostazioni ----------
internal fun MainActivity.sezione(col: LinearLayout, titolo: String) { col.addView(testo(titolo, 14f, Temi.TESTO_2), LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(20) }) }

internal fun MainActivity.nota(col: LinearLayout, t: String) { col.addView(testo(t, 12f, Temi.TESTO_2).apply { maxLines = 5 }, LinearLayout.LayoutParams(-2, -2).apply { bottomMargin = dp(2) }) }

internal fun MainActivity.bottone(col: LinearLayout, t: String, f: () -> Unit): TextView = testo(t, 15f).apply {
    gravity = Gravity.CENTER; setPadding(dp(14), dp(13), dp(14), dp(13)); setTextColor(Temi.SU_TONALE); background = Temi.tonale(dp(24).toFloat()); setOnClickListener { f() }
}.also { col.addView(it, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) }) }

/** Interruttore: `cambia` deve applicare lui la preferenza (e chiedere i permessi); i cambi fatti dal codice non lo richiamano. */
internal fun MainActivity.interr(col: LinearLayout, t: String, valore: Boolean, cambia: (Boolean, MaterialSwitch) -> Unit): MaterialSwitch {
    val s = MaterialSwitch(this).apply {
        text = t; setTextColor(Temi.TESTO); isChecked = valore
        setOnCheckedChangeListener { b, on -> if (b.isPressed) cambia(on, this) }
    }
    col.addView(s, LinearLayout.LayoutParams(-1, dp(52)).apply { topMargin = dp(4) })
    return s
}

internal fun MainActivity.campo(col: LinearLayout, suggerimento: String, valore: String?): EditText = EditText(this).apply {
    hint = suggerimento; setHintTextColor(Temi.TESTO_2); setTextColor(Temi.TESTO); setSingleLine(); setText(valore.orEmpty())
    inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
    background = Temi.vetro(dp(20).toFloat()); setPadding(dp(16), dp(10), dp(16), dp(10)); setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
}.also { col.addView(it, LinearLayout.LayoutParams(-1, dp(48)).apply { topMargin = dp(8) }) }

internal fun MainActivity.apriImpostazioni() {
    if (pannello != null) return
    val velo = FrameLayout(this).apply { setBackgroundColor(0xCC000000.toInt()); setOnClickListener { chiudiPannello() } }
    val colonna = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(24), dp(20), dp(24), dp(24)) }
    val carta = ScrollView(this).apply { background = Temi.vetro(dp(28).toFloat(), 0, Temi.SUPERFICIE); isClickable = true }
    carta.addView(colonna)
    val larg = min(resources.displayMetrics.widthPixels - dp(48), dp(560))
    velo.addView(carta, FrameLayout.LayoutParams(larg, -2, Gravity.CENTER))

    colonna.addView(testo("Impostazioni", 26f, Temi.TESTO, true))

    // --- MONOS: colore, aspetto, forma degli occhi
    sezione(colonna, "Colore della tuta")
    val riga = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
    val cerchi = ArrayList<View>()
    fun segna() { cerchi.forEachIndexed { i, v -> (v.background as GradientDrawable).setStroke(if (i == prefs.tema) dp(3) else dp(1), if (i == prefs.tema) Temi.TESTO else 0x55FFFFFF) } }
    Temi.tutti.forEachIndexed { i, t ->
        val v = View(this).apply {
            background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(t.colore) }
            contentDescription = t.nome
            setOnClickListener {
                prefs.tema = i; feedback.suona("consenso")
                if (prefs.sfondoBlocco) Thread { Blocco.applica(applicationContext, i) }.start()
                // Material 3: lo schema dei colori nasce dalla tuta, quindi la schermata si ricostruisce con i colori nuovi (e il pannello si riapre)
                prefs.riapriImpostazioni = true; recreate()
            }
        }
        cerchi.add(v)
        riga.addView(v, LinearLayout.LayoutParams(0, dp(34), 1f).apply { marginEnd = dp(6) })
    }
    segna()
    colonna.addView(riga, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) })

    fun scelta(titolo: String, voci: List<Pair<String, String>>, corrente: () -> String, scrivi: (String) -> Unit) {
        sezione(colonna, titolo)
        val r = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        val chip = ArrayList<Pair<String, TextView>>()
        fun segnaChip() { chip.forEach { (k, v) -> v.background = Temi.vetro(dp(20).toFloat(), if (k == corrente()) Temi.TESTO else 0x33FFFFFF, if (k == corrente()) 0x33FFFFFF else 0x0DFFFFFF) } }
        voci.forEach { (k, n) ->
            val v = testo(n, 15f).apply {
                gravity = Gravity.CENTER; setPadding(dp(14), dp(10), dp(14), dp(10))
                setOnClickListener { scrivi(k); segnaChip(); feedback.suona("tocco") }
            }
            chip.add(k to v); r.addView(v, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(8) })
        }
        segnaChip()
        colonna.addView(r, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) })
    }
    scelta("Come si presenta MONOS", Testa.ASPETTI, { prefs.aspetto }) { prefs.aspetto = it; applicaAspetto() }
    nota(colonna, "Si trascina con un dito, dove vuoi sulla home.")
    bottone(colonna, "Rimetti MONOS al suo posto") { prefs.posizioneX = 0f; prefs.posizioneY = 0f; cartaFaccina.animate().translationX(0f).translationY(0f).setDuration(250).start() }
    scelta("Forma degli occhi", listOf("nostri" to "Nostri", "tondi" to "Tondi", "capsula" to "A capsula"), { prefs.forma }) { prefs.forma = it; faccina.impostaForma(Occhi.formaDa(formaBase, it)) }

    // --- suoni e vibrazioni
    interr(colonna, "Suoni", prefs.suoni) { on, _ -> prefs.suoni = on; if (on) feedback.suona("consenso") }.also { (it.layoutParams as LinearLayout.LayoutParams).topMargin = dp(14) }
    if (feedback.haVibratore) interr(colonna, "Vibrazioni", prefs.vibrazioni) { on, _ -> prefs.vibrazioni = on; if (on) feedback.suona("consenso") }
    colonna.addView(testo("Volume dei suoni", 14f, Temi.TESTO_2), LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(8) })
    colonna.addView(SeekBar(this).apply {
        max = 100; progress = (prefs.volume * 100).toInt()
        setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(s: SeekBar?, p: Int, daUtente: Boolean) { if (daUtente) prefs.volume = p / 100f }
            override fun onStartTrackingTouch(s: SeekBar?) {}
            override fun onStopTrackingTouch(s: SeekBar?) { feedback.suona("tocco") }
        })
    }, LinearLayout.LayoutParams(-1, dp(40)))

    // --- te, la città
    sezione(colonna, "Tu")
    campoNome = campo(colonna, "Come ti chiami?", prefs.nome)
    campoCitta = campo(colonna, "Città per il meteo (vuota = posizione del tablet)", prefs.citta)
    bottone(colonna, "Usa la posizione del tablet per il meteo") {
        if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) { prefs.citta = null; campoCitta?.setText(""); aggiornaMeteo(true); feedback.suona("consenso") }
        else requestPermissions(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION), MainActivity.R_POS_METEO)
    }
    interr(colonna, "Saluto letto ad alta voce al primo sblocco", prefs.salutoVoce) { on, _ -> prefs.salutoVoce = on }
    nota(colonna, "Il saluto compare comunque come scheda: nome, meteo, impegni di oggi.")

    // --- notifiche, musica, calendario
    sezione(colonna, "Notifiche, musica, calendario")
    rigaAccesso = bottone(colonna, "") { Carte.apriAccesso(this@apriImpostazioni) }
    aggiornaRigaAccesso()
    nota(colonna, "L'accesso serve per fumetti e brano in riproduzione. Se Android lo blocca: Impostazioni → App → MONOS → ⋮ → Consenti impostazioni con restrizioni.")
    interr(colonna, "Mostra il testo delle notifiche", prefs.testoNotifiche) { on, _ -> prefs.testoNotifiche = on; carte.aggiornaBolle() }
    interruttoreOnde = interr(colonna, "Onde vere dal suono", prefs.onde) { on, sw ->
        if (!on) { prefs.onde = false; carte.aggiornaMusica() }
        else if (Musica.haPermessoOnde(this)) { prefs.onde = true; carte.aggiornaMusica() }
        else { sw.isChecked = false; requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), MainActivity.RICHIESTA_AUDIO) }
    }
    nota(colonna, "Usa il segnale audio del tablet (permesso audio, non registra nulla). Se il tablet non lo dà, la striscia mostra solo l'avanzamento del brano. Con le onde accese MONOS salta a tempo.")
    interruttoreImpegni = interr(colonna, "Prossimo impegno dal calendario", prefs.impegni) { on, sw ->
        if (!on) { prefs.impegni = false; aggiornaImpegno() }
        else if (Agenda.haPermesso(this)) { prefs.impegni = true; aggiornaImpegno() }
        else { sw.isChecked = false; requestPermissions(arrayOf(Manifest.permission.READ_CALENDAR), Azioni.RICHIESTA_CALENDARIO) }
    }

    // --- fotocamera e microfono (tutto spento finché non lo accendi)
    sezione(colonna, "Fotocamera e microfono")
    interr(colonna, "Gli occhi ti seguono (fotocamera frontale)", prefs.sguardo) { on, sw ->
        if (!on) { prefs.sguardo = false; aggiornaSensori() } else chiedi(MainActivity.R_CAMERA, arrayOf(Manifest.permission.CAMERA), sw) { prefs.sguardo = true; aggiornaSensori() }
    }
    interr(colonna, "Gesti della mano (scorri = brano dopo, copri = silenzio)", prefs.gestiMano) { on, sw ->
        if (!on) { prefs.gestiMano = false; aggiornaSensori() } else chiedi(MainActivity.R_CAMERA, arrayOf(Manifest.permission.CAMERA), sw) { prefs.gestiMano = true; aggiornaSensori() }
    }
    interr(colonna, "Inverti destra e sinistra dello sguardo", prefs.invertiSguardo) { on, _ -> prefs.invertiSguardo = on }
    nota(colonna, "Solo con la home aperta, a pochi fotogrammi al secondo; niente viene salvato né inviato. Se gli occhi guardano dalla parte sbagliata, usa «inverti».")
    interr(colonna, "«Ehi MONOS» (ascolto con la home aperta)", prefs.parolaRisveglio) { on, sw ->
        if (!on) { prefs.parolaRisveglio = false; aggiornaSensori() } else chiedi(MainActivity.R_MICROFONO, arrayOf(Manifest.permission.RECORD_AUDIO), sw) { prefs.parolaRisveglio = true; aggiornaSensori() }
    }
    nota(colonna, "Riconosce la frase sul tablet, senza mandare audio fuori. La prima volta scarica la voce (circa 48 MB). Android non lascia ascoltare con la home chiusa.")

    // --- momenti della giornata
    sezione(colonna, "Blocco schermo")
    interr(colonna, "Sfondo MONOS sul blocco schermo", prefs.sfondoBlocco) { on, sw ->
        prefs.sfondoBlocco = on
        Thread {
            val ok = if (on) Blocco.applica(applicationContext, prefs.tema) else Blocco.togli(applicationContext)
            runOnUiThread {
                if (!ok) { prefs.sfondoBlocco = !on; sw.isChecked = !on; Toast.makeText(this, "Android non ha accettato lo sfondo del blocco schermo", Toast.LENGTH_LONG).show() }
                else Toast.makeText(this, if (on) "Sfondo del blocco schermo messo" else "Sfondo del blocco schermo tolto", Toast.LENGTH_SHORT).show()
            }
        }.start()
    }
    nota(colonna, "Il blocco schermo resta quello del tablet (orologio, notifiche, codice): MONOS gli dà lo sfondo, con la testa nel colore della tuta; cambiando tuta si aggiorna. Spegnendo, il blocco torna allo sfondo predefinito di Android, non a quello di prima.")
    sezione(colonna, "Mattina, sera, auto, comodino")
    interr(colonna, "Luminosità più bassa la sera (solo MONOS)", prefs.luminositaSera) { on, _ -> prefs.luminositaSera = on; aggiornaContesto() }
    interr(colonna, "Comodino da solo: in carica di notte", prefs.comodinoAutomatico) { on, _ -> prefs.comodinoAutomatico = on; aggiornaContesto() }
    bottone(colonna, "Prova lo schermo di riposo") { chiudiPannello(); prefs.scegliModalita("comodino"); aggiornaContesto() }
    bottone(colonna, "Usalo come salvaschermo di Android") {
        try { startActivity(Intent("android.settings.DREAM_SETTINGS")) } catch (e: Exception) { try { startActivity(Intent(Settings.ACTION_DISPLAY_SETTINGS)) } catch (e2: Exception) { Toast.makeText(this, "Apri Impostazioni → Schermo → Salvaschermo", Toast.LENGTH_LONG).show() } }
    }
    nota(colonna, "Riposo: la testa, l'ora, il giorno e il meteo; toccando la testa si aprono a ventaglio cinque app del dock. In Android scegli «MONOS» come salvaschermo.")
    interr(colonna, "Se è in carica, considera di essere in auto", prefs.caricatoreComeAuto) { on, _ -> prefs.caricatoreComeAuto = on; aggiornaContesto() }
    rigaBluetooth = bottone(colonna, "") { sceltaBluetooth() }
    aggiornaRigaBluetooth()
    nota(colonna, "Il collegamento al Bluetooth dell'auto si riconosce quando avviene, con MONOS attivo. A voce: «modalità auto», «comodino».")

    // --- telefono (Bluetooth)
    sezione(colonna, "Telefono")
    rigaTelefono = bottone(colonna, "") { sceltaTelefono() }
    aggiornaRigaTelefono()
    PonteTablet.cambio = { aggiornaRigaTelefono() }
    nota(colonna, "Con l'app MONOS Telefono sul telefono (abbinato in Bluetooth) le sue chiamate, i messaggi e le notifiche arrivano qui come fumetti. Toccandoli rispondi al messaggio, o rispondi/rifiuti la chiamata. L'audio della chiamata resta sul telefono: Android non lascia a un'app fare da viva voce Bluetooth.")
    bottone(colonna, "Fai squillare il telefono") { chiudiPannello(); trovaTelefono() }
    nota(colonna, "Suona forte anche in silenzioso. A voce: «trova il telefono».")

    // --- fumetti: risposte e lettura
    scelta("Leggi i fumetti ad alta voce", listOf("mai" to "Mai", "auto" to "In auto", "sempre" to "Sempre"), { prefs.letturaFumetti }) { prefs.letturaFumetti = it }
    sezione(colonna, "Risposte rapide sui fumetti")
    campoRisposte = campo(colonna, "Arrivo, Ti richiamo, Ok", prefs.risposteRapide)
    nota(colonna, "Separate da virgola, al massimo quattro. A voce: «rispondi a Marco: arrivo tra dieci minuti».")

    // --- Gemini
    sezione(colonna, "Gemini")
    interr(colonna, "Passa a Gemini le domande e le risposte ai messaggi", prefs.gemini) { on, _ -> prefs.gemini = on; carte.aggiornaBolle() }
    nota(colonna, "Una domanda libera detta a MONOS, «chiedi a Gemini …» oppure il tasto «Gemini» sul fumetto di un messaggio aprono Gemini con il testo già scritto: la risposta la leggi lì, e il testo parte solo quando tocchi «invia».")

    // --- widget delle altre app
    sezione(colonna, "Widget sulla home")
    bottone(colonna, "Aggiungi un widget") { chiudiPannello(); widget.scegli() }
    widget.elenco().forEach { (id, info) -> bottone(colonna, "Togli: " + widget.nome(info)) { widget.togli(id); chiudiPannello() } }
    nota(colonna, "Al massimo ${Widget.MASSIMO}. Si tolgono anche con la pressione lunga sul widget, se il widget la lascia passare.")

    // --- stanze, chiamate, accessibilità
    sezione(colonna, "Stanze, chiamate, accessibilità")
    interr(colonna, "Stanze: gruppi di app che usi insieme", prefs.stanze) { on, sw ->
        if (!on) { prefs.stanze = false; stanze = emptyList(); disegnaStanze() }
        else if (Stanze.haAccesso(this)) { prefs.stanze = true; prefs.stanzeData = 0 }
        else { sw.isChecked = false; Toast.makeText(this, "Concedi l'accesso all'uso delle app a MONOS, poi riaccendi", Toast.LENGTH_LONG).show(); Stanze.apriAccesso(this) }
    }
    nota(colonna, "Si calcolano sul tablet dall'uso reale delle ultime due settimane; non esce nulla.")
    interr(colonna, "Scheda per le chiamate in arrivo", prefs.chiamataInArrivo) { on, sw ->
        if (!on) { prefs.chiamataInArrivo = false; fermaTelefono() }
        else chiedi(MainActivity.R_TELEFONO, arrayOf(Manifest.permission.READ_PHONE_STATE, Manifest.permission.ANSWER_PHONE_CALLS, Manifest.permission.READ_CALL_LOG, Manifest.permission.READ_CONTACTS), sw) { prefs.chiamataInArrivo = true; avviaTelefono() }
    }
    nota(colonna, "Mostra chi chiama e permette di rispondere o rifiutare, anche a voce. Serve una SIM; senza, non succede nulla.")
    rigaAccessibilita = bottone(colonna, "") { try { startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) } catch (e: ActivityNotFoundException) { } }
    aggiornaRigaAccessibilita()
    nota(colonna, "L'Accessibilità serve solo su comando: inviare i messaggi WhatsApp, scrivere nei campi, vivavoce, chiudere un'app, Wi-Fi e Bluetooth dal pannello. Va attivata a mano (Android può chiedere «Consenti impostazioni con restrizioni»).")

    // --- il tablet
    val mem = ActivityManager.MemoryInfo().also { (getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(it) }
    val gb = mem.totalMem / 1024.0 / 1024.0 / 1024.0
    colonna.addView(
        testo("${Build.MANUFACTURER} ${Build.MODEL} · Android ${Build.VERSION.RELEASE} · RAM ${"%.1f".format(gb)} GB · vibrazione: ${if (feedback.haVibratore) "sì" else "no"}", 12f, Temi.TESTO_2),
        LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(20) },
    )
    bottone(colonna, "Rendi MONOS la home") { startActivity(Intent(Settings.ACTION_HOME_SETTINGS)) }
    nota(colonna, "Dati meteo: Open-Meteo.com (CC BY 4.0).")
    colonna.addView(testo("Fatto", 16f, Temi.SU_PRIMARIO).apply { typeface = android.graphics.Typeface.DEFAULT_BOLD }.apply {
        gravity = Gravity.CENTER; setPadding(dp(14), dp(14), dp(14), dp(14)); background = Temi.primario(dp(24).toFloat())
        setOnClickListener { chiudiPannello() }
    }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(10) })

    pannello = velo
    contenuto.addView(velo, FrameLayout.LayoutParams(-1, -1))
    aggiornaSensori()
}

internal fun MainActivity.interruttore(col: LinearLayout, t: String, valore: Boolean, cambia: (Boolean, MaterialSwitch) -> Unit) = interr(col, t, valore, cambia)

internal fun MainActivity.chiudiPannello() {
    if (pannello == null) return
    // nome e città si salvano alla chiusura; se la città è cambiata il meteo si riscarica
    campoNome?.text?.toString()?.trim()?.let { prefs.nome = it.ifEmpty { null } }
    campoRisposte?.text?.toString()?.let { t -> if (t.trim() != prefs.risposteRapide.orEmpty()) { prefs.risposteRapide = t.ifBlank { null }; carte.aggiornaBolle() } }
    val citta = campoCitta?.text?.toString()?.trim()?.ifEmpty { null }
    if (campoCitta != null && citta != prefs.citta) { prefs.citta = citta; aggiornaMeteo(true) }
    (getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).hideSoftInputFromWindow(pannello?.windowToken, 0)
    contenuto.removeView(pannello); pannello = null
    rigaAccesso = null; rigaAccessibilita = null; rigaBluetooth = null; rigaTelefono = null; PonteTablet.cambio = null; campoNome = null; campoRisposte = null; campoCitta = null; interruttoreOnde = null; interruttoreImpegni = null
    inSospeso.clear(); feedback.suona("tocco"); aggiornaSensori()
}

internal fun MainActivity.aggiornaRigaAccesso() { rigaAccesso?.text = if (Carte.accessoAttivo(this)) "Accesso alle notifiche: attivo" else "Dai l'accesso alle notifiche" }
internal fun MainActivity.aggiornaRigaAccessibilita() { rigaAccessibilita?.text = if (AccessibilitaService.attivo(this)) "Accessibilità: attiva" else "Attiva l'Accessibilità (facoltativa)" }
internal fun MainActivity.aggiornaRigaBluetooth() { rigaBluetooth?.text = "Bluetooth dell'auto: " + (prefs.bluetoothAuto ?: "nessuno") }

internal fun MainActivity.aggiornaRigaTelefono() {
    rigaTelefono?.text = if (prefs.telefonoBt == null) "Scegli il telefono abbinato" else "Telefono: ${prefs.telefonoNome ?: "scelto"} · " + when (PonteTablet.stato) {
        "collegato" -> "collegato"; "cerca" -> "lo cerco…"; "bluetooth spento" -> "Bluetooth spento"; "senza permesso" -> "manca il permesso Bluetooth"; else -> "spento"
    }
}

@SuppressLint("MissingPermission")
internal fun MainActivity.sceltaTelefono() {
    if (!PonteTablet.haPermesso(this)) { requestPermissions(arrayOf(Manifest.permission.BLUETOOTH_CONNECT), MainActivity.R_BT_TELEFONO); return }
    val abbinati = try { (getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter?.bondedDevices?.filter { it.name != null }?.sortedBy { it.name } } catch (e: SecurityException) { null }.orEmpty()
    if (abbinati.isEmpty()) { Toast.makeText(this, "Nessun dispositivo Bluetooth abbinato: abbina prima il telefono dalle impostazioni Bluetooth", Toast.LENGTH_LONG).show(); return }
    MaterialAlertDialogBuilder(this).setTitle("Telefono abbinato").setItems((abbinati.map { it.name } + "Nessuno").toTypedArray()) { _, i ->
        if (i < abbinati.size) { prefs.telefonoBt = abbinati[i].address; prefs.telefonoNome = abbinati[i].name; aggiornaRigaTelefono(); PonteTablet.riavvia(this) }
        else { prefs.telefonoBt = null; prefs.telefonoNome = null; PonteTablet.ferma(); aggiornaRigaTelefono() }
    }.show()
}

@SuppressLint("MissingPermission")
internal fun MainActivity.sceltaBluetooth() {
    if (Build.VERSION.SDK_INT >= 31 && checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) {
        requestPermissions(arrayOf(Manifest.permission.BLUETOOTH_CONNECT), MainActivity.R_BLUETOOTH); return
    }
    val nomi = try { (getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter?.bondedDevices?.mapNotNull { it.name }?.distinct()?.sorted() } catch (e: SecurityException) { null }.orEmpty()
    if (nomi.isEmpty()) { Toast.makeText(this, "Nessun dispositivo Bluetooth abbinato", Toast.LENGTH_SHORT).show(); return }
    MaterialAlertDialogBuilder(this).setTitle("Bluetooth dell'auto").setItems((nomi + "Nessuno").toTypedArray()) { _, i ->
        prefs.bluetoothAuto = if (i < nomi.size) nomi[i] else null; autoBt = false; aggiornaRigaBluetooth(); aggiornaContesto()
    }.show()
}

internal fun MainActivity.avviaTelefono() {
    if (ricevitoreTelefono || !prefs.chiamataInArrivo || checkSelfPermission(Manifest.permission.READ_PHONE_STATE) != PackageManager.PERMISSION_GRANTED) return
    ContextCompat.registerReceiver(this, telefono, IntentFilter(TelephonyManager.ACTION_PHONE_STATE_CHANGED), ContextCompat.RECEIVER_EXPORTED)
    ricevitoreTelefono = true
}

internal fun MainActivity.fermaTelefono() { if (ricevitoreTelefono) { unregisterReceiver(telefono); ricevitoreTelefono = false } }

