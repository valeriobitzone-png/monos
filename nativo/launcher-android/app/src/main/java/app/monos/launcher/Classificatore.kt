package app.monos.launcher

import java.text.Normalizer
import kotlin.math.exp
import kotlin.math.ln

/**
 * Il classificatore piccolo: per le frasi libere che le regole non riconoscono («non sento niente», «ho messaggi nuovi?»).
 * Naive Bayes su parole e radici di cinque lettere, addestrato su poche decine di frasi italiane scritte qui dentro (pochi KB, nessun modello da scaricare).
 * Riconosce solo intenzioni SENZA dettagli da estrarre (volume, luminosità, musica, notifiche, modalità, fotocamera, meteo, impegni):
 * chiamare, scrivere o navigare richiedono un nome o un luogo e restano alle regole. Sotto la soglia di fiducia non decide: `null`.
 */
object Classificatore {
    private class Esempi(val comando: (String) -> Comando, vararg val frasi: String)

    private val INTENZIONI: List<Esempi> = listOf(
        Esempi({ Comando.Meteo(null) }, "che tempo fa fuori", "piove oggi", "devo prendere l'ombrello", "fa freddo fuori", "quanti gradi ci sono", "c'è il sole", "come sarà il tempo domani",
            "serve il giubbotto", "tira vento", "farà caldo oggi", "ci sono nuvole", "pioverà stasera", "che temperatura c'è", "fa caldo"),
        Esempi({ Comando.Impegni(if ("domani" in it) 1 else 0) }, "cosa devo fare oggi", "ho riunioni oggi", "che programma ho oggi", "sono libero oggi", "ho qualcosa in agenda", "cosa c'è in programma",
            "ho appuntamenti domani", "cosa devo fare domani", "che programma ho domani", "sono libero domani", "ho qualche riunione", "che giornata mi aspetta"),
        Esempi({ Comando.Musica(AzioneMusica.PLAY) }, "fai ripartire la musica", "riparti con la musica", "rimetti la canzone", "metti un po' di musica", "voglio ascoltare musica", "fai suonare qualcosa", "continua a suonare", "riattiva la musica"),
        Esempi({ Comando.Musica(AzioneMusica.PAUSA) }, "zitto", "basta musica", "fermati un attimo", "metti in silenzio la canzone", "interrompi la canzone", "stoppa la musica", "fai silenzio", "non voglio più sentire musica"),
        Esempi({ Comando.Musica(AzioneMusica.AVANTI) }, "cambia canzone", "passa alla prossima canzone", "non mi piace questa canzone", "salta questa canzone", "vai al brano dopo", "metti un'altra canzone", "cambia brano"),
        Esempi({ Comando.Musica(AzioneMusica.INDIETRO) }, "ripeti la canzone di prima", "torna alla canzone di prima", "rimetti la canzone precedente", "riascolta il brano di prima", "voglio la canzone di prima"),
        Esempi({ Comando.Volume(null, +1) }, "non sento niente", "non sento", "è troppo basso", "alza un po' l'audio", "più forte", "fai più rumore", "non si sente", "sento poco", "audio più alto"),
        Esempi({ Comando.Volume(null, -1) }, "è troppo alto", "abbassa l'audio", "più piano", "troppo forte", "fai meno rumore", "mi spacca le orecchie", "audio più basso"),
        Esempi({ Comando.Luminosita(null, +1) }, "non vedo niente", "lo schermo è troppo scuro", "più luce", "voglio più luminosità sullo schermo", "non si vede lo schermo", "schermo più chiaro", "troppo buio"),
        Esempi({ Comando.Luminosita(null, -1) }, "è troppo luminoso", "mi acceca lo schermo", "schermo più scuro", "troppa luce", "meno luce sullo schermo", "lo schermo è accecante"),
        Esempi({ Comando.LeggiNotifiche }, "cosa mi hanno scritto", "ho messaggi nuovi", "è arrivato qualcosa", "c'è qualcosa di nuovo", "leggimi i messaggi", "chi mi ha scritto", "controlla i messaggi", "ci sono messaggi"),
        Esempi({ Comando.Riassunto }, "cosa è successo mentre ero via", "mi sono perso qualcosa", "che mi sono perso mentre non guardavo", "cosa è successo nel frattempo", "dammi un riassunto di quello che è arrivato", "aggiornami su quello che è arrivato"),
        Esempi({ Comando.Fotocamera }, "voglio fare una foto", "fammi scattare", "apri la camera", "mi serve la fotocamera", "devo scattare una foto", "fotografa"),
        Esempi({ Comando.ModoAuto(true) }, "sto guidando", "devo guidare", "sono in macchina", "parto in auto", "salgo in macchina", "sono in viaggio con l'auto"),
        Esempi({ Comando.Comodino(true) }, "vado a dormire", "è ora di dormire", "buonanotte monos", "vado a letto", "ho sonno vado a dormire", "metto il tablet sul comodino"),
        Esempi({ Comando.Buongiorno }, "buongiorno monos", "ciao è mattina", "iniziamo la giornata", "mi sono appena svegliato", "è mattina", "cominciamo la giornata"),
        Esempi({ Comando.NonDisturbare(true) }, "non voglio essere disturbato", "lasciami in pace", "silenzia le notifiche", "sto riposando", "non voglio distrazioni", "niente interruzioni"),
    )

    class Esito(val comando: Comando, val fiducia: Double)

    private fun token(s: String): List<String> {
        val n = Normalizer.normalize(s.lowercase(), Normalizer.Form.NFD).replace(Regex("\\p{Mn}+"), "")
        val parole = Regex("[a-z0-9]+").findAll(n).map { it.value }.filter { it.length > 1 }.toList()
        return parole.flatMap { p -> if (p.length > 5) listOf(p, p.take(5) + "*") else listOf(p) }
    }

    private val classi = INTENZIONI.size
    private val conteggi: List<Map<String, Int>>
    private val totali: List<Int>
    private val vocabolario: Set<String>
    private val priori: List<Double>

    init {
        val c = INTENZIONI.map { e -> HashMap<String, Int>().also { m -> e.frasi.forEach { f -> token(f).forEach { t -> m[t] = (m[t] ?: 0) + 1 } } } }
        conteggi = c; totali = c.map { it.values.sum() }; vocabolario = c.flatMap { it.keys }.toSet()
        val n = INTENZIONI.sumOf { it.frasi.size }.toDouble()
        priori = INTENZIONI.map { ln(it.frasi.size / n) }
    }

    /** Un'intenzione con fiducia ≥ `soglia`, solo se almeno due parole (o radici) della frase sono state viste in addestramento. */
    fun classifica(frase: String, soglia: Double = 0.6): Esito? {
        val t = token(frase)
        val note = t.filter { it in vocabolario }
        if (note.size < 2) return null
        val v = vocabolario.size
        val punti = (0 until classi).map { i -> priori[i] + t.sumOf { w -> ln(((conteggi[i][w] ?: 0) + 0.2) / (totali[i] + 0.2 * (v + 1))) } }
        val m = punti.max()
        val e = punti.map { exp(it - m) }; val somma = e.sum()
        val migliore = e.indices.maxBy { e[it] }
        val p = e[migliore] / somma
        return if (p >= soglia) Esito(INTENZIONI[migliore].comando(frase.lowercase()), p) else null
    }
}
