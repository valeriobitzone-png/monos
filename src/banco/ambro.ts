/**
 * Collegamento al Cognitive Core di AmBro.
 *
 * Il Cognitive Core NON è in questo programma: gira su AmBro, e lì impara. Monos fa solo da cliente.
 * Il Cognitive Core reale (SSD AMBRO) non espone una porta HTTP: Monos lo legge dai file, in sola lettura, tramite il guscio Mac
 * (`CognitiveCore.swift`, ponte `op:'cognitive'`). Questo cliente HTTP resta come ADATTATORE FACOLTATIVO per un eventuale servizio
 * futuro: il contratto qui sotto è solo una PROPOSTA di Monos e finché non è configurato lo stato è "non collegato".
 *
 * Confini che restano locali, qualunque cosa risponda AmBro:
 *  - l'autorità (`autorizza`) sta in Monos: AmBro propone una scelta, non concede permessi;
 *  - risposte malformate o fuori intervallo → astensione, mai un'azione inventata;
 *  - tempo massimo per chiamata; nessun token nei messaggi di errore.
 */
import type { Decisore, Situazione, Scelta } from '../decisione/piano.ts'
import type { Fetch } from './gateway.ts'

export interface ConfigAmbro { url: string; token?: string; timeoutMs?: number }
export type StatoAmbro = 'non-collegato' | 'configurato' | 'collegato' | 'errore'

/** POST {url}/decisione/scegli  corpo: { evento, opzioni:[{azione,bersaglio?}], utenteConcentrato? }  →  { indice: number|null, confidenza: 0..1, motivo?: string } */
export const CONTRATTO = 'POST /decisione/scegli' as const

const astieniti = (motivo: string): Scelta => ({ indice: null, confidenza: 0, astenuto: true, motivo })

export function validaRisposta(j: unknown, nOpzioni: number): Scelta {
  if (typeof j !== 'object' || j === null) return astieniti('Risposta di AmBro non valida.')
  const r = j as Record<string, unknown>
  const conf = r.confidenza
  if (typeof conf !== 'number' || !Number.isFinite(conf) || conf < 0 || conf > 1) return astieniti('Confidenza di AmBro fuori intervallo.')
  if (r.indice === null) return { indice: null, confidenza: conf, astenuto: true, motivo: typeof r.motivo === 'string' ? r.motivo.slice(0, 200) : 'AmBro si astiene.' }
  if (typeof r.indice !== 'number' || !Number.isInteger(r.indice) || r.indice < 0 || r.indice >= nOpzioni) return astieniti('AmBro ha indicato un\'opzione che non esiste.')
  return { indice: r.indice, confidenza: conf, astenuto: false, motivo: typeof r.motivo === 'string' ? r.motivo.slice(0, 200) : 'scelta di AmBro' }
}

export class ClienteAmbro implements Decisore {
  readonly nome = 'ambro-cognitive-core'
  private cfg: ConfigAmbro | null
  private f: Fetch
  stato: StatoAmbro
  ultimoErrore?: string
  constructor(cfg: ConfigAmbro | null, f: Fetch) {
    this.f = f
    this.cfg = cfg && /^https?:\/\//.test(cfg.url) ? { ...cfg, url: cfg.url.replace(/\/+$/, '') } : null
    this.stato = this.cfg ? 'configurato' : 'non-collegato'
  }

  async scegli(s: Situazione): Promise<Scelta> {
    if (!this.cfg) return astieniti('AmBro non è collegato: configura l\'indirizzo del Cognitive Core.')
    const cfg = this.cfg
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    const tempo = setTimeout(() => ctrl?.abort(), cfg.timeoutMs ?? 4000)
    try {
      const r = await Promise.race([
        this.f(`${cfg.url}/decisione/scegli`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cfg.token ? { Authorization: `Bearer ${cfg.token}` } : {}) }, body: JSON.stringify({ evento: s.evento, opzioni: s.opzioni, utenteConcentrato: !!s.utenteConcentrato }) }),
        new Promise<never>((_, no) => setTimeout(() => no(new Error('tempo scaduto')), cfg.timeoutMs ?? 4000)),
      ])
      if (!r.ok) { this.stato = 'errore'; this.ultimoErrore = `AmBro ha risposto ${r.status}`; return astieniti(this.ultimoErrore) }
      const sc = validaRisposta(await r.json(), s.opzioni.length)
      this.stato = 'collegato'; this.ultimoErrore = undefined
      return sc
    } catch (e) {
      this.stato = 'errore'; this.ultimoErrore = `AmBro non raggiungibile: ${(e as Error).message}`
      return astieniti(this.ultimoErrore)
    } finally { clearTimeout(tempo) }
  }
}
