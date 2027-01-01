/** I cinque adattatori. Tutti propongono; nessuno autorizza. Indirizzi predefiniti: solo quelli che girano sul Mac stesso (127.0.0.1). */
import type { Fetch } from '../../banco/gateway.ts'
import { astieniti, etichette, postJson, sceltaDaProbabilita, statoComeTesto } from './comune.ts'
import type { AdattatoreDecisione, ConfigAdattatore, InfoAdattatore, SceltaModello, SituazioneVisiva, StatoAdattatore } from './comune.ts'
import { AdattatoreTypeSafe, type ConfigTypeSafe } from './typesafe.ts'

export const INFO: Record<'jev' | 'clm' | 'laya-mlx' | 'rizzo-flow' | 'thx-02', InfoAdattatore> = {
  'laya-mlx': { id: 'laya-mlx', nome: 'Laya-MLX', licenza: 'Apache-2.0', esecuzione: 'locale', massimoOpzioni: 64 },
  'rizzo-flow': { id: 'rizzo-flow', nome: 'Rizzo Flow', licenza: 'Apache-2.0', esecuzione: 'locale', massimoOpzioni: 26 },
  'thx-02': { id: 'thx-02', nome: 'THX-02', licenza: 'Apache-2.0 (dichiarata)', esecuzione: 'locale', massimoOpzioni: 255 },
  'jev': { id: 'jev', nome: 'Jev (TypeSafe)', licenza: 'codice MIT; modello e servizio: condizioni di TypeSafe', esecuzione: 'nuvola', massimoOpzioni: 64 },
  'clm': { id: 'clm', nome: 'CLM-8B', licenza: 'Apache-2.0', esecuzione: 'locale', massimoOpzioni: 64 },
}

/** Laya-MLX: il suo server (`laya-mlx-serve`, LAYA_HOST=127.0.0.1) parla il formato tipizzato. Indirizzo scelto da noi: 8767. */
export const creaLayaMlx = (cfg: ConfigTypeSafe | null, f: Fetch) => new AdattatoreTypeSafe(INFO['laya-mlx'], cfg, f, 'http://127.0.0.1:8767')
/** Rizzo Flow: `rizzo serve` ascolta su 8017; l'endpoint compatibile con Jev è /v1/systemone. */
export const creaRizzoFlow = (cfg: ConfigTypeSafe | null, f: Fetch) => new AdattatoreTypeSafe(INFO['rizzo-flow'], cfg, f, 'http://127.0.0.1:8017')

/** Jev ospitato da TypeSafe: nessun indirizzo predefinito (la documentazione non lo riporta qui) e nessun invio senza consenso. */
export const creaJev = (cfg: ConfigTypeSafe | null, f: Fetch) => new AdattatoreTypeSafe(INFO.jev, cfg, f)

/** THX-02: stesso formato, in più fino a 4 immagini (data URI) e il pensiero opzionale. Percorso e porta del suo server vanno confermati al primo avvio. */
export class Thx02 extends AdattatoreTypeSafe {
  constructor(cfg: ConfigTypeSafe | null, f: Fetch) { super(INFO['thx-02'], cfg, f) }
  protected override controlli(s: SituazioneVisiva): string | null {
    const base = super.controlli(s); if (base) return base
    const im = s.immagini ?? []
    if (im.length > 4) return 'THX-02 accetta al massimo 4 immagini per richiesta.'
    if (im.some((x) => typeof x !== 'string' || !/^data:image\/(png|jpeg|webp);base64,/.test(x))) return 'Le immagini devono essere data URI png, jpeg o webp.'
    return null
  }
  protected override corpo(s: SituazioneVisiva): Record<string, unknown> {
    const c = super.corpo(s)
    const cfg = this.cfg as ConfigTypeSafe | null
    return { ...c, ...(s.immagini?.length ? { images: s.immagini } : {}), think: cfg?.pensa ?? false }
  }
}

/**
 * CLM-8B: non dà una scelta tipizzata ma ordina i candidati rispetto a uno stato.
 *   POST {url}/v1/rank  { context, question, answers: [testo…] }  →  { ranked: [{ rank, candidate, prob }, …] }
 * Serve un encoder da 8B (vLLM, GPU): non gira sul Mac mini da 16 GB, quindi resta «configurato» finché non c'è un server raggiungibile.
 */
export class Clm implements AdattatoreDecisione {
  readonly nome = INFO.clm.nome
  readonly info = INFO.clm
  stato: StatoAdattatore
  ultimoErrore?: string
  private cfg: ConfigAdattatore | null
  private f: Fetch
  constructor(cfg: ConfigAdattatore | null, f: Fetch) {
    this.f = f
    this.cfg = cfg?.url && /^https?:\/\//.test(cfg.url) ? { ...cfg, url: cfg.url.replace(/\/+$/, '') } : null
    this.stato = this.cfg ? 'configurato' : 'non-collegato'
  }
  async scegli(s: SituazioneVisiva): Promise<SceltaModello> {
    const cfg = this.cfg
    if (!cfg) return astieniti('CLM non è collegato: serve un server `clm-serve` raggiungibile.')
    if (s.opzioni.length < 2) return astieniti('Servono almeno due opzioni.')
    if (s.opzioni.length > this.info.massimoOpzioni) return astieniti(`CLM: ${s.opzioni.length} opzioni sono troppe.`)
    const et = etichette(s.opzioni)
    const t0 = Date.now()
    try {
      const r = await postJson(this.f, `${cfg.url}/v1/rank`, { context: statoComeTesto(s), question: 'Which action should the companion take next?', answers: et }, cfg.token, cfg.timeoutMs ?? 6000)
      if (!r.ok) { this.stato = 'errore'; this.ultimoErrore = `CLM ha risposto ${r.status}`; return astieniti(this.ultimoErrore) }
      const ranked = (r.json as { ranked?: unknown } | null)?.ranked
      if (!Array.isArray(ranked)) { this.stato = 'errore'; this.ultimoErrore = 'CLM: risposta senza classifica.'; return astieniti(this.ultimoErrore) }
      const prob = et.map((e) => { const x = ranked.find((y) => y && typeof y === 'object' && (y as { candidate?: unknown }).candidate === e) as { prob?: unknown } | undefined; return typeof x?.prob === 'number' ? x.prob : NaN })
      if (prob.some((x) => Number.isNaN(x))) { this.stato = 'errore'; this.ultimoErrore = 'CLM: manca un candidato nella classifica.'; return astieniti(this.ultimoErrore) }
      this.stato = 'pronto'; this.ultimoErrore = undefined
      return sceltaDaProbabilita(prob, cfg.sogliaAstensione, 'classifica di CLM', { modello: this.nome, latenzaMs: Date.now() - t0 })
    } catch (e) {
      this.stato = 'errore'; this.ultimoErrore = `CLM non raggiungibile: ${(e as Error).message}`
      return astieniti(this.ultimoErrore)
    }
  }
}
