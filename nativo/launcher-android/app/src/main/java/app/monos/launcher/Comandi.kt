package app.monos.launcher

import java.util.Calendar

/** Che cosa vuole fare la persona. Niente classi di Android qui dentro (solo `java.util`): si prova con prove unitarie. */
sealed class Comando {
    data class Chiama(val chi: String) : Comando()
    /** Apre la chat. Con `invia` e l'Accessibilità attiva, dopo un'anteprima annullabile il messaggio parte da solo. */
    data class WhatsApp(val chi: String, val messaggio: String?, val invia: Boolean = false) : Comando()
    data class Vocale(val chi: String) : Comando()
    data class Naviga(val luogo: String) : Comando()
    data class Timer(val secondi: Int) : Comando()
    data class Sveglia(val ora: Int, val minuti: Int) : Comando()
    data class Nota(val testo: String) : Comando()
    data class CercaNota(val chiave: String) : Comando()
    data object MostraNote : Comando()
    data object Agenda : Comando()
    data class Impegni(val giorno: Int) : Comando()          // 0 oggi, 1 domani, 2 dopodomani
    data class Meteo(val luogo: String?) : Comando()
    data class Musica(val azione: AzioneMusica) : Comando()
    data class Spotify(val cosa: String) : Comando()
    data class Web(val ricerca: String) : Comando()
    data class CreaContatto(val nome: String, val numero: String?) : Comando()
    data class Volume(val livello: Int?, val delta: Int, val muto: Boolean = false) : Comando()
    data class Luminosita(val livello: Int?, val delta: Int) : Comando()
    data class NonDisturbare(val attiva: Boolean) : Comando()
    data object Fotocamera : Comando()
    data class Foto(val giorno: Int?) : Comando()            // 0 oggi, 1 ieri, 2 l'altro ieri, null tutte
    data class Scrivi(val testo: String) : Comando()
    data class Vivavoce(val attiva: Boolean?) : Comando()
    data class ChiudiApp(val nome: String) : Comando()
    data class Wifi(val attiva: Boolean) : Comando()
    data class Bluetooth(val attiva: Boolean) : Comando()
    data class CollegaBluetooth(val nome: String) : Comando()
    data class Promemoria(val testo: String, val ora: Int?, val minuti: Int, val traSecondi: Int?, val domani: Boolean) : Comando()
    data class PromemoriaLuogo(val testo: String, val luogo: String) : Comando()
    data object MostraPromemoria : Comando()
    data class ImpostaPosto(val nome: String) : Comando()   // «casa» o «ufficio»
    data object HoParcheggiato : Comando()
    data object DoveParcheggiato : Comando()
    data object LeggiNotifiche : Comando()
    data object Riassunto : Comando()
    data object Buongiorno : Comando()
    data class ModoAuto(val attiva: Boolean) : Comando()
    /** Risponde a un fumetto (del Tab o del telefono) di chi si chiama così. Senza testo apre la finestra di risposta. */
    data class Rispondi(val chi: String, val testo: String?) : Comando()
    data object TrovaTelefono : Comando()
    data class Comodino(val attiva: Boolean) : Comando()
    /** Passa una domanda a Gemini (l'app sul tablet): si apre con la domanda già scritta, vuota se la frase è solo «chiedi a Gemini». */
    data class Gemini(val domanda: String) : Comando()
}

enum class AzioneMusica { PLAY, PAUSA, AVANTI, INDIETRO }

/**
 * Interprete a regole per i comandi scritti o dettati, in italiano.
 * Non indovina: se la frase non corrisponde a una regola restituisce `null` (poi tocca al classificatore piccolo, e in ultimo
 * il testo resta una ricerca di app). Ogni comando che tocca altre persone finisce in una schermata dove la persona può fermarlo.
 */
object Comandi {
    private val PAROLE = mapOf(
        "un" to 1, "uno" to 1, "una" to 1, "due" to 2, "tre" to 3, "quattro" to 4, "cinque" to 5, "sei" to 6, "sette" to 7,
        "otto" to 8, "nove" to 9, "dieci" to 10, "undici" to 11, "dodici" to 12, "quindici" to 15, "venti" to 20,
        "trenta" to 30, "quaranta" to 40, "cinquanta" to 50, "sessanta" to 60,
    )
    private const val MAX_TIMER = 24 * 3600

