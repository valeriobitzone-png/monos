package app.monos.telefono

import android.Manifest
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.ScrollView
import com.google.android.material.materialswitch.MaterialSwitch
import com.google.android.material.button.MaterialButton
import com.google.android.material.color.DynamicColors
import com.google.android.material.color.DynamicColorsOptions
import com.google.android.material.color.MaterialColors
import android.widget.TextView

/** Una sola schermata: cosa manca, cosa è collegato. Niente altro. */
class MainActivity : Activity() {
    private lateinit var stato: TextView
    private lateinit var riepilogo: TextView
    private lateinit var imp: Impostazioni
    private lateinit var elencoApp: LinearLayout

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    private fun testo(t: String, sp: Float, colore: Int = 0, grassetto: Boolean = false) = TextView(this).apply {
        text = t; setTextColor(if (colore != 0) colore else tinta(com.google.android.material.R.attr.colorOnSurface, 0xFFF2F4F8.toInt())); setTextSize(TypedValue.COMPLEX_UNIT_SP, sp); if (grassetto) setTypeface(typeface, android.graphics.Typeface.BOLD)
    }

    private fun tinta(attr: Int, riserva: Int) = MaterialColors.getColor(this, attr, riserva)

    /** Pulsante tonale Material 3. */
    private fun bottone(col: LinearLayout, t: String, f: () -> Unit) {
        col.addView(MaterialButton(this).apply {
            text = t; isAllCaps = false; cornerRadius = dp(24); minHeight = dp(56)
            backgroundTintList = android.content.res.ColorStateList.valueOf(tinta(com.google.android.material.R.attr.colorSecondaryContainer, 0xFF333344.toInt()))
            setTextColor(tinta(com.google.android.material.R.attr.colorOnSecondaryContainer, 0xFFFFFFFF.toInt()))
            setOnClickListener { f() }
        }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(6) })
    }

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        // Material 3, colori generati dal blu di MONOS (lo stesso dell'icona)
        DynamicColors.applyToActivityIfAvailable(this, DynamicColorsOptions.Builder().setContentBasedSource(0xFF0B55F0.toInt()).build())
        imp = Impostazioni(this)
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(24), dp(48), dp(24), dp(32)) }
        col.addView(testo("MONOS Telefono", 28f, grassetto = true))
        col.addView(testo("Manda al Tab le chiamate, i messaggi e le notifiche di questo telefono, via Bluetooth. Non passa da nessun server.", 14f, tinta(com.google.android.material.R.attr.colorOnSurfaceVariant, 0xFFB8BEC9.toInt())), LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) })
        stato = testo("", 18f, grassetto = true)
        col.addView(stato, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(24) })
        riepilogo = testo("", 14f, tinta(com.google.android.material.R.attr.colorOnSurfaceVariant, 0xFFB8BEC9.toInt()))
        col.addView(riepilogo, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) })

        bottone(col, "1 · Dai i permessi (Bluetooth, telefono, rubrica)") { chiediPermessi() }
        bottone(col, "2 · Dai l'accesso alle notifiche") { apri(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) }
        bottone(col, "3 · Abbina il Tab (impostazioni Bluetooth)") { apri(Intent(Settings.ACTION_BLUETOOTH_SETTINGS)) }
        bottone(col, "4 · Non limitare la batteria di questa app") { apri(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) }
        col.addView(MaterialSwitch(this).apply {
            text = "Inoltra al Tab"; setTextColor(tinta(com.google.android.material.R.attr.colorOnSurface, 0xFFF2F4F8.toInt())); isChecked = imp.inoltra
            setOnCheckedChangeListener { v, on -> if (v.isPressed) { imp.inoltra = on; aggiorna() } }
        }, LinearLayout.LayoutParams(-1, dp(56)).apply { topMargin = dp(16) })
        col.addView(testo("App da mandare al Tab", 18f, grassetto = true), LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(24) })
        col.addView(testo("Compaiono qui man mano che mandano notifiche. Spegni quelle che non vuoi vedere sul Tab.", 12f, tinta(com.google.android.material.R.attr.colorOnSurfaceVariant, 0xFFB8BEC9.toInt())))
        elencoApp = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        col.addView(elencoApp, LinearLayout.LayoutParams(-1, -2))
        col.addView(testo("Se Android blocca l'accesso alle notifiche (app installata da file): Impostazioni → App → MONOS Telefono → ⋮ → Consenti impostazioni con restrizioni. Poi ripeti il passo 2.", 12f, tinta(com.google.android.material.R.attr.colorOnSurfaceVariant, 0xFFB8BEC9.toInt())), LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(12) })
        col.addView(testo("L'audio di una chiamata resta sul telefono o sulle sue cuffie: Android non permette a un'app di far parlare dal Tab. Dal Tab si vede chi chiama e si risponde o si rifiuta.", 12f, tinta(com.google.android.material.R.attr.colorOnSurfaceVariant, 0xFFB8BEC9.toInt())), LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) })
        setContentView(ScrollView(this).apply { addView(col); setBackgroundColor(tinta(com.google.android.material.R.attr.colorSurface, 0xFF0B0C0F.toInt())) })
    }

    private fun apri(i: Intent) { try { startActivity(i) } catch (e: ActivityNotFoundException) { } }

    private fun permessiMancanti(): List<String> {
        val tutti = buildList {
            if (Build.VERSION.SDK_INT >= 31) add(Manifest.permission.BLUETOOTH_CONNECT)
            if (Build.VERSION.SDK_INT >= 33) add(Manifest.permission.POST_NOTIFICATIONS)
            add(Manifest.permission.READ_PHONE_STATE); add(Manifest.permission.READ_CALL_LOG); add(Manifest.permission.READ_CONTACTS); add(Manifest.permission.ANSWER_PHONE_CALLS)
        }
        return tutti.filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
    }

    private fun chiediPermessi() { val m = permessiMancanti(); if (m.isNotEmpty()) requestPermissions(m.toTypedArray(), 1) }

    override fun onRequestPermissionsResult(c: Int, p: Array<out String>, e: IntArray) { super.onRequestPermissionsResult(c, p, e); Collegamento.avvia(this); aggiorna() }

    private fun accessoNotifiche(): Boolean =
        Settings.Secure.getString(contentResolver, "enabled_notification_listeners")?.contains(ComponentName(this, NotificheTelefono::class.java).flattenToString()) == true

    private fun disegnaApp() {
        elencoApp.removeAllViews()
        val viste = imp.viste().entries.sortedBy { it.value.lowercase() }
        if (viste.isEmpty()) { elencoApp.addView(testo("Ancora nessuna: arriveranno con le prime notifiche.", 13f, tinta(com.google.android.material.R.attr.colorOnSurfaceVariant, 0xFFB8BEC9.toInt()))); return }
        for ((p, nome) in viste) elencoApp.addView(MaterialSwitch(this).apply {
            text = nome; setTextColor(tinta(com.google.android.material.R.attr.colorOnSurface, 0xFFF2F4F8.toInt())); isChecked = p !in imp.escluse
            setOnCheckedChangeListener { v, on -> if (v.isPressed) imp.escluse = if (on) imp.escluse - p else imp.escluse + p }
        }, LinearLayout.LayoutParams(-1, dp(52)))
    }

    private fun aggiorna() {
        val tab = Collegamento.nomeTab
        stato.text = when (Collegamento.stato) {
            "collegato" -> "Tab collegato" + (tab?.let { ": $it" } ?: "")
            "attesa" -> "In attesa del Tab"
            "bluetooth spento" -> "Bluetooth spento"
            "senza permesso" -> "Manca il permesso Bluetooth"
            else -> "Fermo"
        }
        stato.setTextColor(if (Collegamento.stato == "collegato") Color.parseColor("#7BE0A0") else tinta(com.google.android.material.R.attr.colorOnSurface, 0xFFF2F4F8.toInt()))
        val mancanti = permessiMancanti()
        riepilogo.text = buildString {
            append(if (mancanti.isEmpty()) "Permessi: ok" else "Permessi: ne mancano ${mancanti.size}")
            append("\nAccesso alle notifiche: ").append(if (accessoNotifiche()) "attivo" else "da dare")
            append("\nInoltro: ").append(if (imp.inoltra) "acceso" else "spento")
            Collegamento.ultimoErrore?.let { append("\nUltimo errore: ").append(it) }
        }
    }

    override fun onResume() {
        super.onResume()
        Collegamento.cambio = { aggiorna() }
        if (Collegamento.haPermesso(this)) Collegamento.avvia(this)
        aggiorna(); disegnaApp()
    }

    override fun onPause() { Collegamento.cambio = null; super.onPause() }
}
