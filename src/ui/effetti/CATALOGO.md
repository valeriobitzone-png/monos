# Effetti e tipografia: catalogo

Ogni effetto dice uno **stato vero**, ha un'alternativa per «riduci movimento» e usa solo i token del Workspace (niente esadecimali).
Il tema arriva da `useTema()` (html[data-tema]); il movimento ridotto da `useRiduci()` (sistema o interruttore dell'app).

| Pezzo | File | Stato che dice | Con «riduci movimento» / senza WebGL |
|---|---|---|---|
| Typeset (tipografia, shadcn Typeset: realizzazione propria della specifica) | `src/typeset.css`, `src/lib/markdown.ts`, `src/ui/TestoMessaggio.tsx` | Nessuno: leggibilità di ciò che il MONOS scrive (titoli, elenchi, tabelle, citazioni, codice, link https) | Identico |
| `Orbe` (thinking-orbs) | `Orbe.tsx` | Attesa del modello · ragiona · cerca · usa uno strumento · scrive · ascolta. Lo stato viene dai fatti della risposta (`Passi.tsx`) | Un fotogramma fermo |
| `FasciaLavoro` (border-beam) | `FasciaLavoro.tsx` | Il MONOS sta rispondendo: filo di luce sul campo di scrittura. A riposo è spento del tutto | Respiro lento del bordo (pulse-inner) |
| `InviaMetallo` (metal-fx) | `InviaMetallo.tsx` | C'è qualcosa di pronto da inviare: anello di metallo attorno al tasto. Si carica a richiesta | Metallo fermo; senza WebGL2 il tasto resta com'è |
| `MiniaturaFoto` (img-fx, usa three) | `MiniaturaFoto.tsx` | La foto allegata è entrata nel messaggio: si materializza dal mosaico. Si carica alla prima foto | Foto semplice, subito |
| `Goccia` (liquid-gooey) | `Goccia.tsx` | Più allegati dello stesso messaggio: si fondono in una goccia, partono in un solo invio | Chip separati e fermi |

Esistevano già: `NumeroAnimato`, `Luce`, `Entra`, `.bordo-luce` (una sola cosa che aspetta Valerio), `.anello-storie`, `.testo-lucido`, `.scheletro`.

## Typeset

Preset: `typeset-chat` (messaggi), `-docs`, `-reading`, `-compact`, `-large`, `-scroll`; uscita `.not-typeset` (usata dai blocchi di codice).
Variabili: `--typeset-size`, `--typeset-leading`, `--typeset-flow`, `--typeset-font-body/-heading/-mono`.
Il ritmo verticale usa solo `margin-block-start` sul fratello successivo: un blocco che arriva in streaming non fa saltare quelli già scritti.
Il markdown è reso senza HTML grezzo: tutto ciò che non è sintassi riconosciuta resta testo; i link sono solo http(s) e si aprono con `noopener noreferrer nofollow`.
