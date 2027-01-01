package app.monos.launcher

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import androidx.appcompat.app.AlertDialog
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.WindowManager
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.Toast
import app.monos.ponte.Msg
import app.monos.ponte.Protocollo
import java.io.IOException
import java.util.concurrent.Executors

/**
 * Il lato Tab del collegamento col telefono: si collega via Bluetooth al telefono abbinato (app MONOS Telefono),
 * ne riceve notifiche e chiamate (che diventano fumetti, come quelle del Tab) e gli rimanda risposte e comandi di chiamata.
 * Tutto resta fra i due dispositivi: nessun server, nessuna rete.
 */
object PonteTablet {
    private val ui = Handler(Looper.getMainLooper())
    private val scrittura = Executors.newSingleThreadExecutor()
    private val blocco = Any()
    @Volatile private var thread: Thread? = null
    @Volatile private var attivo = false
    @Volatile private var socket: BluetoothSocket? = null
    @Volatile private var indirizzo: String? = null

    /** spento · cerca · collegato · senza permesso · bluetooth spento */
    @Volatile var stato = "spento"; private set
    @Volatile var nomeTelefono: String? = null; private set
    /** Sul filo principale a ogni cambio di stato. */
    var cambio: (() -> Unit)? = null

    val collegato get() = stato == "collegato"
    fun haPermesso(ctx: Context) = Build.VERSION.SDK_INT < 31 || ctx.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED

    private fun imposta(s: String, nome: String? = nomeTelefono) { stato = s; nomeTelefono = nome; ui.post { cambio?.invoke() } }

    /** Parte se c'è un telefono scelto; se cambia il telefono si richiama `riavvia`. Si può chiamare più volte. */
    fun avvia(ctx: Context) {
        val app = ctx.applicationContext
        val voluto = Prefs(app).telefonoBt ?: return
        synchronized(blocco) {
            if (thread?.isAlive == true && indirizzo == voluto) return
            indirizzo = voluto; attivo = true
            thread = Thread({ ciclo(app, voluto) }, "monos-ponte").apply { isDaemon = true; start() }
        }
    }

    fun riavvia(ctx: Context) { ferma(); avvia(ctx) }

    fun ferma() {
        synchronized(blocco) { attivo = false; indirizzo = null }
        try { socket?.close() } catch (e: IOException) { }
        thread?.interrupt(); thread = null
        imposta("spento", null); Notifiche.scollegatoTelefono()
    }

