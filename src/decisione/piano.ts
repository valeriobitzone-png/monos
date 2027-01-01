// Decision Plane, parte che esiste davvero: i tipi comuni, il decisore a regole (S0) e l'autorità che resta separata dal decisore.
// Nessun modello (Jev, Laya, THX-02…) è collegato: quando lo sarà, implementerà la stessa interfaccia e passerà dallo stesso banco di prova.
// Regole fissate il 3 nov (mandato V4.2): il decisore propone, l'autorità concede; predizione ≠ fatto, capability ≠ autorizzazione, esecuzione ≠ successo verificato.

export type Azione = 'MOVE' | 'LOOK' | 'REACT' | 'COLLABORATE' | 'USE_TOOL' | 'WAIT' | 'ASK_USER' | 'CLICK' | 'RUN_TOOL'
export interface Opzione { azione: Azione; bersaglio?: string }
export interface Situazione {
  /** Tipo di evento vero ricevuto (es. `agente.lavora`, `agente.attende`, `agente.finito`, `utente.scrive`). */
  evento: string
  opzioni: Opzione[]
  /** L'utente sta scrivendo o guardando altro: meglio preparare in silenzio che disturbare. */
  utenteConcentrato?: boolean
}
export interface Scelta { indice: number | null; confidenza: number; astenuto: boolean; motivo: string }
export interface Decisore { nome: string; scegli(s: Situazione): Scelta | Promise<Scelta> }

const ASTENSIONE = (motivo: string): Scelta => ({ indice: null, confidenza: 0, astenuto: true, motivo })

/** Azione preferita per tipo di evento, in ordine. Il decisore a regole sceglie la prima che è tra le opzioni; se nessuna c'è, si astiene. */
export const PREFERENZE: Record<string, Azione[]> = {
  'agente.attende': ['ASK_USER', 'REACT', 'WAIT'],
  'agente.lavora': ['USE_TOOL', 'MOVE', 'LOOK'],
  'agente.finito': ['REACT', 'LOOK', 'WAIT'],
  'agente.errore': ['ASK_USER', 'REACT'],
  'agente.passa': ['COLLABORATE', 'MOVE', 'LOOK'],
  'utente.scrive': ['WAIT', 'LOOK'],
  'utente.tocca': ['REACT', 'LOOK'],
}
/** S0: regole fisse, nessun modello. Con l'utente concentrato non interrompe: sceglie WAIT se c'è, altrimenti si astiene. */
export const decisoreRegole: Decisore = {
  nome: 'regole (S0)',
  scegli(s) {
    if (s.utenteConcentrato && s.evento !== 'agente.attende') {
      const w = s.opzioni.findIndex((o) => o.azione === 'WAIT')
      return w >= 0 ? { indice: w, confidenza: 1, astenuto: false, motivo: 'utente concentrato: non interrompo' } : ASTENSIONE('utente concentrato e nessuna attesa possibile')
    }
    const pref = PREFERENZE[s.evento]
    if (!pref) return ASTENSIONE(`evento sconosciuto: ${s.evento}`)
    for (const a of pref) { const i = s.opzioni.findIndex((o) => o.azione === a); if (i >= 0) return { indice: i, confidenza: 1, astenuto: false, motivo: `regola per ${s.evento}` } }
    return ASTENSIONE('nessuna opzione prevista per questo evento')
  },
}

// ---- autorità: separata dal decisore ----
/** Azioni che toccano il mondo: servono sempre un permesso esplicito, qualunque sia la confidenza del decisore. */
export const DELICATE: ReadonlySet<Azione> = new Set<Azione>(['CLICK', 'RUN_TOOL', 'USE_TOOL'])
export interface Esito { consentita: boolean; perche: string }
/** Il decisore propone, l'autorità concede: una scelta con confidenza 0,99 non vale un permesso. */
export function autorizza(o: Opzione, permessi: ReadonlySet<Azione>): Esito {
  if (!DELICATE.has(o.azione)) return { consentita: true, perche: 'azione senza effetti sul mondo' }
  return permessi.has(o.azione) ? { consentita: true, perche: 'permesso concesso' } : { consentita: false, perche: 'serve un permesso esplicito' }
}

// ---- banco di prova ----
export interface Caso { s: Situazione; attesa: Azione | null }   // null = la risposta giusta è astenersi
export interface Misura { casi: number; accuratezza: number; astensioni: number; robustezzaOrdine: number; p50ms: number; p95ms: number }
const percentile = (v: number[], p: number) => { if (!v.length) return 0; const o = [...v].sort((a, b) => a - b); return o[Math.min(o.length - 1, Math.ceil(p * o.length) - 1)] }
function mescola<T>(v: T[], seme: number): T[] { const o = [...v]; let x = seme >>> 0 || 1; for (let i = o.length - 1; i > 0; i--) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; const j = x % (i + 1); [o[i], o[j]] = [o[j], o[i]] } return o }
const azioneScelta = (s: Situazione, c: Scelta): Azione | null => (c.astenuto || c.indice === null ? null : s.opzioni[c.indice]?.azione ?? null)

/** Misura un decisore su casi veri: accuratezza (l'astensione giusta conta), robustezza all'ordine delle opzioni e latenza. Vale per regole e per modelli. */
export async function misura(d: Decisore, casi: Caso[], orologio: () => number = () => performance.now()): Promise<Misura> {
  let giuste = 0, astensioni = 0, stabili = 0
  const tempi: number[] = []
  for (const [k, c] of casi.entries()) {
    const t0 = orologio(); const r = await d.scegli(c.s); tempi.push(orologio() - t0)
    const a = azioneScelta(c.s, r)
    if (r.astenuto) astensioni++
    if (a === c.attesa) giuste++
    const mesc = { ...c.s, opzioni: mescola(c.s.opzioni, k + 1) }
    if (azioneScelta(mesc, await d.scegli(mesc)) === a) stabili++
  }
  const n = casi.length || 1
  return { casi: casi.length, accuratezza: giuste / n, astensioni: astensioni / n, robustezzaOrdine: stabili / n, p50ms: percentile(tempi, 0.5), p95ms: percentile(tempi, 0.95) }
}
