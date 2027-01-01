package app.monos.launcher

/** Il momento della giornata e la situazione del tablet, che decidono come si presenta la home. */
enum class Contesto { NORMALE, MATTINA, SERA, AUTO, COMODINO }

object ContestoLogica {
    const val MANUALE_AUTO = "auto"
    const val MANUALE_COMODINO = "comodino"
    const val MANUALE_NORMALE = "normale"

    /**
     * - una scelta manuale ancora valida vince su tutto;
     * - auto collegata (Bluetooth dell'auto o caricatore scelto) → AUTO;
     * - in carica, di notte (dalle 22 alle 7) → COMODINO;
     * - dalle 6 alle 11 → MATTINA; dalle 19 alle 22 → SERA; altrimenti NORMALE.
     */
    fun calcola(ora: Int, inCarica: Boolean, autoCollegata: Boolean, manuale: String?, comodinoAutomatico: Boolean): Contesto {
        when (manuale) {
            MANUALE_AUTO -> return Contesto.AUTO
            MANUALE_COMODINO -> return Contesto.COMODINO
            MANUALE_NORMALE -> return Contesto.NORMALE
        }
        if (autoCollegata) return Contesto.AUTO
        if (comodinoAutomatico && inCarica && (ora >= 22 || ora < 7)) return Contesto.COMODINO
        return when (ora) { in 6..10 -> Contesto.MATTINA; in 19..21 -> Contesto.SERA; else -> Contesto.NORMALE }
    }

    /** Luminosità della finestra del launcher (0..1), o -1 per lasciare quella del sistema. Si cambia solo la finestra: nessun permesso. */
    fun luminosita(c: Contesto, ora: Int, ridottaDiSera: Boolean): Float = when {
        c == Contesto.COMODINO -> 0.01f
        ridottaDiSera && (ora >= 22 || ora < 6) -> 0.25f
        ridottaDiSera && ora in 19..21 -> 0.5f
        else -> -1f
    }
}
