package app.monos.launcher

import org.json.JSONArray
import org.json.JSONObject

/** Una cartella del cassetto: un nome e le app (componenti scritti come testo, «pacchetto/attività»). */
class Cartella(var nome: String, val app: MutableList<String>)

/** Lettura e scrittura delle cartelle nelle impostazioni del Tab. Funzioni pure: si provano con prove unitarie. */
object CartelleDati {
    fun leggi(json: String?): MutableList<Cartella> {
        if (json.isNullOrBlank()) return ArrayList()
        return try {
            val a = JSONArray(json)
            (0 until a.length()).mapNotNull { i ->
                val o = a.optJSONObject(i) ?: return@mapNotNull null
                val l = o.optJSONArray("a") ?: JSONArray()
                Cartella(o.optString("n").ifBlank { "Cartella" }, (0 until l.length()).map { l.getString(it) }.distinct().toMutableList())
            }.toMutableList()
        } catch (e: Exception) { ArrayList() }
    }

    fun scrivi(c: List<Cartella>): String {
        val a = JSONArray()
        c.filter { it.app.isNotEmpty() }.forEach { a.put(JSONObject().put("n", it.nome).put("a", JSONArray(it.app))) }
        return a.toString()
    }

    /** Mette l'app in una cartella (togliendola da un'altra, se c'era). Una cartella rimasta vuota sparisce. */
    fun sposta(c: MutableList<Cartella>, app: String, verso: Cartella?) {
        c.forEach { it.app.remove(app) }
        verso?.let { if (app !in it.app) it.app.add(app); if (it !in c) c.add(it) }
        c.removeAll { it.app.isEmpty() }
    }

    fun dove(c: List<Cartella>, app: String): Cartella? = c.firstOrNull { app in it.app }
}
