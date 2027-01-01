package app.monos.launcher

import android.graphics.Color
import android.graphics.drawable.GradientDrawable

class Colorazione(val nome: String, val colore: Int)

/** Le 11 colorazioni della tuta approvate da Valerio (`src/monos.ts`). Visiera e occhi restano sempre nero e bianco. */
object Temi {
    val tutti = listOf(
        Colorazione("Bianco", 0xFFE6E3EE.toInt()),
        Colorazione("Blu", 0xFF0B55F0.toInt()),
        Colorazione("Rosso", 0xFFE01A2E.toInt()),
        Colorazione("Vermiglio", 0xFFF2461F.toInt()),
        Colorazione("Giallo", 0xFFFFC61A.toInt()),
        Colorazione("Verde", 0xFF12A86B.toInt()),
        Colorazione("Viola", 0xFF7B35E6.toInt()),
        Colorazione("Rosa", 0xFFEE2F7E.toInt()),
        Colorazione("Arancione", 0xFFF58A14.toInt()),
        Colorazione("Nero", 0xFF25262E.toInt()),
        Colorazione("Grigio", 0xFF9497A3.toInt()),
    )
    val VISIERA = 0xFF0B0C0F.toInt()
    val FONDO = 0xFF0B0C0F.toInt()
    // Material 3: i colori sotto si leggono dallo schema generato dalla tuta (vedi `leggiSchema`); questi sono i valori di riserva.
    var TESTO = 0xFFF2F5FA.toInt()
    var TESTO_2 = 0xFFAEB7C9.toInt()
    var SUPERFICIE = 0xFF1D1B20.toInt()           // surfaceContainer
    var SUPERFICIE_ALTA = 0xFF2B2930.toInt()      // surfaceContainerHighest
    var PRIMARIO = 0xFFD0BCFF.toInt()
    var SU_PRIMARIO = 0xFF381E72.toInt()
    var TONALE = 0xFF4A4458.toInt()               // secondaryContainer
    var SU_TONALE = 0xFFE8DEF8.toInt()
    var CONTORNO = 0xFF49454F.toInt()             // outlineVariant

    /** Legge lo schema Material 3 del tema attuale (generato dal colore della tuta). Da chiamare dopo DynamicColors, prima di costruire le viste. */
    fun leggiSchema(ctx: android.content.Context, seme: Int) {
        fun c(attr: Int, riserva: Int) = com.google.android.material.color.MaterialColors.getColor(ctx, attr, riserva)
        TESTO = c(com.google.android.material.R.attr.colorOnSurface, TESTO)
        TESTO_2 = c(com.google.android.material.R.attr.colorOnSurfaceVariant, TESTO_2)
        // le superfici neutre si calcolano dalla tuta: sul Samsung quelle dello schema arrivavano dalla palette dello sfondo di sistema (marrone)
        SUPERFICIE = mescola(0xFF1C1D1E.toInt(), seme, 0.09f)
        SUPERFICIE_ALTA = mescola(0xFF2A2B2D.toInt(), seme, 0.11f)
        PRIMARIO = c(androidx.appcompat.R.attr.colorPrimary, PRIMARIO)
        SU_PRIMARIO = c(com.google.android.material.R.attr.colorOnPrimary, SU_PRIMARIO)
        TONALE = c(com.google.android.material.R.attr.colorSecondaryContainer, TONALE)
        SU_TONALE = c(com.google.android.material.R.attr.colorOnSecondaryContainer, SU_TONALE)
        CONTORNO = c(com.google.android.material.R.attr.colorOutlineVariant, CONTORNO)
    }

    fun mescola(a: Int, b: Int, t: Float): Int {
        fun c(x: Int, y: Int) = (x + (y - x) * t).toInt().coerceIn(0, 255)
        return Color.rgb(c(Color.red(a), Color.red(b)), c(Color.green(a), Color.green(b)), c(Color.blue(a), Color.blue(b)))
    }

    /** Il colore della tuta come linea o testo su fondo scuro: quelli troppo scuri (Nero, Blu, Viola) si schiariscono per restare leggibili. */
    fun accento(colore: Int): Int {
        val luce = (0.299f * Color.red(colore) + 0.587f * Color.green(colore) + 0.114f * Color.blue(colore)) / 255f
        return if (luce < 0.35f) mescola(colore, 0xFFFFFFFF.toInt(), 0.55f) else colore
    }

    /** Sfondo fisso: scuro, con un velo del colore della tuta in alto. Nessuna sfocatura in tempo reale. */
    fun sfondo(colore: Int) = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(mescola(FONDO, colore, 0.26f), mescola(FONDO, colore, 0.07f), FONDO))

    /** Pulsante pieno Material 3 (azione principale): colore primario, a capsula. Il testo va in `SU_PRIMARIO`. */
    fun primario(raggio: Float) = GradientDrawable().apply { cornerRadius = raggio; setColor(PRIMARIO) }
    /** Pulsante tonale Material 3 (azioni secondarie). Il testo va in `SU_TONALE`. */
    fun tonale(raggio: Float) = GradientDrawable().apply { cornerRadius = raggio; setColor(TONALE) }

    /**
     * Superficie Material 3 (il nome resta per non cambiare tutte le chiamate). I vecchi riempimenti «vetro» bianchi e trasparenti diventano
     * superfici piene dello schema (più chiare se il vetro era più marcato); i bordi bianchi trasparenti spariscono (in M3 le schede piene
     * non hanno bordo); un bordo colorato (per esempio la scelta attiva) resta, come contorno M3.
     */
    fun vetro(raggio: Float, bordo: Int = 0x33FFFFFF, riempimento: Int = 0x14FFFFFF) = GradientDrawable().apply {
        cornerRadius = raggio
        val bianco = (riempimento and 0x00FFFFFF) == 0x00FFFFFF
        val a = (riempimento ushr 24) and 0xFF
        setColor(when {
            bianco && a >= 0x30 -> TONALE                     // scelta attiva / pulsante evidenziato
            bianco && a >= 0x10 -> SUPERFICIE_ALTA
            bianco -> SUPERFICIE
            else -> riempimento
        })
        val bordoBianco = (bordo and 0x00FFFFFF) == 0x00FFFFFF
        if (!bordoBianco && bordo != 0 && bordo != TESTO) setStroke(3, bordo)
        else if (bordoBianco && ((bordo ushr 24) and 0xFF) >= 0x60) setStroke(3, PRIMARIO)   // il vecchio bordo forte = selezionato
    }
}
