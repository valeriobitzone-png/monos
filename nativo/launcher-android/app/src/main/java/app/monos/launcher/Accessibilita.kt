package app.monos.launcher

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.ComponentName
import android.content.Context
import android.graphics.Path
import android.graphics.Rect
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * Il servizio di Accessibilità che la persona attiva a mano dalle impostazioni di Android.
 * Lavora SOLO quando un comando glielo chiede: non legge né salva il contenuto delle altre app.
 * Tutto quello che fa dipende da come sono fatte le altre app (WhatsApp, impostazioni rapide di One UI): se un elemento non si trova
 * lo dice (`false`), non finge. Nei campi password Android vieta comunque la scrittura.
 */
class AccessibilitaService : AccessibilityService() {
    override fun onServiceConnected() { istanza = this }
    override fun onAccessibilityEvent(e: AccessibilityEvent?) {}
    override fun onInterrupt() {}
    override fun onUnbind(intent: android.content.Intent?): Boolean { if (istanza === this) istanza = null; return super.onUnbind(intent) }
    override fun onDestroy() { if (istanza === this) istanza = null; super.onDestroy() }

    companion object {
        @Volatile var istanza: AccessibilitaService? = null
        private val ui = Handler(Looper.getMainLooper())

        fun nome(c: Context) = ComponentName(c, AccessibilitaService::class.java)

        /** Vero se la persona ha attivato il servizio (anche prima che Android lo abbia collegato). */
        fun attivo(c: Context): Boolean {
            val l = Settings.Secure.getString(c.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
            val mio = nome(c).flattenToString()
            return l.split(':').any { it.equals(mio, true) || it.equals(nome(c).flattenToShortString(), true) }
        }

        fun pronto() = istanza != null

        // ---------- ricerca dei nodi ----------
        private fun tutti(radice: AccessibilityNodeInfo?, f: (AccessibilityNodeInfo) -> Boolean, fuori: MutableList<AccessibilityNodeInfo> = ArrayList()): List<AccessibilityNodeInfo> {
            if (radice == null) return fuori
            if (f(radice)) fuori.add(radice)
            for (i in 0 until radice.childCount) tutti(radice.getChild(i), f, fuori)
            return fuori
        }

        private fun etichetta(n: AccessibilityNodeInfo) = ((n.contentDescription ?: "").toString() + " " + (n.text ?: "").toString()).lowercase()

        private fun cliccabile(n: AccessibilityNodeInfo?): AccessibilityNodeInfo? {
            var x = n
            while (x != null && !x.isClickable) x = x.parent
            return x
        }

        /** Riprova a cercare un nodo per qualche secondo (le schermate si aprono con un po' di ritardo). */
        private fun attendi(servizio: AccessibilitaService, tentativi: Int, ogni: Long, cerca: () -> Boolean, fine: (Boolean) -> Unit) {
            var n = 0
            val giro = object : Runnable {
                override fun run() {
                    if (cerca()) { fine(true); return }
                    if (++n >= tentativi) { fine(false); return }
                    ui.postDelayed(this, ogni)
                }
            }
            ui.post(giro)
        }

        // ---------- WhatsApp ----------
        private val INVIA_ID = listOf("com.whatsapp:id/send", "com.whatsapp.w4b:id/send")
        private val VOCALE_ID = listOf("com.whatsapp:id/voice_note_btn", "com.whatsapp.w4b:id/voice_note_btn")

        /** Preme «Invia» nella chat di WhatsApp già aperta con il testo scritto. */
        fun inviaWhatsApp(fine: (Boolean) -> Unit) {
            val s = istanza ?: run { fine(false); return }
            attendi(s, 20, 350, {
                val r = s.rootInActiveWindow
                val n = INVIA_ID.firstNotNullOfOrNull { id -> r?.findAccessibilityNodeInfosByViewId(id)?.firstOrNull() }
                    ?: tutti(r, { x -> x.isClickable && etichetta(x).let { it.contains("invia") || it.contains("send") } && x.packageName.toString().startsWith("com.whatsapp") }).firstOrNull()
                n?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true
            }, fine)
        }

        /** Tiene premuto il pulsante del vocale e lo fa scivolare in alto (blocco della registrazione). */
        fun vocaleWhatsApp(fine: (Boolean) -> Unit) {
            val s = istanza ?: run { fine(false); return }
            attendi(s, 20, 350, {
                val r = s.rootInActiveWindow
                val n = VOCALE_ID.firstNotNullOfOrNull { id -> r?.findAccessibilityNodeInfosByViewId(id)?.firstOrNull() }
                    ?: tutti(r, { x -> etichetta(x).let { it.contains("vocale") || it.contains("voice message") } && x.packageName.toString().startsWith("com.whatsapp") }).firstOrNull()
                if (n == null) false else {
                    val b = Rect(); n.getBoundsInScreen(b)
                    val p = Path().apply { moveTo(b.exactCenterX(), b.exactCenterY()); lineTo(b.exactCenterX(), b.exactCenterY() - b.height() * 3f) }
                    s.dispatchGesture(GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(p, 0, 1400)).build(), null, null)
                }
            }, fine)
        }

        // ---------- testo, vivavoce ----------
        /** Scrive il testo nel campo che ha il fuoco (aggiunge in coda a quello che c'è). Mai nei campi password. */
        fun scrivi(testo: String): Boolean {
            val s = istanza ?: return false
            val campo = s.rootInActiveWindow?.findFocus(AccessibilityNodeInfo.FOCUS_INPUT) ?: return false
            if (campo.isPassword || !campo.isEditable) return false
            val prima = if (campo.text != null && !campo.isShowingHintText) campo.text.toString() else ""
            val b = Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, prima + testo) }
            return campo.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, b)
        }

        /** Preme il pulsante del vivavoce nella schermata di chiamata in corso (SIM o WhatsApp). */
        fun vivavoce(): Boolean {
            val s = istanza ?: return false
            val n = tutti(s.rootInActiveWindow, { etichetta(it).let { e -> e.contains("vivavoce") || e.contains("altoparlante") || e.contains("speaker") } }).firstOrNull()
            return cliccabile(n)?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true
        }

        // ---------- sistema ----------
        fun tornaAllaHome() { istanza?.performGlobalAction(GLOBAL_ACTION_HOME) }

        /** Toglie un'app dalle recenti: apre le recenti, trova la scheda con quel nome e la fa scivolare in alto. */
        fun chiudiApp(nome: String, fine: (Boolean) -> Unit) {
            val s = istanza ?: run { fine(false); return }
            val k = App.semplifica(nome)
            s.performGlobalAction(GLOBAL_ACTION_RECENTS)
            ui.postDelayed({
                attendi(s, 8, 350, {
                    val n = tutti(s.rootInActiveWindow, { App.semplifica(etichetta(it)).contains(k) }).firstOrNull()
                    if (n == null) false else {
                        val b = Rect(); n.getBoundsInScreen(b)
                        val p = Path().apply { moveTo(b.exactCenterX(), b.exactCenterY()); lineTo(b.exactCenterX(), 0f.coerceAtLeast(b.exactCenterY() - 900f)) }
                        s.dispatchGesture(GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(p, 0, 220)).build(), null, null)
                        true
                    }
                }, { ok -> ui.postDelayed({ s.performGlobalAction(GLOBAL_ACTION_HOME); fine(ok) }, 500) })
            }, 700)
        }

        /** Porta il Wi-Fi o il Bluetooth nello stato voluto dal pannello rapido di One UI. */
        fun interruttoreRapido(parola: String, acceso: Boolean, fine: (Boolean) -> Unit) {
            val s = istanza ?: run { fine(false); return }
            s.performGlobalAction(GLOBAL_ACTION_QUICK_SETTINGS)
            ui.postDelayed({
                attendi(s, 8, 350, {
                    val n = tutti(s.rootInActiveWindow, { etichetta(it).contains(parola) && cliccabile(it) != null }).firstOrNull()
                    if (n == null) false else {
                        val c = cliccabile(n)!!
                        val e = etichetta(n)
                        val ora = c.isChecked || c.isSelected || e.contains(", on") || e.contains("attivo") || e.contains("acceso")
                        if (ora != acceso) c.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                        true
                    }
                }, { ok -> ui.postDelayed({ s.performGlobalAction(GLOBAL_ACTION_HOME); fine(ok) }, 400) })
            }, 700)
        }

        /** Nella schermata Bluetooth di Android tocca il dispositivo già abbinato con quel nome. */
        fun toccaDispositivo(nome: String, fine: (Boolean) -> Unit) {
            val s = istanza ?: run { fine(false); return }
            val k = App.semplifica(nome)
            attendi(s, 14, 400, {
                val n = tutti(s.rootInActiveWindow, { App.semplifica(etichetta(it)).contains(k) }).firstOrNull()
                cliccabile(n)?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true
            }, fine)
        }
    }
}
