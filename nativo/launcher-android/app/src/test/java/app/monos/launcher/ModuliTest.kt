package app.monos.launcher

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Le parti pure dei moduli nuovi del launcher: meteo, contesto, gesti, sguardo, stanze, parola di risveglio, testa. */
class ModuliTest {
    // ---- meteo: il formato documentato di Open-Meteo (da verificare con una risposta vera sul Mac) ----
    private val meteoJson = """{"current":{"temperature_2m":14.3,"apparent_temperature":12.9,"weather_code":2},
        "daily":{"time":["2026-11-16","2026-11-17","2026-11-18"],"weather_code":[2,61,3],"temperature_2m_min":[9.1,8.0,7.5],"temperature_2m_max":[16.4,13.2,12.0],"precipitation_probability_max":[10,70,null]}}"""

    @Test fun meteoLeggeLaRisposta() {
        val d = Meteo.leggi(meteoJson, "Roma", 1000L)!!
        assertEquals("Roma", d.luogo); assertEquals(14.3, d.temperatura, 0.001); assertEquals(12.9, d.percepita!!, 0.001); assertEquals(3, d.giorni.size)
        assertEquals(70, d.giorni[1].pioggia); assertNull(d.giorni[2].pioggia)
        assertEquals("14°", Meteo.gradi(d.temperatura))
        assertTrue(Meteo.frase(d).contains("minima 9°") && Meteo.frase(d).contains("massima 16°"))
        assertNull(Meteo.leggi("{}", "Roma", 0)); assertNull(Meteo.leggi("non è json", "Roma", 0))
    }

    @Test fun meteoLeggeLaCitta() {
        val c = Meteo.leggiCitta("""{"results":[{"name":"Roma","latitude":41.89,"longitude":12.48}]}""")!!
        assertEquals("Roma", c.first); assertEquals(41.89, c.second, 0.001)
        assertNull(Meteo.leggiCitta("""{"generationtime_ms":0.5}"""))
    }

    // ---- contesto ----
    @Test fun contestoDecideIlMomento() {
        val n = ContestoLogica::calcola
        assertEquals(Contesto.MATTINA, n(8, false, false, null, true))
        assertEquals(Contesto.SERA, n(20, false, false, null, true))
        assertEquals(Contesto.NORMALE, n(14, false, false, null, true))
        assertEquals(Contesto.COMODINO, n(23, true, false, null, true))
        assertEquals(Contesto.NORMALE, n(23, true, false, null, false))      // comodino automatico spento
        assertEquals(Contesto.AUTO, n(23, true, true, null, true))            // l'auto vince sul comodino
        assertEquals(Contesto.NORMALE, n(23, true, true, ContestoLogica.MANUALE_NORMALE, true))   // la scelta manuale vince su tutto
        assertEquals(Contesto.COMODINO, n(12, false, false, ContestoLogica.MANUALE_COMODINO, true))
        assertEquals(0.01f, ContestoLogica.luminosita(Contesto.COMODINO, 23, false), 0f)
        assertEquals(-1f, ContestoLogica.luminosita(Contesto.NORMALE, 14, true), 0f)
        assertEquals(0.25f, ContestoLogica.luminosita(Contesto.NORMALE, 23, true), 0f)
        assertEquals(-1f, ContestoLogica.luminosita(Contesto.NORMALE, 23, false), 0f)
    }

    // ---- «Ehi MONOS» ----
    @Test fun parolaDiRisveglio() {
        assertEquals("che tempo fa", ParolaRisveglio.dopoLaChiamata("Ehi MONOS, che tempo fa"))
        assertEquals("", ParolaRisveglio.dopoLaChiamata("ehi monos"))
        assertEquals("timer 5 minuti", ParolaRisveglio.dopoLaChiamata("ok monòs timer 5 minuti"))
        assertNull(ParolaRisveglio.dopoLaChiamata("che tempo fa"))
    }

    // ---- sguardo e gesti ----
    @Test fun sguardoGeometria() {
        assertEquals(0, SguardoGeometria.rotazione(270, 90))
        assertEquals(90, SguardoGeometria.rotazione(0, 90))
        // volto al centro del fotogramma → sguardo al centro; a destra del fotogramma → (specchio) a sinistra sullo schermo
        val c = SguardoGeometria.versoLoSchermo(0.5, 0.5, 0, false)
        assertEquals(0.0, c.first, 1e-9); assertEquals(0.0, c.second, 1e-9)
        val d = SguardoGeometria.versoLoSchermo(0.9, 0.5, 0, false)
        assertTrue(d.first < 0)
        val i = SguardoGeometria.versoLoSchermo(0.9, 0.5, 0, true)
        assertTrue(i.first > 0)                                              // «inverti» ribalta la direzione
        val r = SguardoGeometria.versoLoSchermo(0.5, 0.9, 90, true)          // ruotato di 90°: l'asse verticale del sensore diventa orizzontale
        assertTrue(r.first < 0 && Math.abs(r.second) < 1e-9)
    }

    private fun quadro(larg: Int, alt: Int, fondo: Int, bloccoX: Int = -1, bloccoL: Int = 0, bloccoV: Int = 255): ByteArray {
        val y = ByteArray(larg * alt) { fondo.toByte() }
        if (bloccoX >= 0) for (r in 0 until alt) for (c in bloccoX until minOf(larg, bloccoX + bloccoL)) y[r * larg + c] = bloccoV.toByte()
        return y
    }

