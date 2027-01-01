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
import com.google.android.material.color.DynamicColors
import com.google.android.material.color.DynamicColorsOptions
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

/**
 * Il launcher MONOS: home a schermo intero al posto di quella del tablet.
 * Desktop con ora, MONOS (occhi, visiera o testa), schede e dock; cassetto con le app, le «stanze» e la ricerca; modalità auto e comodino;
 * impostazioni. Tutto disegnato con le viste di Android: nessuna WebView, nessuna libreria grafica, poche decine di MB di RAM.
 */
class MainActivity : Activity(), Ospite {
    internal lateinit var prefs: Prefs
    internal lateinit var feedback: Feedback
    internal lateinit var apps: Apps
    internal lateinit var formaBase: Forma
    internal lateinit var faccina: FaccinaView
    internal lateinit var strato: StratoFumetti
    internal lateinit var radice: FrameLayout
    internal lateinit var contenuto: FrameLayout
    internal lateinit var cartaFaccina: FrameLayout
    internal lateinit var fileDock: LinearLayout
    internal lateinit var cassetto: LinearLayout
    internal lateinit var griglia: GridView
    internal lateinit var ricerca: EditText
    internal lateinit var barraStanze: HorizontalScrollView
    internal lateinit var fileStanze: LinearLayout
    internal lateinit var testoBatteria: TextView
    internal lateinit var testoImpegno: TextView
    internal lateinit var testoData: TextView
    internal lateinit var cartaComando: TextView
    internal lateinit var velaSera: View
    internal lateinit var superficieComodino: FrameLayout
    internal lateinit var riposo: SchermoRiposo
    internal var infoSveglia = ""
    internal var infoCarica = ""
    internal lateinit var superficieAuto: FrameLayout
    internal lateinit var note: Note
    internal lateinit var azioni: Azioni
    internal lateinit var carte: Carte
    internal var comandoCorrente: Comando? = null
    internal var rigaAccesso: TextView? = null
    internal var rigaAccessibilita: TextView? = null
    internal var rigaStanze: TextView? = null
    internal var rigaBluetooth: TextView? = null
    internal var rigaTelefono: TextView? = null
    internal var campoRisposte: EditText? = null
    internal var campoNome: EditText? = null
    internal var campoCitta: EditText? = null
    internal var interruttoreOnde: MaterialSwitch? = null
    internal var interruttoreImpegni: MaterialSwitch? = null
    internal val orologio = Handler(Looper.getMainLooper())
    internal val lavoro = Executors.newSingleThreadExecutor()
    internal val miniature = Executors.newFixedThreadPool(2)
    internal val cacheMiniature = LruCache<Uri, Bitmap>(40)
    internal val giroMinuto = object : Runnable { override fun run() { aggiornaImpegno(); aggiornaData(); aggiornaContesto(); orologio.postDelayed(this, 60_000) } }
    internal val togliImpegni = Runnable { carte.mostraImpegni("", emptyList()) }
    internal var pannello: FrameLayout? = null
    internal lateinit var doto: Typeface

    internal var tutte: List<App> = emptyList()
    internal var mostrate: List<App> = emptyList()
    internal var cartelle: MutableList<Cartella> = ArrayList()
    internal var cartelleMostrate: List<Cartella> = emptyList()
    internal lateinit var widget: Widget
    internal var stanze: List<Stanze.Stanza> = emptyList()
    internal var stanzaScelta: Stanze.Stanza? = null
    internal var daRicaricare = true
    internal var cassettoAperto = false
    internal var batteriaAvvisata = false
    internal var inPrimoPiano = false
    internal var inCarica = false
    internal var autoBt = false
    internal var contestoAttuale = Contesto.NORMALE
    internal var coloreMusica: Int? = null
    internal var meteoEsito: Meteo.Esito? = null
    internal var meteoT = 0L
    internal var meteoEspanso = false
    internal var larghezzaFaccina = 0
    internal var giornoImpegniInSospeso = 0
    internal var ricevitoreTelefono = false
    internal var occhio: Sguardo? = null
    internal var risveglio: ParolaRisveglio? = null
    internal var voceV: Voce? = null
    internal val voce: Voce get() = voceV ?: Voce(this).also { voceV = it }
    internal val ascolto by lazy { Ascolto(this) }
    internal val inSospeso = HashMap<Int, Pair<MaterialSwitch, () -> Unit>>()
    internal val densita get() = resources.displayMetrics.density
    internal companion object {
        const val RICHIESTA_VOCE = 20; const val RICHIESTA_AUDIO = 11
        const val R_CAMERA = 30; const val R_MICROFONO = 31; const val R_TELEFONO = 32; const val R_BLUETOOTH = 33; const val R_BT_TELEFONO = 36; const val R_POS_METEO = 34; const val R_IMPEGNI = 35
    }
    internal fun dp(v: Number) = (v.toFloat() * densita).toInt()
    internal fun abs(v: Float) = kotlin.math.abs(v)

    internal val pacchetti = object : BroadcastReceiver() {
        override fun onReceive(c: Context?, i: Intent?) { daRicaricare = true; if (cassettoAperto) ricarica() }
    }
    internal val batteria = object : BroadcastReceiver() {
        override fun onReceive(c: Context?, i: Intent?) { if (i != null) aggiornaBatteria(i) }
    }
    internal val sbloccato = object : BroadcastReceiver() {
        override fun onReceive(c: Context?, i: Intent?) { salutoDelGiorno() }
    }
    /** Il Bluetooth dell'auto: si ascolta finché il launcher vive (di solito sempre), non solo con la home in primo piano. */
    internal val bluetoothAuto = object : BroadcastReceiver() {
        @SuppressLint("MissingPermission")
        override fun onReceive(c: Context?, i: Intent?) {
            val nome = prefs.bluetoothAuto ?: return
            val d = i?.getParcelableExtra<BluetoothDevice>(BluetoothDevice.EXTRA_DEVICE) ?: return
            val n = try { d.name } catch (e: SecurityException) { null } ?: return
            if (n != nome) return
            autoBt = i.action == BluetoothDevice.ACTION_ACL_CONNECTED
            aggiornaContesto()
        }
    }
    internal val telefono = object : BroadcastReceiver() {
        @Suppress("DEPRECATION")
        override fun onReceive(c: Context?, i: Intent?) {
            if (i?.action != TelephonyManager.ACTION_PHONE_STATE_CHANGED) return
            if (i.getStringExtra(TelephonyManager.EXTRA_STATE) == TelephonyManager.EXTRA_STATE_RINGING) chiamataInArrivo(i.getStringExtra(TelephonyManager.EXTRA_INCOMING_NUMBER))
            else { ascolto.ferma(); carte.mostraChiamata(null, null, null) }
        }
    }
    internal val rilevatore by lazy {
        GestureDetector(this, object : GestureDetector.SimpleOnGestureListener() {
            override fun onFling(e1: MotionEvent?, e2: MotionEvent, vx: Float, vy: Float): Boolean {
                // dal basso verso l'alto sulla home: si apre il cassetto
                if (e1 != null && !cassettoAperto && pannello == null && contestoAttuale != Contesto.COMODINO && contestoAttuale != Contesto.AUTO &&
                    vy < -1200f && e1.rawY - e2.rawY > dp(80) && abs(vx) < abs(vy) && !staTrascinando) apriCassetto()
                return false
            }
            override fun onSingleTapUp(e: MotionEvent): Boolean {
                if (cassettoAperto || pannello != null) return false
                if (suFaccina(e)) { faccina.tocca(); feedback.suona("tocco") }
                return false
            }
            override fun onLongPress(e: MotionEvent) {
                if (cassettoAperto || pannello != null || !suFaccina(e)) return
                faccina.espressione("felice"); feedback.fusa()
            }
        })
    }
    internal fun suFaccina(e: MotionEvent): Boolean {
        val l = IntArray(2); faccina.getLocationOnScreen(l)
        return e.rawX >= l[0] && e.rawX <= l[0] + faccina.width && e.rawY >= l[1] && e.rawY <= l[1] + faccina.height
    }

