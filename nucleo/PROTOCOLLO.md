# Nucleo di Mono · protocollo v1

Il nucleo custodisce un **registro di eventi**. Ogni dispositivo (app Mac, compagno, telefono, Ufficio 3D) scrive eventi e ritira quelli che gli mancano.
Conversazioni identiche ovunque, senza che nessuno debba «possedere» lo stato: l'unione degli eventi per `id` è idempotente e commutativa.

## Evento
```json
{ "id": "uuid", "tipo": "msg", "filo": "<monosId>|<progettoId o ->", "ruolo": "utente|monos", "testo": "…", "ts": 1730000000000, "disp": "d-1a2b3c4d" }
{ "id": "uuid", "tipo": "filo.cancella", "filo": "<monosId>|*", "ts": …, "disp": "…" }
{ "id": "uuid", "tipo": "agente.stato", "filo": "<monosId>", "stato": "libero|ascolta|pensa|lavora|revisione|bloccato|attende|finito|errore", "testo": "cosa sta facendo (max 200, facoltativo)", "ts": …, "disp": "…" }
{ "id": "uuid", "tipo": "agente.strumento", "filo": "<monosId>", "testo": "nome dello strumento", "esito": "avvio|ok|errore", "ts": …, "disp": "…" }
{ "id": "uuid", "tipo": "agente.passa", "filo": "<chi passa>", "verso": "<monosId>", "modo": "delega|consegna|aiuto|revisione", "testo": "cosa (facoltativo)", "ts": …, "disp": "…" }
```
- `agente.stato`: lo stato dichiarato da un MONOS. Vale l'ultimo per `ts` (poi `id`). Chi lo legge non lo deve dare per vero oltre pochi minuti: il notch mostra «Nessun segnale recente» se resta «lavora» per più di 3 minuti.
- Nove stati: `libero` (a riposo), `ascolta`, `pensa`, `lavora`, `revisione`, `bloccato`, `attende` (= «novità»: alza la mano e resta finché qualcuno risponde, fino a 30 min), `finito`, `errore`. Gli altri scadono dopo 3 minuti senza rinnovo.
- `agente.strumento`: un MONOS usa uno strumento. `avvio` lo manda al Tool Vault (accende la tessera giusta), `errore` gli fa scuotere la testa sul posto, `ok` chiude la visita. Un evento più vecchio di 15 s non si mette in scena.
- `agente.passa`: passaggio fra due MONOS. I due si incontrano accanto alla postazione di chi riceve; con `consegna` un braccio porta il pezzo da un lato all'altro del tavolo (se nessun braccio è libero, passa di mano).
- L'Ufficio muove i MONOS **solo** per questi eventi: senza segnali stanno fermi al loro posto. Nessuna attività finta.
- `ts` in millisecondi; l'ordine di lettura è per `ts`, poi per `id`: uguale su ogni dispositivo.
- `filo.cancella` toglie i messaggi del filo scritti **prima** di lei (`|*` = tutti i fili di quel MONOS).
- Limiti: testo 40.000 caratteri, filo 200, id 80, 500 eventi per richiesta. Ciò che non rispetta il formato viene scartato.

## Endpoint
| | | |
|---|---|---|
| `GET /mono/v1/stato` | | `{nucleo, protocollo, ultimo}` |
| `GET /mono/v1/eventi?dopo=N[&tipi=a,b][&attendi=S]` | | `{eventi:[{n,…}], ultimo, ancora, totale}` — gli eventi con `n > N` (con `tipi`, solo di quei tipi; `ultimo` salta comunque oltre ciò che non interessa; `attendi` vedi sotto; la risposta porta `lunga: true`) |
| `POST /mono/v1/eventi` | `{eventi:[…]}` | `{accettati, scartati, ultimo}` — gli id già noti si ignorano |

`n` è il numero d'arrivo nel custode e **non si riusa mai**: `totale` è il numero dell'ultimo evento accettato, anche se nel frattempo ne sono stati tolti. Se `totale` è minore del cursore del client, il custode è stato azzerato: il client riparte da 0 e rimanda ciò che ha.

## Attesa lunga
`attendi=S` (secondi, massimo 25): se non c'è già nulla da dare (dei tipi chiesti), il custode **tiene aperta la richiesta** e risponde appena arriva un evento di quei tipi, oppure vuota alla scadenza. Un cursore più avanti del custode (`dopo > totale`) non aspetta: il client deve accorgersi subito del reset. Al massimo 64 attese aperte (oltre, si risponde subito); se il client se ne va l'attesa si toglie. La risposta porta `lunga: true`: un client che non lo vede (custode vecchio) torna ai giri a tempo. Il client manda i propri eventi con una POST a parte, senza aspettare l'attesa in corso, e il custode sveglia anche la sua.

## Compattazione
Il custode toglie ciò che non cambierebbe più nulla di ciò che si vede (ogni 200 eventi nuovi e all'avvio), senza rinumerare:
- `roster`: resta solo l'ultimo per tempo (poi per id);
- `agente.stato`: resta l'ultimo di ogni MONOS e tutti quelli delle ultime 48 ore;
- `agente.strumento` e `agente.passa`: restano quelli delle ultime 48 ore;
- `msg`, `reazione`, `filo.cancella`: non si toccano mai; l'ultimo evento in assoluto resta sempre (tiene fermo il contatore dopo un riavvio).
Un evento già superato che un dispositivo rimanda (era spento) non rientra. Il file `eventi.jsonl` viene riscritto in modo atomico, ogni riga con il suo `n`; le righe aggiunte dopo non lo portano (seguono di uno). I dispositivi applicano la stessa regola sulla loro copia (`daTenere`) e tengono il registro in IndexedDB, scrivendo solo le differenze.

## Accesso
- **Codice** (`Authorization: Bearer <codice>`): obbligatorio da qualunque origine che non sia la pagina servita dal nucleo stesso, e **sempre** sulla porta di rete.
- App Mac: porta locale `127.0.0.1:47821` (la pagina stessa non ha bisogno del codice; `Host` o `Origin` diversi sì → niente DNS rebinding). Porta di rete `:47822`: **spenta di base**, si accende in Impostazioni → «Consenti agli altri dispositivi».
- Sulla rete di casa il traffico è in chiaro (http): fuori casa usare Tailscale. Il codice si cambia da Impostazioni.
- CORS: risposto solo a chi ha il codice giusto.

## Chi lo parla
- `src/nucleo/registro.ts`, `sync.ts`: client (browser e Node), con coda offline, e custode in memoria (`Archivio`).
- `nucleo/server.ts`: custode da riga di comando (`node nucleo/server.ts --porta 47830 --dati ./dati --codice …`).
- `nativo/macos/Monos/Sources/Monos/Nucleo.swift` + `Server.swift`: custode dentro l'app Mac.
- Ufficio 3D: `public/ufficio/vita.js` (cammino, sguardo, mano alzata, strumenti, incontri, bracci) con la logica pura in `logica.js`; `nucleo/ufficio3d/` (hook React). Filo di ogni agente: `<agent_id>|-`; stato: evento `agente.stato` con `filo` = id agente. Il collegamento arriva da `window.__monosNucleo` (messo dall'app Monos quando apre l'Ufficio dalla porta), da `?nucleo=…&codice=…` o da `localStorage['mono.ufficio.nucleo']`.