    private fun r(s: String) = Regex(s, RegexOption.IGNORE_CASE)
    private val MUSICA = listOf(
        r("^(?:play|riproduci|riprendi|metti la musica|avvia la musica|fai partire la musica)(?: la)?(?: musica)?$") to AzioneMusica.PLAY,
        r("^(?:pausa|metti in pausa|ferma|stop|ferma la musica)$") to AzioneMusica.PAUSA,
        r("^(?:avanti|prossimo|prossima|successivo|salta|prossima canzone|canzone successiva|brano successivo)$") to AzioneMusica.AVANTI,
        r("^(?:indietro|precedente|torna indietro|canzone precedente|brano precedente)$") to AzioneMusica.INDIETRO,
    )
    private val NOTE_MOSTRA = r("^(?:note|le mie note|mostra(?: le)? note|apri(?: le)? note|elenco note)$")
    private val CERCA_NOTA = r("^(?:cosa|che cosa) (?:avevo|ho) (?:segnato|annotato|appuntato)(?: su| di| riguardo a| per| sul| sulla)?\\s*(.*)$")
    private val AGENDA = r("^(?:agenda|calendario|apri(?: l')?agenda|apri(?: il)? calendario)$")
    private val IMPEGNI = listOf(
        r("^(?:che |quali )?(?:impegni|appuntamenti|eventi)(?: ho| ci sono)?(?: per| di)?\\s*(oggi|domani|dopodomani|stasera)?$"),
        r("^cosa ho\\s*(oggi|domani|dopodomani|stasera)?$"),
        r("^agenda (?:di|per)\\s+(oggi|domani|dopodomani)$"),
    )
    private val TIMER = r("^(?:(?:imposta|metti|avvia|fai|crea)(?: un| il)? )?timer(?: di| da| per)?\\s+(.+)$")
    private val TIMER_AVVISAMI = r("^avvisami tra\\s+(.+)$")
    private val SVEGLIA = r("^(?:(?:imposta|metti|crea|puntami)(?: una| la)? )?sveglia(?: alle| per le| per| a)?\\s+(\\d{1,2})(?:\\s*(?::|\\.|e)\\s*(\\d{1,2}))?(?:\\s+(?:di |del )?(mattina|pomeriggio|sera|notte))?$")
    private val WHATSAPP_A = r("^(?:(?:manda|invia|scrivi)(?: un)?(?: messaggio)? (?:su |con )?)?whatsapp (?:a |per )?(.+)$")
    private val WHATSAPP_B = r("^(?:scrivi|manda(?: un messaggio)?|invia(?: un messaggio)?) a (.+?) (?:su|con) whatsapp(?:\\s+(?:che|dicendo|:)\\s*(.+))?$")
    private val WHATSAPP_C = r("^(?:scrivi|manda(?: un messaggio)?|invia(?: un messaggio)?) a (.+?)\\s+(?:che|dicendo|:)\\s*(.+)$")
    private val WHATSAPP_D = r("^(?:scrivi|manda un messaggio|invia un messaggio) a (.+)$")
    private val VOCALE = r("^(?:manda|invia|registra)(?: un)? (?:vocale|messaggio vocale) a (.+?)(?: su whatsapp)?$")
    private val CHIAMA = r("^(?:chiama|telefona a|telefona)\\s+(.+)$")
    private val NAVIGA = r("^(?:naviga|navigami|indicazioni|portami)\\s+(?:a |verso |fino a |per |in |da )?(.+)$")
    private val NOTA = r("^(?:nota|annota|appunta|prendi nota|segnati|ricordati)(?: che| di)?\\s*:?\\s+(.+)$")
    private val CERCA = r("^(?:cerca|cercami|google)\\s+(.+)$")
    private val METEO = r("^(?:meteo|previsioni(?: meteo| del tempo)?|che tempo fa|com'è il tempo|com'e il tempo|come sarà il tempo)\\b(.*)$")
    private val CREA_CONTATTO = r("^(?:crea|aggiungi|salva|nuovo)(?: un)?(?: nuovo)? contatto\\s+(.+)$")
    private val NUMERO_IN_CODA = Regex("^(.*?)\\s*(\\+?\\d[\\d ./-]{5,})$")
    private val VOLUME_LIVELLO = r("^(?:(?:imposta|metti|porta) )?(?:il )?volume (?:al|a|su|al livello)?\\s*(\\d{1,3})\\s*(?:%|per cento)?$")
    private val VOLUME_SU = r("^(?:(?:alza|aumenta)(?: il)? volume|volume (?:su|più alto|alto)|più volume)$")
    private val VOLUME_GIU = r("^(?:(?:abbassa|diminuisci)(?: il)? volume|volume (?:giù|più basso|basso)|meno volume)$")
    private val MUTO = r("^(?:muto|silenzia|metti(?: il tablet)? (?:su )?muto|togli l'audio)$")
    private val LUMI_LIVELLO = r("^(?:(?:imposta|metti|porta) )?(?:la )?luminosit[àa] (?:al|a|su)?\\s*(\\d{1,3})\\s*(?:%|per cento)?$")
    private val LUMI_SU = r("^(?:(?:alza|aumenta)(?: la)? luminosit[àa]|luminosit[àa] (?:su|più alta))$")
    private val LUMI_GIU = r("^(?:(?:abbassa|diminuisci)(?: la)? luminosit[àa]|luminosit[àa] (?:giù|più bassa))$")
    private val DND_ON = r("^(?:(?:attiva|metti|accendi|abilita)(?: la modalità| il)? )?non disturbare$")
    private val DND_OFF = r("^(?:disattiva|togli|spegni|esci da)(?: la modalità| il)? non disturbare$")
    private val FOTOCAMERA = r("^(?:apri(?: la)? fotocamera|fotocamera|scatta(?: una foto)?|fai una foto)$")
    private val FOTO = r("^(?:mostrami|mostra|fammi vedere|apri)(?: le)? foto(?: di| del| dello)?\\s*(oggi|ieri|l'altro ieri|stamattina)?$")
    private val SPOTIFY_A = r("^(?:metti|apri|fai partire|riproduci|ascolta)\\s+(?:la\\s+)?(?:playlist\\s+)?(.+?)\\s+su spotify$")
    private val SPOTIFY_B = r("^(?:metti|fai partire|riproduci|ascolta)\\s+(?:la\\s+)?playlist\\s+(.+)$")
    private val SCRIVI = r("^(?:scrivi|digita|detta)\\s*:?\\s+(.+)$")
    private val VIVAVOCE = r("^(?:(attiva|metti|togli|disattiva|spegni)(?: il)? )?vivavoce$")
    private val CHIUDI_APP = r("^(?:chiudi|termina|esci da)(?: l'app| app)?\\s+(.+)$")
    private val WIFI = r("^(attiva|accendi|abilita|metti|disattiva|spegni|togli)(?: il)? wi-?fi$")
    private val BLUETOOTH = r("^(attiva|accendi|abilita|metti|disattiva|spegni|togli)(?: il)? bluetooth$")
    private val COLLEGA_BT = r("^collega(?:ti)?(?: al| alle| a| il| l')?\\s*(.+?)(?: (?:in|via|con il) bluetooth)?$")
    private val PROMEMORIA = r("^(?:ricordami|ricorda(?:mi)?|promemoria)(?: di| che)?\\s+(.+)$")
    private val MOSTRA_PROMEMORIA = r("^(?:i miei promemoria|mostra(?: i)? promemoria|elenco promemoria|promemoria)$")
    private val POSTO = r("^(?:(?:segna|imposta|salva)(?: la| l')?\\s*(casa|ufficio|lavoro)(?: qui| adesso)?|(casa|ufficio|lavoro) (?:è|e) qui)$")
    private val PARCHEGGIO = r("^(?:ho parcheggiato(?: qui)?|segna(?: il)? parcheggio|parcheggio qui)$")
    private val DOVE_PARCHEGGIO = r("^(?:dove ho parcheggiato(?: la macchina| l'auto)?|dov'è (?:la macchina|l'auto))$")
    private val RISPONDI = r("^rispondi (?:a |al |alla |ad )?(.+?)(?:\\s*:\\s*|\\s+(?:che|dicendo)\\s+)(.+)$")
    private val RISPONDI_SOLO = r("^rispondi (?:a |al |alla |ad )(.+)$")
    private val TROVA_TELEFONO = r("^(?:trova|cerca|fai squillare)(?: il)?(?: mio)? (?:telefono|cellulare)$|^dov'?\\s*[eè](?: il)?(?: mio)? (?:telefono|cellulare)$|^dove (?:sta|ho messo)(?: il)?(?: mio)? (?:telefono|cellulare)$")
    private val LEGGI_NOTIFICHE = r("^(?:leggi(?:mi)?(?: le)? notifiche|cosa mi è arrivato|cosa mi e arrivato|che notifiche ho|ho (?:nuove )?notifiche)$")
    private val RIASSUNTO = r("^(?:cosa mi sono perso|cosa ho perso|riassunto|riassumi(?: le notifiche)?)$")
    private val BUONGIORNO = r("^(?:buongiorno|buon giorno)$")
    private val AUTO_ON = r("^(?:(?:attiva|metti|apri) )?(?:la )?modalit[àa] (?:auto|guida)$")
    private val AUTO_OFF = r("^(?:disattiva|esci dalla|togli la) modalit[àa] (?:auto|guida)$")
    private val COMODINO_ON = r("^(?:(?:attiva|metti) )?(?:la )?modalit[àa] comodino$|^buonanotte$")
    private val COMODINO_OFF = r("^(?:disattiva|esci dalla|togli la) modalit[àa] comodino$")
    private val GEMINI = r("^(?:chiedi|domanda|chiedilo|chiedi pure|passa(?: la domanda)?)\\s+(?:a|ad)\\s+gemini[,:]?\\s*(.*)$|^gemini[,:]\\s*(.+)$")
    private val ACCENTO_FINALE = Regex("[.!?,;]+$")

