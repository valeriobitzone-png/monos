/**
 * 3D Generation Gateway — un'unica interfaccia per servizi esterni che generano modelli 3D.
 *
 * Regole (mandato Studio):
 *  - nessun fornitore è obbligatorio e nessuna chiave è inclusa: la chiave è dell'utente (BYOK) e vive nel Vault, non qui;
 *  - nessuna chiamata parte senza una stima mostrata e un "sì" esplicito (`conferma`): le chiamate costano crediti;
 *  - se un costo non è pubblicato lo si dice ("sconosciuto"), non lo si inventa;
 *  - un'uscita generata non è una parte CAD esatta: entra nel documento come sorgente `esatta: false`;
 *  - stesso input → stesso risultato dalla cache, nessun doppio addebito; un nuovo tentativo dopo un errore di rete riusa il task già creato.
 *
 * `fetch` è iniettato: i test girano contro un server finto, mai contro il servizio vero.
 */

export type TipoInput = 'testo' | 'immagine'
export type StatoTask = 'in-coda' | 'in-corso' | 'riuscito' | 'fallito' | 'annullato'
export type FormatoUscita = 'glb' | 'obj' | 'fbx' | 'stl' | '3mf' | 'usdz'

export interface Richiesta {
  tipo: TipoInput
  /** testo: il prompt. immagine: URL https o data URI. */
  contenuto: string
  formati?: FormatoUscita[]
  /** Per Meshy il testo ha due passi: "anteprima" (forma) poi "raffina" (texture). */
  fase?: 'anteprima' | 'raffina'
  /** id del task di anteprima, richiesto per "raffina". */
  daTask?: string
}

export interface Stima { crediti: number | 'sconosciuto'; nota: string }
export interface Credenziali { chiave: string }
export interface Capacita { tipi: TipoInput[]; formati: FormatoUscita[]; richiedeChiave: boolean; gratuito: boolean; note: string }

export interface Task {
  id: string
  fornitore: string
  stato: StatoTask
  /** 0–100 se il fornitore lo dice. */
  avanzamento: number | null
  /** URL dei file pronti (scadono: vanno scaricati subito). */
  uscite: Partial<Record<FormatoUscita, string>>
  errore?: string
}

export type Errore =
  | { codice: 'senza-chiave' | 'chiave-rifiutata' | 'crediti-esauriti' | 'limite-richieste' | 'rete' | 'rifiutato' | 'sconosciuto'; messaggio: string; riprovabile: boolean }

export class ErroreGateway extends Error {
  readonly dettaglio: Errore
  constructor(d: Errore) { super(d.messaggio); this.name = 'ErroreGateway'; this.dettaglio = d }
}

export type Fetch = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown>; text?(): Promise<string> }>

export interface Fornitore {
  id: string
  nome: string
  capacita(): Capacita
  /** Quanto costerà. Non chiama la rete a pagamento. */
  stima(r: Richiesta): Stima
  /** Verifica la chiave e, se il servizio lo permette, il saldo. */
  verifica(c: Credenziali, f: Fetch): Promise<{ valida: boolean; saldo: number | null }>
  avvia(r: Richiesta, c: Credenziali, f: Fetch): Promise<{ id: string }>
  stato(id: string, c: Credenziali, f: Fetch): Promise<Task>
  annulla(id: string, c: Credenziali, f: Fetch): Promise<void>
}

// ───────────────────────── Meshy ─────────────────────────

const MESHY = 'https://api.meshy.ai/openapi'
const intest = (c: Credenziali) => ({ Authorization: `Bearer ${c.chiave}`, 'Content-Type': 'application/json' })

function daStato(s: unknown): StatoTask {
  switch (String(s).toUpperCase()) {
    case 'PENDING': return 'in-coda'
    case 'IN_PROGRESS': return 'in-corso'
    case 'SUCCEEDED': return 'riuscito'
    case 'FAILED': return 'fallito'
    case 'CANCELED': return 'annullato'
    default: return 'in-corso'
  }
}

