package app.monos.telefono

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import app.monos.ponte.Msg
import app.monos.ponte.Protocollo
import java.io.IOException
import java.util.concurrent.Executors

/**
 * Il lato telefono del collegamento Bluetooth: ascolta, il Tab (già abbinato) si collega, e da lì passano righe di JSON
 * (vedi `Protocollo`). Un solo Tab alla volta. Nessun server, nessuna rete: se il Bluetooth è spento non passa nulla.
 */
object Collegamento {
    private val ui = Handler(Looper.getMainLooper())
    private val scrittura = Executors.newSingleThreadExecutor()
    private val blocco = Any()
    @Volatile private var socket: BluetoothSocket? = null
    @Volatile private var thread: Thread? = null
    @Volatile private var inAscolto = false

    @Volatile var nomeTab: String? = null; private set
    @Volatile var stato: String = "spento"; private set      // spento · attesa · collegato · senza permesso · bluetooth spento
    @Volatile var ultimoErrore: String? = null; private set
    /** Chiamato sul filo principale a ogni cambio di stato. */
    var cambio: (() -> Unit)? = null

    fun haPermesso(ctx: Context) = Build.VERSION.SDK_INT < 31 || ctx.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED

    fun avvia(ctx: Context) {
        val app = ctx.applicationContext
        synchronized(blocco) {
            if (thread?.isAlive == true) return
            inAscolto = true
            thread = Thread({ ciclo(app) }, "monos-ponte").apply { isDaemon = true; start() }
        }
    }

    fun ferma() {
        inAscolto = false
        try { socket?.close() } catch (e: IOException) { }
        thread?.interrupt()
        imposta("spento", null)
    }

    private fun imposta(s: String, tab: String?) { stato = s; nomeTab = tab; ui.post { cambio?.invoke() } }

    @SuppressLint("MissingPermission")
    private fun ciclo(ctx: Context) {
        while (inAscolto) {
            try {
                val adattatore = (ctx.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter
                if (adattatore == null || !adattatore.isEnabled) { imposta("bluetooth spento", null); Thread.sleep(8_000); continue }
                if (!haPermesso(ctx)) { imposta("senza permesso", null); Thread.sleep(8_000); continue }
                imposta("attesa", null)
                val server = adattatore.listenUsingRfcommWithServiceRecord("MONOS", Protocollo.SERVIZIO)
                val s = try { server.accept() } finally { try { server.close() } catch (e: IOException) { } }
                socket = s
                imposta("collegato", s.remoteDevice?.name ?: "Tab")
                ultimoErrore = null
                gestisci(ctx, s)
            } catch (e: InterruptedException) { return
            } catch (e: SecurityException) { ultimoErrore = "permesso Bluetooth"; try { Thread.sleep(8_000) } catch (i: InterruptedException) { return }
            } catch (e: IOException) { ultimoErrore = e.message; try { Thread.sleep(2_500) } catch (i: InterruptedException) { return } }
            finally { try { socket?.close() } catch (e: IOException) { }; socket = null }
        }
    }

    private fun gestisci(ctx: Context, s: BluetoothSocket) {
        invia(Msg.Ciao(Build.MODEL ?: "Telefono", Protocollo.VERSIONE))
        // il Tab si è appena collegato: gli arrivano le notifiche già presenti sul telefono
        NotificheTelefono.istantanea().forEach { invia(it) }
        val lettore = s.inputStream.bufferedReader(Charsets.UTF_8)
        while (inAscolto) {
            val riga = lettore.readLine() ?: break
            when (val m = Msg.decodifica(riga)) {
                is Msg.Risposta -> NotificheTelefono.rispondi(ctx, m.chiave, m.testo)
                Msg.ChiamataRispondi -> Chiamate.rispondi(ctx)
                Msg.ChiamataRifiuta -> Chiamate.rifiuta(ctx)
                Msg.Squilla -> Suoneria.avvia(ctx)
                Msg.Basta -> Suoneria.ferma(ctx)
                else -> { }
            }
        }
    }

    /** Spedisce al Tab, se è collegato; altrimenti non fa nulla (le notifiche vecchie arrivano comunque al prossimo collegamento). */
    fun invia(m: Msg) {
        val s = socket ?: return
        val riga = (Msg.codifica(m) + "\n").toByteArray(Charsets.UTF_8)
        scrittura.execute {
            try { synchronized(blocco) { s.outputStream.write(riga); s.outputStream.flush() } } catch (e: IOException) { try { s.close() } catch (x: IOException) { } }
        }
    }
}
