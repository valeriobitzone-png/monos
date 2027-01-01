package app.monos.launcher

import app.monos.ponte.Msg
import app.monos.ponte.Protocollo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Il linguaggio fra telefono e Tab: andata e ritorno di ogni messaggio, e righe rotte che non devono far cadere nessuno dei due. */
class PonteTest {
    private fun giro(m: Msg) = Msg.decodifica(Msg.codifica(m))

    @Test fun ognimessaggioTornaUguale() {
        val tutti = listOf(
            Msg.Ciao("Nothing Phone (3)", 1),
            Msg.Notifica("0|com.whatsapp|1|null|10001", "com.whatsapp", "WhatsApp", "Marco", "Ci sei? 😀 \"a capo\"\ne via", 1_763_320_000_000L, true),
            Msg.Notifica("k2", "com.google.android.gm", "Gmail", "", "solo testo", 5L, false),
            Msg.Tolta("k2"),
            Msg.Chiamata(true, "Mario Rossi"), Msg.Chiamata(false, ""),
            Msg.Risposta("k1", "Arrivo tra dieci minuti"),
            Msg.ChiamataRispondi, Msg.ChiamataRifiuta, Msg.Ping, Msg.Squilla, Msg.Basta,
        )
        tutti.forEach { assertEquals(it, giro(it)) }
    }

    @Test fun laRigaEUnaSola() {
        val r = Msg.codifica(Msg.Notifica("k", "p", "App", "titolo", "riga uno\nriga due\r\nriga tre", 1, false))
        assertFalse("a capo dentro il messaggio spezzerebbe la riga", r.contains('\n') || r.contains('\r'))
    }

    @Test fun testiLunghiSiTagliano() {
        val m = giro(Msg.Notifica("k", "p", "a".repeat(500), "t".repeat(500), "x".repeat(5000), 1, false)) as Msg.Notifica
        assertEquals(Protocollo.MAX_TESTO, m.testo.length); assertEquals(Protocollo.MAX_TITOLO, m.titolo.length); assertEquals(Protocollo.MAX_TITOLO, m.app.length)
    }

    @Test fun righeRotteONuoveSiIgnorano() {
        assertNull(Msg.decodifica("")); assertNull(Msg.decodifica("   ")); assertNull(Msg.decodifica("non è json")); assertNull(Msg.decodifica("{\"t\":"))
        assertNull(Msg.decodifica("""{"t":"tipo_del_futuro","k":"1"}"""))
        assertNull(Msg.decodifica("""{"t":"n","p":"x"}"""))          // notifica senza chiave
        assertNull(Msg.decodifica("""{"t":"r","tx":"ciao"}"""))      // risposta senza chiave
        assertEquals(Msg.Ping, Msg.decodifica("""{"t":"ping","campo_nuovo":123}"""))   // campi in più non rompono
    }

    @Test fun ilServizioHaUnIdentificativoFisso() {
        assertEquals("5f6d6f6e-6f73-4c50-8a7e-4d4f4e4f5301", Protocollo.SERVIZIO.toString())
        assertTrue(Protocollo.VERSIONE >= 1)
    }
}

/** Risposte (a chi, cosa leggere) e cartelle del cassetto. */
class RisposteCartelleTest {
    @Test fun destinatarioDallaFraseDetta() {
        val titoli = listOf("Marco Rossi", "Mamma", "Marco")
        assertEquals(0 to "arrivo tra dieci", Risposte.destinatario(titoli, "Marco Rossi arrivo tra dieci", null))
        assertEquals(2 to "ok", Risposte.destinatario(titoli, "marco ok", null))
        assertEquals(1 to null, Risposte.destinatario(titoli, "mamma", null))
        assertEquals(1 to "ti richiamo", Risposte.destinatario(titoli, "Mamma", "ti richiamo"))
        assertNull(Risposte.destinatario(titoli, "Giulia ciao", null))
        assertEquals(0 to "si", Risposte.destinatario(listOf("Luca Bianchi"), "Luca", "si"))
    }

    @Test fun risposteRapide() {
        assertEquals(Risposte.PREDEFINITE, Risposte.rapide(null)); assertEquals(Risposte.PREDEFINITE, Risposte.rapide(" , "))
        assertEquals(listOf("Sì", "No", "Dopo", "Ciao"), Risposte.rapide("Sì, No; Dopo,Ciao, Troppe"))
    }