async function chiedi(f: Fetch, url: string, init: Parameters<Fetch>[1]) {
  let r
  try { r = await f(url, init) } catch (e) { throw new ErroreGateway({ codice: 'rete', messaggio: `Nessuna risposta dal servizio: ${(e as Error).message}`, riprovabile: true }) }
  if (r.ok) return r.json() as Promise<Record<string, unknown>>
  const corpo = await r.json().catch(() => ({})) as Record<string, unknown>
  const msg = String(corpo.message ?? corpo.error ?? '')
  if (r.status === 401 || r.status === 403) throw new ErroreGateway({ codice: 'chiave-rifiutata', messaggio: 'Il servizio ha rifiutato la chiave. Controllala.', riprovabile: false })
  if (r.status === 402) throw new ErroreGateway({ codice: 'crediti-esauriti', messaggio: 'Crediti esauriti sul servizio.', riprovabile: false })
  if (r.status === 429) throw new ErroreGateway({ codice: 'limite-richieste', messaggio: 'Troppe richieste: riprova tra poco.', riprovabile: true })
  if (r.status >= 500) throw new ErroreGateway({ codice: 'rete', messaggio: `Errore del servizio (${r.status}).`, riprovabile: true })
  throw new ErroreGateway({ codice: 'rifiutato', messaggio: msg || `Richiesta rifiutata (${r.status}).`, riprovabile: false })
}

export const meshy: Fornitore = {
  id: 'meshy',
  nome: 'Meshy',
  capacita: () => ({ tipi: ['testo', 'immagine'], formati: ['glb', 'obj', 'fbx', 'stl', '3mf', 'usdz'], richiedeChiave: true, gratuito: false, note: 'Chiave dell\'utente. I crediti per task non sono pubblicati dal servizio: la stima resta "sconosciuto". Le mesh generate non sono CAD esatto e possono non essere chiuse.' }),
  stima: () => ({ crediti: 'sconosciuto', nota: 'Il costo per task dipende dal piano e dal modello e non è pubblicato: controlla il saldo prima e dopo.' }),
  async verifica(c, f) {
    if (!c.chiave) throw new ErroreGateway({ codice: 'senza-chiave', messaggio: 'Manca la chiave.', riprovabile: false })
    const j = await chiedi(f, `${MESHY}/v1/balance`, { method: 'GET', headers: intest(c) })
    return { valida: true, saldo: typeof j.balance === 'number' ? j.balance : null }
  },
  async avvia(r, c, f) {
    if (!c.chiave) throw new ErroreGateway({ codice: 'senza-chiave', messaggio: 'Manca la chiave.', riprovabile: false })
    const formati = r.formati?.length ? r.formati : ['glb']
    let url: string, corpo: Record<string, unknown>
    if (r.tipo === 'testo') {
      url = `${MESHY}/v2/text-to-3d`
      corpo = r.fase === 'raffina'
        ? { mode: 'refine', preview_task_id: r.daTask, ...(r.contenuto ? { texture_prompt: r.contenuto } : {}) }
        : { mode: 'preview', prompt: r.contenuto, target_formats: formati, should_remesh: true }
      if (r.fase === 'raffina' && !r.daTask) throw new ErroreGateway({ codice: 'rifiutato', messaggio: 'Per raffinare serve l\'id dell\'anteprima.', riprovabile: false })
    } else {
      url = `${MESHY}/v1/image-to-3d`
      corpo = { image_url: r.contenuto, target_formats: formati, should_remesh: true }
    }
    const j = await chiedi(f, url, { method: 'POST', headers: intest(c), body: JSON.stringify(corpo) })
    if (typeof j.result !== 'string') throw new ErroreGateway({ codice: 'sconosciuto', messaggio: 'Risposta senza id del task.', riprovabile: false })
    return { id: j.result }
  },
  async stato(id, c, f) {
    // l'endpoint dipende dal tipo: si prova prima il testo, poi l'immagine
    let j: Record<string, unknown>
    try { j = await chiedi(f, `${MESHY}/v2/text-to-3d/${encodeURIComponent(id)}`, { method: 'GET', headers: intest(c) }) }
    catch (e) {
      if (e instanceof ErroreGateway && e.dettaglio.codice === 'rifiutato') j = await chiedi(f, `${MESHY}/v1/image-to-3d/${encodeURIComponent(id)}`, { method: 'GET', headers: intest(c) })
      else throw e
    }
    const urls = (j.model_urls ?? {}) as Record<string, string>
    const uscite: Task['uscite'] = {}
    for (const k of ['glb', 'obj', 'fbx', 'stl', '3mf', 'usdz'] as const) if (typeof urls[k] === 'string' && urls[k]) uscite[k] = urls[k]
    const stato = daStato(j.status)
    const err = (j.task_error as { message?: string } | undefined)?.message
    return { id, fornitore: 'meshy', stato, avanzamento: typeof j.progress === 'number' ? j.progress : null, uscite, ...(stato === 'fallito' ? { errore: err || 'Generazione fallita.' } : {}) }
  },
  async annulla(id, c, f) {
    await chiedi(f, `${MESHY}/v2/text-to-3d/${encodeURIComponent(id)}`, { method: 'DELETE', headers: intest(c) })
  },
}

