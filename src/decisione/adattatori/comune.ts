/**
 * Adattatori del Decision Plane: parti comuni.
 *
 * Regole (mandato V4.2, 3 nov): un adattatore PREDICE e dà punteggi, non autorizza, non esegue, non cambia le regole.
 * Una probabilità alta non è un permesso: l'autorità resta `autorizza` in piano.ts. Risposte malformate, opzioni
 * troppe per il modello o un servizio che non risponde → astensione, mai un'azione inventata.
 * Le probabilità restano quelle GREZZE del modello: nessuna calibrazione finché non esistono dati nostri di verifica.
 */
import type { Decisore, Opzione, Situazione, Scelta } from '../piano.ts'
import type { Fetch } from '../../banco/gateway.ts'

export type IdAdattatore = 'jev' | 'clm' | 'laya-mlx' | 'rizzo-flow' | 'thx-02'
export type StatoAdattatore = 'non-collegato' | 'configurato' | 'pronto' | 'errore'
export interface InfoAdattatore {
  id: IdAdattatore; nome: string; licenza: string
  /** Dove gira: `locale` = sul Mac, niente esce; `nuvola` = lo stato parte verso un servizio esterno (solo con consenso scritto in configurazione). */
  esecuzione: 'locale' | 'nuvola'
  massimoOpzioni: number
}
/** Scelta con in più ciò che serve al banco di prova e alla verifica degli effetti. */
export interface SceltaModello extends Scelta { probabilita?: number[]; modello?: string; latenzaMs?: number }
export interface SituazioneVisiva extends Situazione { /** immagini come `data:image/...;base64,...` (solo THX-02, fino a 4) */ immagini?: string[] }
export interface AdattatoreDecisione extends Decisore {
  readonly info: InfoAdattatore
  stato: StatoAdattatore
  ultimoErrore?: string
  scegli(s: SituazioneVisiva): Promise<SceltaModello>
}
export interface ConfigAdattatore {
  url?: string
  token?: string
  modello?: string
  timeoutMs?: number
  /** Sotto questa confidenza si astiene. Senza valore non si astiene per confidenza: la soglia va ricavata dal benchmark, non indovinata. */
  sogliaAstensione?: number
  /** Solo per adattatori `nuvola`: senza `true` non si invia nulla. */
  consensoNuvola?: boolean
}

export const astieniti = (motivo: string): SceltaModello => ({ indice: null, confidenza: 0, astenuto: true, motivo })

/** Che cosa significa ogni azione, in parole che un modello di testo capisce (i modelli di Laya e Rizzo sono addestrati su inglese). */
export const DESCRIZIONE_AZIONE: Record<string, string> = {
  MOVE: 'walk to a place', LOOK: 'turn attention to something', REACT: 'show a short gesture or emotion',
  COLLABORATE: 'go work together with another agent', USE_TOOL: 'use a tool', WAIT: 'stay put and wait',
  ASK_USER: 'ask the user for a decision', CLICK: 'click on the screen', RUN_TOOL: 'run a tool',
}

/** Un'etichetta unica per ogni opzione (due opzioni uguali non si confondono): `AZIONE` o `AZIONE bersaglio`, con numero se ripetuta. */
export function etichette(opzioni: Opzione[]): string[] {
  const visti = new Map<string, number>()
  return opzioni.map((o) => {
    const base = o.bersaglio ? `${o.azione} ${o.bersaglio}` : o.azione
    const n = (visti.get(base) ?? 0) + 1; visti.set(base, n)
    return n === 1 ? base : `${base} #${n}`
  })
}

/** Lo stato da giudicare, in testo semplice e senza dati personali: solo tipo di evento e se l'utente è concentrato. */
export function statoComeTesto(s: Situazione): string {
  return `event: ${s.evento}\nuser focused on something else: ${s.utenteConcentrato ? 'yes' : 'no'}`
}

export function criteri(s: Situazione): Record<string, string> {
  const et = etichette(s.opzioni), out: Record<string, string> = {}
  s.opzioni.forEach((o, i) => { out[et[i]!] = `${DESCRIZIONE_AZIONE[o.azione] ?? o.azione.toLowerCase()}${o.bersaglio ? `: ${o.bersaglio}` : ''}` })
  return out
}

/** Probabilità valide: numeri finiti in [0,1], somma vicina a 1 (si rinormalizza solo per piccoli scarti di arrotondamento). */
export function probabilitaValide(p: number[]): number[] | null {
  if (!p.length || p.some((x) => typeof x !== 'number' || !Number.isFinite(x) || x < 0 || x > 1.0001)) return null
  const somma = p.reduce((a, b) => a + b, 0)
  if (Math.abs(somma - 1) > 0.02) return null
  return p.map((x) => x / somma)
}

/** Da probabilità per opzione a una Scelta: scelta più probabile, astensione solo se sotto soglia. Pareggio perfetto → astensione. */
export function sceltaDaProbabilita(prob: number[], soglia: number | undefined, motivo: string, extra: Partial<SceltaModello> = {}): SceltaModello {
  const p = probabilitaValide(prob)
  if (!p) return { ...astieniti('Il modello ha dato probabilità non valide.'), ...extra }
  let best = 0; for (let i = 1; i < p.length; i++) if (p[i]! > p[best]!) best = i
  if (p.filter((x) => Math.abs(x - p[best]!) < 1e-9).length > 1) return { ...astieniti('Pareggio tra opzioni: non scelgo.'), probabilita: p, ...extra }
  const conf = p[best]!
  if (soglia !== undefined && conf < soglia) return { indice: null, confidenza: conf, astenuto: true, motivo: `confidenza ${conf.toFixed(2)} sotto la soglia ${soglia}`, probabilita: p, ...extra }
  return { indice: best, confidenza: conf, astenuto: false, motivo, probabilita: p, ...extra }
}

/** POST JSON con tempo massimo. Nessun token negli errori. */
export async function postJson(f: Fetch, url: string, corpo: unknown, token: string | undefined, timeoutMs: number): Promise<{ ok: boolean; status: number; json: unknown }> {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
  const t = setTimeout(() => ctrl?.abort(), timeoutMs)
  try {
    const r = await Promise.race([
      f(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(corpo), ...(ctrl ? { signal: ctrl.signal } : {}) } as { method?: string; headers?: Record<string, string>; body?: string }),
      new Promise<never>((_, no) => setTimeout(() => no(new Error('tempo scaduto')), timeoutMs)),
    ])
    let json: unknown = null
    try { json = await r.json() } catch { json = null }
    return { ok: r.ok, status: r.status, json }
  } finally { clearTimeout(t) }
}
