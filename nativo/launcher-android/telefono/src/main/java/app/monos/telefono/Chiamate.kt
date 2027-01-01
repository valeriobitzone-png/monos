package app.monos.telefono

import android.Manifest
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.ContactsContract
import android.telecom.TelecomManager
import android.telephony.TelephonyManager
import app.monos.ponte.Msg

/** Squilla / non squilla più: lo dice Android (PHONE_STATE). Il nome viene dalla rubrica del telefono, se Android dà il numero. */
class ChiamateReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        if (i.action != TelephonyManager.ACTION_PHONE_STATE_CHANGED) return
        Collegamento.avvia(c)
        if (!Impostazioni(c).inoltra) return
        when (i.getStringExtra(TelephonyManager.EXTRA_STATE)) {
            TelephonyManager.EXTRA_STATE_RINGING -> Chiamate.squilla(c, @Suppress("DEPRECATION") i.getStringExtra(TelephonyManager.EXTRA_INCOMING_NUMBER))
            else -> Chiamate.finita()
        }
    }
}

object Chiamate {
    @Volatile private var squillando = false
    @Volatile private var nomeCorrente = ""
    @Volatile private var nomeNotifica: String? = null

    fun squilla(c: Context, numero: String?) {
        // Android manda due volte «squilla»: la prima spesso senza numero. Il messaggio si ripete, il Tab lo aggiorna.
        val nome = nomeRubrica(c, numero) ?: numero?.takeIf { it.isNotBlank() } ?: nomeNotifica ?: ""
        squillando = true; nomeCorrente = nome
        Collegamento.invia(Msg.Chiamata(true, nome))
    }

    fun finita() { if (squillando) { squillando = false; nomeCorrente = ""; Collegamento.invia(Msg.Chiamata(false, "")) } }

    /** L'app Telefono mostra spesso il nome già risolto nella sua notifica: serve se Android non ha dato il numero. */
    fun nomeDallaNotifica(titolo: String?) {
        nomeNotifica = titolo?.takeIf { it.isNotBlank() }
        if (squillando && nomeCorrente.isEmpty() && nomeNotifica != null) { nomeCorrente = nomeNotifica!!; Collegamento.invia(Msg.Chiamata(true, nomeCorrente)) }
    }

    private fun nomeRubrica(c: Context, numero: String?): String? {
        if (numero.isNullOrBlank() || c.checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) return null
        return try {
            c.contentResolver.query(Uri.withAppendedPath(ContactsContract.PhoneLookup.CONTENT_FILTER_URI, Uri.encode(numero)), arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME), null, null, null)
                ?.use { if (it.moveToFirst()) it.getString(0) else null }
        } catch (e: Exception) { null }
    }

    @SuppressLint("MissingPermission")
    fun rispondi(c: Context): Boolean {
        if (c.checkSelfPermission(Manifest.permission.ANSWER_PHONE_CALLS) != PackageManager.PERMISSION_GRANTED) return false
        return try { (c.getSystemService(Context.TELECOM_SERVICE) as TelecomManager).acceptRingingCall(); true } catch (e: Exception) { false }
    }

    /** Se squilla la rifiuta; se la chiamata è in corso la chiude. */
    @SuppressLint("MissingPermission")
    @Suppress("DEPRECATION")
    fun rifiuta(c: Context): Boolean {
        if (c.checkSelfPermission(Manifest.permission.ANSWER_PHONE_CALLS) != PackageManager.PERMISSION_GRANTED) return false
        return try { (c.getSystemService(Context.TELECOM_SERVICE) as TelecomManager).endCall() } catch (e: Exception) { false }
    }
}
