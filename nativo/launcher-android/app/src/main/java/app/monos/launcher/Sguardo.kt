package app.monos.launcher

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.ImageFormat
import android.graphics.Matrix
import android.hardware.camera2.CameraAccessException
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.CaptureResult
import android.hardware.camera2.TotalCaptureResult
import android.media.FaceDetector
import android.media.ImageReader
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.SystemClock
import android.view.Surface
import kotlin.math.abs

enum class Gesto { PROSSIMO, SILENZIO }

/**
 * Riconosce due gesti dai fotogrammi in bianco e nero della fotocamera frontale (nessuna libreria): la mano che passa davanti (brano successivo)
 * e la mano che copre l'obiettivo (silenzio). Funzione pura sui dati dei fotogrammi: si prova con prove unitarie. Soglie da regolare sul tablet vero.
 */
class GestoMano {
    private val colonne = 32; private val righe = 24
    private var prima: IntArray? = null
    private var base = -1.0
    private var coperto = 0L
    private var scattoCopertura = false
    private var pausaFino = 0L
    private class Punto(val t: Long, val u: Double, val v: Double)
    private val traccia = ArrayList<Punto>()

    /** `y` sono i valori di luminosità (0..255) di `larg`×`alt` pixel. Restituisce un gesto solo nel fotogramma in cui lo riconosce. */
    fun fotogramma(y: ByteArray, larg: Int, alt: Int, t: Long): Gesto? {
        val b = IntArray(colonne * righe)
        for (r in 0 until righe) for (c in 0 until colonne) {
            val x0 = c * larg / colonne; val x1 = ((c + 1) * larg / colonne).coerceAtLeast(x0 + 1)
            val y0 = r * alt / righe; val y1 = ((r + 1) * alt / righe).coerceAtLeast(y0 + 1)
            var s = 0; var n = 0
            var yy = y0; while (yy < y1) { var xx = x0; while (xx < x1) { s += y[yy * larg + xx].toInt() and 0xFF; n++; xx += 2 }; yy += 2 }
            b[r * colonne + c] = if (n == 0) 0 else s / n
        }
        val media = b.average()
        if (base < 0) base = media
        val p = prima; prima = b
        if (t < pausaFino) { if (media >= base * 0.6) scattoCopertura = false; return null }

        // copertura dell'obiettivo
        if (base > 40 && media < base * 0.35) {
            if (coperto == 0L) coperto = t
            if (!scattoCopertura && t - coperto >= 700) { scattoCopertura = true; pausaFino = t + 2000; traccia.clear(); return Gesto.SILENZIO }
            return null
        } else { coperto = 0; scattoCopertura = false; base = base * 0.98 + media * 0.02 }

        // mano che passa: molti blocchi cambiano e il loro centro si sposta in fretta lungo un asse
        if (p == null) return null
        var n = 0; var su = 0.0; var sv = 0.0
        for (i in b.indices) if (abs(b[i] - p[i]) > 18) { n++; su += (i % colonne).toDouble() / (colonne - 1); sv += (i / colonne).toDouble() / (righe - 1) }
        val frazione = n.toDouble() / b.size
        traccia.removeAll { t - it.t > 700 }
        if (frazione in 0.10..0.70) traccia.add(Punto(t, su / n, sv / n)) else if (frazione < 0.03) traccia.clear()
        if (traccia.size >= 4) {
            for (asse in 0..1) {
                val v = traccia.map { if (asse == 0) it.u else it.v }
                val spostamento = v.last() - v.first()
                val passi = v.zipWithNext { a, c -> c - a }
                val concordi = passi.count { it * spostamento > 0 }
                if (abs(spostamento) >= 0.45 && concordi >= passi.size * 0.7) { traccia.clear(); pausaFino = t + 1500; return Gesto.PROSSIMO }
            }
        }
        return null
    }
}

/** Dal punto del volto nel fotogramma della fotocamera (0..1, sensore) alla direzione dello sguardo sullo schermo (−1..1). Funzione pura. */
object SguardoGeometria {
    /** Gradi in senso orario per raddrizzare il fotogramma frontale: (orientamento sensore + rotazione schermo) % 360. */
    fun rotazione(orientamentoSensore: Int, gradiSchermo: Int) = (orientamentoSensore + gradiSchermo) % 360

    /** `u`,`v` nel fotogramma grezzo; `invertiX` per tablet dove l'immagine risulta al contrario. */
    fun versoLoSchermo(u: Double, v: Double, rot: Int, invertiX: Boolean): Pair<Double, Double> {
        val (x, y) = when (rot) { 90 -> (1 - v) to u; 180 -> (1 - u) to (1 - v); 270 -> v to (1 - u); else -> u to v }
        val specchiato = 1 - x                       // la fotocamera frontale vede la persona come in uno specchio al contrario
        val sx = if (invertiX) x else specchiato
        return ((sx - 0.5) * 2) to ((y - 0.5) * 2)
    }
}