/** Fornitori noti ma NON collegati: il gateway li mostra, non finge che funzionino. */
export const NON_VERIFICATI = [
  { id: 'tripo', nome: 'Tripo', nota: 'Adapter non scritto: API non letta in questa sessione.' },
  { id: 'trellis', nome: 'TRELLIS (locale)', nota: 'Richiede GPU CUDA; sul Mac mini M4 non è supportato così com\'è. Da valutare un porting.' },
  { id: 'hunyuan3d', nome: 'Hunyuan3D (locale)', nota: 'Licenza con restrizioni territoriali e pesi grandi: da verificare prima di qualunque uso.' },
] as const

// ───────────────────────── Gateway ─────────────────────────

export function chiaveCache(fornitoreId: string, r: Richiesta): string {
  const s = JSON.stringify([fornitoreId, r.tipo, r.contenuto, r.fase ?? 'anteprima', r.daTask ?? '', [...(r.formati ?? [])].sort()])
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  return `g-${h.toString(16).padStart(8, '0')}-${s.length}`
}

export interface VoceCache { task: string; fornitore: string; risultato: Task | null }
export interface OpzioniGateway { fetch: Fetch; chiave: (fornitore: string) => string | null; ora?: () => number; pausa?: (ms: number) => Promise<void> }
export interface Audit { ts: number; fornitore: string; azione: string; esito: 'ok' | 'errore' | 'rifiutata'; dettaglio?: string }

export class Gateway {
  private fornitori = new Map<string, Fornitore>()
  private cache = new Map<string, VoceCache>()
  readonly audit: Audit[] = []
  private o: OpzioniGateway
  constructor(o: OpzioniGateway, fornitori: Fornitore[] = [meshy]) { this.o = o; for (const f of fornitori) this.fornitori.set(f.id, f) }

  private ora() { return (this.o.ora ?? Date.now)() }
  private reg(fornitore: string, azione: string, esito: Audit['esito'], dettaglio?: string) { this.audit.push({ ts: this.ora(), fornitore, azione, esito, ...(dettaglio ? { dettaglio } : {}) }) }
  private cred(id: string): Credenziali { return { chiave: this.o.chiave(id) ?? '' } }
  private forn(id: string): Fornitore { const f = this.fornitori.get(id); if (!f) throw new ErroreGateway({ codice: 'rifiutato', messaggio: `Fornitore sconosciuto: ${id}`, riprovabile: false }); return f }

  elenco() {
    return [
      ...[...this.fornitori.values()].map((f) => ({ id: f.id, nome: f.nome, stato: this.o.chiave(f.id) ? ('chiave-presente' as const) : ('senza-chiave' as const), ...f.capacita() })),
      ...NON_VERIFICATI.map((n) => ({ id: n.id, nome: n.nome, stato: 'non-verificato' as const, note: n.nota })),
    ]
  }
  stima(id: string, r: Richiesta): Stima { return this.forn(id).stima(r) }
  /** Per sopravvivere a un riavvio: i task già avviati (chiave di cache → id del task). Non contiene chiavi né testi dell'utente. */
  esporta(): Record<string, VoceCache> { return Object.fromEntries([...this.cache].map(([k, v]) => [k, { task: v.task, fornitore: v.fornitore, risultato: null }])) }
  /** Rimette i task salvati: lo stesso input non riparte (e non riconsuma crediti), si riprende il task già avviato. */
  importa(salvati: unknown): number {
    if (!salvati || typeof salvati !== 'object') return 0
    let n = 0
    for (const [k, v] of Object.entries(salvati as Record<string, unknown>)) {
      const o = v as { task?: unknown; fornitore?: unknown }
      if (typeof o?.task === 'string' && o.task && typeof o.fornitore === 'string' && this.fornitori.has(o.fornitore) && !this.cache.has(k)) { this.cache.set(k, { task: o.task, fornitore: o.fornitore, risultato: null }); n++ }
    }
    return n
  }
  async verifica(id: string) {
    try { const v = await this.forn(id).verifica(this.cred(id), this.o.fetch); this.reg(id, 'verifica', 'ok'); return v }
    catch (e) { this.reg(id, 'verifica', 'errore', (e as Error).message); throw e }
  }

