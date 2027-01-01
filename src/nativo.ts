// Ponte con il guscio nativo (macOS: nativo/macos). La stessa pagina gira in tre modi:
//  - normale: il Workspace;
//  - ?overlay=compagno: finestra trasparente a tutto schermo con il solo compagno, che siede sulle finestre VERE del Mac;
//  - ?overlay=bolla&id=…: solo la bolla del MONOS (la stessa del compagno), incorporata nell'Ufficio 3D;
//  - ?overlay=braccio&id=…: la bolla del braccio robotico, incorporata nell'Ufficio 3D (i dati del braccio arrivano dall'Ufficio, che li conosce).
// Il guscio parla alla pagina con window.__monosFinestre / __monosMouse; la pagina risponde con window.webkit.messageHandlers.monos.
import type { ContestoApp } from './compagno/contesto.ts'
export type ModoOverlay = 'compagno' | 'bolla' | 'braccio' | null
export const modoOverlay: ModoOverlay = (() => {
  if (typeof location === 'undefined') return null
  const m = new URLSearchParams(location.search).get('overlay')
  return m === 'compagno' || m === 'bolla' || m === 'braccio' ? m : null
})()

/** Rettangolo di una finestra del Mac, in pixel della finestra overlay (origine in alto a sinistra, y verso il basso). */
export interface Finestra { id: string; l: number; t: number; r: number; b: number; app?: string }

let finestre: Finestra[] = []
const ascoltatori = new Set<() => void>()
export const leggiFinestre = (): Finestra[] => finestre
export function ascoltaFinestre(f: () => void): () => void { ascoltatori.add(f); return () => ascoltatori.delete(f) }
function impostaFinestre(f: Finestra[]): void {
  if (!Array.isArray(f)) return
  finestre = f.filter((x) => x && typeof x.id === 'string' && [x.l, x.t, x.r, x.b].every(Number.isFinite))
  ascoltatori.forEach((a) => a())
}

/** Dati che il guscio tiene per tutte le sue finestre: i MONOS dell'app e cosa serve agli overlay. */
export interface DatiNativi { monos?: unknown; compagno?: boolean; compagnoId?: string | null; presenza?: string; parlaRisposte?: boolean; tema?: string; introduzione?: boolean }
/** Rete dell'app Mac: telefono e altri dispositivi si collegano al nucleo con un codice. `soloTailscale`: ascolta solo sull'indirizzo Tailscale (cifrato). */
export interface Rete { attiva: boolean; porta: number; indirizzi: { ip: string; tipo: 'tailscale' | 'casa' }[]; codice: string; soloTailscale: boolean; errore?: string }

interface PonteNativo { postMessage: (m: unknown) => void }
declare global {
  interface Window {
    /** Iniettato dal guscio prima che la pagina parta: i dati salvati (file condiviso tra app e overlay). */
    __monosIniziale?: DatiNativi
    /** Il guscio lo chiama quando i dati cambiano (l'app ha salvato un MONOS, ecc.). */
    __monosDati?: (d: DatiNativi) => void
    __monosRete?: (r: Rete) => void
    __monosUfficio?: (e: { ok: boolean; errore?: string }) => void
    __monosSchermo?: (e: { immagine?: string; errore?: string; rect?: { x: number; y: number; w: number; h: number }; img?: { w: number; h: number } }) => void
    __monosBrowser?: (r: { id: number; ok: boolean; errore?: string; url?: string; titolo?: string; dati?: unknown }) => void
    __monosFinestre?: (f: Finestra[]) => void
    /** Risposta del guscio al salvataggio e all'apertura di un pacchetto di stampa in Bambu Studio. */
    __monosStampa?: (r: { id: number; ok: boolean; errore?: string; percorso?: string; aperto?: boolean }) => void
    __monosMouse?: (x: number, y: number) => void
    /** Risposta del guscio a una richiesta ai connettori (Blender…). */
    __monosConnettore?: (r: RispostaConnettore) => void
    /** Il guscio dice quale app è in primo piano (nome, bundle, schermo intero). */
    __monosContesto?: (c: { app?: string; bundle?: string; schermoIntero?: boolean; inattivoMs?: number; musica?: boolean }) => void
    /** Il guscio dice che l'arresto è stato premuto (scorciatoia o menu) o tolto. */
    __monosArresto?: (fermato: boolean) => void
    /** Risposta del guscio a un passo di macro. */
    __monosMacro?: (r: { id: number; ok: boolean; errore?: string }) => void
    webkit?: { messageHandlers?: { monos?: PonteNativo } }
  }
}