    private fun pulisci(t: String): String =
        t.trim().replace('’', '\'').replace('`', '\'').replace(Regex("\\s+"), " ").replace(ACCENTO_FINALE, "").trim()
            .replace(Regex("^(?:ehi|ciao|ok|hey)\\s+monos[,:]?\\s*", RegexOption.IGNORE_CASE), "")

    private fun numero(s: String): Int? = s.trim().toIntOrNull() ?: PAROLE[s.trim().lowercase()]

    /** Durata in secondi da frasi come «5 minuti», «1 ora e 30 minuti», «mezz'ora», «un quarto d'ora». */
    fun durata(frase: String): Int? {
        var f = frase.lowercase().replace('’', '\'')
        var tot = 0
        if ("mezz'ora" in f || "mezzora" in f || "mezza ora" in f) { tot += 1800; f = f.replace("mezz'ora", " ").replace("mezzora", " ").replace("mezza ora", " ") }
        if ("quarto d'ora" in f) { tot += 900; f = f.replace(Regex("(?:un )?quarto d'ora"), " ") }
        f = f.replace("un'ora", "1 ora").replace("un' ora", "1 ora")
        val uno = Regex("(\\d+|[a-zà]+)\\s*(ore|ora|h|minuti|minuto|min|secondi|secondo|sec)\\b")
        var trovato = tot > 0
        for (m in uno.findAll(f)) {
            val n = numero(m.groupValues[1]) ?: continue
            tot += n * when (m.groupValues[2]) { "ore", "ora", "h" -> 3600; "minuti", "minuto", "min" -> 60; else -> 1 }
            trovato = true
        }
        return if (trovato && tot in 1..MAX_TIMER) tot else null
    }

