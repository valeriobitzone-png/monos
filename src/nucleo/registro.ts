// Nucleo di Mono · registro degli eventi.
// Ogni cosa che Mono "ricorda" è un evento immutabile con un id. I dispositivi si scambiano eventi, mai stati:
// l'unione per id è idempotente e commutativa, quindi app, compagno, Ufficio 3D e telefono convergono sulla stessa conversazione.
// Nessuna dipendenza (gira in browser e in Node).

/** Una reazione è un'emoji (o una faccina MONOS) per parte: la scrive l'utente sui messaggi del MONOS e il MONOS su quelli dell'utente. */
export type Reazioni = { utente?: string; monos?: string }
export interface Messaggio { ruolo: 'utente' | 'monos'; testo: string; /** Id dell'evento (serve per reagire). Assente nei messaggi non ancora scritti nel registro. */ id?: string; reazioni?: Reazioni }

export const TIPI_EVENTO = ['msg', 'filo.cancella', 'agente.stato', 'agente.strumento', 'agente.passa', 'roster', 'reazione', 'letto'] as const
export type TipoEvento = (typeof TIPI_EVENTO)[number]
/** Gli stati che un agente può dichiarare (l'Ufficio li mostra sul personaggio): ascolta, pensa, lavora, revisione, bloccato, attende (= serve una persona), finito, errore. */
export const STATI_AGENTE = ['libero', 'ascolta', 'pensa', 'lavora', 'revisione', 'bloccato', 'attende', 'finito', 'errore'] as const
export type StatoAgente = (typeof STATI_AGENTE)[number]
/** Nome di ogni stato, uguale nel Workspace 2D e sul personaggio dell'Ufficio. */
export const ETICHETTE_STATO: Record<StatoAgente, string> = {
  libero: 'Libero', ascolta: 'Ascolta', pensa: 'Pensa', lavora: 'Lavora', revisione: 'Revisiona', bloccato: 'Bloccato', attende: 'Novità', finito: 'Finito', errore: 'Errore',
}
/** Quanto vale uno stato che nessuno rinnova: oltre, il segnale è vecchio e non si mostra come attuale. */
export const SCADENZA_STATO_MS = 180_000
export type EsitoStrumento = 'avvio' | 'ok' | 'errore'
export const ESITI_STRUMENTO: readonly string[] = ['avvio', 'ok', 'errore']
/** Come un agente coinvolge un altro: passa un compito, consegna un risultato, chiede aiuto, chiede una revisione. */
export type ModoPassaggio = 'delega' | 'consegna' | 'aiuto' | 'revisione'
export const MODI_PASSAGGIO: readonly string[] = ['delega', 'consegna', 'aiuto', 'revisione']

export interface Evento {
  /** Univoco: per questo l'invio ripetuto non duplica nulla. */
  id: string
  tipo: TipoEvento
  /** Filo di conversazione: `monosId|progettoId` (progetto assente = `-`). Per `filo.cancella` può finire con `|*` (tutti i fili di quel MONOS). */
  filo: string
  ruolo?: Messaggio['ruolo']
  /** Per `msg`: il messaggio. Per `agente.stato`: cosa sta facendo (breve), se lo stato è `lavora` o `errore`. */
  testo?: string
  /** Solo per `agente.stato`: `filo` è l'id del MONOS. */
  stato?: StatoAgente
  /** Solo per `agente.strumento` (`filo` = id del MONOS, `testo` = nome dello strumento): com'è andata. */
  esito?: EsitoStrumento
  /** Per `agente.passa` (`filo` = chi passa): a chi. Per `reazione`: l'id del messaggio a cui si reagisce (`testo` = emoji, `ruolo` = chi reagisce; «-» toglie la reazione). */
  verso?: string
  /** Solo per `agente.passa`: in che modo. `testo` dice cosa (facoltativo). */
  modo?: ModoPassaggio
  /** Millisecondi dal 1970, orologio del dispositivo che l'ha scritto. */
  ts: number
  /** Dispositivo che ha scritto l'evento. */
  disp: string
}
/** Evento come lo numera chi custodisce il registro (server): `n` cresce di uno a ogni evento nuovo. */
export interface EventoN extends Evento { n: number }

