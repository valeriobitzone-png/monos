package app.monos.launcher

import android.content.ComponentName
import android.content.Context

/** Impostazioni del launcher: restano sul tablet. */
class Prefs(ctx: Context) {
    private val sp = ctx.getSharedPreferences("monos_launcher", Context.MODE_PRIVATE)

    var tema: Int
        get() = sp.getInt("tema", 0).coerceIn(0, Temi.tutti.size - 1)
        set(v) { sp.edit().putInt("tema", v).apply() }
    var forma: String
        get() = sp.getString("forma", "nostri") ?: "nostri"
        set(v) { sp.edit().putString("forma", v).apply() }
    var suoni: Boolean
        get() = sp.getBoolean("suoni", true)
        set(v) { sp.edit().putBoolean("suoni", v).apply() }
    var vibrazioni: Boolean
        get() = sp.getBoolean("vibrazioni", true)
        set(v) { sp.edit().putBoolean("vibrazioni", v).apply() }
    var volume: Float
        get() = sp.getFloat("volume", 0.6f).coerceIn(0f, 1f)
        set(v) { sp.edit().putFloat("volume", v).apply() }

    var testoNotifiche: Boolean
        get() = sp.getBoolean("testo_notifiche", true)
        set(v) { sp.edit().putBoolean("testo_notifiche", v).apply() }
    var onde: Boolean
        get() = sp.getBoolean("onde", false)
        set(v) { sp.edit().putBoolean("onde", v).apply() }
    var impegni: Boolean
        get() = sp.getBoolean("impegni", false)
        set(v) { sp.edit().putBoolean("impegni", v).apply() }
    var suggerimentoNotifiche: Boolean
        get() = sp.getBoolean("sugg_notifiche", true)
        set(v) { sp.edit().putBoolean("sugg_notifiche", v).apply() }

    /** Il dock scelto dall'utente; `null` finché non lo ha toccato (allora si propongono le app di uso comune già installate). */
    var dock: List<ComponentName>?
        get() = sp.getString("dock", null)?.split('\n')?.filter { it.isNotEmpty() }?.mapNotNull { ComponentName.unflattenFromString(it) }
        set(v) { sp.edit().putString("dock", v?.joinToString("\n") { it.flattenToString() }).apply() }

    /** Come si presenta MONOS in home: gli occhi nella loro cornice, la sola visiera o la testa intera (con gli occhi animati sopra). */
    var aspetto: String
        // dal 16 nov la testa predefinita è di vetro (liquid glass): la chiave nuova fa partire tutti da lì
        get() = sp.getString("aspetto_v2", "vetro")?.takeIf { it in listOf("vetro", "visiera", "testa") } ?: "vetro"
        set(v) { sp.edit().putString("aspetto_v2", v).apply() }

    // ---------- nome, luoghi, meteo ----------
    private fun testo(k: String) = sp.getString(k, null)?.takeIf { it.isNotBlank() }
    var nome: String?
        get() = testo("nome")
        set(v) { sp.edit().putString("nome", v?.trim()).apply() }
    var citta: String?
        get() = testo("citta")
        set(v) { sp.edit().putString("citta", v?.trim()).apply() }
    fun posto(nome: String): Pair<Double, Double>? {
        if (!sp.contains("posto_${nome}_lat")) return null
        return Double.fromBits(sp.getLong("posto_${nome}_lat", 0)) to Double.fromBits(sp.getLong("posto_${nome}_lon", 0))
    }
    fun salvaPosto(nome: String, lat: Double, lon: Double) { sp.edit().putLong("posto_${nome}_lat", lat.toBits()).putLong("posto_${nome}_lon", lon.toBits()).apply() }