    private fun giorno(p: String?): Int = when (p?.lowercase()) { "domani" -> 1; "dopodomani" -> 2; else -> 0 }
    private fun attivo(verbo: String) = verbo.lowercase() in setOf("attiva", "accendi", "abilita", "metti")

    /** Un'ora dentro una frase: «alle 18», «alle 18:30», «alle 7 e 15», con «di sera/pomeriggio» che porta alle 24 ore. */
    private val ORA = Regex("(?:alle|per le|all')\\s*(\\d{1,2})(?:\\s*(?::|\\.|e)\\s*(\\d{1,2}))?(?:\\s+(?:di |del )?(mattina|pomeriggio|sera|notte))?", RegexOption.IGNORE_CASE)
    private val TRA = Regex("tra\\s+(.+?)(?=\\s+di\\s+|$)", RegexOption.IGNORE_CASE)

    private fun promemoria(resto: String): Comando? {
        var t = resto.trim()
        // luogo: «quando arrivo a casa»
        Regex("\\s*quando (?:arrivo|torno|sono) (?:a |in |al |alla )?(casa|ufficio|lavoro)$", RegexOption.IGNORE_CASE).find(t)?.let { m ->
            val testo = t.removeRange(m.range).trim().removePrefix("di ").trim()
            return if (testo.isEmpty()) null else Comando.PromemoriaLuogo(testo, m.groupValues[1].lowercase())
        }
        val domani = Regex("\\bdomani\\b", RegexOption.IGNORE_CASE).containsMatchIn(t)
        if (domani) t = t.replace(Regex("\\s*\\bdomani\\b\\s*", RegexOption.IGNORE_CASE), " ").trim()
        val tra = Regex("^tra\\s+(.+?)\\s+(?:di|che)\\s+(.+)$", RegexOption.IGNORE_CASE).find(t)
        if (tra != null) {
            val s = durata(tra.groupValues[1]) ?: return null
            return Comando.Promemoria(tra.groupValues[2].trim(), null, 0, s, false)
        }
        val m = ORA.find(t) ?: return null
        var ora = m.groupValues[1].toInt()
        val minuti = m.groupValues[2].ifEmpty { "0" }.toInt()
        val parte = m.groupValues[3].lowercase()
        if (parte == "pomeriggio" || parte == "sera") { if (ora in 1..11) ora += 12 }
        if (parte == "notte" && ora == 12) ora = 0
        if (ora !in 0..23 || minuti !in 0..59) return null
        val testo = t.removeRange(m.range).trim().removePrefix("di ").removeSuffix(" di").trim()
        if (testo.isEmpty()) return null
        return Comando.Promemoria(testo, ora, minuti, null, domani)
    }

