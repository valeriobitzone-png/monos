package app.monos.telefono

import android.content.Context

/** Le scelte dell'app: inoltrare o no, e quali app non mandare al Tab. Restano sul telefono. */
class Impostazioni(ctx: Context) {
    private val sp = ctx.applicationContext.getSharedPreferences("monos_telefono", Context.MODE_PRIVATE)
    var inoltra: Boolean
        get() = sp.getBoolean("inoltra", true)
        set(v) { sp.edit().putBoolean("inoltra", v).apply() }

    /** App escluse dall'inoltro (pacchetti). */
    var escluse: Set<String>
        get() = sp.getStringSet("escluse", emptySet())!!.toSet()
        set(v) { sp.edit().putStringSet("escluse", v).apply() }

    /** App che hanno mandato almeno una notifica: l'elenco degli interruttori. Pacchetto → nome. */
    fun viste(): Map<String, String> = sp.getStringSet("viste", emptySet())!!.mapNotNull { r -> r.split('\u0001').takeIf { it.size == 2 }?.let { it[0] to it[1] } }.toMap()
    fun vista(pacchetto: String, nome: String) {
        val tutte = sp.getStringSet("viste", emptySet())!!
        if (tutte.any { it.startsWith(pacchetto + "\u0001") }) return
        sp.edit().putStringSet("viste", tutte + (pacchetto + "\u0001" + nome)).apply()
    }
}
