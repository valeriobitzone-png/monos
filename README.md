# The Monos (MONOS)

![MONOS: assistenti personali, sui tuoi dispositivi](docs/media/copertina.png)

[![CI](https://github.com/valeriobitzone-png/monos/actions/workflows/ci.yml/badge.svg)](https://github.com/valeriobitzone-png/monos/actions/workflows/ci.yml)

MONOS è uno spazio di lavoro con assistenti personali, i «MONOS»: ognuno ha nome, colore, carattere e un modello collegato. Gira nel browser, come app per macOS e Android, e ha un launcher Android per tablet con un'app compagna per il telefono. L'interfaccia è in italiano, con traduzioni in altre lingue.

È un progetto in sviluppo: alcune parti sono complete e provate, altre sono abbozzi. I modelli di intelligenza non sono inclusi: colleghi tu un servizio o un server locale.

**Licenza:** gratuito per chiunque, solo per uso personale e non commerciale. Non si può vendere né rivendere, e non si può ridistribuire, modificare o riusare in altri prodotti senza permesso. Vale il testo di [LICENSE](LICENSE) (source-available, non open source). Le componenti di terze parti restano sotto le loro licenze (vedi [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).

## Come si presenta

La schermata «Oggi», con i tuoi MONOS:

![La schermata Oggi di MONOS](docs/media/oggi.jpg)

L'Ufficio 3D:

![L'Ufficio 3D con i MONOS attorno al tavolo](docs/media/ufficio.jpg)

Lo Studio 3D, con un modello in vista esplosa:

![Lo Studio 3D con un modello scomposto nelle sue parti](docs/media/studio.jpg)

## Le parti

| Parte | Cosa fa | Dove |
|---|---|---|
| Workspace | L'app principale: Oggi, Chat, Progetti, Libreria, Studio, Inbox, Impostazioni | `src/` |
| MONOS | Creazione e modifica dei personaggi; vista 3D con animazioni | `src/monos.ts`, `src/monos3d.ts`, `src/schermate/EditorMonos.tsx` |
| Collegamento ai modelli | Anthropic, OpenAI, Gemini, OpenRouter e altri servizi con chiave, oppure un server compatibile OpenAI | `src/lib/provider.ts` |
| Studio | Tavolo 3D (parti, esploso, sezione), laboratorio per file `.glb`, CAD parametrico, preparazione per la stampa 3D | `src/lab/`, `src/banco/` |
| Catalogo componenti | Ricerca e anteprima di widget, con scheda della licenza | `src/atlas/` |
| Ufficio 3D | Scena in cui i MONOS si muovono solo in risposta a eventi veri | `ufficio/` |
| Nucleo | Registro di eventi che tiene allineata la chat tra dispositivi; server da riga di comando | `src/nucleo/`, `nucleo/` ([protocollo](nucleo/PROTOCOLLO.md)) |
| Compagno | Personaggio sul desktop: aiuta su richiesta, usa browser e app con il tuo consenso | `src/compagno/` |
| App macOS | Finestra nativa Swift: server locale, Portachiavi, compagno, voce, connettori verso programmi installati | `nativo/macos/Monos/` ([dettagli](nativo/README.md)) |
| App Android | Il Workspace dentro un'app Android | `nativo/android/` |
| Launcher | Schermata home per tablet: app, schede, notifiche, comandi a voce e scritti, «Ehi MONOS», schermo di riposo | `nativo/launcher-android/app/` |
| MONOS Telefono | Inoltra via Bluetooth notifiche e chiamate del telefono al tablet | `nativo/launcher-android/telefono/` |

## Dove vanno i dati

- Le chat e le impostazioni restano sui tuoi dispositivi. Sul Mac le chiavi possono stare nel Portachiavi; nel browser, se scegli «Ricorda», stanno nel salvataggio locale.
- Quando colleghi un servizio esterno, i messaggi (e le schermate, se chiedi al compagno di guardare) vanno a quel servizio.
- L'app macOS può condividere la chat con altri dispositivi: di base la rete è **accesa**, solo sull'indirizzo Tailscale e protetta da un codice. Si spegne in Impostazioni → «Stessa chat ovunque».
- Il launcher usa [Open-Meteo](https://open-meteo.com) per il meteo e scarica da alphacephei.com il modello vocale (circa 48 MB) quando attivi «Ehi MONOS».

## Cosa serve

| Per | Serve |
|---|---|
| Workspace | Node.js 22.18 o successivo |
| App Android, Launcher, Telefono | JDK 17 e Android SDK 35 |
| App macOS | macOS 13 o successivo e Swift (Xcode) |

## Avvio

```
git clone https://github.com/valeriobitzone-png/monos.git
cd monos
npm ci
npm run dev      # http://127.0.0.1:5174
```

## App native

```
# macOS: crea nativo/macos/Monos/build/Monos.app
npm run build
./nativo/macos/Monos/crea_app.sh

# Android (richiede prima npm run build)
cd nativo/android && ./gradlew assembleDebug

# Launcher per tablet e MONOS Telefono
cd nativo/launcher-android && ./gradlew assembleDebug
```

Il pacchetto voce dell'app macOS non è nel repository: senza, si usa la voce del dispositivo. Anche il «Cognitive Core», a cui l'app macOS può collegarsi in sola lettura, è un programma separato e non incluso.

## Test

```
npm run prova                                    # Workspace, Nucleo, Ufficio
npx tsc --noEmit                                 # controllo dei tipi
cd nativo/launcher-android && ./gradlew testDebugUnitTest   # Launcher
```

La [CI](.github/workflows/ci.yml) esegue questi controlli a ogni modifica e compila le app native. L'app Android e quella macOS non hanno ancora test propri: la CI verifica solo che compilino. Le prove in `prove/` (interfaccia, con Python e un browser) si lanciano a mano.

## Crediti e contatti

Model created with Meshy - CC BY 4.0 License (modificato da MONO). Elenco completo in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Per permessi: valeriobitzone@gmail.com