    fun interpreta(grezzo: String): Comando? {
        val t = pulisci(grezzo)
        if (t.isEmpty()) return null
        for ((re, az) in MUSICA) if (re.matches(t)) return Comando.Musica(az)
        if (NOTE_MOSTRA.matches(t)) return Comando.MostraNote
        CERCA_NOTA.matchEntire(t)?.let { return Comando.CercaNota(it.groupValues[1].trim()) }
        if (AGENDA.matches(t)) return Comando.Agenda
        for (re in IMPEGNI) re.matchEntire(t)?.let { return Comando.Impegni(giorno(it.groupValues.getOrNull(1))) }
        (TIMER.matchEntire(t) ?: TIMER_AVVISAMI.matchEntire(t))?.let { m -> durata(m.groupValues[1])?.let { return Comando.Timer(it) } }
        SVEGLIA.matchEntire(t)?.let { m ->
            var ora = m.groupValues[1].toInt()
            val minuti = m.groupValues[2].ifEmpty { "0" }.toInt()
            val parte = m.groupValues[3].lowercase()
            if (parte == "pomeriggio" || parte == "sera") { if (ora in 1..11) ora += 12 }
            if (parte == "notte" && ora == 12) ora = 0
            if (ora in 0..23 && minuti in 0..59) return Comando.Sveglia(ora, minuti)
            return null
        }
        RISPONDI.matchEntire(t)?.let { m -> return Comando.Rispondi(m.groupValues[1].trim(), m.groupValues[2].trim()) }
        RISPONDI_SOLO.matchEntire(t)?.let { m -> return Comando.Rispondi(m.groupValues[1].trim(), null) }
        if (TROVA_TELEFONO.matches(t)) return Comando.TrovaTelefono
        GEMINI.matchEntire(t)?.let { m -> return Comando.Gemini((m.groupValues[1].ifEmpty { m.groupValues[2] }).trim()) }
        if (MOSTRA_PROMEMORIA.matches(t)) return Comando.MostraPromemoria
        PROMEMORIA.matchEntire(t)?.let { return promemoria(it.groupValues[1]) }
        VOCALE.matchEntire(t)?.let { return Comando.Vocale(it.groupValues[1].trim()) }
        WHATSAPP_B.matchEntire(t)?.let { m -> return Comando.WhatsApp(m.groupValues[1].trim(), m.groupValues[2].trim().ifEmpty { null }, invia = m.groupValues[2].isNotBlank()) }
        WHATSAPP_A.matchEntire(t)?.let { m ->
            val resto = m.groupValues[1].trim()
            val taglio = Regex("\\s+(?:che|dicendo)\\s+|\\s*:\\s*").find(resto)
            return if (taglio != null && taglio.range.first > 0) {
                val msg = resto.substring(taglio.range.last + 1).trim().ifEmpty { null }
                Comando.WhatsApp(resto.substring(0, taglio.range.first).trim(), msg, invia = msg != null)
            } else Comando.WhatsApp(resto, null)
        }
        WHATSAPP_C.matchEntire(t)?.let { m -> return Comando.WhatsApp(m.groupValues[1].trim(), m.groupValues[2].trim(), invia = true) }
        WHATSAPP_D.matchEntire(t)?.let { return Comando.WhatsApp(it.groupValues[1].trim(), null) }
        CHIAMA.matchEntire(t)?.let { return Comando.Chiama(it.groupValues[1].trim()) }
        NAVIGA.matchEntire(t)?.let { return Comando.Naviga(it.groupValues[1].trim()) }
        POSTO.matchEntire(t)?.let { m -> val n = (m.groupValues[1].ifEmpty { m.groupValues[2] }).lowercase(); return Comando.ImpostaPosto(if (n == "lavoro") "ufficio" else n) }
        if (PARCHEGGIO.matches(t)) return Comando.HoParcheggiato
        if (DOVE_PARCHEGGIO.matches(t)) return Comando.DoveParcheggiato
        NOTA.matchEntire(t)?.let { return Comando.Nota(it.groupValues[1].trim()) }
        SPOTIFY_A.matchEntire(t)?.let { return Comando.Spotify(it.groupValues[1].trim()) }
        SPOTIFY_B.matchEntire(t)?.let { return Comando.Spotify(it.groupValues[1].trim()) }
        METEO.matchEntire(t)?.let { m ->
            var luogo = m.groupValues[1].trim()
            luogo = luogo.replace(Regex("^(?:oggi|domani|adesso|ora)\\b\\s*", RegexOption.IGNORE_CASE), "")
                .replace(Regex("^(?:a|ad|di|per|su|in|da)\\s+", RegexOption.IGNORE_CASE), "").trim()
            return Comando.Meteo(luogo.ifEmpty { null })
        }
        CREA_CONTATTO.matchEntire(t)?.let { m ->
            val resto = m.groupValues[1].trim()
            val n = NUMERO_IN_CODA.matchEntire(resto)
            return if (n != null && n.groupValues[1].isNotBlank()) Comando.CreaContatto(n.groupValues[1].trim(), n.groupValues[2].trim())
            else Comando.CreaContatto(resto, null)
        }
        VOLUME_LIVELLO.matchEntire(t)?.let { return Comando.Volume(it.groupValues[1].toInt().coerceIn(0, 100), 0) }
        if (VOLUME_SU.matches(t)) return Comando.Volume(null, +1)
        if (VOLUME_GIU.matches(t)) return Comando.Volume(null, -1)
        if (MUTO.matches(t)) return Comando.Volume(0, 0, muto = true)
        LUMI_LIVELLO.matchEntire(t)?.let { return Comando.Luminosita(it.groupValues[1].toInt().coerceIn(0, 100), 0) }
        if (LUMI_SU.matches(t)) return Comando.Luminosita(null, +1)
        if (LUMI_GIU.matches(t)) return Comando.Luminosita(null, -1)
        if (DND_OFF.matches(t)) return Comando.NonDisturbare(false)
        if (DND_ON.matches(t)) return Comando.NonDisturbare(true)
        if (FOTOCAMERA.matches(t)) return Comando.Fotocamera
        FOTO.matchEntire(t)?.let { m ->
            val g = when (m.groupValues[1].lowercase()) { "oggi", "stamattina" -> 0; "ieri" -> 1; "l'altro ieri" -> 2; else -> null }
            return Comando.Foto(g)
        }
        VIVAVOCE.matchEntire(t)?.let { m ->
            val v = m.groupValues[1].lowercase()
            return Comando.Vivavoce(if (v.isEmpty()) null else attivo(v))
        }
        WIFI.matchEntire(t)?.let { return Comando.Wifi(attivo(it.groupValues[1])) }
        BLUETOOTH.matchEntire(t)?.let { return Comando.Bluetooth(attivo(it.groupValues[1])) }
        if (LEGGI_NOTIFICHE.matches(t)) return Comando.LeggiNotifiche
        if (RIASSUNTO.matches(t)) return Comando.Riassunto
        if (BUONGIORNO.matches(t)) return Comando.Buongiorno
        if (AUTO_OFF.matches(t)) return Comando.ModoAuto(false)
        if (AUTO_ON.matches(t)) return Comando.ModoAuto(true)
        if (COMODINO_OFF.matches(t)) return Comando.Comodino(false)
        if (COMODINO_ON.matches(t)) return Comando.Comodino(true)
        CHIUDI_APP.matchEntire(t)?.let { return Comando.ChiudiApp(it.groupValues[1].trim()) }
        COLLEGA_BT.matchEntire(t)?.let { m -> if (m.groupValues[1].isNotBlank()) return Comando.CollegaBluetooth(m.groupValues[1].trim()) }
        CERCA.matchEntire(t)?.let { return Comando.Web(it.groupValues[1].trim()) }
        SCRIVI.matchEntire(t)?.let { return Comando.Scrivi(it.groupValues[1].trim()) }
        return null
    }

