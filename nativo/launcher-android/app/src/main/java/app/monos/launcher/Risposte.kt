package app.monos.launcher

/** Le parti pure delle risposte: a quale fumetto si risponde e che cosa si legge ad alta voce. Niente Android: si prova con prove unitarie. */
object Risposte {
    val PREDEFINITE = listOf("Arrivo", "Ti richiamo", "Ok")
    /** L'app Gemini di Google. */
    const val GEMINI = "com.google.android.apps.bard"

    /** Le risposte rapide scritte dalla persona nelle impostazioni, separate da virgola; massimo quattro, corte. */
    fun rapide(testo: String?): List<String> =
        testo?.split(',', ';')?.map { it.trim() }?.filter { it.isNotEmpty() }?.map { it.take(40) }?.take(4)?.ifEmpty { null } ?: PREDEFINITE

    /**
     * «rispondi a Marco arrivo tra dieci» detto a voce non ha i due punti: si cerca fra i titoli dei fumetti a cui si può rispondere quello con cui
     * comincia la frase (il più lungo, così «Marco Rossi» vince su «Marco»). Restituisce l'indice del titolo e il testo che resta (`null` se non resta nulla).
     */
    fun destinatario(titoli: List<String>, chi: String, testo: String?): Pair<Int, String?>? {
        val frase = App.semplifica(chi).trim()
        var migliore = -1; var lunghezza = 0
        titoli.forEachIndexed { i, t ->
            val k = App.semplifica(t).trim()
            if (k.isEmpty()) return@forEachIndexed
            val inizia = frase == k || frase.startsWith("$k ") || (testo != null && (k.startsWith(frase) || k.split(' ').firstOrNull() == frase))
            if (inizia && k.length > lunghezza) { migliore = i; lunghezza = k.length }
        }
        if (migliore < 0) {
            // solo il nome di battesimo: «rispondi a Marco» quando il fumetto è «Marco Rossi»
            val prima = frase.split(' ').firstOrNull().orEmpty()
            val possibili = titoli.indices.filter { App.semplifica(titoli[it]).split(' ').firstOrNull() == prima && prima.isNotEmpty() }
            if (possibili.size != 1) return null
            migliore = possibili[0]; lunghezza = prima.length
        }
        val resto = testo ?: frase.substring(minOf(lunghezza, frase.length)).trim().let { r -> if (r.isEmpty()) null else chi.trim().takeLast(r.length) }
        return migliore to resto?.trim()?.ifEmpty { null }
    }

    /** Cosa dice MONOS a voce quando arriva un fumetto. `mostraTesto` falso: dice solo da chi/da quale app, mai il contenuto. */
    fun daLeggere(app: String, titolo: String, testo: String, chiamata: Boolean, mostraTesto: Boolean): String {
        if (chiamata) return "Chiamata da ${testo.ifEmpty { "numero sconosciuto" }}"
        if (!mostraTesto) return "Nuovo messaggio da $app"
        val chi = titolo.ifEmpty { app }
        val corpo = testo.take(200)
        return if (corpo.isEmpty()) "$chi su $app" else "$chi su $app: $corpo"
    }

    private val INTERROGATIVI = setOf("che", "chi", "come", "quanto", "quanti", "quanta", "quante", "quando", "dove", "perche", "cosa", "quale", "quali", "spiegami", "dimmi", "raccontami", "scrivimi", "traduci", "calcola", "suggeriscimi", "consigliami", "aiutami", "puoi", "sai")

    /**
     * Una richiesta libera, che nessun comando conosce, da passare a Gemini: comincia con una parola da domanda («come», «quanto», «spiegami»…)
     * oppure è una frase di almeno cinque parole. Una o due parole restano ricerca di app nel cassetto.
     */
    fun sembraDomanda(frase: String): Boolean {
        val k = App.semplifica(frase).split(' ').filter { it.isNotEmpty() }
        if (k.size < 2) return false
        return k.first() in INTERROGATIVI || k.size >= 5 || frase.trim().endsWith("?")
    }

    /** Il testo che si porta a Gemini per farsi scrivere una risposta a un messaggio. Esce dal tablet solo quando la persona preme «invia» in Gemini. */
    fun richiestaRisposta(titolo: String, testo: String): String {
        val chi = titolo.ifBlank { "questa persona" }
        return "Scrivi una risposta breve, cordiale e naturale, in italiano, a questo messaggio di $chi: «${testo.take(400)}»"
    }
}