    @SuppressLint("MissingPermission")
    private fun ciclo(ctx: Context, voluto: String) {
        var attesa = 4_000L
        while (attivo && indirizzo == voluto) {
            try {
                val adattatore = (ctx.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter
                if (adattatore == null || !adattatore.isEnabled) { imposta("bluetooth spento"); Thread.sleep(10_000); continue }
                if (!haPermesso(ctx)) { imposta("senza permesso"); Thread.sleep(10_000); continue }
                imposta("cerca")
                val telefono = adattatore.getRemoteDevice(voluto)
                adattatore.cancelDiscovery()
                val s = telefono.createRfcommSocketToServiceRecord(Protocollo.SERVIZIO)
                socket = s
                try { s.connect() } catch (e: IOException) { try { s.close() } catch (x: IOException) { }; throw e }
                attesa = 4_000L
                imposta("collegato", telefono.name ?: Prefs(ctx).telefonoNome)
                leggi(s)
            } catch (e: InterruptedException) { return
            } catch (e: SecurityException) { imposta("senza permesso"); try { Thread.sleep(10_000) } catch (i: InterruptedException) { return }
            } catch (e: IOException) { /* telefono lontano, spento o app chiusa: si riprova */
            } catch (e: IllegalArgumentException) { imposta("spento"); return }
            finally { try { socket?.close() } catch (e: IOException) { }; socket = null }
            if (!attivo) return
            Notifiche.scollegatoTelefono()
            if (stato == "collegato") imposta("cerca")
            try { Thread.sleep(attesa) } catch (e: InterruptedException) { return }
            attesa = (attesa * 2).coerceAtMost(40_000L)   // telefono assente a lungo: pochi tentativi, poca batteria
        }
    }

    private fun leggi(s: BluetoothSocket) {
        val lettore = s.inputStream.bufferedReader(Charsets.UTF_8)
        while (attivo) {
            val riga = lettore.readLine() ?: break
            when (val m = Msg.decodifica(riga)) {
                is Msg.Notifica -> Notifiche.daTelefono(Fumetto(
                    chiaveTel(m.chiave), m.pacchetto, m.titolo, m.testo, if (m.quando > 0) m.quando else System.currentTimeMillis(),
                    null, true, true, daTelefono = true, puoRispondere = m.puoRispondere, appTelefono = m.app))
                is Msg.Tolta -> Notifiche.toltaDaTelefono(chiaveTel(m.chiave))
                is Msg.Chiamata -> if (m.squilla) Notifiche.daTelefono(Fumetto(
                    CHIAVE_CHIAMATA, "", "Chiamata in arrivo", m.nome.ifEmpty { "Numero non disponibile" }, System.currentTimeMillis(),
                    null, true, false, daTelefono = true, chiamata = true, appTelefono = "Telefono"))
                else Notifiche.toltaDaTelefono(CHIAVE_CHIAMATA)
                else -> { }
            }
        }
    }

    private const val CHIAVE_CHIAMATA = "tel:chiamata"
    private fun chiaveTel(k: String) = "tel:$k"

    fun invia(m: Msg): Boolean {
        val s = socket ?: return false
        if (!collegato) return false
        val riga = (Msg.codifica(m) + "\n").toByteArray(Charsets.UTF_8)
        scrittura.execute { try { synchronized(blocco) { s.outputStream.write(riga); s.outputStream.flush() } } catch (e: IOException) { try { s.close() } catch (x: IOException) { } } }
        return true
    }

    /** Fa squillare il telefono (anche in silenzioso) o lo ferma. `false` se il telefono non è collegato. */
    fun trova(squilla: Boolean): Boolean = invia(if (squilla) Msg.Squilla else Msg.Basta)

    /** La finestra che si apre toccando un fumetto del telefono: rispondere al messaggio, oppure rispondere o rifiutare la chiamata. */
    fun apriDialogo(act: Activity, f: Fumetto) {
        val nome = f.appTelefono.ifEmpty { "Telefono" }
        if (f.chiamata) {
            MaterialAlertDialogBuilder(act).setTitle("Chiamata in arrivo").setMessage(f.testo)
                .setPositiveButton("Rispondi") { _, _ ->
                    if (!invia(Msg.ChiamataRispondi)) Toast.makeText(act, "Telefono non collegato", Toast.LENGTH_SHORT).show()
                    else Toast.makeText(act, "Risposto: parla dal telefono o dalle sue cuffie", Toast.LENGTH_LONG).show()
                }
                .setNegativeButton("Rifiuta") { _, _ -> if (!invia(Msg.ChiamataRifiuta)) Toast.makeText(act, "Telefono non collegato", Toast.LENGTH_SHORT).show() }
                .setNeutralButton("Chiudi", null).show()
            return
        }
        val corpo = listOf(f.titolo, f.testo).filter { it.isNotEmpty() }.joinToString("\n")
        val titolo = if (f.daTelefono) "$nome · dal telefono" else (try { act.packageManager.getApplicationLabel(act.packageManager.getApplicationInfo(f.pacchetto, 0)).toString() } catch (e: Exception) { "Rispondi" })
        val b = MaterialAlertDialogBuilder(act).setTitle(titolo).setNeutralButton("Chiudi", null)
        if (!f.puoRispondere) { b.setMessage(corpo).show(); return }
        val campo = EditText(act).apply {
            hint = "Scrivi la risposta"; inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES or InputType.TYPE_TEXT_FLAG_MULTI_LINE
            minLines = 1; maxLines = 4
        }
        val colonna = LinearLayout(act).apply {
            orientation = LinearLayout.VERTICAL
            val m = (20 * act.resources.displayMetrics.density).toInt()
            setPadding(m, m / 2, m, 0)
            addView(android.widget.TextView(act).apply { text = corpo; textSize = 15f; setPadding(0, 0, 0, m / 2) })
            addView(campo)
        }
        b.setView(colonna).setPositiveButton("Invia", null)
        val d = b.create()
        d.window?.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE)
        d.show()
        campo.requestFocus()
        d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
            val t = campo.text.toString().trim()
            if (t.isEmpty()) return@setOnClickListener
            if (Notifiche.rispondi(act, f, t)) { Toast.makeText(act, if (f.daTelefono) "Risposta mandata dal telefono" else "Risposta mandata", Toast.LENGTH_SHORT).show(); d.dismiss() }
            else Toast.makeText(act, if (f.daTelefono) "Telefono non collegato: non è partita" else "Non è partita: la notifica non c'è più", Toast.LENGTH_SHORT).show()
        }
    }
}