    /** Il numero di telefono scritto a voce o a mano, se la persona ha dato un numero e non un nome. */
    fun comeNumero(chi: String): String? {
        val s = chi.trim()
        if (!Regex("^\\+?[0-9][0-9 ./-]{4,}$").matches(s)) return null
        return s.replace(Regex("[^0-9+]"), "")
    }

    fun descrizioneDurata(sec: Int): String {
        val h = sec / 3600; val m = sec % 3600 / 60; val s = sec % 60
        val p = ArrayList<String>()
        if (h > 0) p += if (h == 1) "1 ora" else "$h ore"
        if (m > 0) p += if (m == 1) "1 minuto" else "$m minuti"
        if (s > 0) p += if (s == 1) "1 secondo" else "$s secondi"
        return p.joinToString(" e ")
    }

    /** Il prossimo istante con quell'ora: oggi se manca ancora, altrimenti domani; con `domani` sempre domani. */
    fun prossimaOra(adessoMs: Long, ora: Int, minuti: Int, domani: Boolean): Long {
        val c = Calendar.getInstance().apply { timeInMillis = adessoMs; set(Calendar.HOUR_OF_DAY, ora); set(Calendar.MINUTE, minuti); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0) }
        if (domani) c.add(Calendar.DAY_OF_YEAR, 1) else if (c.timeInMillis <= adessoMs) c.add(Calendar.DAY_OF_YEAR, 1)
        return c.timeInMillis
    }

    private fun nomeGiorno(g: Int) = when (g) { 0 -> "oggi"; 1 -> "domani"; else -> "dopodomani" }

    fun descrizione(c: Comando): String = when (c) {
        is Comando.Chiama -> "Chiama ${c.chi}"
        is Comando.WhatsApp -> (if (c.invia) "Invia su WhatsApp a ${c.chi}" else "WhatsApp a ${c.chi}") + (c.messaggio?.let { ": «$it»" } ?: "")
        is Comando.Vocale -> "Vocale WhatsApp a ${c.chi}"
        is Comando.Naviga -> "Naviga verso ${c.luogo}"
        is Comando.Timer -> "Timer di ${descrizioneDurata(c.secondi)}"
        is Comando.Sveglia -> "Sveglia alle %02d:%02d".format(c.ora, c.minuti)
        is Comando.Nota -> "Salva la nota: «${c.testo}»"
        is Comando.CercaNota -> if (c.chiave.isEmpty()) "Mostra le note" else "Cerca nelle note: ${c.chiave}"
        Comando.MostraNote -> "Mostra le note"
        Comando.Agenda -> "Apri il calendario"
        is Comando.Impegni -> "Impegni di ${nomeGiorno(c.giorno)}"
        is Comando.Meteo -> "Meteo" + (c.luogo?.let { " · $it" } ?: "")
        is Comando.Musica -> when (c.azione) {
            AzioneMusica.PLAY -> "Riproduci"; AzioneMusica.PAUSA -> "Metti in pausa"
            AzioneMusica.AVANTI -> "Brano successivo"; AzioneMusica.INDIETRO -> "Brano precedente"
        }
        is Comando.Spotify -> "Spotify: ${c.cosa}"
        is Comando.Web -> "Cerca sul web: ${c.ricerca}"
        is Comando.CreaContatto -> "Nuovo contatto: ${c.nome}" + (c.numero?.let { " · $it" } ?: "")
        is Comando.Volume -> when { c.muto -> "Volume a zero"; c.livello != null -> "Volume al ${c.livello}%"; c.delta > 0 -> "Alza il volume"; else -> "Abbassa il volume" }
        is Comando.Luminosita -> when { c.livello != null -> "Luminosità al ${c.livello}%"; c.delta > 0 -> "Alza la luminosità"; else -> "Abbassa la luminosità" }
        is Comando.NonDisturbare -> if (c.attiva) "Attiva Non disturbare" else "Disattiva Non disturbare"
        Comando.Fotocamera -> "Apri la fotocamera"
        is Comando.Foto -> when (c.giorno) { null -> "Apri le foto"; 0 -> "Foto di oggi"; 1 -> "Foto di ieri"; else -> "Foto dell'altro ieri" }
        is Comando.Scrivi -> "Scrivi nel campo: «${c.testo}»"
        is Comando.Vivavoce -> when (c.attiva) { null -> "Vivavoce"; true -> "Attiva il vivavoce"; false -> "Togli il vivavoce" }
        is Comando.ChiudiApp -> "Chiudi ${c.nome}"
        is Comando.Wifi -> if (c.attiva) "Accendi il Wi-Fi" else "Spegni il Wi-Fi"
        is Comando.Bluetooth -> if (c.attiva) "Accendi il Bluetooth" else "Spegni il Bluetooth"
        is Comando.CollegaBluetooth -> "Collega ${c.nome} via Bluetooth"
        is Comando.Promemoria -> when {
            c.traSecondi != null -> "Promemoria tra ${descrizioneDurata(c.traSecondi)}: ${c.testo}"
            else -> "Promemoria " + (if (c.domani) "domani " else "") + "alle %02d:%02d: ".format(c.ora ?: 0, c.minuti) + c.testo
        }
        is Comando.PromemoriaLuogo -> "Promemoria quando arrivi a ${c.luogo}: ${c.testo}"
        Comando.MostraPromemoria -> "Mostra i promemoria"
        is Comando.ImpostaPosto -> "Segna questo posto come ${c.nome}"
        Comando.HoParcheggiato -> "Segna il parcheggio qui"
        Comando.DoveParcheggiato -> "Portami dove ho parcheggiato"
        Comando.LeggiNotifiche -> "Leggi le notifiche"
        Comando.Riassunto -> "Cosa ti sei perso"
        Comando.Buongiorno -> "Buongiorno: meteo, impegni, notifiche, musica"
        is Comando.ModoAuto -> if (c.attiva) "Modalità auto" else "Esci dalla modalità auto"
        is Comando.Rispondi -> "Rispondi a ${c.chi}" + (c.testo?.let { ": «$it»" } ?: "")
        Comando.TrovaTelefono -> "Fai squillare il telefono"
        is Comando.Comodino -> if (c.attiva) "Modalità comodino" else "Esci dalla modalità comodino"
        is Comando.Gemini -> if (c.domanda.isEmpty()) "Apri Gemini" else "Chiedi a Gemini: «${c.domanda}»"
    }
}
