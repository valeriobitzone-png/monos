package app.monos.launcher

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.concurrent.Executors

/** Il meteo. Dati da Open-Meteo (open-meteo.com, gratuito, senza chiave): il tablet manda solo le coordinate o il nome della città. */
object Meteo {
    class Giorno(val data: String, val codice: Int, val minima: Double, val massima: Double, val pioggia: Int?)
    class Dati(val luogo: String, val temperatura: Double, val percepita: Double?, val codice: Int, val giorni: List<Giorno>, val scaricato: Long)

    private val esecutore = Executors.newSingleThreadExecutor()
    private const val DURATA_CACHE = 30 * 60_000L

    /** Descrizione italiana dei codici WMO usati da Open-Meteo. */
    fun descrizione(codice: Int): String = when (codice) {
        0 -> "Sereno"; 1 -> "Quasi sereno"; 2 -> "Poco nuvoloso"; 3 -> "Coperto"
        45, 48 -> "Nebbia"
        51, 53, 55 -> "Pioviggine"; 56, 57 -> "Pioviggine gelata"
        61 -> "Pioggia debole"; 63 -> "Pioggia"; 65 -> "Pioggia forte"; 66, 67 -> "Pioggia gelata"
        71 -> "Neve debole"; 73 -> "Neve"; 75 -> "Neve forte"; 77 -> "Nevischio"
        80 -> "Rovesci deboli"; 81 -> "Rovesci"; 82 -> "Rovesci forti"; 85, 86 -> "Rovesci di neve"
        95 -> "Temporale"; 96, 99 -> "Temporale con grandine"
        else -> "—"
    }

    fun gradi(v: Double) = "${Math.round(v)}°"

    /** Il giorno della settimana in italiano da «2026-11-15»; «Oggi» e «Domani» per i primi due. */
    fun nomeGiorno(data: String, indice: Int): String {
        if (indice == 0) return "Oggi"; if (indice == 1) return "Domani"
        val d = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).parse(data) ?: return data
        return SimpleDateFormat("EEEE", Locale.ITALIAN).format(d).replaceFirstChar { it.uppercase() }
    }

    /** Legge la risposta di Open-Meteo (`/v1/forecast` con `current` e `daily`). Funzione pura: si prova con prove unitarie. */
    fun leggi(json: String, luogo: String, adesso: Long): Dati? = try {
        val o = JSONObject(json)
        val cur = o.getJSONObject("current")
        val d = o.getJSONObject("daily")
        val t = d.getJSONArray("time"); val c = d.getJSONArray("weather_code")
        val mn = d.getJSONArray("temperature_2m_min"); val mx = d.getJSONArray("temperature_2m_max")
        val pr = d.optJSONArray("precipitation_probability_max")
        val giorni = (0 until t.length()).map { i ->
            Giorno(t.getString(i), c.getInt(i), mn.getDouble(i), mx.getDouble(i), if (pr != null && !pr.isNull(i)) pr.getInt(i) else null)
        }
        Dati(luogo, cur.getDouble("temperature_2m"), if (cur.has("apparent_temperature") && !cur.isNull("apparent_temperature")) cur.getDouble("apparent_temperature") else null, cur.getInt("weather_code"), giorni, adesso)
    } catch (e: Exception) { null }

    /** Il primo risultato di geocodifica: nome, latitudine, longitudine. */
    fun leggiCitta(json: String): Triple<String, Double, Double>? = try {
        val r = JSONObject(json).getJSONArray("results").getJSONObject(0)
        Triple(r.getString("name"), r.getDouble("latitude"), r.getDouble("longitude"))
    } catch (e: Exception) { null }

    private fun scarica(url: String): String? = try {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 8000; c.readTimeout = 8000; c.setRequestProperty("User-Agent", "MONOS-launcher")
        if (c.responseCode != 200) null else c.inputStream.bufferedReader().use { it.readText() }
    } catch (e: Exception) { null }

    fun haPermessoPosizione(ctx: Context) = ctx.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    /** L'ultima posizione nota del tablet (nessun GPS acceso apposta). `null` se manca il permesso o il sistema non ne ha una. */
    fun posizione(ctx: Context): Location? {
        if (!haPermessoPosizione(ctx)) return null
        val lm = ctx.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        return try {
            lm.getProviders(true).mapNotNull { lm.getLastKnownLocation(it) }.maxByOrNull { it.time }
        } catch (e: SecurityException) { null }
    }

    private fun url(lat: Double, lon: Double) = "https://api.open-meteo.com/v1/forecast?latitude=$lat&longitude=$lon" +
        "&current=temperature_2m,apparent_temperature,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=5"

    sealed class Esito {
        class Ok(val dati: Dati, val vecchio: Boolean) : Esito()
        data object SenzaLuogo : Esito()          // né città scelta né posizione
        data object CittaNonTrovata : Esito()
        data object NessunaRete : Esito()
    }

    /**
     * Scarica (o prende dalla copia di mezz'ora fa) il meteo di `citta`, oppure della posizione del tablet se `citta` è vuota.
     * Fuori dal filo principale; `fine` torna sul filo principale grazie a chi chiama.
     */
    fun carica(ctx: Context, citta: String?, fine: (Esito) -> Unit) {
        esecutore.execute {
            val chiave = (citta?.trim()?.lowercase()?.ifEmpty { null } ?: "posizione")
            val file = java.io.File(ctx.filesDir, "meteo.json")
            val salvato = try { JSONObject(file.readText()) } catch (e: Exception) { null }
            val adesso = System.currentTimeMillis()
            val copia = if (salvato != null && salvato.optString("chiave") == chiave) leggi(salvato.optString("json"), salvato.optString("luogo"), salvato.optLong("t")) else null
            if (copia != null && adesso - copia.scaricato < DURATA_CACHE) { fine(Esito.Ok(copia, false)); return@execute }

            var luogo: String; var lat: Double; var lon: Double
            if (chiave == "posizione") {
                val p = posizione(ctx)
                if (p == null) { fine(Esito.SenzaLuogo); return@execute }
                lat = p.latitude; lon = p.longitude; luogo = "Qui"
            } else {
                val g = scarica("https://geocoding-api.open-meteo.com/v1/search?count=1&language=it&name=" + URLEncoder.encode(citta!!.trim(), "UTF-8"))
                if (g == null) { fine(copia?.let { Esito.Ok(it, true) } ?: Esito.NessunaRete); return@execute }
                val c = leggiCitta(g) ?: run { fine(Esito.CittaNonTrovata); return@execute }
                luogo = c.first; lat = c.second; lon = c.third
            }
            val risposta = scarica(url(lat, lon))
            val dati = risposta?.let { leggi(it, luogo, adesso) }
            if (dati == null) { fine(copia?.let { Esito.Ok(it, true) } ?: Esito.NessunaRete); return@execute }
            try { file.writeText(JSONObject().put("chiave", chiave).put("luogo", luogo).put("t", adesso).put("json", risposta).toString()) } catch (e: Exception) { }
            fine(Esito.Ok(dati, false))
        }
    }

    /** «Oggi sereno, 14°, minima 9° massima 17°» (testo letto ad alta voce o mostrato nel saluto). */
    fun frase(d: Dati): String {
        val oggi = d.giorni.firstOrNull()
        val base = "${descrizione(d.codice).lowercase()}, ${gradi(d.temperatura)}"
        return if (oggi == null) base else "$base, minima ${gradi(oggi.minima)} massima ${gradi(oggi.massima)}" + (oggi.pioggia?.takeIf { it >= 40 }?.let { ", pioggia $it%" } ?: "")
    }
}