    // ---------- funzioni facoltative (tutte spente finché non le accendi) ----------
    var sguardo: Boolean
        get() = sp.getBoolean("sguardo", false)
        set(v) { sp.edit().putBoolean("sguardo", v).apply() }
    var invertiSguardo: Boolean
        get() = sp.getBoolean("inverti_sguardo", false)
        set(v) { sp.edit().putBoolean("inverti_sguardo", v).apply() }
    var gestiMano: Boolean
        get() = sp.getBoolean("gesti_mano", false)
        set(v) { sp.edit().putBoolean("gesti_mano", v).apply() }
    var parolaRisveglio: Boolean
        get() = sp.getBoolean("parola_risveglio", false)
        set(v) { sp.edit().putBoolean("parola_risveglio", v).apply() }
    /** Dove ha messo MONOS con il dito: spostamento rispetto al suo posto, in frazioni della larghezza e dell'altezza dello schermo. */
    var posizioneX: Float
        get() = sp.getFloat("pos_x", 0f)
        set(v) { sp.edit().putFloat("pos_x", v).apply() }
    var posizioneY: Float
        get() = sp.getFloat("pos_y", 0f)
        set(v) { sp.edit().putFloat("pos_y", v).apply() }
    var stanze: Boolean
        get() = sp.getBoolean("stanze", false)
        set(v) { sp.edit().putBoolean("stanze", v).apply() }
    /** Il telefono abbinato (indirizzo Bluetooth e nome) da cui arrivano chiamate, messaggi e notifiche. `null` finché non lo scegli. */
    var telefonoBt: String?
        get() = testo("telefono_bt")
        set(v) { sp.edit().putString("telefono_bt", v).apply() }
    var telefonoNome: String?
        get() = testo("telefono_nome")
        set(v) { sp.edit().putString("telefono_nome", v).apply() }
    /** Le risposte rapide sui fumetti, separate da virgola. */
    var risposteRapide: String?
        get() = testo("risposte_rapide")
        set(v) { sp.edit().putString("risposte_rapide", v?.trim()).apply() }
    /** Lettura dei fumetti ad alta voce: «mai», «auto» (solo in modalità auto) o «sempre». */
    var letturaFumetti: String
        get() = sp.getString("lettura_fumetti", "auto")?.takeIf { it in listOf("mai", "auto", "sempre") } ?: "auto"
        set(v) { sp.edit().putString("lettura_fumetti", v).apply() }
    /** Domande libere e risposte ai messaggi passate a Gemini (l'app sul tablet). */
    var gemini: Boolean
        get() = sp.getBoolean("gemini", true)
        set(v) { sp.edit().putBoolean("gemini", v).apply() }
    /** Lo sfondo del blocco schermo lo ha messo MONOS (e segue il colore della tuta). */
    var sfondoBlocco: Boolean
        get() = sp.getBoolean("sfondo_blocco", false)
        set(v) { sp.edit().putBoolean("sfondo_blocco", v).apply() }
    /** I widget di sistema messi sulla home, in ordine. */
    var widget: List<Int>
        get() = sp.getString("widget", "")!!.split(',').mapNotNull { it.trim().toIntOrNull() }
        set(v) { sp.edit().putString("widget", v.joinToString(",")).apply() }
    /** Le cartelle del cassetto: JSON [{"n": nome, "a": [componenti]}]. */
    var cartelle: String?
        get() = testo("cartelle")
        set(v) { sp.edit().putString("cartelle", v).apply() }
    /** Dopo un cambio di colore la schermata si ricostruisce: questo riapre le impostazioni dov'erano. */
    var riapriImpostazioni: Boolean
        get() = sp.getBoolean("riapri_impostazioni", false)
        set(v) { sp.edit().putBoolean("riapri_impostazioni", v).apply() }
    var chiamataInArrivo: Boolean
        get() = sp.getBoolean("chiamata_in_arrivo", false)
        set(v) { sp.edit().putBoolean("chiamata_in_arrivo", v).apply() }
    var salutoVoce: Boolean
        get() = sp.getBoolean("saluto_voce", false)
        set(v) { sp.edit().putBoolean("saluto_voce", v).apply() }
    var luminositaSera: Boolean
        get() = sp.getBoolean("luminosita_sera", true)
        set(v) { sp.edit().putBoolean("luminosita_sera", v).apply() }
    var comodinoAutomatico: Boolean
        get() = sp.getBoolean("comodino_auto", true)
        set(v) { sp.edit().putBoolean("comodino_auto", v).apply() }
    var caricatoreComeAuto: Boolean
        get() = sp.getBoolean("caricatore_auto", false)
        set(v) { sp.edit().putBoolean("caricatore_auto", v).apply() }
    var bluetoothAuto: String?
        get() = testo("bluetooth_auto")
        set(v) { sp.edit().putString("bluetooth_auto", v).apply() }
    var meteoSuggerimento: Boolean
        get() = sp.getBoolean("sugg_meteo", true)
        set(v) { sp.edit().putBoolean("sugg_meteo", v).apply() }
    var ultimoSaluto: String?
        get() = testo("ultimo_saluto")
        set(v) { sp.edit().putString("ultimo_saluto", v).apply() }

    /** Scelta manuale di modalità (auto, comodino, normale) e fino a quando vale. */
    var manuale: String?
        get() = if (System.currentTimeMillis() < sp.getLong("manuale_fino", 0)) testo("manuale") else null
        private set(v) { sp.edit().putString("manuale", v).apply() }
    fun scegliModalita(m: String?, oreValidita: Int = 6) {
        sp.edit().putString("manuale", m).putLong("manuale_fino", if (m == null) 0 else System.currentTimeMillis() + oreValidita * 3_600_000L).apply()
    }

    /** Le stanze calcolate dal sistema, così non si rifà il calcolo a ogni apertura. */
    var stanzeSalvate: String?
        get() = testo("stanze_salvate")
        set(v) { sp.edit().putString("stanze_salvate", v).apply() }
    var stanzeData: Long
        get() = sp.getLong("stanze_data", 0)
        set(v) { sp.edit().putLong("stanze_data", v).apply() }
}
