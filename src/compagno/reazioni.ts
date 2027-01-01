// Reaction Engine del compagno: decide SE e COME reagire a ciò che accade (agenti, sistema, utente), senza chiedere a un modello.
// Principio: il compagno non commenta tutto. Pesa priorità, cooldown, contesto (utente impegnato, schermo intero, modalità silenziosa) e quanto ha già parlato.
export type Categoria =
  | 'agente.approvazione' | 'agente.errore' | 'agente.blocco' | 'agente.fine' | 'agente.incarico' | 'agente.strumento' | 'agente.subagente' | 'agente.consegna' | 'agente.pensa'
  | 'sistema.app' | 'sistema.inattivo' | 'utente.tocco' | 'musica' | 'schermo.aiuto' | 'generico'
export type Livello = 'quiet' | 'normale' | 'vivace'

export interface EventoReazione {
  categoria: Categoria
  ts: number
  /** Sovrascrive la priorità di base (0–100). */
  priorita?: number
  /** Dice quando due eventi sono «lo stesso»: il cooldown vale per chiave, non per categoria (es. un MONOS). */
  chiave?: string
  /** Testo vero, preso dall'evento. Il compagno non ne inventa. */
  testo?: string
}
export interface ContestoReazione {
  livello: Livello
  /** Schermo intero, gioco, riunione o altro in cui interrompere costa. */
  occupato: boolean
  /** L'utente sta scrivendo o muovendo il mouse adesso. */
  utenteAttivo: boolean
}
export type Azione = 'tacere' | 'reagire' | 'suggerire' | 'chiedere'
export interface Decisione { azione: Azione; motivo: string; priorita: number; testo?: string; categoria: Categoria }

interface Regola { priorita: number; cooldownMs: number; parla: boolean }
export const REGOLE: Record<Categoria, Regola> = {
  'agente.approvazione': { priorita: 95, cooldownMs: 30_000, parla: true },
  'agente.errore': { priorita: 85, cooldownMs: 20_000, parla: true },
  'agente.blocco': { priorita: 80, cooldownMs: 30_000, parla: true },
  'agente.fine': { priorita: 60, cooldownMs: 15_000, parla: true },
  'agente.consegna': { priorita: 45, cooldownMs: 20_000, parla: false },
  'agente.subagente': { priorita: 40, cooldownMs: 10_000, parla: false },
  'agente.incarico': { priorita: 35, cooldownMs: 15_000, parla: false },
  'agente.strumento': { priorita: 25, cooldownMs: 8_000, parla: false },
  'agente.pensa': { priorita: 15, cooldownMs: 20_000, parla: false },
  'sistema.app': { priorita: 30, cooldownMs: 20_000, parla: false },
  'sistema.inattivo': { priorita: 30, cooldownMs: 15 * 60_000, parla: true },
  'utente.tocco': { priorita: 100, cooldownMs: 0, parla: false },
  musica: { priorita: 20, cooldownMs: 60_000, parla: false },
  'schermo.aiuto': { priorita: 55, cooldownMs: 45_000, parla: true },   // affiancamento: ha visto qualcosa sullo schermo in cui può aiutare
  generico: { priorita: 20, cooldownMs: 30_000, parla: false },
}
/** Sotto questa soglia di rilevanza il compagno resta zitto, per livello di presenza. */
export const SOGLIA: Record<Livello, number> = { quiet: 90, normale: 40, vivace: 25 }
/** Quante frasi al massimo in 10 minuti. */
export const MAX_PAROLE_10_MIN: Record<Livello, number> = { quiet: 0, normale: 3, vivace: 8 }
const CRITICO = 90

export interface VoceLog { ts: number; categoria: Categoria; azione: Azione; motivo: string }

export class MotoreReazioni {
  private ultimo = new Map<string, number>()
  private ultimoTesto = new Map<string, { testo: string; ts: number }>()
  private parole: number[] = []
  readonly log: VoceLog[] = []

  /** Decide. Funzione deterministica dello stato interno e dei suoi argomenti: nessun caso, nessun orologio nascosto. */
  decidi(e: EventoReazione, c: ContestoReazione): Decisione {
    const r = REGOLE[e.categoria], p = Math.max(0, Math.min(100, e.priorita ?? r.priorita))
    const chiave = `${e.categoria}|${e.chiave ?? ''}`
    const fine = (azione: Azione, motivo: string, testo?: string): Decisione => {
      if (azione !== 'tacere') this.ultimo.set(chiave, e.ts)
      // il testo conta come «già detto» solo se è stato detto davvero (non se è bastato un gesto)
      if ((azione === 'suggerire' || azione === 'chiedere') && e.testo) this.ultimoTesto.set(chiave, { testo: e.testo, ts: e.ts })
      if (azione === 'suggerire' || azione === 'chiedere') this.parole.push(e.ts)
      this.log.push({ ts: e.ts, categoria: e.categoria, azione, motivo }); if (this.log.length > 200) this.log.shift()
      return { azione, motivo, priorita: p, testo: azione === 'suggerire' || azione === 'chiedere' ? e.testo : undefined, categoria: e.categoria }
    }
    // il tocco dell'utente è sempre una reazione
    if (e.categoria === 'utente.tocco') return fine('reagire', 'Lo hai toccato tu.')
    // ripetizione identica
    const lt = this.ultimoTesto.get(chiave)
    if (lt && e.testo && lt.testo === e.testo && e.ts - lt.ts < 60_000) return fine('tacere', 'Già detto un attimo fa.')
    // cooldown
    const u = this.ultimo.get(chiave)
    if (u !== undefined && e.ts - u < r.cooldownMs && !(p >= CRITICO && e.ts - u > 5_000)) return fine('tacere', 'Cooldown: è successo da poco.')
    // modalità silenziosa e contesto occupato: passa solo ciò che è critico, e solo come gesto
    if (c.livello === 'quiet') return p >= CRITICO ? fine('reagire', 'Modalità silenziosa: solo un gesto, per ciò che serve a te.') : fine('tacere', 'Modalità silenziosa.')
    if (c.occupato) return p >= CRITICO ? fine('reagire', 'Sei impegnato: solo un gesto.') : fine('tacere', 'Sei impegnato (schermo intero, gioco o riunione).')
    if (p < SOGLIA[c.livello]) return fine('tacere', 'Poco rilevante per ora.')
    // quanto ha parlato di recente
    this.parole = this.parole.filter((t) => e.ts - t < 10 * 60_000)
    const vuoleParlare = r.parla && !!e.testo
    if (!vuoleParlare) return fine('reagire', 'Un gesto basta.')
    if (e.categoria === 'agente.approvazione') return fine('chiedere', 'Serve una tua decisione.', e.testo)
    if (this.parole.length >= MAX_PAROLE_10_MIN[c.livello] && p < CRITICO) return fine('reagire', 'Ha già parlato abbastanza: solo un gesto.')
    if (c.utenteAttivo && p < 70) return fine('reagire', 'Stai scrivendo: non ti interrompo.')
    return fine('suggerire', 'Rilevante e nessun ostacolo.', e.testo)
  }
}
