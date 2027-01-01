# Monos per Mac (app nativa + compagno + notch)

Un'unica app (Swift, AppKit + WebKit) che contiene il Workspace e, **fuori dalla finestra**, il compagno e il notch con gli stessi MONOS dell'app.

| Cosa | Dove |
|---|---|
| Finestra «Monos» | il Workspace (cartella `dist`, servita da `127.0.0.1:47821`, stessa origine per tutte le finestre) |
| Compagno | pannello trasparente sopra le finestre del Mac, **solo con la finestra chiusa o ridotta** e se acceso in Impostazioni |
| Notch | pannello a filo del notch: visiera nera, occhi del modello 3D, saluto all'avvio |
| Nucleo | custode del registro delle chat (`Nucleo.swift`, protocollo in `../../nucleo/PROTOCOLLO.md`): la stessa conversazione per finestra, compagno, telefono e Ufficio 3D |
| Capacità | elenco del nuovo Mono, nel codice (`src/nucleo/capacita.ts`): nessun registro ereditato |

## Stato
Compilata ed eseguita su macOS 26 (Swift 6.3): finestra, server, `dati.json`, ponte web↔Swift e nucleo **provati** (doppioni, origini estranee, Host falso, rete spenta di base e con codice, finestra che ritira messaggi di un altro dispositivo). Immagini di compagno e notch su schermo: **da vedere** (il Mac era a schermo spento durante la prova).

## Costruire e provare
```
cd nativo/macos/Monos && ./crea_app.sh      # → build/Monos.app (usa ../../../dist; ad-hoc signed)
open build/Monos.app
build/Monos.app/Contents/MacOS/Monos --prova ~/Desktop/prova   # istantanee + resoconto, poi esce
```
Sviluppo con il dev server: `Monos --url http://127.0.0.1:4190/`.

## Rete e codice
Di base la rete è **accesa** (telefono già su Tailscale) e ascolta **solo sull'indirizzo Tailscale** del Mac (100.64.0.0/10), sempre col codice; se Tailscale non c'è, aspetta e si collega da sola (controllo ogni 10 secondi). In Impostazioni → «Stessa chat ovunque» si può spegnere, aprire anche alla rete di casa (in chiaro) o cambiare il codice. Il codice sta in `~/Library/Application Support/Monos/rete.json` (permessi 600). Il file della versione precedente (rete spenta) passa al nuovo di base una volta sola. Dal Mac stesso l'indirizzo Tailscale non risponde (il pacchetto esce dall'interfaccia Tailscale): la prova vera è dal telefono.

## Notch con le funzioni
Impostazioni → «Sul desktop» → Come: **Compagno** (cammina sulle finestre con l'app chiusa) oppure **Notch**. Con «Notch» il compagno non compare e il clic sul notch apre un pannello: **Chat** (scritta o dettata, stessa chat di app e telefono), **Agenti** (stato dichiarato dai MONOS) e **Guida** (una schermata, con consenso ogni volta, mandata solo al tuo Hermes; guida a parole, non tocca nulla). Voce: riconoscimento di sistema in italiano, sul Mac se possibile, microfono acceso solo dopo il tocco. Permessi chiesti dal sistema: Microfono, Riconoscimento vocale, Registrazione schermo. Completare azioni al posto dell'utente: non ancora (ogni azione dovrà passare da un'approvazione).

## Come i MONOS arrivano al compagno e al notch
La pagina, a ogni salvataggio/modifica, manda `{t:'monos', …}` al guscio; il guscio scrive `~/Library/Application Support/Monos/dati.json` (monos, compagno, compagnoId, tema, introduzione: nessuna chiave) e la rimanda ai pannelli con `window.__monosDati`. Al riavvio il guscio la inietta all'inizio della pagina (`__monosIniziale`).

## Finestre vere, click-through, notch
- `FinestreMac.swift`: `CGWindowListCopyWindowInfo` 10 volte al secondo (solo livello 0, senza le nostre) → `window.__monosFinestre([...])`. Niente titoli, niente «Registrazione schermo».
- Il pannello ignora il mouse; 30 volte al secondo manda `window.__monosMouse`; la pagina risponde `{t:'cattura'}` solo sopra MONOS o fumetto.
- `Notch.swift` misura il notch (`safeAreaInsets.top`, aree ausiliarie); senza notch scende una linguetta al centro.

## Limiti noti
- Solo schermo principale. Nessuna firma Developer ID né notarizzazione: al primo avvio «Apri comunque».
- La chiave API in `sessionStorage` non passa al compagno: per chattare dal compagno serve «ricorda chiave».
- Windows/Linux (Tauri 2) e Android: non scritti. Sguardo che segue il cursore: non c'è ancora.

## Origine del codice
Schema dei pannelli (NSPanel borderless non attivante, livelli, geometria del notch) ispirato a **Coucou** di Louis Raillé (MIT); codice scritto da capo. Non usati nome, personaggio, icone e suoni di Coucou (vedi `NOTICE`).