    @Test fun gestoCopriLObiettivo() {
        val g = GestoMano(); var gesto: Gesto? = null
        for (k in 0..10) g.fotogramma(quadro(64, 48, 120), 64, 48, k * 100L)
        for (k in 11..30) g.fotogramma(quadro(64, 48, 8), 64, 48, k * 100L)?.let { gesto = it }
        assertEquals(Gesto.SILENZIO, gesto)
    }

    @Test fun gestoManoCheScorre() {
        val g = GestoMano(); var gesto: Gesto? = null
        for (k in 0..5) g.fotogramma(quadro(64, 48, 100), 64, 48, k * 100L)
        for ((k, x) in (0..48 step 8).withIndex()) g.fotogramma(quadro(64, 48, 100, x, 14, 230), 64, 48, 600L + k * 100L)?.let { gesto = it }
        assertEquals(Gesto.PROSSIMO, gesto)
    }

    @Test fun nessunGestoConUnaScenaFerma() {
        val g = GestoMano()
        for (k in 0..40) assertNull(g.fotogramma(quadro(64, 48, 110), 64, 48, k * 100L))
    }

    // ---- stanze ----
    @Test fun stanzeRaggruppaChiUsaleAppInsieme() {
        val ev = ArrayList<Stanze.Evento>()
        var t = 0L
        // lavoro: a, b, c sempre insieme; svago: x, y, z sempre insieme; ogni gruppo a ondate separate da ore
        repeat(8) { for (p in listOf("a", "b", "c")) { ev.add(Stanze.Evento(p, t)); t += 60_000 }; t += 5 * 3_600_000L }
        repeat(8) { for (p in listOf("x", "y", "z")) { ev.add(Stanze.Evento(p, t)); t += 60_000 }; t += 5 * 3_600_000L }
        val g = Stanze.raggruppa(ev, emptySet())
        assertEquals(2, g.size)
        assertTrue(g.any { it.toSet() == setOf("a", "b", "c") }); assertTrue(g.any { it.toSet() == setOf("x", "y", "z") })
        // poche aperture o app escluse: nessuna stanza inventata
        assertTrue(Stanze.raggruppa(ev.take(6), emptySet()).isEmpty())
        assertTrue(Stanze.raggruppa(ev, setOf("a", "b", "c", "x")).isEmpty())
    }

    // ---- la testa di MONOS in 2D e la scritta del logo ----
    @Test fun testaEScritta() {
        assertEquals(listOf("vetro", "testa", "visiera"), Testa.ASPETTI.map { it.first })
        val json = File("src/main/assets/monos/testa_mappa.json").readText()
        for (quale in listOf("testa", "visiera")) {
            val d = Testa.leggiContorno(json, quale)!!
            assertTrue(d.larghezza > 100 && d.altezza > 50)
            assertTrue(d.visiera.size >= 20)
            // tutti i punti del contorno della visiera stanno dentro l'immagine
            for (i in d.visiera.indices step 2) { assertTrue(d.visiera[i] in 0f..d.larghezza.toFloat()); assertTrue(d.visiera[i + 1] in 0f..d.altezza.toFloat()) }
        }
        assertNull(Testa.leggiContorno(json, "inesistente"))
        for (id in Testa.IDS) { assertTrue(id, File("src/main/assets/monos/testa_$id.png").exists()); assertTrue("vetro $id", File("src/main/assets/monos/vetro_$id.png").exists()) }
        assertEquals(11, Testa.IDS.size)
        // la scritta MONOS del logo originale c'è, ed è un tracciato SVG
        val d = File("src/main/assets/monos/logo_monos.txt").readText()
        assertTrue(d.length > 10_000); assertTrue(d.trimStart().startsWith("M"))
    }

    // ---- il classificatore piccolo ----
    @Test fun classificatoreRiconosceFrasiNuove() {
        // frasi che NON sono negli esempi di addestramento
        val attese = listOf(
            "piove adesso" to Comando.Meteo(null),
            "oggi fa freddissimo" to Comando.Meteo(null),
            "devo prendere l'ombrello domani" to Comando.Meteo(null),
            "salta alla canzone successiva" to Comando.Musica(AzioneMusica.AVANTI),
            "non sento niente da qui" to Comando.Volume(null, +1),
            "troppo forte la musica" to Comando.Volume(null, -1),
            "ho dei nuovi messaggi" to Comando.LeggiNotifiche,
            "sto guidando verso casa" to Comando.ModoAuto(true),
            "vado a letto" to Comando.Comodino(true),
        )
        var giuste = 0
        for ((f, c) in attese) if (Classificatore.classifica(f)?.comando == c) giuste++
        println("classificatore: $giuste/${attese.size} frasi nuove riconosciute")
        assertTrue("riconosciute $giuste/${attese.size}", giuste >= attese.size * 2 / 3)
    }

    @Test fun classificatoreNonInventa() {
        // frasi qualunque: se non c'è un'intenzione chiara deve rispondere «niente» (poi resta la ricerca di app)
        val neutre = listOf("ciao", "che ore sono", "quanto costa un caffè", "mi chiamo Valerio", "spotify", "impostazioni", "grazie mille", "youtube", "banca", "calcolatrice", "bello")
        val sbagliate = neutre.filter { Classificatore.classifica(it) != null }
        println("classificatore: falsi positivi = $sbagliate")
        assertTrue("falsi positivi: $sbagliate", sbagliate.isEmpty())
    }
}
