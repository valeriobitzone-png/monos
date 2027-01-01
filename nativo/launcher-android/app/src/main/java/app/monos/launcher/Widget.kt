package app.monos.launcher

import android.app.Activity
import androidx.appcompat.app.AlertDialog
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProviderInfo
import android.content.ActivityNotFoundException
import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.LinearLayout
import android.widget.Toast

/**
 * I widget delle altre app (Spotify, Calendario, Meteo…) sulla home, sopra le schede. Si scelgono dalle impostazioni; Android chiede una volta
 * il permesso di crearli. Al massimo tre, per tenere la home leggera sui 4 GB. Ogni widget lo disegna la sua app.
 */
class Widget(private val act: Activity, private val prefs: Prefs, private val dp: (Int) -> Int) {
    companion object { const val R_LEGA = 40; const val R_CONFIGURA = 41; const val MASSIMO = 3; private const val HOST = 0x4D4F }

    private val host = AppWidgetHost(act.applicationContext, HOST)
    private val gestore = AppWidgetManager.getInstance(act)
    val fila = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }
    private var inAttesa = -1

    fun avvia() { try { host.startListening() } catch (e: Exception) { } }
    fun ferma() { try { host.stopListening() } catch (e: Exception) { } }

    fun elenco(): List<Pair<Int, AppWidgetProviderInfo>> = prefs.widget.mapNotNull { id -> gestore.getAppWidgetInfo(id)?.let { id to it } }

    fun nome(info: AppWidgetProviderInfo): String {
        val app = try { act.packageManager.getApplicationLabel(act.packageManager.getApplicationInfo(info.provider.packageName, 0)).toString() } catch (e: Exception) { info.provider.packageName }
        val w = try { info.loadLabel(act.packageManager) } catch (e: Exception) { null }
        return if (w.isNullOrBlank() || w == app) app else "$app · $w"
    }

    fun ricostruisci() {
        fila.removeAllViews()
        val validi = elenco()
        if (validi.size != prefs.widget.size) prefs.widget = validi.map { it.first }     // un'app disinstallata si porta via il suo widget
        for ((id, info) in validi) {
            val v = try { host.createView(act.applicationContext, id, info) } catch (e: Exception) { null } ?: continue
            val alto = maxOf(info.minHeight, dp(72))
            v.setOnLongClickListener { chiediTogli(id, info); true }
            v.contentDescription = nome(info)
            fila.addView(v, LinearLayout.LayoutParams(-1, alto).apply { bottomMargin = dp(8) })
            try {
                val larg = (act.resources.displayMetrics.widthPixels / act.resources.displayMetrics.density).toInt()
                val altoDp = (alto / act.resources.displayMetrics.density).toInt()
                gestore.updateAppWidgetOptions(id, Bundle().apply {
                    putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, larg - 48); putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, larg - 48)
                    putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, altoDp); putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, altoDp)
                })
            } catch (e: Exception) { }
        }
        fila.visibility = if (fila.childCount == 0) View.GONE else View.VISIBLE
    }

    private fun chiediTogli(id: Int, info: AppWidgetProviderInfo) {
        MaterialAlertDialogBuilder(act).setTitle(nome(info)).setItems(arrayOf("Togli dalla home")) { _, _ -> togli(id) }.show()
    }

    fun togli(id: Int) {
        try { host.deleteAppWidgetId(id) } catch (e: Exception) { }
        prefs.widget = prefs.widget - id; ricostruisci()
    }

    /** Elenco dei widget installati, per app; scelto uno, si lega e, se l'app lo chiede, si configura. */
    fun scegli() {
        if (prefs.widget.size >= MASSIMO) { Toast.makeText(act, "Al massimo $MASSIMO widget: togline uno (pressione lunga) per aggiungerne un altro", Toast.LENGTH_LONG).show(); return }
        val tutti = try { gestore.installedProviders } catch (e: Exception) { emptyList() }
            .map { it to nome(it) }.sortedBy { it.second.lowercase() }
        if (tutti.isEmpty()) { Toast.makeText(act, "Nessuna app installata offre widget", Toast.LENGTH_SHORT).show(); return }
        MaterialAlertDialogBuilder(act).setTitle("Aggiungi un widget").setItems(tutti.map { it.second }.toTypedArray()) { _, i -> lega(tutti[i].first) }.show()
    }

    private fun lega(info: AppWidgetProviderInfo) {
        val id = host.allocateAppWidgetId()
        val ok = try { gestore.bindAppWidgetIdIfAllowed(id, info.provider) } catch (e: Exception) { false }
        if (ok) { configura(id, info); return }
        inAttesa = id
        try {
            @Suppress("DEPRECATION")
            act.startActivityForResult(Intent(AppWidgetManager.ACTION_APPWIDGET_BIND)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id).putExtra(AppWidgetManager.EXTRA_APPWIDGET_PROVIDER, info.provider), R_LEGA)
        } catch (e: ActivityNotFoundException) { host.deleteAppWidgetId(id); inAttesa = -1; Toast.makeText(act, "Il tablet non permette di aggiungere widget", Toast.LENGTH_SHORT).show() }
    }

    private fun configura(id: Int, info: AppWidgetProviderInfo) {
        if (info.configure == null) { aggiungi(id); return }
        inAttesa = id
        try { host.startAppWidgetConfigureActivityForResult(act, id, 0, R_CONFIGURA, null) }
        catch (e: Exception) { aggiungi(id) }          // configurazione non raggiungibile: il widget si mette lo stesso, con le sue impostazioni di base
    }

    private fun aggiungi(id: Int) { inAttesa = -1; prefs.widget = prefs.widget + id; ricostruisci() }

    /** Da `onActivityResult`: `true` se il risultato era di un widget. */
    fun risultato(codice: Int, ok: Boolean): Boolean {
        if (codice != R_LEGA && codice != R_CONFIGURA) return false
        val id = inAttesa
        if (id < 0) return true
        if (!ok) { try { host.deleteAppWidgetId(id) } catch (e: Exception) { }; inAttesa = -1; return true }
        if (codice == R_LEGA) gestore.getAppWidgetInfo(id)?.let { configura(id, it) } ?: run { inAttesa = -1 } else aggiungi(id)
        return true
    }
}