  /**
   * Avvia una generazione. Senza `conferma: true` NON parte nulla: restituisce la stima da mostrare all'utente.
   * Un input già generato torna dalla cache senza nuova chiamata.
   */
  async genera(id: string, r: Richiesta, conferma: boolean): Promise<{ avviata: false; stima: Stima; motivo: string } | { avviata: true; task: string; daCache: boolean }> {
    const f = this.forn(id)
    const k = chiaveCache(id, r)
    const gia = this.cache.get(k)
    if (gia) { this.reg(id, 'genera', 'ok', 'dalla cache'); return { avviata: true, task: gia.task, daCache: true } }
    if (!conferma) { this.reg(id, 'genera', 'rifiutata', 'manca la conferma'); return { avviata: false, stima: f.stima(r), motivo: 'Serve la tua conferma: la chiamata consuma crediti.' } }
    if (!r.contenuto.trim()) throw new ErroreGateway({ codice: 'rifiutato', messaggio: 'Input vuoto.', riprovabile: false })
    try {
      const { id: task } = await f.avvia(r, this.cred(id), this.o.fetch)
      this.cache.set(k, { task, fornitore: id, risultato: null })
      this.reg(id, 'genera', 'ok', task)
      return { avviata: true, task, daCache: false }
    } catch (e) { this.reg(id, 'genera', 'errore', (e as Error).message); throw e }
  }

  async stato(id: string, task: string): Promise<Task> {
    try {
      const t = await this.forn(id).stato(task, this.cred(id), this.o.fetch)
      for (const v of this.cache.values()) if (v.task === task && t.stato === 'riuscito') v.risultato = t
      return t
    } catch (e) { this.reg(id, 'stato', 'errore', (e as Error).message); throw e }
  }

  /** Attende il termine del task con un numero massimo di controlli (mai all'infinito). */
  async attendi(id: string, task: string, opz: { controlli?: number; ogniMs?: number } = {}): Promise<Task> {
    const max = opz.controlli ?? 60, pausa = this.o.pausa ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
    let ultimo: Task | null = null
    for (let i = 0; i < max; i++) {
      ultimo = await this.stato(id, task)
      if (ultimo.stato === 'riuscito' || ultimo.stato === 'fallito' || ultimo.stato === 'annullato') return ultimo
      await pausa(opz.ogniMs ?? 3000)
    }
    return ultimo ?? { id: task, fornitore: id, stato: 'in-corso', avanzamento: null, uscite: {}, errore: 'Tempo massimo di attesa superato.' }
  }

  async annulla(id: string, task: string) {
    try { await this.forn(id).annulla(task, this.cred(id), this.o.fetch); this.reg(id, 'annulla', 'ok', task) }
    catch (e) { this.reg(id, 'annulla', 'errore', (e as Error).message); throw e }
  }
}

/** Controlli sull'uscita prima di importarla: una mesh non è CAD e va dichiarato. */
export interface EsitoValidazione { ok: boolean; avvisi: string[] }
export function validaUscita(t: Task, formatoVoluto: FormatoUscita = 'glb'): EsitoValidazione {
  const avvisi: string[] = []
  if (t.stato !== 'riuscito') return { ok: false, avvisi: [`Il task non è concluso (${t.stato}).`] }
  const url = t.uscite[formatoVoluto]
  if (!url) return { ok: false, avvisi: [`Il servizio non ha prodotto il formato ${formatoVoluto}.`] }
  if (!/^https:\/\//.test(url)) return { ok: false, avvisi: ['L\'indirizzo del file non è https: non scaricato.'] }
  avvisi.push('Mesh generata: non è geometria CAD esatta, non può essere esportata in STEP.')
  avvisi.push('Le mesh generate possono non essere chiuse: controlla prima di stampare.')
  return { ok: true, avvisi }
}
