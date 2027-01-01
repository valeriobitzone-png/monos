package app.monos.ponte

import org.json.JSONObject
import java.util.UUID

/**
 * Il linguaggio fra l'app MONOS Telefono (sul telefono) e il launcher MONOS (sul Tab), su Bluetooth RFCOMM.
 * Una riga di JSON per messaggio, in UTF-8. Questo file è lo stesso per i due moduli (srcDir condiviso): un solo posto da cambiare.
 */
object Protocollo {
    /** Identifica il servizio MONOS nel Bluetooth del telefono (SDP). Non è un segreto: la sicurezza viene dall'abbinamento Bluetooth. */
    val SERVIZIO: UUID = UUID.fromString("5f6d6f6e-6f73-4c50-8a7e-4d4f4e4f5301")
    const val VERSIONE = 1
    const val MAX_TESTO = 600
    const val MAX_TITOLO = 120
}

sealed interface Msg {
    /** Primo messaggio del telefono appena il Tab si collega. */
    data class Ciao(val nome: String, val versione: Int) : Msg
    /** Una notifica del telefono (messaggio, mail, avviso). `puoRispondere`: ha il campo «rispondi» di Android. */
    data class Notifica(val chiave: String, val pacchetto: String, val app: String, val titolo: String, val testo: String, val quando: Long, val puoRispondere: Boolean) : Msg
    /** La notifica non c'è più sul telefono (letta, tolta, risposta). */
    data class Tolta(val chiave: String) : Msg
    /** La chiamata sta squillando (`squilla`) oppure è finita, risposta o rifiutata (`!squilla`). `nome` può essere vuoto se Android non dà il numero. */
    data class Chiamata(val squilla: Boolean, val nome: String) : Msg
    /** Dal Tab: risposta scritta a una notifica. */
    data class Risposta(val chiave: String, val testo: String) : Msg
    data object ChiamataRispondi : Msg
    data object ChiamataRifiuta : Msg
    data object Ping : Msg
    /** Dal Tab: «trova il telefono», squilla forte anche se è in silenzioso, finché non arriva `Basta` o lo fermi dal telefono. */
    data object Squilla : Msg
    data object Basta : Msg

    companion object {
        fun codifica(m: Msg): String {
            val j = JSONObject()
            when (m) {
                is Ciao -> j.put("t", "ciao").put("nome", m.nome.take(Protocollo.MAX_TITOLO)).put("v", m.versione)
                is Notifica -> j.put("t", "n").put("k", m.chiave).put("p", m.pacchetto).put("a", m.app.take(Protocollo.MAX_TITOLO))
                    .put("ti", m.titolo.take(Protocollo.MAX_TITOLO)).put("tx", m.testo.take(Protocollo.MAX_TESTO)).put("q", m.quando).put("r", m.puoRispondere)
                is Tolta -> j.put("t", "x").put("k", m.chiave)
                is Chiamata -> j.put("t", "ch").put("s", m.squilla).put("n", m.nome.take(Protocollo.MAX_TITOLO))
                is Risposta -> j.put("t", "r").put("k", m.chiave).put("tx", m.testo.take(Protocollo.MAX_TESTO))
                ChiamataRispondi -> j.put("t", "ri")
                ChiamataRifiuta -> j.put("t", "rf")
                Ping -> j.put("t", "ping")
                Squilla -> j.put("t", "sq")
                Basta -> j.put("t", "bs")
            }
            return j.toString()
        }

        /** `null` per righe vuote, rotte o di tipo sconosciuto (un telefono con una versione più nuova non deve far cadere il Tab). */
        fun decodifica(riga: String): Msg? {
            if (riga.isBlank()) return null
            return try {
                val j = JSONObject(riga)
                when (j.optString("t")) {
                    "ciao" -> Ciao(j.optString("nome"), j.optInt("v", 1))
                    "n" -> {
                        val k = j.optString("k"); if (k.isEmpty()) return null
                        Notifica(k, j.optString("p"), j.optString("a"), j.optString("ti"), j.optString("tx"), j.optLong("q"), j.optBoolean("r"))
                    }
                    "x" -> j.optString("k").takeIf { it.isNotEmpty() }?.let { Tolta(it) }
                    "ch" -> Chiamata(j.optBoolean("s"), j.optString("n"))
                    "r" -> j.optString("k").takeIf { it.isNotEmpty() }?.let { Risposta(it, j.optString("tx")) }
                    "ri" -> ChiamataRispondi
                    "rf" -> ChiamataRifiuta
                    "ping" -> Ping
                    "sq" -> Squilla
                    "bs" -> Basta
                    else -> null
                }
            } catch (e: Exception) { null }
        }
    }
}
