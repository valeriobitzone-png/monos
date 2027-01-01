// MONOS Harness Router: interfaccia comune per far lavorare agenti di coding diversi (Claude Code, Codex, OpenCode, Hermes, Pi…).
// Codice nostro, ispirato nei CONCETTI al protocollo UHP (scoperta capacità, sessioni, eventi, annullamento, idempotenza, errori
// strutturati); nessun codice di HarnessRouter (Apache-2.0). Il Cognitive Core decide, il router esegue: qui non c'è nessuna decisione.
export type Capacita = 'sessioni' | 'streaming' | 'file' | 'annulla' | 'plugin' | 'memoria'
export type TipoErrore = 'non_disponibile' | 'timeout' | 'annullato' | 'rifiutato' | 'fallito'
export interface Compito { id: string; chiave: string; testo: string; cartella?: string; maxMs: number; maxCostoEuro?: number }
export type Evento = { tipo: 'passo' | 'strumento' | 'file'; testo: string; ts: number } | { tipo: 'fine'; ts: number; costoEuro?: number } | { tipo: 'errore'; errore: TipoErrore; testo: string; ts: number }
export interface Adattatore {
  id: string; nome: string; capacita: Capacita[]
  disponibile(): Promise<boolean>
  esegui(c: Compito, sessione: string | null, ferma: AbortSignal): AsyncIterable<Evento>
}
export interface Esito { compito: string; harness: string; sessione: string | null; ok: boolean; errore?: TipoErrore; durataMs: number; costoEuro: number | null; eventi: Evento[]; ripetuto?: boolean }

const guarda = <T>(p: Promise<T>, ms: number, ferma: () => void): Promise<T | 'timeout'> =>
  new Promise((ok, ko) => { const t = setTimeout(() => { ferma(); ok('timeout') }, ms); p.then((v) => { clearTimeout(t); ok(v) }, (e) => { clearTimeout(t); ko(e) }) })

export class Router {
  private storia: Esito[] = []
  private fatti = new Map<string, Esito>()
  private sessioni = new Map<string, string>()
  private adattatori: Adattatore[]
  private adesso: () => number
  constructor(adattatori: Adattatore[], adesso: () => number = Date.now) { this.adattatori = adattatori; this.adesso = adesso }

  /** Scoperta: chi è davvero disponibile adesso e con quali capacità. Niente elenco dichiarato a priori. */
  async scopri(): Promise<{ id: string; nome: string; capacita: Capacita[] }[]> {
    const r = await Promise.all(this.adattatori.map(async (a) => ((await a.disponibile().catch(() => false)) ? { id: a.id, nome: a.nome, capacita: a.capacita } : null)))
    return r.filter((x): x is NonNullable<typeof x> => !!x)
  }

  /** Esegue un compito. Stessa chiave + stesso harness = stesso esito, senza rieseguire (idempotenza). La sessione si riprende per compito+harness. */
  async esegui(harnessId: string, c: Compito, esterno?: AbortSignal): Promise<Esito> {
    const chiave = `${harnessId}|${c.chiave}`
    const gia = this.fatti.get(chiave)
    if (gia) return { ...gia, ripetuto: true }
    const a = this.adattatori.find((x) => x.id === harnessId)
    const inizio = this.adesso()
    const fine = (e: Partial<Esito> & { ok: boolean }, eventi: Evento[]): Esito => ({ compito: c.id, harness: harnessId, sessione: this.sessioni.get(`${harnessId}|${c.id}`) ?? null, durataMs: this.adesso() - inizio, costoEuro: null, eventi, ...e })
    if (!a || !(await a.disponibile().catch(() => false))) return this.registra(chiave, fine({ ok: false, errore: 'non_disponibile' }, []))
    const ac = new AbortController(); esterno?.addEventListener('abort', () => ac.abort())
    const eventi: Evento[] = []
    let costo: number | null = null, errore: TipoErrore | undefined
    const corsa = (async () => {
      for await (const e of a.esegui(c, this.sessioni.get(`${harnessId}|${c.id}`) ?? null, ac.signal)) {
        eventi.push(e)
        if (e.tipo === 'fine') costo = e.costoEuro ?? null
        if (e.tipo === 'errore') errore = e.errore
        if (c.maxCostoEuro !== undefined && costo !== null && costo > c.maxCostoEuro) { errore = 'rifiutato'; ac.abort(); return }
        if (ac.signal.aborted) return
      }
    })()
    try {
      const r = await guarda(corsa, c.maxMs, () => ac.abort())
      if (r === 'timeout') errore = 'timeout'
    } catch { errore = errore ?? 'fallito' }
    if (!errore && ac.signal.aborted) errore = 'annullato'
    if (!errore && !eventi.some((e) => e.tipo === 'fine')) errore = 'fallito'
    return this.registra(chiave, fine({ ok: !errore, errore, costoEuro: costo }, eventi))
  }

  private registra(chiave: string, e: Esito): Esito { this.storia.push(e); if (e.errore !== 'non_disponibile' && e.errore !== 'timeout' && e.errore !== 'annullato') this.fatti.set(chiave, e); return e }
  segnaSessione(harnessId: string, compito: string, sessione: string) { this.sessioni.set(`${harnessId}|${compito}`, sessione) }
  get esiti(): readonly Esito[] { return this.storia }
}

/** Scheda misurata di ogni harness sui NOSTRI compiti: affidabilità, durata e costo mediani. Nessun dato inventato: senza prove non c'è scheda. */
export function scheda(esiti: readonly Esito[]): { harness: string; prove: number; affidabilita: number; durataMs: number; costoEuro: number | null }[] {
  const mediana = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : null }
  const per = new Map<string, Esito[]>()
  for (const e of esiti) if (e.errore !== 'non_disponibile') per.set(e.harness, [...(per.get(e.harness) ?? []), e])
  return [...per].map(([harness, l]) => ({ harness, prove: l.length, affidabilita: l.filter((x) => x.ok).length / l.length, durataMs: mediana(l.map((x) => x.durataMs)) ?? 0, costoEuro: mediana(l.filter((x) => x.costoEuro !== null).map((x) => x.costoEuro as number)) }))
}

/** Suggerimento (non decisione): prima l'affidabilità, poi il costo, poi la durata; servono almeno `minProve` prove. */
export function suggerisci(esiti: readonly Esito[], minProve = 3): string | null {
  const ok = scheda(esiti).filter((s) => s.prove >= minProve)
  ok.sort((a, b) => b.affidabilita - a.affidabilita || (a.costoEuro ?? Infinity) - (b.costoEuro ?? Infinity) || a.durataMs - b.durataMs)
  return ok[0]?.harness ?? null
}
