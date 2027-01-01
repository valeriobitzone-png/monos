/**
 * Famiglia «decisione tipizzata» (formato TypeSafe/Jev): lo stesso corpo e la stessa risposta per Laya-MLX, Rizzo Flow, THX-02 e Jev.
 *
 *   POST {url}/v1/systemone
 *   { state, questions: { decisione: { type: 'choice', instructions, criteria: { ETICHETTA: descrizione, … } } }, model? }
 *   → { answers: { decisione: { choice, probabilities: { ETICHETTA: p, … }, confidence } } }
 *
 * Il formato è quello del server di Laya-MLX (verificato sul Mac) e quello che
 * Rizzo Flow dichiara compatibile. Per THX-02 e Jev il formato è quello DOCUMENTATO ma non è stato eseguito qui: finché non gira
 * davvero, lo stato resta «configurato», non «pronto».
 */
import type { Fetch } from '../../banco/gateway.ts'
import { astieniti, criteri, etichette, postJson, sceltaDaProbabilita, statoComeTesto } from './comune.ts'
import type { AdattatoreDecisione, ConfigAdattatore, InfoAdattatore, SceltaModello, SituazioneVisiva, StatoAdattatore } from './comune.ts'

export const DOMANDA = 'decisione'
const ISTRUZIONI = 'Pick the single best next action for an AI companion character in a shared 3D office. Only choose among the given options.'

export interface ConfigTypeSafe extends ConfigAdattatore {
  /** Percorso dell'endpoint. Default `/v1/systemone`. */
  percorso?: string
  /** THX-02: pensiero opzionale prima di decidere. */
  pensa?: boolean | 'auto'
}

/** Estrae le probabilità nell'ordine delle etichette, da `probabilities` oggetto (per etichetta) o array (per posizione). */
export function leggiRisposta(j: unknown, et: string[]): { prob: number[]; scelta?: string } | { errore: string } {
  if (typeof j !== 'object' || j === null) return { errore: 'Risposta del modello non valida.' }
  const r = j as Record<string, unknown>
  const answers = r.answers as Record<string, unknown> | undefined
  const a = (answers && typeof answers === 'object' ? answers[DOMANDA] : r) as Record<string, unknown> | undefined
  if (!a || typeof a !== 'object') return { errore: 'Manca la risposta alla domanda.' }
  const p = a.probabilities
  let prob: number[] | null = null
  if (Array.isArray(p) && p.length === et.length) prob = p as number[]
  else if (p && typeof p === 'object') {
    const o = p as Record<string, unknown>
    if (et.every((e) => typeof o[e] === 'number')) prob = et.map((e) => o[e] as number)
  }
  if (!prob) return { errore: 'Il modello non ha dato una probabilità per ogni opzione.' }
  return { prob, ...(typeof a.choice === 'string' ? { scelta: a.choice } : {}) }
}

export class AdattatoreTypeSafe implements AdattatoreDecisione {
  readonly nome: string
  stato: StatoAdattatore
  ultimoErrore?: string
  readonly info: InfoAdattatore
  protected cfg: ConfigTypeSafe | null
  protected f: Fetch
  constructor(info: InfoAdattatore, cfg: ConfigTypeSafe | null, f: Fetch, predefinita?: string) {
    this.info = info; this.f = f
    this.nome = info.nome
    const url = cfg?.url ?? predefinita
    this.cfg = cfg && url && /^https?:\/\//.test(url) ? { ...cfg, url: url.replace(/\/+$/, '') } : (!cfg && predefinita ? { url: predefinita } : null)
    this.stato = this.cfg ? 'configurato' : 'non-collegato'
  }
  /** Chi eredita può aggiungere campi al corpo (es. immagini). */
  protected corpo(s: SituazioneVisiva): Record<string, unknown> {
    return { state: statoComeTesto(s), questions: { [DOMANDA]: { type: 'choice', instructions: ISTRUZIONI, criteria: criteri(s) } }, ...(this.cfg?.modello ? { model: this.cfg.modello } : {}) }
  }
  protected controlli(s: SituazioneVisiva): string | null {
    if (s.opzioni.length < 2) return 'Servono almeno due opzioni.'
    if (s.opzioni.length > this.info.massimoOpzioni) return `${this.nome} accetta al massimo ${this.info.massimoOpzioni} opzioni: ${s.opzioni.length} sono troppe.`
    if (this.info.esecuzione === 'nuvola' && !this.cfg?.consensoNuvola) return `${this.nome} gira fuori dal Mac: serve il consenso scritto nella configurazione.`
    return null
  }
  async scegli(s: SituazioneVisiva): Promise<SceltaModello> {
    if (!this.cfg) return astieniti(`${this.nome} non è collegato.`)
    const stop = this.controlli(s); if (stop) return astieniti(stop)
    const et = etichette(s.opzioni), cfg = this.cfg
    const corpo = this.corpo(s)
    const t0 = Date.now()
    try {
      const r = await postJson(this.f, `${cfg.url}${cfg.percorso ?? '/v1/systemone'}`, corpo, cfg.token, cfg.timeoutMs ?? 4000)
      if (!r.ok) { this.stato = 'errore'; this.ultimoErrore = `${this.nome} ha risposto ${r.status}`; return astieniti(this.ultimoErrore) }
      const l = leggiRisposta(r.json, et)
      if ('errore' in l) { this.stato = 'errore'; this.ultimoErrore = l.errore; return astieniti(l.errore) }
      this.stato = 'pronto'; this.ultimoErrore = undefined
      return sceltaDaProbabilita(l.prob, cfg.sogliaAstensione, `scelta di ${this.nome}`, { modello: this.nome, latenzaMs: Date.now() - t0 })
    } catch (e) {
      this.stato = 'errore'; this.ultimoErrore = `${this.nome} non raggiungibile: ${(e as Error).message}`
      return astieniti(this.ultimoErrore)
    }
  }
}