    @Test fun cosaSiLegge() {
        assertEquals("Marco su WhatsApp: ci sei?", Risposte.daLeggere("WhatsApp", "Marco", "ci sei?", false, true))
        assertEquals("Nuovo messaggio da WhatsApp", Risposte.daLeggere("WhatsApp", "Marco", "segreto", false, false))
        assertEquals("Chiamata da Mario Rossi", Risposte.daLeggere("Telefono", "Chiamata in arrivo", "Mario Rossi", true, false))
    }

    @Test fun cartelle() {
        val c = CartelleDati.leggi(null)
        val social = Cartella("Social", ArrayList())
        CartelleDati.sposta(c, "a/b", social); CartelleDati.sposta(c, "c/d", social)
        assertEquals(1, c.size); assertEquals(listOf("a/b", "c/d"), c[0].app)
        val giochi = Cartella("Giochi", ArrayList())
        CartelleDati.sposta(c, "a/b", giochi)
        assertEquals(listOf("c/d"), CartelleDati.dove(c, "c/d")!!.app); assertEquals("Giochi", CartelleDati.dove(c, "a/b")!!.nome)
        CartelleDati.sposta(c, "c/d", null)
        assertEquals(listOf("Giochi"), c.map { it.nome })                 // la cartella vuota sparisce
        val giro = CartelleDati.leggi(CartelleDati.scrivi(c))
        assertEquals("Giochi", giro[0].nome); assertEquals(listOf("a/b"), giro[0].app)
        assertTrue(CartelleDati.leggi("rotto").isEmpty())
    }

    @Test fun comandiNuovi() {
        assertEquals(Comando.Rispondi("Marco", "arrivo tra dieci minuti"), Comandi.interpreta("rispondi a Marco: arrivo tra dieci minuti"))
        assertEquals(Comando.Rispondi("Marco arrivo", null), Comandi.interpreta("rispondi a Marco arrivo"))
        assertEquals(Comando.Rispondi("Marco", "va bene"), Comandi.interpreta("Ehi MONOS rispondi a Marco che va bene"))
        assertEquals(Comando.TrovaTelefono, Comandi.interpreta("trova il telefono"))
        assertEquals(Comando.TrovaTelefono, Comandi.interpreta("dov'è il mio telefono"))
        assertEquals(Comando.TrovaTelefono, Comandi.interpreta("fai squillare il cellulare"))
    }
}

/** Gemini: quando una frase va a Gemini e che cosa gli si porta. */
class GeminiTest {
    @Test fun chiediAGemini() {
        assertEquals(Comando.Gemini("quanto è alto il monte bianco"), Comandi.interpreta("chiedi a Gemini quanto è alto il monte bianco"))
        assertEquals(Comando.Gemini("una ricetta veloce"), Comandi.interpreta("Chiedi a Gemini: una ricetta veloce"))
        assertEquals(Comando.Gemini("che tempo fa a Napoli"), Comandi.interpreta("gemini, che tempo fa a Napoli"))
        assertEquals(Comando.Gemini(""), Comandi.interpreta("chiedi a gemini"))
    }

    @Test fun lePersoneNonSonoGemini() {
        assertTrue(Comandi.interpreta("chiedi a Marco se viene") !is Comando.Gemini)
        assertTrue(Comandi.interpreta("apri gemini") !is Comando.Gemini)   // è «apri un'app»: lo gestisce il cassetto
    }

    @Test fun domandeLibere() {
        assertTrue(Risposte.sembraDomanda("come si fa il tiramisù"))
        assertTrue(Risposte.sembraDomanda("spiegami la relatività"))
        assertTrue(Risposte.sembraDomanda("la capitale della Mongolia è"))
        assertTrue(Risposte.sembraDomanda("Roma Milano distanza?"))
        assertTrue(Risposte.sembraDomanda("dammi un'idea per una cena con amici stasera"))
    }

    @Test fun unaODuePaaroleRestanoRicercaDiApp() {
        assertFalse(Risposte.sembraDomanda("spotify")); assertFalse(Risposte.sembraDomanda("")); assertFalse(Risposte.sembraDomanda("google maps"))
    }

    @Test fun richiestaDiRisposta() {
        val t = Risposte.richiestaRisposta("Marco", "Ci vediamo alle 8?")
        assertTrue(t.contains("Marco") && t.contains("Ci vediamo alle 8?") && t.contains("risposta breve"))
        assertTrue(Risposte.richiestaRisposta("", "ciao").contains("questa persona"))
        assertEquals(400, Regex("x+").find(Risposte.richiestaRisposta("A", "x".repeat(900)))!!.value.length)
    }
}

