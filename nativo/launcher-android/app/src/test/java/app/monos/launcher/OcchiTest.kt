package app.monos.launcher

import java.io.File
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Gli occhi nativi devono dare gli stessi numeri del motore del Workspace (`src/lib/occhiMonos.ts`): i valori di riferimento li scrive `scripts/launcher_golden.mjs`. */
class OcchiTest {
    private val forma = Occhi.leggiForma(File("src/main/assets/monos/eyes_shape.json").readText())
    private val clips = Occhi.leggiClip(File("src/main/assets/monos/eyes_animations.json").readText())
    private val golden = JSONObject(File("src/test/resources/occhi_golden.json").readText())

    @Test fun lePosizioniCoincidonoConIlWorkspace() {
        val larghezza = golden.getDouble("W")
        val casi = golden.getJSONArray("casi")
        assertTrue(casi.length() >= 10)
        for (k in 0 until casi.length()) {
            val c = casi.getJSONObject(k)
            val etichetta = "${c.getString("forma")}/${c.getString("clip")}@${c.getDouble("t")}"
            val p = Occhi.campiona(clips.getValue(c.getString("clip")), c.getDouble("t"))
            val atteso = c.getJSONObject("params")
            for (nome in listOf("lookX", "lookY", "openSx", "openDx", "scale", "tilt", "bend", "glow")) {
                val v = when (nome) {
                    "lookX" -> p.lookX; "lookY" -> p.lookY; "openSx" -> p.openSx; "openDx" -> p.openDx
                    "scale" -> p.scale; "tilt" -> p.tilt; "bend" -> p.bend; else -> p.glow
                }
                assertEquals("$etichetta $nome", atteso.getDouble(nome), v, 1e-9)
            }
            val f = Occhi.formaDa(forma, c.getString("forma"))
            val occhi = c.getJSONArray("eyes")
            assertEquals(etichetta, occhi.length(), f.occhi.size)
            for (lato in 0 until f.occhi.size) {
                val e = occhi.getJSONObject(lato)
                val out = FloatArray(2 * f.occhi[lato].x.size)
                Occhi.trasforma(f.occhi[lato], lato, p, larghezza, f.vb, out)
                assertEquals("$etichetta punti occhio $lato", e.getInt("n"), out.size / 2)
                val primi = e.getJSONArray("primi")
                for (i in 0 until primi.length()) assertEquals("$etichetta occhio $lato coordinata $i", primi.getDouble(i), out[i].toDouble(), 0.01)
                assertEquals("$etichetta somma occhio $lato", e.getDouble("somma"), out.sumOf { it.toDouble() }, 1.0)
            }
        }
    }

    @Test fun leClipDelLauncherEsistono() {
        for (nome in listOf("blink", "double_blink", "sorpresa", "assonnato", "triste", "felice")) assertTrue(nome, clips.containsKey(nome))
    }

    /** Le clip sono impulsi (tornano naturali alla fine): la posa tenuta deve cadere sul massimo, non alla fine. */
    @Test fun laPosaTenutaStaNelMassimoDelleClip() {
        val sonno = Occhi.tempoPosa(clips.getValue("assonnato"))
        assertTrue("assonnato $sonno", sonno in 1.2..2.2)
        val triste = Occhi.tempoPosa(clips.getValue("triste"))
        assertTrue("triste $triste", triste in 0.3..1.8)
        assertTrue(Occhi.campiona(clips.getValue("assonnato"), sonno).openSx < 0.4)
        assertEquals(1.0, Occhi.campiona(clips.getValue("assonnato"), 3.4).openSx, 1e-9)   // a fine clip gli occhi sono di nuovo aperti
    }
}
