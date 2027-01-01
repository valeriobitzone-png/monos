package app.monos.launcher

import androidx.appcompat.app.AlertDialog
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.BaseAdapter
import android.widget.EditText
import android.widget.GridView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView

/** Le cartelle del cassetto: icona con le prime quattro app, finestra con le app dentro, creazione con la pressione lunga su un'app. */

internal fun MainActivity.salvaCartelle() { prefs.cartelle = CartelleDati.scrivi(cartelle); cartelle.removeAll { it.app.isEmpty() } }

/** Quattro icone in un quadrato arrotondato; ogni icona si aggiunge quando è pronta. */
internal fun MainActivity.iconaCartella(c: Cartella, px: Int, pronta: (Bitmap) -> Unit) {
    val bmp = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
    val tela = Canvas(bmp)
    tela.drawRoundRect(RectF(0f, 0f, px.toFloat(), px.toFloat()), px * 0.26f, px * 0.26f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x33FFFFFF })
    pronta(bmp)
    val lato = (px * 0.36f).toInt(); val margine = (px - 2 * lato) / 3f
    tutte.filter { it.componente.flattenToString() in c.app }.take(4).forEachIndexed { k, app ->
        apps.icona(app, lato) { ic ->
            tela.drawBitmap(ic, null, RectF(margine + (k % 2) * (lato + margine), margine + (k / 2) * (lato + margine),
                margine + (k % 2) * (lato + margine) + lato, margine + (k / 2) * (lato + margine) + lato), Paint(Paint.FILTER_BITMAP_FLAG))
            pronta(bmp)
        }
    }
}

internal fun MainActivity.apriCartella(c: Cartella) {
    val dentro = tutte.filter { it.componente.flattenToString() in c.app }
    var finestra: AlertDialog? = null
    val griglia = GridView(this).apply {
        numColumns = 4; verticalSpacing = dp(10); setPadding(dp(12), dp(12), dp(12), dp(12)); selector = android.graphics.drawable.ColorDrawable(0)
        adapter = object : BaseAdapter() {
            override fun getCount() = dentro.size
            override fun getItem(i: Int) = dentro[i]
            override fun getItemId(i: Int) = i.toLong()
            override fun getView(i: Int, v: View?, p: ViewGroup?): View {
                val app = dentro[i]
                val voce = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL }
                val iv = ImageView(context).apply { tag = app.componente }
                apps.icona(app, dp(56)) { if (iv.tag == app.componente) iv.setImageBitmap(it) }
                voce.addView(iv, LinearLayout.LayoutParams(dp(56), dp(56)))
                voce.addView(TextView(context).apply { text = app.nome; textSize = 12f; gravity = Gravity.CENTER; maxLines = 2 }, LinearLayout.LayoutParams(-1, -2))
                voce.setOnClickListener { finestra?.dismiss(); apri(app) }
                voce.setOnLongClickListener {
                    CartelleDati.sposta(cartelle, app.componente.flattenToString(), null); salvaCartelle()
                    feedback.suona("rifiuto"); finestra?.dismiss(); filtra(ricerca.text.toString()); true
                }
                return voce
            }
        }
    }
    finestra = MaterialAlertDialogBuilder(this).setTitle(c.nome).setView(griglia).setNegativeButton("Chiudi", null)
        .setNeutralButton("Rinomina") { _, _ -> rinominaCartella(c) }.show()
}

internal fun MainActivity.opzioniCartella(c: Cartella) {
    MaterialAlertDialogBuilder(this).setTitle(c.nome).setItems(arrayOf("Rinomina", "Sciogli la cartella")) { _, i ->
        if (i == 0) rinominaCartella(c)
        else { cartelle.remove(c); salvaCartelle(); feedback.suona("rifiuto"); filtra(ricerca.text.toString()) }
    }.show()
}

private fun MainActivity.chiediNome(titolo: String, iniziale: String, fatto: (String) -> Unit) {
    val campo = EditText(this).apply { setText(iniziale); setSelection(iniziale.length); inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES; setSingleLine() }
    val box = LinearLayout(this).apply { setPadding(dp(20), dp(8), dp(20), 0); addView(campo, LinearLayout.LayoutParams(-1, -2)) }
    MaterialAlertDialogBuilder(this).setTitle(titolo).setView(box)
        .setPositiveButton("Fatto") { _, _ -> campo.text.toString().trim().take(24).ifEmpty { null }?.let(fatto) }
        .setNegativeButton("Annulla", null).show()
}

private fun MainActivity.rinominaCartella(c: Cartella) = chiediNome("Nome della cartella", c.nome) { n -> c.nome = n; salvaCartelle(); filtra(ricerca.text.toString()) }

/** Dalla pressione lunga su un'app: la toglie dalla sua cartella, oppure la mette in una cartella esistente o nuova. */
internal fun MainActivity.mettiInCartella(app: App) {
    val chiave = app.componente.flattenToString()
    if (CartelleDati.dove(cartelle, chiave) != null) {
        CartelleDati.sposta(cartelle, chiave, null); salvaCartelle(); feedback.suona("rifiuto"); filtra(ricerca.text.toString()); return
    }
    val nomi = cartelle.map { it.nome } + "Nuova cartella…"
    MaterialAlertDialogBuilder(this).setTitle("Metti ${app.nome} in").setItems(nomi.toTypedArray()) { _, i ->
        if (i < cartelle.size) { CartelleDati.sposta(cartelle, chiave, cartelle[i]); salvaCartelle(); feedback.suona("consenso"); filtra(ricerca.text.toString()) }
        else chiediNome("Nuova cartella", "") { n -> CartelleDati.sposta(cartelle, chiave, Cartella(n, ArrayList())); salvaCartelle(); feedback.suona("consenso"); filtra(ricerca.text.toString()) }
    }.show()
}