    override fun onCreate(stato: Bundle?) {
        super.onCreate(stato)
        prefs = Prefs(this)
        // Material 3 con lo schema di colori generato dal colore della tuta di MONOS (non dallo sfondo del tablet)
        DynamicColors.applyToActivityIfAvailable(this, DynamicColorsOptions.Builder().setContentBasedSource(Temi.tutti[prefs.tema].colore).build())
        Temi.leggiSchema(this, Temi.tutti[prefs.tema].colore)
        feedback = Feedback(this, prefs); apps = Apps(this)
        doto = resources.getFont(R.font.doto)
        formaBase = Occhi.leggiForma(assets.open("monos/eyes_shape.json").bufferedReader().use { it.readText() })
        val clips = Occhi.leggiClip(assets.open("monos/eyes_animations.json").bufferedReader().use { it.readText() })
        faccina = FaccinaView(this, Occhi.formaDa(formaBase, prefs.forma), clips)
        note = Note(this); azioni = Azioni(this, apps, feedback, note, prefs); azioni.ospite = this
        carte = Carte(this, prefs, feedback, apps, doto) { faccina.tocca() }
        strato = StratoFumetti(this, prefs, feedback, apps)
        carte.strato = strato
        carte.alColoreMusica = { colore, suona -> coloreMusica = if (suona) colore else null; applicaCornice() }
        Musica.alRitmo = { if (inPrimoPiano && pannello == null && !cassettoAperto) faccina.salta(dp(5).toFloat()) }
        Promemoria.ascolto = { runOnUiThread { aggiornaPromemoria() } }
        WindowCompat.setDecorFitsSystemWindows(window, false)
        cartelle = CartelleDati.leggi(prefs.cartelle)
        carte.alFumetto = { f -> leggiFumetto(f) }
        costruisci()
        widget = Widget(this, prefs) { dp(it) }
        carte.vista.addView(widget.fila, 0, LinearLayout.LayoutParams(-1, -2))
        widget.ricostruisci()
        applicaTema()
        if (prefs.riapriImpostazioni) { prefs.riapriImpostazioni = false; window.decorView.post { apriImpostazioni() } }
        aggiornaData(); aggiornaPromemoria()
        PonteTablet.avvia(applicationContext)
        ContextCompat.registerReceiver(this, bluetoothAuto, IntentFilter().apply { addAction(BluetoothDevice.ACTION_ACL_CONNECTED); addAction(BluetoothDevice.ACTION_ACL_DISCONNECTED) }, ContextCompat.RECEIVER_EXPORTED)
    }

    // ---------- costruzione delle schermate ----------
    internal fun testo(t: String, sp: Float, colore: Int = Temi.TESTO, doto: Boolean = false) = TextView(this).apply {
        text = t; setTextSize(TypedValue.COMPLEX_UNIT_SP, sp); setTextColor(colore); if (doto) typeface = this@MainActivity.doto
    }