/**
 * Lo sguardo che ti segue: fotocamera frontale a bassa risoluzione e pochi fotogrammi al secondo, SOLO con la home visibile.
 * Il volto lo trova il sensore (Camera2, rilevamento facce hardware) o, se manca, `android.media.FaceDetector`. Niente viene salvato né mandato fuori.
 */
class Sguardo(
    private val ctx: Context, private val inversioneX: () -> Boolean, private val gradiSchermo: () -> Int,
    private val alVolto: (Double, Double) -> Unit, private val volto: (Boolean) -> Unit, private val gesto: (Gesto) -> Unit,
    private val gestiAttivi: () -> Boolean = { true },
) {
    // risparmio: se nessuno guarda da un minuto (e i gesti sono spenti), la fotocamera si ferma e ricontrolla 3 s ogni 10 s
    private var richiesta: CaptureRequest? = null
    private var richiamo: CameraCaptureSession.CaptureCallback? = null
    private var inRisparmio = false
    private var ultimoInvio = 0L
    private val riprova = Runnable { riaccendi() }
    private val ricontrolla = Runnable { if (inRisparmio && !presente) spegniPerRisparmio() }
    private val ui = Handler(Looper.getMainLooper())
    private var filo: HandlerThread? = null
    private var gestore: Handler? = null
    private var camera: CameraDevice? = null
    private var sessione: CameraCaptureSession? = null
    private var lettore: ImageReader? = null
    private var attivo = false
    private var ultimoVolto = 0L
    private var presente = true
    private var orientamento = 0
    private var hardware = false
    private val mano = GestoMano()
    private var ultimoSoftware = 0L
    private var larg = 0; private var alt = 0

    val inFunzione get() = attivo

    @SuppressLint("MissingPermission")
    fun avvia(): Boolean {
        if (attivo) return true
        val cm = ctx.getSystemService(Context.CAMERA_SERVICE) as CameraManager
        val id = try { cm.cameraIdList.firstOrNull { cm.getCameraCharacteristics(it).get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_FRONT } } catch (e: Exception) { null } ?: return false
        val car = cm.getCameraCharacteristics(id)
        orientamento = car.get(CameraCharacteristics.SENSOR_ORIENTATION) ?: 0
        val mappa = car.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP) ?: return false
        val misura = mappa.getOutputSizes(ImageFormat.YUV_420_888)?.filter { it.width >= 160 && it.height >= 120 }?.minByOrNull { it.width * it.height } ?: return false
        larg = misura.width; alt = misura.height
        val modi = car.get(CameraCharacteristics.STATISTICS_INFO_AVAILABLE_FACE_DETECT_MODES) ?: IntArray(0)
        hardware = modi.contains(CaptureResult.STATISTICS_FACE_DETECT_MODE_SIMPLE) || modi.contains(CaptureResult.STATISTICS_FACE_DETECT_MODE_FULL)
        val intervallo = car.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES)?.filter { it.upper <= 15 }?.maxByOrNull { it.upper }
        val zona = car.get(CameraCharacteristics.SENSOR_INFO_ACTIVE_ARRAY_SIZE)

        val t = HandlerThread("sguardo").also { it.start() }; filo = t
        val g = Handler(t.looper); gestore = g
        val r = ImageReader.newInstance(larg, alt, ImageFormat.YUV_420_888, 2); lettore = r
        r.setOnImageAvailableListener({ lettura ->
            val img = lettura.acquireLatestImage() ?: return@setOnImageAvailableListener
            try {
                // con il volto trovato dal sensore e i gesti spenti non serve leggere i pixel: niente copia a ogni fotogramma
                val gesti = gestiAttivi()
                if (!gesti && (hardware || SystemClock.uptimeMillis() - ultimoSoftware <= 500)) return@setOnImageAvailableListener
                val piano = img.planes[0]; val buf = piano.buffer
                val riga = piano.rowStride
                val y = ByteArray(larg * alt)
                for (rr in 0 until alt) { buf.position(rr * riga); buf.get(y, rr * larg, larg) }
                val ora = SystemClock.uptimeMillis()
                if (gesti) mano.fotogramma(y, larg, alt, ora)?.let { gs -> ui.post { gesto(gs) } }
                if (!hardware && ora - ultimoSoftware > 500) { ultimoSoftware = ora; cercaSoftware(y) }
            } catch (e: Exception) { } finally { img.close() }
        }, g)
        attivo = true; ultimoVolto = SystemClock.uptimeMillis()
        try {
            cm.openCamera(id, object : CameraDevice.StateCallback() {
                override fun onOpened(c: CameraDevice) {
                    if (!attivo) { c.close(); return }
                    camera = c
                    try {
                        @Suppress("DEPRECATION")
                        c.createCaptureSession(listOf(r.surface), object : CameraCaptureSession.StateCallback() {
                            override fun onConfigured(s: CameraCaptureSession) {
                                if (!attivo) { s.close(); return }
                                sessione = s
                                val rich = c.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW).apply {
                                    addTarget(r.surface)
                                    if (intervallo != null) set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, intervallo)
                                    if (hardware) set(CaptureRequest.STATISTICS_FACE_DETECT_MODE, CaptureResult.STATISTICS_FACE_DETECT_MODE_SIMPLE)
                                }.build()
                                richiesta = rich
                                try {
                                    s.setRepeatingRequest(rich, object : CameraCaptureSession.CaptureCallback() {
                                        override fun onCaptureCompleted(sess: CameraCaptureSession, req: CaptureRequest, ris: TotalCaptureResult) {
                                            if (!hardware || zona == null) return
                                            val facce = ris.get(CaptureResult.STATISTICS_FACES) ?: return
                                            val f = facce.maxByOrNull { it.bounds.width() * it.bounds.height() }
                                            if (f == null) { senzaVolto(); return }
                                            val u = (f.bounds.exactCenterX() - zona.left) / zona.width()
                                            val v = (f.bounds.exactCenterY() - zona.top) / zona.height()
                                            trovato(u.toDouble().coerceIn(0.0, 1.0), v.toDouble().coerceIn(0.0, 1.0))
                                        }
                                    }.also { richiamo = it }, g)
                                } catch (e: Exception) { ferma() }
                            }
                            override fun onConfigureFailed(s: CameraCaptureSession) { ferma() }
                        }, g)
                    } catch (e: CameraAccessException) { ferma() }
                }
                override fun onDisconnected(c: CameraDevice) { c.close(); ferma() }
                override fun onError(c: CameraDevice, e: Int) { c.close(); ferma() }
            }, g)
        } catch (e: Exception) { ferma(); return false }
        return true
    }

    private fun cercaSoftware(y: ByteArray) {
        // il rilevatore vecchio cerca volti dritti: si raddrizza il fotogramma prima
        val rot = SguardoGeometria.rotazione(orientamento, gradiSchermo())
        val px = IntArray(larg * alt) { val v = y[it].toInt() and 0xFF; 0xFF000000.toInt() or (v shl 16) or (v shl 8) or v }
        var b = Bitmap.createBitmap(px, larg, alt, Bitmap.Config.ARGB_8888)
        if (rot != 0) b = Bitmap.createBitmap(b, 0, 0, b.width, b.height, Matrix().apply { postRotate(rot.toFloat()) }, false)
        val w = b.width and 1.inv(); val h = b.height
        val b565 = Bitmap.createBitmap(b, 0, 0, w, h).copy(Bitmap.Config.RGB_565, false)
        val facce = arrayOfNulls<FaceDetector.Face>(1)
        val n = try { FaceDetector(w, h, 1).findFaces(b565, facce) } catch (e: Exception) { 0 }
        val f = facce[0]
        if (n == 0 || f == null) { senzaVolto(); return }
        val p = android.graphics.PointF(); f.getMidPoint(p)
        // già raddrizzato: si porta al formato (u,v) del fotogramma grezzo annullando la rotazione
        val x = (p.x / w).toDouble(); val yy = (p.y / h).toDouble()
        val (u, v) = when (rot) { 90 -> yy to (1 - x); 180 -> (1 - x) to (1 - yy); 270 -> (1 - yy) to x; else -> x to yy }
        trovato(u.coerceIn(0.0, 1.0), v.coerceIn(0.0, 1.0))
    }

    private fun trovato(u: Double, v: Double) {
        val ora = SystemClock.uptimeMillis()
        ultimoVolto = ora
        if (inRisparmio) { inRisparmio = false; gestore?.removeCallbacks(ricontrolla); gestore?.removeCallbacks(riprova) }
        // 4 aggiornamenti al secondo bastano agli occhi; di più fa solo ridisegnare la testa
        if (ora - ultimoInvio < 250 && presente) return
        ultimoInvio = ora
        val (nx, ny) = SguardoGeometria.versoLoSchermo(u, v, SguardoGeometria.rotazione(orientamento, gradiSchermo()), inversioneX())
        ui.post {
            if (!presente) { presente = true; volto(true) }
            alVolto(nx, ny)
        }
    }

    private fun senzaVolto() {
        val assente = SystemClock.uptimeMillis() - ultimoVolto
        if (presente && assente > 8000) { presente = false; ui.post { volto(false) } }
        if (!presente && !inRisparmio && assente > 60_000 && !gestiAttivi()) spegniPerRisparmio()
    }

    private fun spegniPerRisparmio() {
        val s = sessione ?: return
        inRisparmio = true
        try { s.stopRepeating() } catch (e: Exception) { }
        gestore?.postDelayed(riprova, 10_000)
    }

    private fun riaccendi() {
        val s = sessione ?: return; val r = richiesta ?: return
        if (!attivo || !inRisparmio) return
        try { s.setRepeatingRequest(r, richiamo, gestore) } catch (e: Exception) { return }
        gestore?.postDelayed(ricontrolla, 3_000)
    }

    fun ferma() {
        attivo = false; inRisparmio = false
        gestore?.removeCallbacks(riprova); gestore?.removeCallbacks(ricontrolla)
        try { sessione?.close() } catch (e: Exception) { }
        try { camera?.close() } catch (e: Exception) { }
        try { lettore?.close() } catch (e: Exception) { }
        filo?.quitSafely()
        sessione = null; camera = null; lettore = null; filo = null; gestore = null
    }
}