/** Vero se la pagina gira dentro il guscio nativo (WKWebView di Monos). */
export const inGuscio = (): boolean => typeof window !== 'undefined' && !!window.webkit?.messageHandlers?.monos

/** Invia un messaggio al guscio nativo (se c'è). */
export function inviaNativo(m: Record<string, unknown>): void {
  try { window.webkit?.messageHandlers?.monos?.postMessage(m) } catch { /* nessun guscio: la pagina funziona lo stesso */ }
}

let rete: Rete | null = null
const asRete = new Set<() => void>()
export const leggiRete = (): Rete | null => rete
export function ascoltaRete(f: () => void): () => void { asRete.add(f); return () => asRete.delete(f) }
/** Accende o spegne l'accesso dagli altri dispositivi (acceso di base, per scelta di Valerio). `rigenera` cambia il codice. */
export const impostaRete = (p: { attiva?: boolean; rigenera?: boolean; soloTailscale?: boolean }): void => inviaNativo({ t: 'rete', ...p })
export const chiediRete = (): void => inviaNativo({ t: 'rete?' })

let catturando = false
let tenuto = false
/** Il puntatore sta trascinando il MONOS: il guscio deve tenere la finestra cliccabile finché non lo si rilascia. */
export function tieniCattura(v: boolean): void { tenuto = v; if (v) segnala(true) }
function segnala(v: boolean): void { if (v !== catturando) { catturando = v; inviaNativo({ t: 'cattura', v }) } }

if (typeof window !== 'undefined') {
  window.__monosFinestre = impostaFinestre
  window.__monosRete = (r) => { if (r && typeof r.attiva === 'boolean') { rete = r; asRete.forEach((a) => a()) } }
  // il guscio manda la posizione del mouse; la pagina dice se lì c'è qualcosa da toccare (il MONOS o il suo fumetto)
  window.__monosMouse = (x, y) => {
    const el = document.elementFromPoint(x, y)
    segnala(tenuto || !!el?.closest('[data-nativo-interattivo]'))
  }
}

// ── voce, parola e schermo (solo nell'app Mac: il riconoscimento e la sintesi sono del sistema) ──

/** Apre l'Ufficio 3D: nell'app Mac in una finestra sua (con la chat già collegata al nucleo), altrove in una nuova scheda. */
export function apriUfficio(url: string): Promise<{ ok: boolean; errore?: string }> {
  if (!inGuscio()) { window.open(url, '_blank', 'noopener'); return Promise.resolve({ ok: true }) }
  return new Promise((ris) => {
    const t = setTimeout(() => { inAttesaUfficio = null; ris({ ok: false, errore: 'Il Mac non ha risposto.' }) }, 8_000)
    inAttesaUfficio = (e) => { clearTimeout(t); inAttesaUfficio = null; ris(e) }
    inviaNativo({ t: 'ufficio', url })
  })
}
let inAttesaUfficio: ((e: { ok: boolean; errore?: string }) => void) | null = null

export interface RisposaSchermo { immagine?: string; errore?: string; rect?: { x: number; y: number; w: number; h: number }; img?: { w: number; h: number } }
let inAttesaSchermo: ((e: RisposaSchermo) => void) | null = null
/** Chiede al Mac una schermata (una sola, ora). La prima volta il sistema chiede il permesso «Registrazione schermo». */
export function chiediSchermo(): Promise<RisposaSchermo> {
  return new Promise((ok) => {
    const t = setTimeout(() => { inAttesaSchermo = null; ok({ errore: 'Il Mac non ha risposto.' }) }, 20_000)
    inAttesaSchermo = (e) => { clearTimeout(t); inAttesaSchermo = null; ok(e) }
    inviaNativo({ t: 'schermo' })
  })
}
if (typeof window !== 'undefined') {
  window.__monosUfficio = (e) => { inAttesaUfficio?.(e ?? { ok: false, errore: 'Nessuna risposta.' }) }
  window.__monosSchermo = (e) => { inAttesaSchermo?.(e ?? { errore: 'Nessuna schermata.' }) }
}