    internal fun costruisci() {
        radice = FrameLayout(this)
        contenuto = FrameLayout(this)
        radice.addView(contenuto, FrameLayout.LayoutParams(-1, -1))
        velaSera = View(this).apply { setBackgroundColor(0x22FF9A3C); visibility = View.GONE }
        radice.addView(velaSera, FrameLayout.LayoutParams(-1, -1))
        setContentView(radice)
        ViewCompat.setOnApplyWindowInsetsListener(radice) { _, insets ->
            val b = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            contenuto.setPadding(b.left, b.top, b.right, b.bottom)
            insets
        }

        val desktop = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(28), dp(20), dp(28), dp(20)) }
        contenuto.addView(desktop, FrameLayout.LayoutParams(-1, -1))

        // barra in alto: ora e data, batteria, impostazioni
        val barra = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        val colonna = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        colonna.addView(TextClock(this).apply {
            format24Hour = "HH:mm"; format12Hour = "HH:mm"; setTextSize(TypedValue.COMPLEX_UNIT_SP, 52f); setTextColor(Temi.TESTO); typeface = doto
        })
        testoData = testo("", 16f, Temi.TESTO_2)
        colonna.addView(testoData)
        testoImpegno = testo("", 15f, Temi.accento(Temi.tutti[prefs.tema].colore)).apply { visibility = View.GONE; maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END }
        colonna.addView(testoImpegno)
        // l'ora tiene il suo spazio; la riga della batteria (lunga) prende il resto e va a capo, invece di spezzare l'orologio
        barra.addView(colonna, LinearLayout.LayoutParams(-2, -2))
        testoBatteria = testo("", 14f, Temi.TESTO_2, true).apply { gravity = Gravity.END or Gravity.CENTER_VERTICAL; maxLines = 3 }
        barra.addView(testoBatteria, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = dp(12) })
        if (haRiconoscimentoVocale()) {
            val mic = MicView(this).apply {
                contentDescription = "Parla"; background = Temi.vetro(dp(24).toFloat())
                setOnClickListener { feedback.suona("tocco"); ascoltaVoce() }
            }
            barra.addView(mic, LinearLayout.LayoutParams(dp(56), dp(48)).apply { marginStart = dp(12) })
        }
        val tre = PuntiView(this, 1, 3).apply {
            contentDescription = "Impostazioni"; background = Temi.vetro(dp(24).toFloat())
            setOnClickListener { feedback.suona("tocco"); apriImpostazioni() }
        }
        barra.addView(tre, LinearLayout.LayoutParams(dp(56), dp(48)).apply { marginStart = dp(16) })
        desktop.addView(barra, LinearLayout.LayoutParams(-1, -2))

        // al centro: MONOS nella sua cornice di vetro
        val centro = FrameLayout(this)
        val orizzontale = resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
        val lato = min(resources.displayMetrics.widthPixels, resources.displayMetrics.heightPixels)
        larghezzaFaccina = (lato * (if (orizzontale) 0.44f else 0.54f)).toInt()
        cartaFaccina = FrameLayout(this)
        cartaFaccina.addView(faccina, FrameLayout.LayoutParams(larghezzaFaccina, (larghezzaFaccina * 0.70f).toInt()))
        cartaFaccina.setOnTouchListener { v, ev -> trascina(v, ev) }
        cartaFaccina.post { rimettiPosizione() }
        cartaFaccina.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> strato.riposiziona() }
        centro.addView(cartaFaccina, FrameLayout.LayoutParams(-2, -2, Gravity.CENTER))
        if (orizzontale) {
            // a tablet disteso: MONOS a sinistra, schede e musica in una colonna a destra
            val corpo = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
            corpo.addView(centro, LinearLayout.LayoutParams(0, -1, 1f))
            val scorri = ScrollView(this).apply { isVerticalScrollBarEnabled = false; isFillViewport = false }
            scorri.addView(carte.vista)
            corpo.addView(scorri, LinearLayout.LayoutParams((resources.displayMetrics.widthPixels * 0.40f).toInt(), -1).apply { marginStart = dp(16) })
            desktop.addView(corpo, LinearLayout.LayoutParams(-1, 0, 1f))
        } else {
            desktop.addView(centro, LinearLayout.LayoutParams(-1, 0, 1f))
            val scorri = ScrollView(this).apply { isVerticalScrollBarEnabled = false }
            scorri.addView(carte.vista)
            desktop.addView(scorri, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(12) })
        }

        // dock
        fileDock = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(dp(14), dp(10), dp(14), dp(10))
            background = Temi.vetro(dp(32).toFloat())
        }
        desktop.addView(fileDock, LinearLayout.LayoutParams(-2, -2).apply { gravity = Gravity.CENTER_HORIZONTAL })

        contenuto.addView(strato.vista, FrameLayout.LayoutParams(-1, -1))
        strato.ancora = {
            val a = IntArray(2); val b = IntArray(2)
            faccina.getLocationOnScreen(a); strato.vista.getLocationOnScreen(b)
            if (faccina.width == 0) null else android.graphics.RectF((a[0] - b[0]).toFloat(), (a[1] - b[1]).toFloat(), (a[0] - b[0] + faccina.width).toFloat(), (a[1] - b[1] + faccina.height).toFloat())
        }
        strato.vista.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> strato.riposiziona() }
        costruisciModalita()
        costruisciCassetto()
    }

    /** Le due schermate a tutto campo: comodino (orologio scuro) e auto (pochi tasti grandi). */
    internal fun costruisciModalita() {
        // il riposo (comodino): testa, ora, giorno, meteo; un tocco sulla testa apre a ventaglio le app del dock, un tocco altrove esce
        riposo = SchermoRiposo(this, prefs, apps, doto,
            { cn -> try { startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setComponent(cn).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); feedback.suona("apri") } catch (e: Exception) { feedback.suona("errore") } },
            { prefs.scegliModalita("normale"); feedback.suona("tocco"); aggiornaContesto() })
        superficieComodino = FrameLayout(this).apply { setBackgroundColor(0xFF000000.toInt()); visibility = View.GONE; isClickable = true }
        superficieComodino.addView(riposo, FrameLayout.LayoutParams(-1, -1))
        contenuto.addView(superficieComodino, FrameLayout.LayoutParams(-1, -1))

        superficieAuto = FrameLayout(this).apply { setBackgroundColor(Temi.FONDO); visibility = View.GONE; isClickable = true }
        val a = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(32), dp(24), dp(32), dp(24)); gravity = Gravity.CENTER_HORIZONTAL }
        a.addView(TextClock(this).apply { format24Hour = "HH:mm"; format12Hour = "HH:mm"; setTextSize(TypedValue.COMPLEX_UNIT_SP, 72f); setTextColor(Temi.TESTO); typeface = doto; gravity = Gravity.CENTER })
        fun tasto(t: String, f: () -> Unit) = testo(t, 30f).apply {
            gravity = Gravity.CENTER; background = Temi.vetro(dp(32).toFloat(), 0x55FFFFFF, 0x1AFFFFFF)
            setOnClickListener { feedback.suona("tocco"); f() }
        }
        val r1 = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        r1.addView(tasto("Navigatore") { apriNavigatore() }, LinearLayout.LayoutParams(0, -1, 1f).apply { marginEnd = dp(8) })
        r1.addView(tasto("Musica") { musicaAuto() }, LinearLayout.LayoutParams(0, -1, 1f).apply { marginStart = dp(8) })
        val r2 = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        r2.addView(tasto("Parla") { ascoltaVoce() }, LinearLayout.LayoutParams(0, -1, 1f).apply { marginEnd = dp(8) })
        r2.addView(tasto("Tutte le app") { apriCassetto() }, LinearLayout.LayoutParams(0, -1, 1f).apply { marginStart = dp(8) })
        a.addView(r1, LinearLayout.LayoutParams(-1, 0, 1f).apply { topMargin = dp(16) })
        a.addView(r2, LinearLayout.LayoutParams(-1, 0, 1f).apply { topMargin = dp(16) })
        a.addView(testo("Esci dalla modalità auto", 16f, Temi.TESTO_2).apply {
            gravity = Gravity.CENTER; setPadding(dp(16), dp(16), dp(16), dp(8))
            setOnClickListener { prefs.scegliModalita("normale"); autoBt = false; feedback.suona("tocco"); aggiornaContesto() }
        }, LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(8) })
        superficieAuto.addView(a, FrameLayout.LayoutParams(-1, -1))
        contenuto.addView(superficieAuto, FrameLayout.LayoutParams(-1, -1))
    }

    internal fun costruisciCassetto() {
        cassetto = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; visibility = View.GONE
            setPadding(dp(24), dp(16), dp(24), dp(8))
        }
        ricerca = EditText(this).apply {
            hint = "Cerca app o scrivi un comando"; setHintTextColor(Temi.TESTO_2); setTextColor(Temi.TESTO); setSingleLine()
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS   // niente correzione automatica: cambierebbe nomi e comandi
            imeOptions = EditorInfo.IME_ACTION_SEARCH; background = Temi.vetro(dp(24).toFloat()); setPadding(dp(20), dp(12), dp(20), dp(12))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f)
            addTextChangedListener(object : TextWatcher {
                override fun afterTextChanged(s: Editable?) { filtra(s?.toString().orEmpty()) }
                override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
                override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            })
            setOnEditorActionListener { _, _, _ -> val c = comandoCorrente; if (c != null) eseguiComando(c) else if (mostrate.size == 1) apri(mostrate[0]); true }
        }
        val rigaRicerca = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        rigaRicerca.addView(ricerca, LinearLayout.LayoutParams(0, dp(52), 1f))
        if (haRiconoscimentoVocale()) rigaRicerca.addView(MicView(this).apply {
            contentDescription = "Parla"; background = Temi.vetro(dp(26).toFloat()); setOnClickListener { feedback.suona("tocco"); ascoltaVoce() }
        }, LinearLayout.LayoutParams(dp(56), dp(52)).apply { marginStart = dp(10) })
        cassetto.addView(rigaRicerca, LinearLayout.LayoutParams(-1, -2))
        fileStanze = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        barraStanze = HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false; visibility = View.GONE }
        barraStanze.addView(fileStanze)
        cassetto.addView(barraStanze, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(10) })
        cartaComando = testo("", 16f, Temi.TESTO).apply {
            visibility = View.GONE; setPadding(dp(20), dp(14), dp(20), dp(14)); gravity = Gravity.CENTER_VERTICAL
            setOnClickListener { comandoCorrente?.let { c -> eseguiComando(c) } }
        }
        cassetto.addView(cartaComando, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(10) })
        griglia = GridView(this).apply {
            val colonne = maxOf(4, (resources.displayMetrics.widthPixels / densita / 110f).toInt())
            numColumns = colonne; verticalSpacing = dp(12); stretchMode = GridView.STRETCH_COLUMN_WIDTH
            selector = android.graphics.drawable.ColorDrawable(0); setPadding(0, dp(16), 0, 0); clipToPadding = false
            adapter = AdapterApp(); isVerticalScrollBarEnabled = false
        }
        cassetto.addView(griglia, LinearLayout.LayoutParams(-1, 0, 1f))
        contenuto.addView(cassetto, FrameLayout.LayoutParams(-1, -1))
    }

    // ---------- tema e aspetto ----------
    internal fun applicaTema() {
        val c = Temi.tutti[prefs.tema].colore
        radice.background = SfondoMonos(this, c)
        cassetto.background = SfondoMonos(this, c)
        strato.colore = c; carte.aggiornaBolle()
        testoImpegno.setTextColor(Temi.accento(c))
        cartaComando.background = Temi.vetro(dp(22).toFloat(), bordo = Temi.accento(c), riempimento = 0x1AFFFFFF)
        applicaCornice(); applicaAspetto()
        carte.aggiornaMusica()
    }

    internal fun applicaCornice() {
        // niente cornice: MONOS è solo la testa (o la visiera) sullo sfondo; il colore del brano resta alle schede
    }

    internal var chiaveAspetto = ""

    /** La testa vera di MONOS in 2D (o la sola visiera), senza cornice. Se i file non si caricano restano gli occhi soli. */
    internal fun applicaAspetto() {
        val a = prefs.aspetto
        val chiave = a + "|" + prefs.tema
        if (chiave == chiaveAspetto) return
        chiaveAspetto = chiave
        lavoro.execute {
            val d = Testa.carica(this, a, prefs.tema)
            runOnUiThread {
                if (chiave != chiaveAspetto) return@runOnUiThread
                if (d == null) Toast.makeText(this, "Immagine di MONOS non trovata: restano gli occhi", Toast.LENGTH_SHORT).show()
                else {
                    val w = (larghezzaFaccina * (if (a == "visiera") 1.05f else 1.0f)).toInt()
                    val h = (w * d.altezza.toFloat() / d.larghezza).toInt()
                    val lp = faccina.layoutParams as FrameLayout.LayoutParams
                    if (lp.width != w || lp.height != h) { lp.width = w; lp.height = h; faccina.layoutParams = lp }
                }
                faccina.impostaDisegno(d, Temi.tutti[prefs.tema].colore)
                cartaFaccina.post { rimettiPosizione(); strato.riposiziona(); aggiornaFondoVetro(true) }
            }
        }
    }

    // ---------- MONOS trascinabile ----------
    internal var trascinaX0 = 0f; private var trascinaY0 = 0f; private var traslX0 = 0f; private var traslY0 = 0f
    internal var staTrascinando = false

    /** Trascina la testa dove si vuole sulla home; un tocco semplice resta un tocco (lo gestisce il rilevatore di gesti). */
    internal fun trascina(v: View, ev: MotionEvent): Boolean {
        when (ev.actionMasked) {
            MotionEvent.ACTION_DOWN -> { trascinaX0 = ev.rawX; trascinaY0 = ev.rawY; traslX0 = v.translationX; traslY0 = v.translationY; staTrascinando = false }
            MotionEvent.ACTION_MOVE -> {
                val dx = ev.rawX - trascinaX0; val dy = ev.rawY - trascinaY0
                if (!staTrascinando && (abs(dx) > dp(10) || abs(dy) > dp(10))) { staTrascinando = true; v.parent?.requestDisallowInterceptTouchEvent(true) }
                if (staTrascinando) { v.translationX = traslX0 + dx; v.translationY = traslY0 + dy; limitaPosizione(v); strato.riposiziona(); aggiornaFondoVetro(false) }
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> if (staTrascinando) {
                staTrascinando = false
                prefs.posizioneX = v.translationX / radice.width.coerceAtLeast(1); prefs.posizioneY = v.translationY / radice.height.coerceAtLeast(1)
            }
        }
        return true
    }

    /** Tiene la testa dentro lo schermo. */
    internal fun limitaPosizione(v: View) {
        val l = IntArray(2); v.getLocationOnScreen(l)
        val sx = l[0] - v.translationX; val sy = l[1] - v.translationY
        val w = resources.displayMetrics.widthPixels; val h = resources.displayMetrics.heightPixels
        v.translationX = v.translationX.coerceIn(-sx, w - v.width - sx)
        v.translationY = v.translationY.coerceIn(-sy, h - v.height - sy)
    }

    internal var fondoSfocato: Bitmap? = null

    /** Liquid glass: lo sfondo della home in piccolo e sfocato, una volta per colore; la faccina ne usa la parte che ha dietro. */
    internal fun aggiornaFondoVetro(rifai: Boolean) {
        if (prefs.aspetto != "vetro" || !::radice.isInitialized || radice.width == 0) { if (::faccina.isInitialized) faccina.impostaFondo(null, 1f, 0f, 0f); return }
        val s = 0.25f
        if (rifai || fondoSfocato == null) {
            val w = (radice.width * s).toInt().coerceAtLeast(1); val h = (radice.height * s).toInt().coerceAtLeast(1)
            val piccolo = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
            val c = Canvas(piccolo); c.scale(s, s); radice.background?.let { it.setBounds(0, 0, radice.width, radice.height); it.draw(c) }
            // vetro limpido: solo un velo di sfocatura, lo sfondo si riconosce attraverso la testa
            val ridotto = Bitmap.createScaledBitmap(piccolo, (w / 2).coerceAtLeast(1), (h / 2).coerceAtLeast(1), true)
            fondoSfocato = Bitmap.createScaledBitmap(ridotto, w, h, true)
        }
        val a = IntArray(2); val b = IntArray(2); radice.getLocationOnScreen(a); faccina.getLocationOnScreen(b)
        faccina.impostaFondo(fondoSfocato, s, (b[0] - a[0]).toFloat(), (b[1] - a[1]).toFloat())
    }

    internal fun rimettiPosizione() {
        if (!::radice.isInitialized || radice.width == 0) return
        cartaFaccina.translationX = prefs.posizioneX * radice.width; cartaFaccina.translationY = prefs.posizioneY * radice.height
        limitaPosizione(cartaFaccina)
    }

    internal fun aggiornaNotaRiposo() { if (::riposo.isInitialized) riposo.nota.text = listOf(infoSveglia, infoCarica).filter { it.isNotEmpty() }.joinToString("  ·  ") }

    internal fun aggiornaData() {
        val f = SimpleDateFormat("EEEE d MMMM", Locale.ITALIAN)
        val t = f.format(Date()).replaceFirstChar { it.uppercase() }
        testoData.text = t
        val sveglia = (getSystemService(Context.ALARM_SERVICE) as AlarmManager).nextAlarmClock
        infoSveglia = if (sveglia == null) "" else "Sveglia " + DateFormat.getTimeFormat(this).format(Date(sveglia.triggerTime))
        aggiornaNotaRiposo()
    }

    // ---------- app, dock, cassetto, stanze ----------
    internal fun ricarica() {
        tutte = apps.carica(); daRicaricare = false
        filtra(ricerca.text.toString()); ricostruisciDock()
    }

    internal fun dockCorrente(): List<ComponentName> {
        val scelto = prefs.dock
        val base = scelto ?: apps.predefinite().take(5)
        val esistenti = tutte.map { it.componente }.toSet()
        return base.filter { it in esistenti }.take(6)
    }

    internal fun ricostruisciDock() {
        fileDock.removeAllViews()
        val misura = dp(64)
        for (cn in dockCorrente()) {
            val app = tutte.firstOrNull { it.componente == cn } ?: continue
            val iv = ImageView(this).apply { contentDescription = app.nome; setPadding(dp(4), dp(4), dp(4), dp(4)) }
            apps.icona(app, misura) { iv.setImageBitmap(it) }
            iv.setOnClickListener { apri(app) }
            iv.setOnLongClickListener { opzioni(app); true }
            fileDock.addView(iv, LinearLayout.LayoutParams(misura + dp(8), misura + dp(8)).apply { marginStart = dp(6); marginEnd = dp(6) })
        }
        val tasto = PuntiView(this, 3, 3).apply {
            contentDescription = "Tutte le app"
            setOnClickListener { feedback.suona("stanza"); apriCassetto() }
        }
        fileDock.addView(tasto, LinearLayout.LayoutParams(misura + dp(8), misura + dp(8)).apply { marginStart = dp(6); marginEnd = dp(6) })
    }

    internal fun filtra(q: String) {
        val c = Comandi.interpreta(q)
        comandoCorrente = c
        cartaComando.visibility = if (c != null) View.VISIBLE else View.GONE
        if (c != null) cartaComando.text = Comandi.descrizione(c) + "   ›"
        val k = App.semplifica(q.trim().replace(Regex("^(?:apri|avvia|lancia)\\s+", RegexOption.IGNORE_CASE), ""))
        val s = stanzaScelta
        val base = if (s == null) tutte else tutte.filter { it.componente.packageName in s.pacchetti }
        if (k.isEmpty() && s == null) {
            val presenti = base.map { it.componente.flattenToString() }.toSet()
            cartelleMostrate = cartelle.filter { c -> c.app.any { it in presenti } }
            val dentro = cartelleMostrate.flatMap { it.app }.toSet()
            mostrate = base.filter { it.componente.flattenToString() !in dentro }
        } else {
            cartelleMostrate = emptyList()
            mostrate = if (k.isEmpty()) base else base.filter { it.chiave.contains(k) }   // la ricerca trova anche le app dentro le cartelle
        }
        (griglia.adapter as BaseAdapter).notifyDataSetChanged()
    }

    internal fun apri(app: App) {
        if (apps.lancia(app.componente)) feedback.suona("apri") else { feedback.suona("errore"); daRicaricare = true; ricarica() }
    }

    internal fun opzioni(app: App) {
        val nelDock = app.componente in dockCorrente()
        MaterialAlertDialogBuilder(this).setTitle(app.nome)
            .setItems(arrayOf(if (nelDock) "Togli dal dock" else "Metti nel dock", "Informazioni sull'app",
                if (CartelleDati.dove(cartelle, app.componente.flattenToString()) != null) "Togli dalla cartella" else "Metti in una cartella…")) { _, i ->
                if (i == 2) { mettiInCartella(app); return@setItems }
                if (i == 0) {
                    val d = dockCorrente().toMutableList()
                    if (nelDock) d.remove(app.componente) else if (d.size < 6) d.add(app.componente) else { feedback.suona("rifiuto"); return@setItems }
                    prefs.dock = d; ricostruisciDock(); feedback.suona("consenso")
                } else {
                    startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${app.componente.packageName}")))
                }
            }.show()
    }

    internal fun apriCassetto() {
        if (cassettoAperto) return
        if (daRicaricare || tutte.isEmpty()) ricarica()
        cassettoAperto = true
        cassetto.visibility = View.VISIBLE
        cassetto.translationY = resources.displayMetrics.heightPixels.toFloat()
        cassetto.animate().translationY(0f).setDuration(220).setInterpolator(DecelerateInterpolator()).start()
        caricaStanze(); aggiornaSensori()
    }

    internal fun chiudiCassetto() {
        if (!cassettoAperto) return
        cassettoAperto = false
        (getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).hideSoftInputFromWindow(ricerca.windowToken, 0)
        ricerca.setText(""); stanzaScelta = null
        cassetto.animate().translationY(resources.displayMetrics.heightPixels.toFloat()).setDuration(180).withEndAction { cassetto.visibility = View.GONE }.start()
        aggiornaSensori()
    }

    /** Le «stanze»: gruppi di app che usi insieme, calcolati sul tablet dall'uso reale (accesso all'uso delle app, da te concesso). Una volta al giorno. */
    internal fun caricaStanze() {
        if (!prefs.stanze || !Stanze.haAccesso(this)) { stanze = emptyList(); disegnaStanze(); return }
        val salvate = prefs.stanzeSalvate
        if (salvate != null && System.currentTimeMillis() - prefs.stanzeData < 24 * 3_600_000L) {
            stanze = try {
                val a = JSONArray(salvate)
                (0 until a.length()).map { i -> val o = a.getJSONObject(i); Stanze.Stanza(o.getString("n"), o.getJSONArray("p").let { p -> (0 until p.length()).map { p.getString(it) } }) }
            } catch (e: Exception) { emptyList() }
            disegnaStanze(); return
        }
        lavoro.execute {
            val l = Stanze.calcola(this)
            val a = JSONArray(); l.forEach { s -> a.put(JSONObject().put("n", s.nome).put("p", JSONArray(s.pacchetti))) }
            prefs.stanzeSalvate = a.toString(); prefs.stanzeData = System.currentTimeMillis()
            runOnUiThread { stanze = l; disegnaStanze() }
        }
    }

    internal fun disegnaStanze() {
        fileStanze.removeAllViews()
        if (stanze.isEmpty()) { barraStanze.visibility = View.GONE; return }
        barraStanze.visibility = View.VISIBLE
        fun chip(t: String, scelta: Boolean, f: () -> Unit) = testo(t, 14f).apply {
            gravity = Gravity.CENTER; setPadding(dp(16), dp(8), dp(16), dp(8))
            background = Temi.vetro(dp(20).toFloat(), if (scelta) Temi.TESTO else 0x33FFFFFF, if (scelta) 0x33FFFFFF else 0x0DFFFFFF)
            setOnClickListener { feedback.suona("stanza"); f() }
        }
        fileStanze.addView(chip("Tutte", stanzaScelta == null) { stanzaScelta = null; disegnaStanze(); filtra(ricerca.text.toString()) }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(8) })
        stanze.forEach { s -> fileStanze.addView(chip(s.nome, stanzaScelta === s) { stanzaScelta = s; disegnaStanze(); filtra(ricerca.text.toString()) }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(8) }) }
    }

    internal inner class AdapterApp : BaseAdapter() {
        override fun getCount() = cartelleMostrate.size + mostrate.size
        override fun getItem(i: Int): Any = if (i < cartelleMostrate.size) cartelleMostrate[i] else mostrate[i - cartelleMostrate.size]
        override fun getItemId(i: Int) = i.toLong()
        override fun getView(i: Int, v: View?, p: ViewGroup?): View {
            val voce = v as? LinearLayout ?: LinearLayout(this@MainActivity).apply {
                orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL; setPadding(dp(4), dp(6), dp(4), dp(6))
                addView(ImageView(context), LinearLayout.LayoutParams(dp(60), dp(60)))
                addView(TextView(context).apply { setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f); setTextColor(Temi.TESTO); gravity = Gravity.CENTER; maxLines = 2; ellipsize = android.text.TextUtils.TruncateAt.END }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(6) })
            }
            val icona = voce.getChildAt(0) as ImageView
            val nome = voce.getChildAt(1) as TextView
            if (i < cartelleMostrate.size) {
                val c = cartelleMostrate[i]
                nome.text = c.nome; icona.tag = c; icona.setImageDrawable(null)
                iconaCartella(c, dp(60)) { b -> if (icona.tag === c) icona.setImageBitmap(b) }
                voce.contentDescription = "Cartella ${c.nome}"
                voce.setOnClickListener { feedback.suona("stanza"); apriCartella(c) }
                voce.setOnLongClickListener { opzioniCartella(c); true }
                return voce
            }
            val app = mostrate[i - cartelleMostrate.size]
            voce.contentDescription = null
            nome.text = app.nome; icona.tag = app.componente; icona.setImageDrawable(null)
            apps.icona(app, dp(60)) { if (icona.tag == app.componente) icona.setImageBitmap(it) }
            voce.setOnClickListener { apri(app) }
            voce.setOnLongClickListener { opzioni(app); true }
            return voce
        }
    }

    /** Punti in griglia: nove per «tutte le app», tre in fila per le impostazioni. */
    internal inner class PuntiView(c: Context, private val righe: Int, private val colonne: Int) : View(c) {
        private val pennello = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Temi.TESTO }
        override fun onDraw(canvas: Canvas) {
            val lato = minOf(width / (colonne + 1f), height / (righe + 1f), width / 4f)
            val raggio = lato * 0.16f
            for (r in 0 until righe) for (k in 0 until colonne) {
                canvas.drawCircle(width / 2f + (k - (colonne - 1) / 2f) * lato * 1.25f, height / 2f + (r - (righe - 1) / 2f) * lato * 1.25f, raggio.coerceAtLeast(dp(2).toFloat()), pennello)
            }
        }
        init { isClickable = true; isFocusable = true }
    }

    /** Il microfono: capsula, arco e piedino, disegnati a mano. */
    internal inner class MicView(c: Context) : View(c) {
        private val riempi = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Temi.TESTO }
        private val linea = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Temi.TESTO; style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
        override fun onDraw(canvas: Canvas) {
            val cx = width / 2f; val cy = height / 2f; val u = min(width, height) / 100f
            linea.strokeWidth = 4f * u
            canvas.drawRoundRect(android.graphics.RectF(cx - 9f * u, cy - 25f * u, cx + 9f * u, cy + 6f * u), 9f * u, 9f * u, riempi)
            canvas.drawArc(android.graphics.RectF(cx - 17f * u, cy - 14f * u, cx + 17f * u, cy + 20f * u), 0f, 180f, false, linea)
            canvas.drawLine(cx, cy + 20f * u, cx, cy + 28f * u, linea)
            canvas.drawLine(cx - 8f * u, cy + 28f * u, cx + 8f * u, cy + 28f * u, linea)
        }
        init { isClickable = true; isFocusable = true }
    }

    // ---------- contesto: mattina, sera, auto, comodino ----------
    /** Decide il momento (mattina/sera/auto/comodino), la luminosità della sola finestra del launcher e le schermate a tutto campo. */
    internal fun aggiornaContesto() {
        val ora = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
        val auto = autoBt || (prefs.caricatoreComeAuto && inCarica)
        val c = ContestoLogica.calcola(ora, inCarica, auto, prefs.manuale, prefs.comodinoAutomatico)
        val cambiato = c != contestoAttuale
        contestoAttuale = c; carte.contesto = c
        val l = ContestoLogica.luminosita(c, ora, prefs.luminositaSera)
        window.attributes = window.attributes.also { it.screenBrightness = if (l < 0f) WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE else l }
        velaSera.visibility = if (c == Contesto.SERA) View.VISIBLE else View.GONE
        superficieComodino.visibility = if (c == Contesto.COMODINO) View.VISIBLE else View.GONE
        if (c == Contesto.COMODINO && inPrimoPiano) riposo.mostra() else riposo.nascondi()
        superficieAuto.visibility = if (c == Contesto.AUTO) View.VISIBLE else View.GONE
        if (c == Contesto.COMODINO) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (cambiato) { carte.aggiornaBolle(); aggiornaSensori() }
    }

    internal fun apriNavigatore() {
        val i = packageManager.getLaunchIntentForPackage("com.google.android.apps.maps")
        if (i == null) { feedback.suona("errore"); Toast.makeText(this, "Google Maps non è installato", Toast.LENGTH_SHORT).show(); return }
        startActivity(i)
    }

    internal fun musicaAuto() {
        if (Musica.brano() != null) { Musica.playPausa(); return }
        try { startActivity(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_MUSIC)) }
        catch (e: ActivityNotFoundException) { feedback.suona("errore"); Toast.makeText(this, "Nessuna app di musica", Toast.LENGTH_SHORT).show() }
    }

    // ---------- comandi e voce ----------
    internal fun eseguiComando(c: Comando) {
        azioni.esegui(c)
        chiudiCassetto()
    }

    internal fun haRiconoscimentoVocale() = packageManager.queryIntentActivities(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH), 0).isNotEmpty()

    internal fun ascoltaVoce() {
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "it-IT").putExtra(RecognizerIntent.EXTRA_PROMPT, "Dimmi")
        try { startActivityForResult(i, RICHIESTA_VOCE) } catch (e: ActivityNotFoundException) { feedback.suona("errore"); Toast.makeText(this, "Il riconoscimento vocale non è disponibile", Toast.LENGTH_SHORT).show() }
    }

    /**
     * La frase dettata: prima i comandi con le loro regole, poi «apri <app>», poi (solo a voce) il piccolo classificatore per le richieste senza dati,
     * infine la ricerca nel cassetto. Le schermate di chiamata e WhatsApp aspettano comunque il tocco finale.
     */
    internal fun comandoVocale(frase: String) {
        val c = Comandi.interpreta(frase)
        if (c != null) { Toast.makeText(this, Comandi.descrizione(c), Toast.LENGTH_SHORT).show(); azioni.esegui(c); return }
        val m = Regex("^(?:apri|avvia|lancia)\\s+(.+)$", RegexOption.IGNORE_CASE).find(frase.trim())
        if (m != null) {
            if (daRicaricare || tutte.isEmpty()) tutte = apps.carica().also { daRicaricare = false }
            val k = App.semplifica(m.groupValues[1])
            val app = tutte.firstOrNull { it.chiave == k } ?: tutte.firstOrNull { it.chiave.contains(k) }
            if (app != null) { apri(app); return }
        }
        Classificatore.classifica(frase)?.let { e -> Toast.makeText(this, Comandi.descrizione(e.comando), Toast.LENGTH_SHORT).show(); azioni.esegui(e.comando); return }
        if (prefs.gemini && Risposte.sembraDomanda(frase)) { gemini(frase); return }
        apriCassetto(); ricerca.setText(frase)
    }

    @Suppress("DEPRECATION")
    override fun onActivityResult(codice: Int, esito: Int, dati: Intent?) {
        super.onActivityResult(codice, esito, dati)
        if (widget.risultato(codice, esito == RESULT_OK)) return
        if (codice == RICHIESTA_VOCE && esito == RESULT_OK) dati?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.let { comandoVocale(it) }
    }

    // ---------- l'«ospite» delle azioni: schede, voce, modalità ----------
    internal fun parla(t: String) { voce.parla(t) }

    /** Fumetto nuovo letto ad alta voce: sempre, o solo in modalità auto, come scelto nelle impostazioni. */
    internal fun leggiFumetto(f: Fumetto) {
        val quando = prefs.letturaFumetti
        if (quando == "mai" || (quando == "auto" && contestoAttuale != Contesto.AUTO)) return
        val app = if (f.daTelefono) f.appTelefono.ifEmpty { "telefono" } else apps.etichettaPacchetto(f.pacchetto) ?: "un'app"
        parla(Risposte.daLeggere(app, f.titolo, f.testo, f.chiamata, prefs.testoNotifiche))
    }

    override fun rispondi(chi: String, testo: String?) {
        val possibili = Notifiche.rispondibili()
        if (possibili.isEmpty()) { feedback.suona("errore"); carte.mostraDetto("Rispondi", "Non c'è nessun messaggio a cui rispondere."); return }
        val scelta = Risposte.destinatario(possibili.map { it.titolo }, chi, testo)
        if (scelta == null) { feedback.suona("errore"); carte.mostraDetto("Rispondi", "Non trovo un messaggio di «$chi» a cui rispondere."); return }
        val f = possibili[scelta.first]; val t = scelta.second
        if (t == null) { PonteTablet.apriDialogo(this, f); return }
        if (Notifiche.rispondi(this, f, t)) { feedback.suona("consenso"); faccina.espressione("felice"); Toast.makeText(this, "Risposto a ${f.titolo}: «$t»", Toast.LENGTH_SHORT).show() }
        else { feedback.suona("errore"); Toast.makeText(this, if (f.daTelefono) "Telefono non collegato: non è partita" else "Non è partita", Toast.LENGTH_LONG).show() }
    }

    override fun trovaTelefono() {
        if (prefs.telefonoBt == null) { carte.mostraDetto("Trova il telefono", "Prima scegli il telefono nelle impostazioni (sezione Telefono) e installa lì l'app MONOS Telefono.", azione = "Impostazioni" to { apriImpostazioni() }); return }
        if (!PonteTablet.trova(true)) { feedback.suona("errore"); carte.mostraDetto("Trova il telefono", "Il telefono non è collegato in Bluetooth: è lontano, spento o con il Bluetooth spento."); return }
        feedback.suona("consenso")
        MaterialAlertDialogBuilder(this).setTitle("Il telefono sta squillando").setMessage("Suona forte anche in silenzioso, per un minuto al massimo.")
            .setPositiveButton("L'ho trovato") { _, _ -> PonteTablet.trova(false) }.setCancelable(false).show()
    }

    /**
     * Gemini (l'app sul tablet) non offre a un'altra app il modo di avere la risposta indietro: si apre con la domanda già scritta e basta un tocco su «invia».
     * Il testo esce dal tablet solo in quel momento, e solo verso Gemini.
     */
    override fun gemini(domanda: String) {
        val pacchetto = Risposte.GEMINI
        val apri = packageManager.getLaunchIntentForPackage(pacchetto)
        if (apri == null) { feedback.suona("errore"); Toast.makeText(this, "Gemini non è installato su questo tablet", Toast.LENGTH_LONG).show(); return }
        val intento = if (domanda.isBlank()) apri
            else Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, domanda).setPackage(pacchetto)
        try {
            startActivity(intento)
            feedback.suona("apri"); faccina.espressione("felice")
            if (domanda.isNotBlank()) Toast.makeText(this, "Domanda pronta in Gemini: tocca invia", Toast.LENGTH_SHORT).show()
        } catch (e: ActivityNotFoundException) { try { startActivity(apri) } catch (e2: Exception) { feedback.suona("errore") } }
    }

    override fun espressione(nome: String) { faccina.espressione(nome) }
    override fun aggiornaPromemoria() { carte.mostraRicordi(Promemoria.scaduti(this)) { id -> Promemoria.togli(this, id); aggiornaPromemoria() } }

    override fun mostraDetto(titolo: String?, testo: String, leggi: Boolean) {
        carte.mostraDetto(titolo, testo); if (leggi) parla(testo)
    }

    override fun modalita(auto: Boolean?, comodino: Boolean?) {
        when {
            auto == true -> prefs.scegliModalita("auto")
            comodino == true -> prefs.scegliModalita("comodino")
            else -> { prefs.scegliModalita("normale"); if (auto == false) autoBt = false }
        }
        feedback.suona("consenso"); aggiornaContesto()
    }

    override fun mostraMeteo(luogo: String?) {
        meteoEspanso = true
        Meteo.carica(this, luogo ?: prefs.citta) { e ->
            runOnUiThread {
                meteoEsito = e; meteoT = System.currentTimeMillis(); mostraSchedaMeteo()
                when (e) {
                    is Meteo.Esito.Ok -> { val d = e.dati; parla((if (d.luogo == "Qui") "Meteo: " else "Meteo a ${d.luogo}: ") + Meteo.frase(d)); faccina.espressione("felice") }
                    Meteo.Esito.SenzaLuogo -> carte.mostraDetto("Meteo", "Non so dove sei: scrivi la città nelle impostazioni o dai al tablet la posizione.", azione = "Impostazioni" to { apriImpostazioni() })
                    Meteo.Esito.CittaNonTrovata -> carte.mostraDetto("Meteo", "Non trovo questa città.")
                    Meteo.Esito.NessunaRete -> carte.mostraDetto("Meteo", "Senza rete non posso scaricare il meteo.")
                }
            }
        }
    }

    internal fun aggiornaMeteo(forza: Boolean = false) {
        if (!forza && meteoEsito != null && System.currentTimeMillis() - meteoT < 30 * 60_000L) return
        meteoT = System.currentTimeMillis()
        Meteo.carica(this, prefs.citta) { e -> runOnUiThread { meteoEsito = e; mostraSchedaMeteo() } }
    }

    internal fun mostraSchedaMeteo() {
        carte.mostraMeteo(meteoEsito, meteoEspanso,
            { if (meteoEsito is Meteo.Esito.Ok) { meteoEspanso = !meteoEspanso; mostraSchedaMeteo() } else apriImpostazioni() },
            { prefs.meteoSuggerimento = false; mostraSchedaMeteo() })
    }

    override fun mostraImpegni(giorno: Int) {
        if (!Agenda.haPermesso(this)) { giornoImpegniInSospeso = giorno; requestPermissions(arrayOf(Manifest.permission.READ_CALENDAR), R_IMPEGNI); return }
        lavoro.execute {
            val l = Agenda.delGiorno(this, giorno)
            runOnUiThread {
                val quando = listOf("Oggi", "Domani", "Dopodomani").getOrElse(giorno) { "Quel giorno" }
                orologio.removeCallbacks(togliImpegni)
                if (l.isEmpty()) { carte.mostraImpegni("", emptyList()); mostraDetto("Impegni", "${quando.lowercase().replaceFirstChar { it.uppercase() }}: nessun impegno.", true); return@runOnUiThread }
                val f = DateFormat.getTimeFormat(this)
                val righe = l.map { if (it.tuttoGiorno) "Tutto il giorno · ${it.titolo}" else "${f.format(Date(it.inizio))} · ${it.titolo}" }
                carte.mostraImpegni("$quando · ${l.size} " + if (l.size == 1) "impegno" else "impegni", righe)
                parla("$quando hai ${l.size} " + (if (l.size == 1) "impegno" else "impegni") + ": " + l.take(4).joinToString(". ") { if (it.tuttoGiorno) "tutto il giorno ${it.titolo}" else "alle ${f.format(Date(it.inizio))} ${it.titolo}" })
                orologio.postDelayed(togliImpegni, 120_000)
            }
        }
    }

    override fun mostraFoto(giorno: Int) {
        lavoro.execute {
            val l = Foto.del(this, giorno)
            runOnUiThread {
                val nome = when (giorno) { 0 -> "oggi"; 1 -> "ieri"; else -> "l'altro ieri" }
                if (l.isEmpty()) { carte.mostraDetto("Foto", "Nessuna foto di $nome."); return@runOnUiThread }
                apriPannelloFoto("Foto di $nome · ${l.size}", l)
            }
        }
    }

    override fun leggiNotifiche(riassunto: Boolean) {
        if (!Notifiche.collegato) { carte.mostraDetto("Notifiche", "Per leggerle serve l'accesso alle notifiche.", azione = "Attiva" to { Carte.apriAccesso(this) }); return }
        val l = Notifiche.elenco()
        if (l.isEmpty()) { mostraDetto("Notifiche", "Nessuna notifica.", true); return }
        val nome = { f: Fumetto -> apps.etichettaPacchetto(f.pacchetto) ?: "Notifica" }
        val t = if (riassunto) {
            "Hai ${l.size} " + (if (l.size == 1) "notifica" else "notifiche") + ": " +
                l.groupBy(nome).entries.sortedByDescending { it.value.size }.take(4).joinToString(", ") { "${it.value.size} da ${it.key}" } + "."
        } else l.take(5).joinToString("\n") { f -> nome(f) + ": " + listOf(f.titolo, f.testo).filter { it.isNotBlank() }.joinToString(" — ") }
        mostraDetto(if (riassunto) "Riassunto" else "Notifiche", t, true)
    }

    /** Il saluto: ora del giorno, il meteo, gli impegni di oggi, quante notifiche. Letto ad alta voce se lo chiedi o se l'hai attivato. */
    override fun buongiorno() { costruisciSaluto(true) }

    internal fun costruisciSaluto(leggi: Boolean) {
        val ora = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
        val saluto = when { ora < 5 -> "Buonanotte"; ora < 13 -> "Buongiorno"; ora < 18 -> "Buon pomeriggio"; else -> "Buonasera" }
        val titolo = saluto + (prefs.nome?.let { ", $it" } ?: "")
        lavoro.execute {
            val impegni = if (Agenda.haPermesso(this)) Agenda.delGiorno(this, 0) else emptyList()
            Meteo.carica(this, prefs.citta) { e ->
                runOnUiThread {
                    val righe = ArrayList<String>()
                    (e as? Meteo.Esito.Ok)?.let { righe.add("Oggi: " + Meteo.frase(it.dati) + ".") }
                    val f = DateFormat.getTimeFormat(this)
                    if (impegni.isNotEmpty()) righe.add(if (impegni.size == 1) "Hai un impegno: ${impegni[0].titolo}" + (if (impegni[0].tuttoGiorno) "." else " alle ${f.format(Date(impegni[0].inizio))}.")
                        else "Hai ${impegni.size} impegni, il primo è ${impegni[0].titolo}" + (if (impegni[0].tuttoGiorno) "." else " alle ${f.format(Date(impegni[0].inizio))}."))
                    val n = Notifiche.elenco().size
                    if (n > 0) righe.add("Hai $n " + if (n == 1) "notifica." else "notifiche.")
                    if (righe.isEmpty()) righe.add("Tutto tranquillo.")
                    val corpo = righe.joinToString(" ")
                    val azione = if (prefs.nome == null) "Come ti chiami?" to { apriImpostazioni() } else null
                    carte.mostraDetto(titolo, corpo, 40_000, azione)
                    faccina.espressione("felice"); feedback.suona("ciao")
                    if (leggi) parla("$titolo. $corpo")
                }
            }
        }
    }

    /** Una volta al giorno, al primo sblocco (o alla prima apertura con lo schermo sbloccato). */
    internal fun salutoDelGiorno() {
        if ((getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).isKeyguardLocked) return
        val oggi = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(Date())
        if (prefs.ultimoSaluto == oggi || Calendar.getInstance().get(Calendar.HOUR_OF_DAY) < 5) return
        prefs.ultimoSaluto = oggi
        costruisciSaluto(prefs.salutoVoce)
    }

    // ---------- chiamate in arrivo ----------
    internal fun nomeDa(numero: String?): String {
        if (numero.isNullOrBlank()) return "Numero sconosciuto"
        if (checkSelfPermission(Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED) try {
            contentResolver.query(Uri.withAppendedPath(ContactsContract.PhoneLookup.CONTENT_FILTER_URI, Uri.encode(numero)), arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME), null, null, null)
                ?.use { if (it.moveToFirst()) return it.getString(0) }
        } catch (e: Exception) { }
        return numero
    }

    @SuppressLint("MissingPermission")
    internal fun rispondiChiamata() {
        try {
            if (checkSelfPermission(Manifest.permission.ANSWER_PHONE_CALLS) != PackageManager.PERMISSION_GRANTED) throw SecurityException()
            (getSystemService(Context.TELECOM_SERVICE) as TelecomManager).acceptRingingCall(); feedback.suona("consenso")
        } catch (e: SecurityException) { feedback.suona("errore"); Toast.makeText(this, "Manca il permesso di rispondere alle chiamate", Toast.LENGTH_SHORT).show() }
    }

    @SuppressLint("MissingPermission")
    internal fun rifiutaChiamata() {
        if (Build.VERSION.SDK_INT < 28) return
        try {
            if (checkSelfPermission(Manifest.permission.ANSWER_PHONE_CALLS) != PackageManager.PERMISSION_GRANTED) throw SecurityException()
            (getSystemService(Context.TELECOM_SERVICE) as TelecomManager).endCall(); feedback.suona("rifiuto")
        } catch (e: SecurityException) { feedback.suona("errore"); Toast.makeText(this, "Manca il permesso di rifiutare le chiamate", Toast.LENGTH_SHORT).show() }
    }

    /** Scheda con nome e tasti; se c'è il microfono si può anche rispondere a voce («rispondi» / «rifiuta»). */
    internal fun chiamataInArrivo(numero: String?) {
        val chi = nomeDa(numero)
        carte.mostraChiamata(chi, { rispondiChiamata() }, if (Build.VERSION.SDK_INT >= 28) ({ rifiutaChiamata() }) else null)
        feedback.suona("richiesta"); faccina.espressione("sorpresa")
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED && ascolto.disponibile) {
            parla("Chiamata da $chi. Rispondo?")
            orologio.postDelayed({
                ascolto.unaFrase { f ->
                    val t = f?.lowercase().orEmpty()
                    if (Regex("\\b(s[iì]|rispondi|rispondo|ok)\\b").containsMatchIn(t)) rispondiChiamata()
                    else if (Regex("\\b(no|rifiuta|rifiuto)\\b").containsMatchIn(t)) rifiutaChiamata()
                }
            }, 3200)
        }
    }

    // ---------- sguardo, gesti, parola di risveglio ----------
    @Suppress("DEPRECATION")
    internal fun gradiSchermo() = windowManager.defaultDisplay.rotation * 90

    /** Ferma o fa partire fotocamera (sguardo, gesti) e ascolto del richiamo: solo con la home davanti e senza altre schermate aperte. */
    internal fun aggiornaSensori() {
        val libera = inPrimoPiano && pannello == null && !cassettoAperto && contestoAttuale != Contesto.COMODINO
        val camera = libera && (prefs.sguardo || prefs.gestiMano) && checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        if (camera) {
            val o = occhio ?: Sguardo(this, { prefs.invertiSguardo }, { gradiSchermo() },
                { nx, ny -> if (prefs.sguardo) faccina.guardaVerso(nx, ny) },
                { presente -> if (prefs.sguardo) { if (presente) faccina.attivita() else faccina.dormi() } },
                { g ->
                    if (prefs.gestiMano) when (g) {
                        Gesto.PROSSIMO -> { Musica.comanda(AzioneMusica.AVANTI); feedback.suona("tocco") }
                        Gesto.SILENZIO -> { voce.ferma(); Musica.comanda(AzioneMusica.PAUSA); feedback.suona("rifiuto") }
                    }
                }, { prefs.gestiMano }).also { occhio = it }
            if (!o.inFunzione && !o.avvia()) { prefs.sguardo = false; prefs.gestiMano = false; Toast.makeText(this, "Fotocamera frontale non disponibile: sguardo e gesti spenti", Toast.LENGTH_LONG).show() }
        } else occhio?.ferma()
        val ascolta = libera && prefs.parolaRisveglio && checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        if (ascolta) {
            val r = risveglio ?: ParolaRisveglio(this) { dopo -> alRichiamo(dopo) }.also { n -> n.errore = { m -> runOnUiThread { Toast.makeText(this, "«Ehi MONOS»: $m", Toast.LENGTH_LONG).show() } }; n.avviso = { m -> Toast.makeText(this, m, Toast.LENGTH_LONG).show() }; risveglio = n }
            r.avvia()
        } else risveglio?.ferma()
    }

    /** «Ehi MONOS, …»: se c'è già la richiesta parte; se c'è solo il richiamo MONOS si gira e ascolta la frase. In ogni caso poi riprende l'ascolto del richiamo. */
    internal fun alRichiamo(dopo: String) {
        feedback.suona("richiesta"); faccina.espressione("sorpresa")
        if (dopo.isNotBlank()) { comandoVocale(dopo); orologio.postDelayed({ aggiornaSensori() }, 1500); return }
        ascolto.unaFrase { f -> f?.let { comandoVocale(it) }; aggiornaSensori() }
    }

    // ---------- batteria e umore ----------
    internal fun aggiornaBatteria(i: Intent) {
        val livello = i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1); val scala = i.getIntExtra(BatteryManager.EXTRA_SCALE, 100)
        val stato = i.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
        val carica = stato == BatteryManager.BATTERY_STATUS_CHARGING || stato == BatteryManager.BATTERY_STATUS_FULL
        if (livello < 0) return
        val pc = livello * 100 / scala
        var tempo = ""
        if (carica && stato != BatteryManager.BATTERY_STATUS_FULL && Build.VERSION.SDK_INT >= 28) {
            val ms = (getSystemService(Context.BATTERY_SERVICE) as BatteryManager).computeChargeTimeRemaining()
            if (ms > 0) { val min = (ms / 60_000).toInt(); tempo = " · pieno tra " + if (min < 90) "$min min" else "${min / 60} h ${min % 60} min" }
        }
        testoBatteria.text = if (carica) "$pc % · in carica$tempo" else "$pc %"
        infoCarica = if (carica) "$pc %$tempo" else "$pc %"
        aggiornaNotaRiposo()
        val bassa = pc <= 15 && !carica
        if (bassa && !batteriaAvvisata) { batteriaAvvisata = true; feedback.suona("batteria") }
        if (carica || pc > 20) batteriaAvvisata = false
        val primaCarica = inCarica; inCarica = carica
        faccina.impostaUmore(umoreDa(bassa, carica))
        if (primaCarica != carica) aggiornaContesto()
    }

    internal fun umoreDa(batteriaBassa: Boolean, carica: Boolean): Umore {
        val ora = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
        return when { batteriaBassa -> Umore.TRISTE; carica -> Umore.CARICA; ora >= 23 || ora < 6 -> Umore.NOTTE; else -> Umore.NORMALE }
    }

    /** Il prossimo impegno del calendario sotto la data; la lettura va fuori dal filo principale. */
    internal fun aggiornaImpegno() {
        if (!prefs.impegni) { testoImpegno.visibility = View.GONE; return }
        lavoro.execute {
            val adesso = System.currentTimeMillis()
            val i = Agenda.prossimo(this, adesso)
            val t = i?.let { Agenda.testo(it, adesso) { ms -> DateFormat.getTimeFormat(this).format(Date(ms)) } }
            runOnUiThread { if (t == null) testoImpegno.visibility = View.GONE else { testoImpegno.text = t; testoImpegno.visibility = View.VISIBLE } }
        }
    }

    // ---------- foto ----------
    internal fun apriPannelloFoto(titolo: String, l: List<Uri>) {
        chiudiPannello()
        val velo = FrameLayout(this).apply { setBackgroundColor(0xF0101216.toInt()); isClickable = true }
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(20), dp(20), dp(20), dp(20)) }
        col.addView(testo(titolo, 22f, Temi.TESTO, true))
        val g = GridView(this).apply {
            numColumns = maxOf(3, (resources.displayMetrics.widthPixels / densita / 150f).toInt())
            horizontalSpacing = dp(8); verticalSpacing = dp(8); stretchMode = GridView.STRETCH_COLUMN_WIDTH
            selector = android.graphics.drawable.ColorDrawable(0); isVerticalScrollBarEnabled = false
            adapter = object : BaseAdapter() {
                override fun getCount() = l.size
                override fun getItem(i: Int) = l[i]
                override fun getItemId(i: Int) = i.toLong()
                override fun getView(i: Int, v: View?, p: ViewGroup?): View {
                    val iv = v as? ImageView ?: object : ImageView(this@MainActivity) {
                        override fun onMeasure(w: Int, h: Int) { super.onMeasure(w, w) }
                    }.apply { scaleType = ImageView.ScaleType.CENTER_CROP; background = Temi.vetro(dp(12).toFloat()) }
                    val uri = l[i]
                    iv.tag = uri; iv.setImageDrawable(null)
                    val c = cacheMiniature.get(uri)
                    if (c != null) iv.setImageBitmap(c) else miniature.execute {
                        val b = Foto.miniatura(this@MainActivity, uri, 240)
                        if (b != null) { cacheMiniature.put(uri, b); runOnUiThread { if (iv.tag == uri) iv.setImageBitmap(b) } }
                    }
                    iv.setOnClickListener {
                        try { startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "image/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)) }
                        catch (e: ActivityNotFoundException) { Toast.makeText(this@MainActivity, "Nessuna app per aprire le foto", Toast.LENGTH_SHORT).show() }
                    }
                    return iv
                }
            }
        }
        col.addView(g, LinearLayout.LayoutParams(-1, 0, 1f).apply { topMargin = dp(12) })
        col.addView(testo("Chiudi", 16f, Temi.SU_PRIMARIO).apply { typeface = android.graphics.Typeface.DEFAULT_BOLD }.apply {
            gravity = Gravity.CENTER; setPadding(dp(14), dp(14), dp(14), dp(14)); background = Temi.primario(dp(24).toFloat())
            setOnClickListener { chiudiPannello() }
        }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(10) })
        velo.addView(col, FrameLayout.LayoutParams(-1, -1))
        pannello = velo; contenuto.addView(velo, FrameLayout.LayoutParams(-1, -1)); aggiornaSensori()
    }

    // ---------- permessi ----------
    override fun onRequestPermissionsResult(codice: Int, permessi: Array<out String>, esiti: IntArray) {
        super.onRequestPermissionsResult(codice, permessi, esiti)
        val ok = esiti.isNotEmpty() && esiti[0] == PackageManager.PERMISSION_GRANTED
        when (codice) {
            Azioni.RICHIESTA_CONTATTI, Azioni.RICHIESTA_CHIAMATA, Azioni.RICHIESTA_POSIZIONE, Azioni.RICHIESTA_FOTO,
            Azioni.RICHIESTA_NOTIFICHE_POST, Azioni.RICHIESTA_POSIZIONE_SOTTOFONDO -> azioni.permesso(codice, ok)
            RICHIESTA_AUDIO -> { prefs.onde = ok; interruttoreOnde?.let { it.isChecked = ok }; carte.aggiornaMusica(); if (!ok) Toast.makeText(this, "Senza il permesso audio la striscia mostra solo l'avanzamento", Toast.LENGTH_SHORT).show() }
            Azioni.RICHIESTA_CALENDARIO -> { prefs.impegni = ok; interruttoreImpegni?.let { it.isChecked = ok }; aggiornaImpegno() }
            R_IMPEGNI -> if (ok) mostraImpegni(giornoImpegniInSospeso) else Toast.makeText(this, "Senza il permesso del calendario non posso leggere gli impegni", Toast.LENGTH_SHORT).show()
            R_POS_METEO -> if (ok) { prefs.citta = null; campoCitta?.setText(""); aggiornaMeteo(true) } else Toast.makeText(this, "Senza la posizione serve la città", Toast.LENGTH_SHORT).show()
            R_BT_TELEFONO -> if (ok) sceltaTelefono() else Toast.makeText(this, "Senza il permesso Bluetooth non vedo i dispositivi abbinati", Toast.LENGTH_SHORT).show()
            R_BLUETOOTH -> if (ok) sceltaBluetooth() else Toast.makeText(this, "Senza il permesso Bluetooth non vedo i dispositivi abbinati", Toast.LENGTH_SHORT).show()
            R_CAMERA, R_MICROFONO, R_TELEFONO -> inSospeso.remove(codice)?.let { (sw, applica) ->
                if (ok) { applica(); sw.isChecked = true } else { sw.isChecked = false; Toast.makeText(this, "Permesso negato: funzione spenta", Toast.LENGTH_SHORT).show() }
            }
        }
    }

    internal fun chiedi(codice: Int, permessi: Array<String>, sw: MaterialSwitch, applica: () -> Unit) {
        if (permessi.all { checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }) { applica(); sw.isChecked = true }
        else { sw.isChecked = false; inSospeso[codice] = sw to applica; requestPermissions(permessi, codice) }
    }

    // ---------- ciclo di vita ----------
    override fun onStart() {
        super.onStart()
        val f = IntentFilter().apply { addAction(Intent.ACTION_PACKAGE_ADDED); addAction(Intent.ACTION_PACKAGE_REMOVED); addAction(Intent.ACTION_PACKAGE_CHANGED); addAction(Intent.ACTION_PACKAGE_REPLACED); addDataScheme("package") }
        ContextCompat.registerReceiver(this, pacchetti, f, ContextCompat.RECEIVER_NOT_EXPORTED)
        ContextCompat.registerReceiver(this, sbloccato, IntentFilter(Intent.ACTION_USER_PRESENT), ContextCompat.RECEIVER_EXPORTED)
        ContextCompat.registerReceiver(this, batteria, IntentFilter(Intent.ACTION_BATTERY_CHANGED), ContextCompat.RECEIVER_NOT_EXPORTED)?.let { aggiornaBatteria(it) }
        avviaTelefono()
        widget.avvia()
    }

    override fun onResume() {
        super.onResume()
        inPrimoPiano = true
        if (daRicaricare || tutte.isEmpty()) ricarica()
        faccina.riprendi(); carte.riprendi(); aggiornaRigaAccesso(); aggiornaRigaAccessibilita()
        orologio.removeCallbacks(giroMinuto); orologio.post(giroMinuto)
        if (contestoAttuale == Contesto.COMODINO) riposo.mostra()
        aggiornaMeteo(); aggiornaPromemoria(); salutoDelGiorno(); aggiornaSensori()
    }

    override fun onPause() {
        inPrimoPiano = false
        faccina.pausa(); riposo.nascondi(); carte.pausa(); orologio.removeCallbacks(giroMinuto)
        aggiornaSensori()
        super.onPause()
    }

    override fun onStop() {
        unregisterReceiver(pacchetti); unregisterReceiver(sbloccato); unregisterReceiver(batteria); fermaTelefono()
        widget.ferma()
        super.onStop()
    }

    override fun onDestroy() {
        try { unregisterReceiver(bluetoothAuto) } catch (e: Exception) { }
        Musica.alRitmo = null; Promemoria.ascolto = null
        occhio?.ferma(); risveglio?.ferma(); ascolto.ferma(); voceV?.chiudi()
        carte.chiudi(); azioni.chiudi(); lavoro.shutdown(); miniature.shutdown(); feedback.chiudi(); apps.chiudi()
        super.onDestroy()
    }

    /** Il tasto Home mentre il launcher è già aperto riporta alla schermata principale. */
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (intent.action == Intent.ACTION_MAIN) { chiudiPannello(); chiudiCassetto() }
        // solo nelle build di prova: mostra due fumetti d'esempio per controllare il disegno (non esiste nella build firmata)
        if (applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE != 0 && intent.hasExtra("prova_fumetti")) {
            val ora = System.currentTimeMillis()
            window.decorView.postDelayed({ strato.mostra(listOf(
                Fumetto("prova1", "com.android.settings", "Prova: apre Impostazioni", "Testo di esempio della notifica", ora, null, true, true),
                Fumetto("prova2", packageName, "Seconda prova", "Un altro testo di esempio", ora - 60_000, null, true, true),
            ), 0, true) }, 900)
        }
        // idem: due fumetti «dal telefono» (messaggio con risposta e chiamata) per provare disegno e finestre senza il telefono
        if (applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE != 0 && intent.hasExtra("prova_telefono")) {
            val ora = System.currentTimeMillis()
            window.decorView.postDelayed({
                Notifiche.daTelefono(Fumetto("tel:p1", "com.whatsapp", "Marco", "Ci vediamo alle otto?", ora - 30_000, null, true, true, daTelefono = true, puoRispondere = true, appTelefono = "WhatsApp"))
                Notifiche.daTelefono(Fumetto("tel:chiamata", "", "Chiamata in arrivo", "Mario Rossi", ora, null, true, false, daTelefono = true, chiamata = true, appTelefono = "Telefono"))
            }, 900)
        }
    }

    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        when { pannello != null -> chiudiPannello(); cassettoAperto -> chiudiCassetto() }   // su una home il tasto Indietro non fa uscire
    }

    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        rilevatore.onTouchEvent(ev)
        if (!cassettoAperto && pannello == null && contestoAttuale != Contesto.COMODINO && (ev.actionMasked == MotionEvent.ACTION_DOWN || ev.actionMasked == MotionEvent.ACTION_MOVE)) {
            val l = IntArray(2); faccina.getLocationOnScreen(l)
            val cx = l[0] + faccina.width / 2.0; val cy = l[1] + faccina.height / 2.0
            faccina.guardaVerso((ev.rawX - cx) / (radice.width / 2.0), (ev.rawY - cy) / (radice.height / 2.0))
        }
        return super.dispatchTouchEvent(ev)
    }
}
