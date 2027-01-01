package app.monos.launcher

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.provider.Settings
import kotlin.math.sqrt

/**
 * Le stanze che imparano: le app che usi una dopo l'altra, a breve distanza, finiscono nella stessa stanza.
 * Tutto sul tablet, dalle statistiche d'uso di Android (permesso speciale che dai tu). Il calcolo è leggero: pochi eventi, poche app.
 */
object Stanze {
    class Stanza(val nome: String, val pacchetti: List<String>)

    fun haAccesso(c: Context): Boolean {
        val ops = c.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        @Suppress("DEPRECATION")
        return ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, android.os.Process.myUid(), c.packageName) == AppOpsManager.MODE_ALLOWED
    }

    fun apriAccesso(c: Context) { try { c.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: Exception) { } }

    class Evento(val pacchetto: String, val t: Long)

    /** Gli ultimi `giorni` giorni di app portate in primo piano, in ordine. Fuori dal filo principale. */
    fun eventi(c: Context, giorni: Int = 14): List<Evento> {
        if (!haAccesso(c)) return emptyList()
        val um = c.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val fine = System.currentTimeMillis()
        val ev = um.queryEvents(fine - giorni * 86_400_000L, fine)
        val l = ArrayList<Evento>(); val e = UsageEvents.Event()
        while (ev.hasNextEvent() && l.size < 20_000) {
            ev.getNextEvent(e)
            @Suppress("DEPRECATION")
            if (e.eventType == UsageEvents.Event.ACTIVITY_RESUMED || e.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND) l.add(Evento(e.packageName, e.timeStamp))
        }
        return l
    }

    /**
     * Raggruppa i pacchetti per affinità: quanto spesso due app compaiono vicine nel tempo (entro `finestraMs`), in rapporto a quanto si usano.
     * Funzione pura. Si tengono le app aperte almeno `minimo` volte; le stanze hanno da 3 a `maxApp` app.
     */
    fun raggruppa(eventi: List<Evento>, escludi: Set<String>, finestraMs: Long = 15 * 60_000L, minimo: Int = 5, maxApp: Int = 8, soglia: Double = 0.2, maxStanze: Int = 5): List<List<String>> {
        val ev = eventi.filter { it.pacchetto !in escludi }.sortedBy { it.t }
        // aperture consecutive della stessa app contano una volta
        val seq = ArrayList<Evento>()
        for (e in ev) if (seq.lastOrNull()?.pacchetto != e.pacchetto) seq.add(e)
        val uso = HashMap<String, Int>(); seq.forEach { uso[it.pacchetto] = (uso[it.pacchetto] ?: 0) + 1 }
        val buone = uso.filter { it.value >= minimo }.entries.sortedByDescending { it.value }.take(30).map { it.key }.toSet()
        if (buone.size < 3) return emptyList()
        val peso = HashMap<Pair<String, String>, Double>()
        for (i in seq.indices) {
            val a = seq[i]; if (a.pacchetto !in buone) continue
            var j = i + 1
            while (j < seq.size && seq[j].t - a.t <= finestraMs) {
                val b = seq[j]
                if (b.pacchetto in buone && b.pacchetto != a.pacchetto) {
                    val k = if (a.pacchetto < b.pacchetto) a.pacchetto to b.pacchetto else b.pacchetto to a.pacchetto
                    peso[k] = (peso[k] ?: 0.0) + 1.0
                }
                j++
            }
        }
        fun affinita(a: String, b: String): Double {
            val k = if (a < b) a to b else b to a
            return (peso[k] ?: 0.0) / sqrt(uso[a]!!.toDouble() * uso[b]!!)
        }
        val gruppi = buone.map { mutableListOf(it) }.toMutableList()
        while (true) {
            var migliore = 0.0; var ia = -1; var ib = -1
            for (x in gruppi.indices) for (y in x + 1 until gruppi.size) {
                if (gruppi[x].size + gruppi[y].size > maxApp) continue
                var s = 0.0; for (a in gruppi[x]) for (b in gruppi[y]) s += affinita(a, b)
                s /= (gruppi[x].size * gruppi[y].size)
                if (s > migliore) { migliore = s; ia = x; ib = y }
            }
            if (ia < 0 || migliore < soglia) break
            gruppi[ia].addAll(gruppi[ib]); gruppi.removeAt(ib)
        }
        return gruppi.filter { it.size >= 3 }.sortedByDescending { g -> g.sumOf { uso[it] ?: 0 } }.take(maxStanze).map { g -> g.sortedByDescending { uso[it] ?: 0 } }
    }

    private fun etichettaCategoria(cat: Int): String? = when (cat) {
        ApplicationInfo.CATEGORY_AUDIO -> "Musica"; ApplicationInfo.CATEGORY_VIDEO -> "Video"; ApplicationInfo.CATEGORY_GAME -> "Giochi"
        ApplicationInfo.CATEGORY_IMAGE -> "Foto"; ApplicationInfo.CATEGORY_SOCIAL -> "Social"; ApplicationInfo.CATEGORY_NEWS -> "Notizie"
        ApplicationInfo.CATEGORY_MAPS -> "Viaggi"; ApplicationInfo.CATEGORY_PRODUCTIVITY -> "Lavoro"
        else -> null
    }

    /** Il nome della stanza: la categoria più frequente tra le sue app; se non c'è, l'app più usata. Mai un nome inventato. */
    fun calcola(c: Context): List<Stanza> {
        val escludi = setOf(c.packageName, "com.android.systemui", "com.sec.android.app.launcher", "com.google.android.apps.nexuslauncher")
        val gruppi = raggruppa(eventi(c), escludi)
        val pm = c.packageManager
        return gruppi.mapNotNull { g ->
            val installate = g.filter { try { pm.getLaunchIntentForPackage(it) != null } catch (e: Exception) { false } }
            if (installate.size < 3) return@mapNotNull null
            val cat = installate.mapNotNull { try { etichettaCategoria(pm.getApplicationInfo(it, 0).category) } catch (e: Exception) { null } }
                .groupingBy { it }.eachCount().maxByOrNull { it.value }?.key
            val nome = cat ?: try { pm.getApplicationLabel(pm.getApplicationInfo(installate[0], 0)).toString() } catch (e: Exception) { return@mapNotNull null }
            Stanza(nome, installate)
        }.let { l ->
            // due stanze con lo stesso nome si distinguono con la prima app
            l.groupBy { it.nome }.flatMap { (n, v) ->
                if (v.size == 1) v else v.map { s -> Stanza(n + " · " + (try { pm.getApplicationLabel(pm.getApplicationInfo(s.pacchetti[0], 0)).toString() } catch (e: Exception) { "" }), s.pacchetti) }
            }
        }
    }
}