// ── competenze desktop del compagno: contesto, arresto, passi di macro (il lavoro vero lo fa il guscio, che ricontrolla tutto) ──
let contesto: ContestoApp | null = null
const asContesto = new Set<() => void>()
export const leggiContesto = (): ContestoApp | null => contesto
/** Fatti misurati dal Mac: da quanto non tocchi tastiera e mouse, e se sta suonando musica. Senza guscio (o con un guscio vecchio) non si sa: null. */
let vita: { inattivoMs: number; musica: boolean; ts: number } | null = null
export const leggiVita = (): { inattivoMs: number; musica: boolean } | null => (vita ? { inattivoMs: vita.inattivoMs + (Date.now() - vita.ts), musica: vita.musica } : null)
/** Dice al guscio che il compagno sta usando mouse e tastiera: finché è vero, Esc ferma tutto. */
export const inviaAgisce = (v: boolean): void => inviaNativo({ t: 'agisce', v })
export const ascoltaContesto = (f: () => void): (() => void) => { asContesto.add(f); return () => asContesto.delete(f) }
const asArresto = new Set<(fermato: boolean) => void>()
/** Il guscio ha cambiato l'arresto (scorciatoia globale o menu): la pagina lo adotta. */
export const ascoltaArresto = (f: (fermato: boolean) => void): (() => void) => { asArresto.add(f); return () => asArresto.delete(f) }
/** Dice al guscio lo stato dell'arresto deciso dalla pagina (così anche il guscio rifiuta i passi). */
export const inviaArresto = (fermato: boolean): void => inviaNativo({ t: 'arresto', v: fermato })
let idMacro = 0
const inAttesaMacro = new Map<number, (r: { ok: boolean; errore?: string }) => void>()
/** Un passo di macro già validato: il guscio lo rifà validare, poi lo esegue (apri app, apri indirizzo). Ciò che non sa fare risponde «non ancora». */
export function passoNativo(passo: Record<string, unknown>): Promise<{ ok: boolean; errore?: string }> {
  if (!inGuscio()) return Promise.resolve({ ok: false, errore: 'Serve l’app Mac.' })
  return new Promise((ok) => {
    const id = ++idMacro
    const t = setTimeout(() => { inAttesaMacro.delete(id); ok({ ok: false, errore: 'Il Mac non ha risposto.' }) }, 10_000)
    inAttesaMacro.set(id, (r) => { clearTimeout(t); inAttesaMacro.delete(id); ok(r) })
    inviaNativo({ t: 'macro', id, passo })
  })
}
if (typeof window !== 'undefined') {
  window.__monosContesto = (c) => { if (c && typeof c.app === 'string') { contesto = { app: c.app.slice(0, 80), bundle: typeof c.bundle === 'string' ? c.bundle.slice(0, 120) : undefined, schermoIntero: c.schermoIntero === true }; if (typeof c.inattivoMs === 'number' && c.inattivoMs >= 0) vita = { inattivoMs: c.inattivoMs, musica: c.musica === true, ts: Date.now() }; asContesto.forEach((f) => f()) } }
  window.__monosArresto = (v) => { asArresto.forEach((f) => f(v === true)) }
  window.__monosMacro = (r) => { if (r && typeof r.id === 'number') inAttesaMacro.get(r.id)?.({ ok: r.ok === true, errore: r.errore }) }
}

// ── browser del compagno (finestra del guscio): apri, leggi, clicca, scrivi. Il guscio ricontrolla campi sensibili e clic delicati. ──
export interface RispostaBrowser { ok: boolean; errore?: string; url?: string; titolo?: string; dati?: unknown }
let idBrowser = 0
const inAttesaBrowser = new Map<number, (r: RispostaBrowser) => void>()
export function browserNativo(op: Record<string, unknown>): Promise<RispostaBrowser> {
  if (!inGuscio()) return Promise.resolve({ ok: false, errore: 'Serve l’app Mac.' })
  return new Promise((ok) => {
    const id = ++idBrowser
    const t = setTimeout(() => { inAttesaBrowser.delete(id); ok({ ok: false, errore: 'Il browser non ha risposto.' }) }, 30_000)
    inAttesaBrowser.set(id, (r) => { clearTimeout(t); inAttesaBrowser.delete(id); ok(r) })
    inviaNativo({ t: 'browser', id, op })
  })
}
if (typeof window !== 'undefined') window.__monosBrowser = (r) => { if (r && typeof r.id === 'number') inAttesaBrowser.get(r.id)?.(r) }