export const LIMITI = { testo: 40_000, compito: 200, filo: 200, id: 80, disp: 80, perRichiesta: 500, reazione: 80 }

export function nuovoId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
  if (c?.randomUUID) return c.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`
}

/** Controlla un evento arrivato da fuori e lo riscrive pulito, oppure lo scarta. Mai fidarsi di ciò che viene dalla rete. */
export function validaEvento(x: unknown): Evento | null {
  if (!x || typeof x !== 'object') return null
  const e = x as Record<string, unknown>
  if (typeof e.id !== 'string' || !e.id || e.id.length > LIMITI.id) return null
  if (e.tipo !== 'msg' && e.tipo !== 'filo.cancella' && e.tipo !== 'agente.stato' && e.tipo !== 'agente.strumento' && e.tipo !== 'agente.passa' && e.tipo !== 'roster' && e.tipo !== 'reazione' && e.tipo !== 'letto') return null
  if (typeof e.filo !== 'string' || !e.filo || e.filo.length > LIMITI.filo) return null
  if (typeof e.ts !== 'number' || !Number.isFinite(e.ts) || e.ts < 0) return null
  if (typeof e.disp !== 'string' || !e.disp || e.disp.length > LIMITI.disp) return null
  if (e.tipo === 'msg') {
    if (e.ruolo !== 'utente' && e.ruolo !== 'monos') return null
    if (typeof e.testo !== 'string' || !e.testo || e.testo.length > LIMITI.testo) return null
    return { id: e.id, tipo: 'msg', filo: e.filo, ruolo: e.ruolo, testo: e.testo, ts: Math.floor(e.ts), disp: e.disp }
  }
  if (e.tipo === 'agente.stato') {
    if (typeof e.stato !== 'string' || !(STATI_AGENTE as readonly string[]).includes(e.stato)) return null
    const compito = typeof e.testo === 'string' ? e.testo.slice(0, LIMITI.compito) : undefined
    return { id: e.id, tipo: 'agente.stato', filo: e.filo, stato: e.stato as StatoAgente, ...(compito ? { testo: compito } : {}), ts: Math.floor(e.ts), disp: e.disp }
  }
  if (e.tipo === 'agente.strumento') {
    if (typeof e.testo !== 'string' || !e.testo.trim() || typeof e.esito !== 'string' || !ESITI_STRUMENTO.includes(e.esito)) return null
    return { id: e.id, tipo: 'agente.strumento', filo: e.filo, testo: e.testo.slice(0, LIMITI.compito), esito: e.esito as EsitoStrumento, ts: Math.floor(e.ts), disp: e.disp }
  }
  if (e.tipo === 'agente.passa') {
    if (typeof e.verso !== 'string' || !e.verso || e.verso.length > LIMITI.id || e.verso === e.filo) return null
    if (typeof e.modo !== 'string' || !MODI_PASSAGGIO.includes(e.modo)) return null
    const cosa = typeof e.testo === 'string' && e.testo.trim() ? e.testo.slice(0, LIMITI.compito) : undefined
    return { id: e.id, tipo: 'agente.passa', filo: e.filo, verso: e.verso, modo: e.modo as ModoPassaggio, ...(cosa ? { testo: cosa } : {}), ts: Math.floor(e.ts), disp: e.disp }
  }
  if (e.tipo === 'reazione') {
    if (e.ruolo !== 'utente' && e.ruolo !== 'monos') return null
    if (typeof e.verso !== 'string' || !e.verso || e.verso.length > LIMITI.id) return null
    if (typeof e.testo !== 'string' || !e.testo.trim() || e.testo.length > LIMITI.reazione) return null
    return { id: e.id, tipo: 'reazione', filo: e.filo, ruolo: e.ruolo, verso: e.verso, testo: e.testo, ts: Math.floor(e.ts), disp: e.disp }
  }
  if (e.tipo === 'letto') {
    // «ho visto fin qui» su un filo (o sulle novità di un MONOS): `verso` = id dell'ultimo messaggio visto, oppure «*» per le novità dichiarate. Vale l'ultimo per tempo.
    if (typeof e.verso !== 'string' || !e.verso || e.verso.length > LIMITI.id) return null
    return { id: e.id, tipo: 'letto', filo: e.filo, verso: e.verso, ts: Math.floor(e.ts), disp: e.disp }
  }
  if (e.tipo === 'roster') {
    // l'elenco di MONOS e bracci: un solo filo («roster»), un JSON; vale l'ultimo per tempo
    if (e.filo !== 'roster' || typeof e.testo !== 'string' || !e.testo || e.testo.length > LIMITI.testo) return null
    return { id: e.id, tipo: 'roster', filo: 'roster', testo: e.testo, ts: Math.floor(e.ts), disp: e.disp }
  }
  return { id: e.id, tipo: 'filo.cancella', filo: e.filo, ts: Math.floor(e.ts), disp: e.disp }
}

/** Ordine unico e uguale su ogni dispositivo: per tempo, poi per id. */
export function ordina(a: Pick<Evento, 'ts' | 'id'>, b: Pick<Evento, 'ts' | 'id'>): number {
  return a.ts !== b.ts ? a.ts - b.ts : a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

/** Dagli eventi alle conversazioni. Una cancellazione toglie i messaggi del filo scritti prima di lei, non quelli dopo. */
export function costruisciConversazioni(eventi: Iterable<Evento>): Record<string, Messaggio[]> {
  const msg: Evento[] = []
  const cancella: Evento[] = []
  const reaz: Evento[] = []
  for (const e of eventi) { if (e.tipo === 'msg') msg.push(e); else if (e.tipo === 'filo.cancella') cancella.push(e); else if (e.tipo === 'reazione') reaz.push(e) }
  msg.sort(ordina)
  reaz.sort(ordina)
  // per ogni messaggio, l'ultima reazione di ciascuna parte (l'ultima per tempo vale; «-» la toglie)
  const reazioni = new Map<string, Reazioni>()
  for (const r of reaz) {
    const cur = reazioni.get(r.verso as string) ?? {}
    const ruolo = r.ruolo as Messaggio['ruolo']
    if (r.testo === '-') delete cur[ruolo]; else cur[ruolo] = r.testo as string
    reazioni.set(r.verso as string, cur)
  }
  const fuori = (m: Evento) => cancella.some((c) => c.ts >= m.ts && (c.filo.endsWith('|*') ? m.filo.startsWith(c.filo.slice(0, -1)) : c.filo === m.filo) && !(c.ts === m.ts && c.id < m.id))
  const out: Record<string, Messaggio[]> = {}
  for (const m of msg) {
    if (fuori(m)) continue
    const r = reazioni.get(m.id)
    ;(out[m.filo] ??= []).push({ ruolo: m.ruolo as Messaggio['ruolo'], testo: m.testo as string, id: m.id, ...(r && (r.utente || r.monos) ? { reazioni: { ...r } } : {}) })
  }
  return out
}

/** Per ogni filo, l'ultimo «letto» (per tempo, poi per id): così ciò che hai già visto su un dispositivo non torna negli altri. */
export function lettiPerFilo(eventi: Iterable<Evento>): Record<string, { verso: string; ts: number }> {
  const ult: Record<string, Evento> = {}
  for (const e of eventi) { if (e.tipo === 'letto' && (!ult[e.filo] || ordina(ult[e.filo], e) < 0)) ult[e.filo] = e }
  const out: Record<string, { verso: string; ts: number }> = {}
  for (const [f, e] of Object.entries(ult)) out[f] = { verso: e.verso as string, ts: e.ts }
  return out
}

export interface StatoDi { stato: StatoAgente; compito: string; ts: number; disp: string }
/** Ultimo stato dichiarato di ogni MONOS. Se non c'è nessun evento, quel MONOS non compare: non si inventa «libero». */
export function statoAgenti(eventi: Iterable<Evento>): Record<string, StatoDi> {
  const out: Record<string, StatoDi> = {}
  const ultimo: Record<string, Evento> = {}
  for (const e of eventi) { if (e.tipo === 'agente.stato' && (!ultimo[e.filo] || ordina(ultimo[e.filo], e) < 0)) ultimo[e.filo] = e }
  for (const [id, e] of Object.entries(ultimo)) out[id] = { stato: e.stato as StatoAgente, compito: e.testo ?? '', ts: e.ts, disp: e.disp }
  return out
}

/** Quanto restano gli eventi «di passaggio» (strumenti, passaggi, stati vecchi): oltre non servono a nessuna schermata (le storie durano 24 ore). */
export const FINESTRA_TRANSITORI_MS = 48 * 3_600_000

/** Un evento è superato se non cambierebbe più nulla di ciò che si vede: un elenco MONOS/bracci non è l'ultimo, uno stato non è l'ultimo del suo MONOS
 *  ed è oltre la finestra, uno strumento o un passaggio è oltre la finestra. I messaggi, le reazioni e le cancellazioni non si toccano mai. */
export function eSuperato(e: Evento, ultimoRoster: Evento | null, ultimoStato: ReadonlyMap<string, Evento>, ora: number, finestra = FINESTRA_TRANSITORI_MS): boolean {
  switch (e.tipo) {
    case 'roster': return !!ultimoRoster && ultimoRoster.id !== e.id && ordina(e, ultimoRoster) < 0
    case 'agente.stato': { const u = ultimoStato.get(e.filo); return e.ts < ora - finestra && !!u && u.id !== e.id && ordina(e, u) < 0 }
    case 'agente.strumento': case 'agente.passa': return e.ts < ora - finestra
    default: return false
  }
}

/** Gli ultimi: l'elenco MONOS/bracci più recente e, per ogni MONOS, il suo ultimo stato (per tempo, poi per id). */
function ultimi(eventi: Iterable<Evento>): { roster: Evento | null; stato: Map<string, Evento> } {
  let roster: Evento | null = null
  const stato = new Map<string, Evento>()
  for (const e of eventi) {
    if (e.tipo === 'roster' && (!roster || ordina(roster, e) < 0)) roster = e
    else if (e.tipo === 'agente.stato') { const u = stato.get(e.filo); if (!u || ordina(u, e) < 0) stato.set(e.filo, e) }
  }
  return { roster, stato }
}

/** Compattazione: gli eventi da tenere, nello stesso ordine. Non cambia mai le conversazioni, gli stati correnti né l'elenco MONOS/bracci ricostruiti.
 *  L'ultimo evento della lista resta sempre (sul custode tiene fermo il contatore `n` anche dopo un riavvio). */
export function daTenere<T extends Evento>(eventi: readonly T[], ora: number, finestra = FINESTRA_TRANSITORI_MS): T[] {
  const u = ultimi(eventi)
  const ultimoEv = eventi.length ? eventi[eventi.length - 1] : null
  return eventi.filter((e) => e === ultimoEv || !eSuperato(e, u.roster, u.stato, ora, finestra))
}

/** Dopo quanti eventi nuovi il custode compatta di nuovo. */
export const SOGLIA_COMPATTAZIONE = 200

/** Custode del registro: tiene gli eventi in ordine di arrivo, numerati, senza doppioni. Usato dal server di riferimento e dalle prove.
 *  I numeri `n` non si riusano mai: compattare toglie eventi ma non rinumera, così il cursore di ogni dispositivo resta valido. */
export class Archivio {
  private lista: EventoN[] = []
  private ids = new Set<string>()
  private contatore = 0
  private dalUltimaCompattazione = 0
  private ur: Evento | null = null
  private us = new Map<string, Evento>()
  private readonly ora: () => number
  /** `iniziali` possono portare il loro `n` (file già compattato); senza, si numerano di seguito. */
  constructor(iniziali: Array<Evento & { n?: number }> = [], opz: { ora?: () => number } = {}) {
    this.ora = opz.ora ?? Date.now
    for (const x of iniziali) {
      if (this.ids.has(x.id)) continue
      this.ids.add(x.id)
      const n = typeof x.n === 'number' && Number.isFinite(x.n) && x.n > this.contatore ? Math.floor(x.n) : this.contatore + 1
      this.contatore = n
      this.lista.push({ ...x, n })
    }
    const u = ultimi(this.lista); this.ur = u.roster; this.us = u.stato
    this.dalUltimaCompattazione = 0
  }
  /** Il numero dell'ultimo evento mai accettato (resta uguale anche se l'ultimo è stato compattato via). */
  get ultimo(): number { return this.contatore }
  /** Quanti eventi sono tenuti adesso. */
  get conservati(): number { return this.lista.length }
  /** Aggiunge gli eventi nuovi (quelli con id già noto o già superati si ignorano) e restituisce solo quelli davvero aggiunti. */
  aggiungi(eventi: Evento[]): EventoN[] {
    const nuovi: EventoN[] = []
    const ora = this.ora()
    for (const e of eventi) {
      if (this.ids.has(e.id)) continue
      // un evento già superato (es. un vecchio elenco rimandato da un dispositivo che era spento) non entra: sarebbe compattato subito
      if (eSuperato(e, this.ur, this.us, ora)) continue
      this.ids.add(e.id)
      const en: EventoN = { ...e, n: ++this.contatore }
      this.lista.push(en); nuovi.push(en)
      if (e.tipo === 'roster' && (!this.ur || ordina(this.ur, e) < 0)) this.ur = e
      else if (e.tipo === 'agente.stato') { const u = this.us.get(e.filo); if (!u || ordina(u, e) < 0) this.us.set(e.filo, e) }
    }
    this.dalUltimaCompattazione += nuovi.length
    return nuovi
  }
  /** Vero quando conviene compattare (e riscrivere il file). */
  daCompattare(): boolean { return this.dalUltimaCompattazione >= SOGLIA_COMPATTAZIONE }
  /** Toglie gli eventi superati. Restituisce quanti. Gli id tolti restano «noti» solo finché superati: se tornassero, non rientrerebbero (vedi `aggiungi`). */
  compatta(): number {
    const tenuti = daTenere(this.lista, this.ora())
    const tolti = this.lista.length - tenuti.length
    if (tolti) {
      const restano = new Set(tenuti.map((e) => e.id))
      for (const e of this.lista) if (!restano.has(e.id)) this.ids.delete(e.id)
      this.lista = tenuti
    }
    this.dalUltimaCompattazione = 0
    return tolti
  }
  /** Gli eventi tenuti, con il loro `n` (per riscrivere il file dopo una compattazione). */
  tutti(): readonly EventoN[] { return this.lista }
  /** L'ultimo elenco MONOS/bracci scritto (per tempo, poi per id), o null. */
  roster(): { ts: number; disp: string; testo: string } | null {
    const u = this.ur
    return u ? { ts: u.ts, disp: u.disp, testo: u.testo as string } : null
  }
  /** Gli eventi con `n` maggiore di quello dato. Con `tipi` solo quelli dei tipi indicati: `ultimo` salta comunque in avanti su ciò che non interessa. */
  dopo(n: number, max = LIMITI.perRichiesta, tipi?: ReadonlySet<string> | null): { eventi: EventoN[]; ultimo: number; ancora: boolean; totale: number } {
    const da = Math.max(0, Math.floor(n) || 0)
    // la lista è ordinata per n: ricerca binaria del primo con n > da
    let a = 0, b = this.lista.length
    while (a < b) { const m = (a + b) >> 1; if (this.lista[m].n > da) b = m; else a = m + 1 }
    const eventi: EventoN[] = []
    let i = a
    for (; i < this.lista.length && eventi.length < max; i++) { const e = this.lista[i]; if (!tipi || tipi.has(e.tipo)) eventi.push(e) }
    let ancora = false
    for (let j = i; j < this.lista.length; j++) if (!tipi || tipi.has(this.lista[j].tipo)) { ancora = true; break }
    const ultimo = ancora ? (eventi.length ? eventi[eventi.length - 1].n : da) : Math.max(this.contatore, da)
    return { eventi, ultimo, ancora, totale: this.contatore }
  }
}
