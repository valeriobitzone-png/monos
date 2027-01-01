package app.monos.launcher

import android.app.NotificationManager
import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.SoundPool
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import org.json.JSONObject

/** Suoni e vibrazioni MONOS. Gli stessi del Workspace (`src/lib/suoni.ts`): i WAV e i pattern in `assets/` li produce `scripts/launcher_assets.mjs`. */
class Feedback(private val ctx: Context, private val prefs: Prefs) {
    private val pool = SoundPool.Builder().setMaxStreams(3).setAudioAttributes(
        AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build(),
    ).build()
    private val ids = HashMap<String, Int>()
    private val pronti = HashSet<Int>()
    private val vibra = HashMap<String, LongArray>()
    private val audio = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private val notifiche = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    private val vibratore: Vibrator = if (Build.VERSION.SDK_INT >= 31) {
        (ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
    } else {
        @Suppress("DEPRECATION") (ctx.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator)
    }

    /** Molti tablet non hanno il motore di vibrazione: allora l'interruttore non si mostra. */
    val haVibratore: Boolean get() = vibratore.hasVibrator()

    init {
        pool.setOnLoadCompleteListener { _, id, stato -> if (stato == 0) pronti.add(id) }
        val conf = JSONObject(ctx.assets.open("feedback.json").bufferedReader().use { it.readText() }).getJSONObject("suoni")
        for (nome in conf.keys()) {
            val a = conf.getJSONObject(nome).getJSONArray("vibra")
            // navigator.vibrate parte da «acceso»; createWaveform parte da «spento»: si anticipa uno zero
            vibra[nome] = LongArray(a.length() + 1) { i -> if (i == 0) 0L else a.getLong(i - 1) }
            ctx.assets.openFd("suoni/$nome.wav").use { ids[nome] = pool.load(it, 1) }
        }
    }

    private fun nonDisturbare(): Boolean {
        val f = notifiche.currentInterruptionFilter
        return f != NotificationManager.INTERRUPTION_FILTER_ALL && f != NotificationManager.INTERRUPTION_FILTER_UNKNOWN
    }

    /** Suona e vibra, rispettando suoneria silenziosa e Non disturbare e gli interruttori dell'utente. */
    fun suona(nome: String) {
        val modo = audio.ringerMode
        if (prefs.suoni && modo == AudioManager.RINGER_MODE_NORMAL && !nonDisturbare()) {
            val id = ids[nome]
            if (id != null && id in pronti) pool.play(id, prefs.volume, prefs.volume, 1, 0, 1f)
        }
        if (prefs.vibrazioni && haVibratore && modo != AudioManager.RINGER_MODE_SILENT) {
            vibra[nome]?.let { vibratore.vibrate(VibrationEffect.createWaveform(it, -1)) }
        }
    }

    /** Le fusa: una vibrazione morbida e ritmica mentre si tiene premuta la faccina (solo se il tablet ha il motore e le vibrazioni sono accese). */
    fun fusa() {
        if (!prefs.vibrazioni || !haVibratore || audio.ringerMode == AudioManager.RINGER_MODE_SILENT) return
        val tempi = longArrayOf(0, 35, 45, 35, 45, 35, 45, 35, 45, 35, 45, 35, 45, 35, 45, 35, 45)
        val forza = IntArray(tempi.size) { if (it % 2 == 1) 70 else 0 }
        if (vibratore.hasAmplitudeControl()) vibratore.vibrate(VibrationEffect.createWaveform(tempi, forza, -1))
        else vibratore.vibrate(VibrationEffect.createWaveform(tempi, -1))
    }

    fun chiudi() = pool.release()
}
