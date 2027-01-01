package app.monos.launcher

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ComandiTest {
    private fun c(t: String) = Comandi.interpreta(t)

    @Test fun chiamata() {
        assertEquals(Comando.Chiama("Mario Rossi"), c("Chiama Mario Rossi"))
        assertEquals(Comando.Chiama("mamma"), c("telefona a mamma."))
        assertEquals(Comando.Chiama("+39 333 123 4567"), c("chiama +39 333 123 4567"))
        assertEquals("+393331234567", Comandi.comeNumero("+39 333 123 4567"))
        assertNull(Comandi.comeNumero("Mario"))
    }

    @Test fun whatsapp() {
        assertEquals(Comando.WhatsApp("Luca", null), c("whatsapp a Luca"))
        // con un messaggio il comando può inviare (dopo l'anteprima); senza messaggio apre solo la chat
        assertEquals(Comando.WhatsApp("Luca", "arrivo tra dieci minuti", invia = true), c("manda un whatsapp a Luca che arrivo tra dieci minuti"))
        assertEquals(Comando.WhatsApp("Anna", "ci sono", invia = true), c("scrivi a Anna su whatsapp che ci sono"))
        assertEquals(Comando.WhatsApp("Anna", null), c("scrivi a Anna su whatsapp"))
        assertEquals(Comando.WhatsApp("Marco", "tardo", invia = true), c("scrivi a Marco che tardo"))
        assertEquals(Comando.Vocale("Giulia"), c("manda un vocale a Giulia"))
    }

    @Test fun navigazione() {
        assertEquals(Comando.Naviga("Fiumicino aeroporto"), c("naviga a Fiumicino aeroporto"))
        assertEquals(Comando.Naviga("casa"), c("portami a casa"))
        assertEquals(Comando.Naviga("Colosseo"), c("indicazioni per Colosseo"))
    }

    @Test fun timer() {
        assertEquals(Comando.Timer(300), c("timer 5 minuti"))
        assertEquals(Comando.Timer(600), c("avvisami tra dieci minuti"))
        assertEquals(Comando.Timer(5400), c("imposta un timer di 1 ora e 30 minuti"))
        assertEquals(Comando.Timer(1800), c("timer mezz'ora"))
        assertEquals(Comando.Timer(900), c("timer un quarto d'ora"))
        assertEquals(Comando.Timer(3600), c("timer un'ora"))
        assertNull(c("timer"))
        assertNull(c("timer 30 ore"))           // oltre le 24 ore il timer del sistema non regge
        assertEquals("1 ora e 30 minuti", Comandi.descrizioneDurata(5400))
    }

    @Test fun sveglia() {
        assertEquals(Comando.Sveglia(7, 30), c("sveglia alle 7:30"))
        assertEquals(Comando.Sveglia(7, 0), c("metti la sveglia alle 7"))
        assertEquals(Comando.Sveglia(19, 15), c("sveglia alle 7 e 15 di sera"))
        assertEquals(Comando.Sveglia(6, 45), c("sveglia per le 6.45"))
        assertNull(c("sveglia alle 25"))
        assertNull(c("sveglia alle 7:75"))
    }

    @Test fun noteAgendaMusica() {
        assertEquals(Comando.Nota("comprare il latte"), c("nota: comprare il latte"))
        assertEquals(Comando.Nota("chiamare il fabbro"), c("annota chiamare il fabbro"))
        assertEquals(Comando.MostraNote, c("le mie note"))
        assertEquals(Comando.Agenda, c("calendario"))
        assertEquals(Comando.Musica(AzioneMusica.PAUSA), c("pausa"))
        assertEquals(Comando.Musica(AzioneMusica.AVANTI), c("brano successivo"))
        assertEquals(Comando.Musica(AzioneMusica.PLAY), c("riproduci musica"))
    }

    @Test fun webEMeteo() {
        assertEquals(Comando.Meteo("Roma"), c("meteo a Roma"))
        assertEquals(Comando.Meteo(null), c("meteo"))
        assertEquals(Comando.Meteo(null), c("che tempo fa"))
        assertEquals(Comando.Meteo("Napoli"), c("meteo domani a Napoli"))
        assertEquals(Comando.Web("ricetta carbonara"), c("cerca ricetta carbonara"))
    }

    @Test fun impegniFotoNotifiche() {
        assertEquals(Comando.Impegni(0), c("impegni di oggi"))
        assertEquals(Comando.Impegni(1), c("che impegni ho domani"))
        assertEquals(Comando.Impegni(1), c("cosa ho domani"))
        assertEquals(Comando.Foto(1), c("mostrami le foto di ieri"))
        assertEquals(Comando.Fotocamera, c("scatta una foto"))
        assertEquals(Comando.LeggiNotifiche, c("leggimi le notifiche"))
        assertEquals(Comando.Riassunto, c("cosa mi sono perso"))
        assertEquals(Comando.Buongiorno, c("buongiorno"))
    }

    @Test fun impostazioniDelTablet() {
        assertEquals(Comando.Volume(40, 0), c("volume al 40%"))
        assertEquals(Comando.Volume(null, +1), c("alza il volume"))
        assertEquals(Comando.Volume(0, 0, muto = true), c("muto"))
        assertEquals(Comando.Luminosita(null, -1), c("abbassa la luminosità"))
        assertEquals(Comando.NonDisturbare(true), c("non disturbare"))
        assertEquals(Comando.NonDisturbare(false), c("disattiva non disturbare"))
        assertEquals(Comando.Wifi(false), c("spegni il wifi"))
        assertEquals(Comando.Bluetooth(true), c("accendi il bluetooth"))
        assertEquals(Comando.Vivavoce(null), c("vivavoce"))
        assertEquals(Comando.ChiudiApp("youtube"), c("chiudi youtube"))
        assertEquals(Comando.Spotify("jazz"), c("metti jazz su spotify"))
        assertEquals(Comando.CreaContatto("Mario Bianchi", "3331234567"), c("crea contatto Mario Bianchi 3331234567"))
        assertEquals(Comando.Scrivi("ci vediamo alle otto"), c("scrivi: ci vediamo alle otto"))
    }

    @Test fun promemoriaEPosti() {
        assertEquals(Comando.Promemoria("chiamare il medico", 18, 30, null, false), c("ricordami di chiamare il medico alle 18:30"))
        assertEquals(Comando.Promemoria("buttare la spazzatura", null, 0, 600, false), c("ricordami tra dieci minuti di buttare la spazzatura"))
        assertEquals(Comando.Promemoria("comprare il pane", 9, 0, null, true), c("ricordami domani alle 9 di comprare il pane"))
        assertEquals(Comando.PromemoriaLuogo("prendere le chiavi", "casa"), c("ricordami di prendere le chiavi quando arrivo a casa"))
        assertEquals(Comando.MostraPromemoria, c("i miei promemoria"))
        assertEquals(Comando.ImpostaPosto("casa"), c("segna casa qui"))
        assertEquals(Comando.ImpostaPosto("ufficio"), c("imposta lavoro"))
        assertEquals(Comando.HoParcheggiato, c("ho parcheggiato qui"))
        assertEquals(Comando.DoveParcheggiato, c("dove ho parcheggiato"))
        assertNull(c("ricordami"))
        assertNull(c("ricordami di fare qualcosa alle 31"))
    }

    @Test fun modalita() {
        assertEquals(Comando.ModoAuto(true), c("modalità auto"))
        assertEquals(Comando.ModoAuto(false), c("disattiva modalità auto"))
        assertEquals(Comando.Comodino(true), c("buonanotte"))
        assertEquals(Comando.Comodino(false), c("esci dalla modalità comodino"))
    }

    @Test fun prossimaOraSceglieOggiODomani() {
        val c = java.util.Calendar.getInstance().apply { clear(); set(2026, java.util.Calendar.NOVEMBER, 16, 12, 0, 0) }
        val adesso = c.timeInMillis
        val oggi = java.util.Calendar.getInstance().apply { timeInMillis = Comandi.prossimaOra(adesso, 18, 30, false) }
        assertEquals(16, oggi.get(java.util.Calendar.DAY_OF_MONTH)); assertEquals(18, oggi.get(java.util.Calendar.HOUR_OF_DAY))
        val passata = java.util.Calendar.getInstance().apply { timeInMillis = Comandi.prossimaOra(adesso, 9, 0, false) }
        assertEquals(17, passata.get(java.util.Calendar.DAY_OF_MONTH))
        val domani = java.util.Calendar.getInstance().apply { timeInMillis = Comandi.prossimaOra(adesso, 18, 0, true) }
        assertEquals(17, domani.get(java.util.Calendar.DAY_OF_MONTH))
    }

    @Test fun nonIndovina() {
        // testo che non è un comando resta una ricerca di app
        assertNull(c("spotify"))
        assertNull(c("impostazioni"))
        assertNull(c("che ore sono"))
        assertNull(c(""))
        assertNull(c("chiama"))
        // la parola di richiamo davanti non cambia il comando
        assertEquals(Comando.Timer(60), c("Ehi MONOS, timer 1 minuto"))
    }
}