// ── stampa: il pacchetto 3MF va salvato su disco e aperto in Bambu Studio (la stampa vera passa da lì) ──
export interface RispostaStampa { ok: boolean; errore?: string; percorso?: string; aperto?: boolean }
let idStampa = 0
const inAttesaStampa = new Map<number, (r: RispostaStampa) => void>()
function base64(b: Uint8Array): string { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s) }
/** Salva il 3MF in «Documenti/MONOS Studio/Stampa» e lo apre in Bambu Studio. Il guscio ricontrolla nome ed estensione; solo dalla finestra dell'app. */
export function stampaNativo(nome: string, dati: Uint8Array): Promise<RispostaStampa> {
  if (!inGuscio()) return Promise.resolve({ ok: false, errore: 'Serve l’app Mac: da qui il file si scarica soltanto.' })
  if (dati.length > 80_000_000) return Promise.resolve({ ok: false, errore: 'Il pacchetto supera 80 MB.' })
  return new Promise((ok) => {
    const id = ++idStampa
    const t = setTimeout(() => { inAttesaStampa.delete(id); ok({ ok: false, errore: 'Il Mac non ha risposto.' }) }, 30_000)
    inAttesaStampa.set(id, (r) => { clearTimeout(t); inAttesaStampa.delete(id); ok(r) })
    inviaNativo({ t: 'stampa', id, nome, b64: base64(dati) })
  })
}
if (typeof window !== 'undefined') window.__monosStampa = (r) => { if (r && typeof r.id === 'number') inAttesaStampa.get(r.id)?.(r) }

// ── connettori: programmi installati sul Mac (Blender…), operazioni in lista fissa decise dal guscio ──
export interface RispostaConnettoreBase { id?: number; ok: boolean; errore?: string; strumenti?: { id: string; nome: string; stato: 'installato' | 'non-trovato'; percorso?: string; versione?: string }[]; info?: { oggetti: number; vertici: number; triangoli: number; bordiAperti: number; chiusa: boolean; ingombro: [number, number, number]; scritto?: boolean }; blender?: string; b64?: string; formato?: string; volume?: number; ingombro?: number[]; valido?: boolean; solidi?: number; facce?: number; triangoli?: number; mesh?: number; godot?: string; importato?: boolean; openscad?: string; byte?: number; dettaglio?: string }
/** Stato del Cognitive Core su AMBRO, letto dal guscio in sola lettura. */
export interface StatoCognitive { montato?: boolean; vivo?: boolean; stato?: 'volume-non-montato' | 'core-non-trovato' | 'nessun-ciclo' | 'in-corso' | 'fermo-o-in-ritardo'; messaggio?: string; battito?: { istante: string; eta_s?: number; prossimo_controllo_s: number; pid?: number }; cicli?: number; ultimo_ciclo?: string; iniziato?: string; finito?: string; compiti?: { compito: string; verdetto: string }[]; errori?: number; rapporto?: string }
export type RispostaConnettore = RispostaConnettoreBase & StatoCognitive
let idConn = 0
const inAttesaConn = new Map<number, (r: RispostaConnettore) => void>()
export function connettoreNativo(m: Record<string, unknown>, ms = 130_000): Promise<RispostaConnettore> {
  if (!inGuscio()) return Promise.resolve({ ok: false, errore: 'Serve l’app Mac: i programmi del Mac non sono raggiungibili da qui.' })
  return new Promise((ok) => {
    const id = ++idConn
    const t = setTimeout(() => { inAttesaConn.delete(id); ok({ ok: false, errore: 'Il Mac non ha risposto.' }) }, ms)
    inAttesaConn.set(id, (r) => { clearTimeout(t); inAttesaConn.delete(id); ok(r) })
    inviaNativo({ t: 'connettore', id, ...m })
  })
}
export { base64 as base64Byte }
if (typeof window !== 'undefined') window.__monosConnettore = (r) => { if (r && typeof r.id === 'number') inAttesaConn.get(r.id)?.(r) }
