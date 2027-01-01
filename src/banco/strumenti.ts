/**
 * Catalogo dei tool del Mono per il Tool Vault dell'Ufficio 3D: UNA fonte, generata in public/ufficio/strumenti.json.
 * Unisce le componenti dello Studio (src/lab/connettori.ts), i connettori ai programmi (hub.ts) e le capacità native dell'app.
 * Gli stati sono quelli onesti dello Studio: integrato / esterno / non-verificato / previsto. Nessuna voce finge di funzionare.
 * Le skill, i server MCP e i plugin installati sul Mac si aggiungono a runtime dall'app (sola lettura): non stanno qui.
 */
import { CATALOGO } from './hub.ts'
import { COMPONENTI, type Fase } from '../lab/connettori.ts'

export interface Argomento { id: number; nome: string; icona: string; descrizione: string }
export interface OperazioneTool { id: string; descrizione: string; livello: string }
export interface Strumento {
  id: string; argomento: number; nome: string
  stato: 'integrato' | 'esterno' | 'non-verificato' | 'previsto'
  cosa: string; limite?: string; licenza?: string; operazioni?: OperazioneTool[]
}

/** Gli argomenti del Vault: gli indici 0–4 restano quelli delle tessere che si accendono quando un agente usa uno strumento (logica.js). */
export const ARGOMENTI: Argomento[] = [
  { id: 0, nome: 'Agente', icona: 'gear', descrizione: 'Skill, sub-agenti e plugin che il Mono ha a disposizione' },
  { id: 1, nome: 'Codice e terminale', icona: 'code', descrizione: 'Eseguire comandi e script, usare git' },
  { id: 2, nome: 'Rete e collegamenti', icona: 'nodes', descrizione: 'Server MCP, browser, servizi online' },
  { id: 3, nome: 'File e documenti', icona: 'layers', descrizione: 'Leggere, scrivere e catturare ciò che sta sul Mac' },
  { id: 4, nome: 'Modelli e ricerca', icona: 'chip', descrizione: 'Modelli di linguaggio e ricerca continua' },
  { id: 5, nome: 'Creare in 3D', icona: 'pen', descrizione: 'CAD, da testo o foto a modello, codice che costruisce pezzi' },
  { id: 6, nome: 'Vedere e riparare', icona: 'eye', descrizione: 'Tavolo 3D, controllo della geometria, ritocco delle mesh' },
  { id: 7, nome: 'Scomporre e stampare', icona: 'cube', descrizione: 'Tagli, connettori, 3MF e slicer' },
]

const PER_FASE: Record<Fase, number> = { creare: 5, vedere: 6, riparare: 6, scomporre: 7, stampare: 7, collegare: 2 }
/** Dove vanno i connettori dell'Hub che non hanno una componente omonima. */
const ARG_HUB: Record<string, number> = { freecad: 5, openscad: 5, godot: 6, ambro: 4, blender: 6, meshy: 5, bambu: 7 }
/** Un connettore dell'Hub e la componente dello Studio che lo descrive (stesso programma, id diversi). */
const SINONIMO: Record<string, string> = { bambu: 'bambu-studio' }

const NATIVE: Strumento[] = [
  { id: 'browser-app', argomento: 2, nome: 'Browser dell’app', stato: 'integrato', cosa: 'Apre un indirizzo sicuro e legge la pagina in una finestra dell’app, su richiesta.', limite: 'Solo indirizzi http/https verificati; nessun accesso alle tue sessioni di Chrome.' },
  { id: 'apri-app', argomento: 3, nome: 'Apri app e indirizzi', stato: 'integrato', cosa: 'Apre una delle app dell’elenco chiuso (Safari, Finder, Terminal, Xcode…) o un indirizzo.', limite: 'Scorrere e scrivere dentro altre app richiede il permesso Accessibilità e non è ancora fatto.' },
  { id: 'cattura-schermo', argomento: 3, nome: 'Cattura schermo locale', stato: 'integrato', cosa: 'Una schermata, solo su richiesta e dopo il tuo consenso; il JPEG non viene scritto su disco.', limite: 'Serve il permesso «Registrazione schermo» di macOS.' },
  { id: 'specchio-finestre', argomento: 3, nome: 'Finestre del Mac sul tavolo', stato: 'integrato', cosa: 'Le finestre aperte compaiono come schermi sul tavolo dell’Ufficio; un tocco porta avanti l’app vera.', limite: 'Le miniature vive richiedono «Registrazione schermo»; senza, si vede solo il nome dell’app.' },
]

export function catalogoStrumenti(): Strumento[] {
  const out: Strumento[] = []
  const usati = new Set<string>()
  for (const c of COMPONENTI) {
    const hub = CATALOGO.find((h) => h.id === c.id || SINONIMO[h.id] === c.id)
    if (hub) usati.add(hub.id)
    out.push({
      id: c.id, argomento: PER_FASE[c.fase], nome: c.nome, stato: c.stato, cosa: c.cosa, limite: c.limite, licenza: c.licenza,
      ...(hub ? { operazioni: hub.operazioni.map((o) => ({ id: o.id, descrizione: o.descrizione, livello: o.livello })) } : {}),
    })
  }
  for (const h of CATALOGO) {
    if (usati.has(h.id)) continue
    out.push({
      id: h.id, argomento: ARG_HUB[h.id] ?? 2, nome: h.nome, stato: 'esterno', cosa: h.installazione, licenza: h.licenza, limite: h.attenzioneLicenza,
      operazioni: h.operazioni.map((o) => ({ id: o.id, descrizione: o.descrizione, livello: o.livello })),
    })
  }
  return [...out, ...NATIVE]
}
