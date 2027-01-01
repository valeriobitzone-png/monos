package app.monos.launcher

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Handler
import android.os.Looper
import android.util.LruCache
import java.text.Collator
import java.text.Normalizer
import java.util.Locale
import java.util.concurrent.Executors

class App(val componente: ComponentName, val nome: String) {
    /** Nome senza accenti e maiuscole, per la ricerca. */
    val chiave: String = semplifica(nome)

    companion object {
        private val ACCENTI = Regex("\\p{Mn}+")
        fun semplifica(s: String): String = Normalizer.normalize(s, Normalizer.Form.NFD).replace(ACCENTI, "").lowercase(Locale.ROOT)
    }
}

/** Le app installate (anche quelle future: l'elenco si rilegge quando ne arriva o parte una) e le loro icone, con una cache piccola per i 4 GB. */
class Apps(private val ctx: Context) {
    private val pm = ctx.packageManager
    private val cache = object : LruCache<ComponentName, Bitmap>(8 * 1024 * 1024) {
        override fun sizeOf(key: ComponentName, value: Bitmap) = value.byteCount
    }
    private val esecutore = Executors.newSingleThreadExecutor()
    private val ui = Handler(Looper.getMainLooper())

    fun carica(): List<App> {
        val richiesta = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        return pm.queryIntentActivities(richiesta, 0)
            .filter { it.activityInfo.packageName != ctx.packageName }
            .map { App(ComponentName(it.activityInfo.packageName, it.activityInfo.name), it.loadLabel(pm).toString()) }
            .sortedWith(compareBy(Collator.getInstance(Locale.ITALIAN)) { it.nome })
    }

    /** Le app di uso comune già installate, per il primo avvio. */
    fun predefinite(): List<ComponentName> = listOf(
        "com.android.chrome", "com.sec.android.app.sbrowser", "com.whatsapp", "com.spotify.music",
        "com.google.android.apps.maps", "com.google.android.youtube", "com.sec.android.app.camera", "com.sec.android.gallery3d",
        "com.android.vending", "com.android.settings",
    ).mapNotNull { pm.getLaunchIntentForPackage(it)?.component }

    fun iconaSubito(app: App): Bitmap? = cache.get(app.componente)

    /** Carica l'icona fuori dal filo principale e chiama `quando` sul filo principale. */
    fun icona(app: App, px: Int, quando: (Bitmap) -> Unit) {
        cache.get(app.componente)?.let { quando(it); return }
        esecutore.execute {
            val bmp = try {
                val d = pm.getActivityIcon(app.componente)
                Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888).also { d.setBounds(0, 0, px, px); d.draw(Canvas(it)) }
            } catch (e: Exception) { null }
            if (bmp != null) { cache.put(app.componente, bmp); ui.post { quando(bmp) } }
        }
    }

    private val cachePacchetti = object : LruCache<String, Bitmap>(2 * 1024 * 1024) {
        override fun sizeOf(key: String, value: Bitmap) = value.byteCount
    }

    /** Icona di un'app dal nome del pacchetto (per le notifiche). `null` se il sistema non la rende visibile al launcher. */
    fun iconaPacchetto(pacchetto: String, px: Int, quando: (Bitmap?) -> Unit) {
        cachePacchetti.get(pacchetto)?.let { quando(it); return }
        esecutore.execute {
            val bmp = try {
                val d = pm.getApplicationIcon(pacchetto)
                Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888).also { d.setBounds(0, 0, px, px); d.draw(Canvas(it)) }
            } catch (e: Exception) { null }
            if (bmp != null) cachePacchetti.put(pacchetto, bmp)
            ui.post { quando(bmp) }
        }
    }

    fun etichettaPacchetto(pacchetto: String): String? = try { pm.getApplicationLabel(pm.getApplicationInfo(pacchetto, 0)).toString() } catch (e: Exception) { null }

    fun nomeDi(cn: ComponentName): String? = try { pm.getActivityInfo(cn, 0).loadLabel(pm).toString() } catch (e: Exception) { null }

    fun lancia(cn: ComponentName): Boolean = try {
        ctx.startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setComponent(cn).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED))
        true
    } catch (e: Exception) { false }

    fun chiudi() = esecutore.shutdown()
}
