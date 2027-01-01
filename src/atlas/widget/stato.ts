// Stato di un widget: revisioni, annulla/ripeti, ricevute. Ogni modifica è una patch convalidata di nuovo sull'intero documento.
import { validaWidget, trova, type Widget, type Nodo, type Azione } from './schema.ts'

export type Origine = 'voce' | 'clic' | 'testo' | 'api'
export type Patch = { nodo: string; prop: string; valore: unknown }
export type Ricevuta = { rev: number; origine: Origine; azioneId?: string; descrizione: string; patch: Patch[]; esito: 'applicata' | 'ripetuta' | 'rifiutata'; motivo?: string; ts: number }
export type Stato = { doc: Widget; rev: number; passato: Widget[]; futuro: Widget[]; ricevute: Ricevuta[] }

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T
const MAX_STORIA = 50
const MAX_RICEVUTE = 200

export function nuovo(doc: Widget): Stato { return { doc: clone(doc), rev: 0, passato: [], futuro: [], ricevute: [] } }

function applica(doc: Widget, patch: Patch[]): { ok: true; doc: Widget } | { ok: false; motivo: string } {
  const c = clone(doc)
  for (const p of patch) {
    const n: Nodo | null = trova(c.radice, p.nodo)
    if (!n) return { ok: false, motivo: `nodo «${p.nodo}» non trovato` }
    n.props = { ...(n.props ?? {}), [p.prop]: p.valore }
  }
  const v = validaWidget(c)
  return v.ok ? { ok: true, doc: v.valore } : { ok: false, motivo: v.errori[0] }
}

function registra(s: Stato, r: Omit<Ricevuta, 'rev' | 'ts'>, ts: number): Stato {
  const ricevute = [...s.ricevute, { ...r, rev: s.rev, ts }].slice(-MAX_RICEVUTE)
  return { ...s, ricevute }
}

/** Applica una patch. Se non è valida lo stato non cambia e resta una ricevuta «rifiutata». */
export function modifica(s: Stato, patch: Patch[], origine: Origine, descrizione: string, ts = Date.now(), azioneId?: string): Stato {
  if (azioneId && s.ricevute.some((r) => r.azioneId === azioneId && r.esito === 'applicata')) {
    return registra(s, { origine, azioneId, descrizione, patch, esito: 'ripetuta' }, ts) // idempotente: la stessa azione non si applica due volte
  }
  const r = applica(s.doc, patch)
  if (!r.ok) return registra(s, { origine, azioneId, descrizione, patch, esito: 'rifiutata', motivo: r.motivo }, ts)
  const next: Stato = { doc: r.doc, rev: s.rev + 1, passato: [...s.passato, s.doc].slice(-MAX_STORIA), futuro: [], ricevute: s.ricevute }
  return registra(next, { origine, azioneId, descrizione, patch, esito: 'applicata' }, ts)
}

export function annulla(s: Stato, ts = Date.now()): Stato {
  const prev = s.passato.at(-1)
  if (!prev) return s
  return registra({ ...s, doc: prev, rev: s.rev + 1, passato: s.passato.slice(0, -1), futuro: [s.doc, ...s.futuro] }, { origine: 'clic', descrizione: 'annulla', patch: [], esito: 'applicata' }, ts)
}
export function ripeti(s: Stato, ts = Date.now()): Stato {
  const [next, ...resto] = s.futuro
  if (!next) return s
  return registra({ ...s, doc: next, rev: s.rev + 1, passato: [...s.passato, s.doc], futuro: resto }, { origine: 'clic', descrizione: 'ripeti', patch: [], esito: 'applicata' }, ts)
}

/** Traduce un'azione dichiarata nel widget (imposta/delta) in patch sullo stato corrente. */
export function eseguiAzione(s: Stato, a: Azione, origine: Origine, ts = Date.now()): Stato {
  const n = trova(s.doc.radice, a.nodo)
  if (!n) return registra(s, { origine, azioneId: a.id, descrizione: a.id, patch: [], esito: 'rifiutata', motivo: `nodo «${a.nodo}» non trovato` }, ts)
  if (a.tipo === 'imposta') return modifica(s, [{ nodo: a.nodo, prop: a.prop, valore: a.valore }], origine, `${a.nodo}.${a.prop} = ${String(a.valore)}`, ts, a.id)
  const att = n.props?.[a.prop]
  if (typeof att !== 'number') return registra(s, { origine, azioneId: a.id, descrizione: a.id, patch: [], esito: 'rifiutata', motivo: `«${a.prop}» non è un numero` }, ts)
  return modifica(s, [{ nodo: a.nodo, prop: a.prop, valore: att + a.passo }], origine, `${a.nodo}.${a.prop} ${a.passo >= 0 ? '+' : ''}${a.passo}`, ts, a.id)
}

// Persistenza leggera per chi guarda: la chiave contiene l'impronta del widget originale, se il messaggio cambia lo stato salvato si scarta.
export function impronta(json: string): string {
  let h = 5381
  for (let i = 0; i < json.length; i++) h = ((h << 5) + h + json.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}
export function serializza(s: Stato, base: string): string { return JSON.stringify({ base, doc: s.doc, rev: s.rev, passato: s.passato, futuro: s.futuro, ricevute: s.ricevute }) }
export function ripristina(testo: string | null, base: string): Stato | null {
  if (!testo) return null
  try {
    const x = JSON.parse(testo) as { base?: string; doc?: unknown; rev?: number; passato?: unknown[]; futuro?: unknown[]; ricevute?: Ricevuta[] }
    if (x.base !== base) return null
    const d = validaWidget(x.doc)
    if (!d.ok) return null
    const val = (l: unknown[] | undefined) => (l ?? []).map(validaWidget).filter((r) => r.ok).map((r) => (r as { ok: true; valore: Widget }).valore)
    return { doc: d.valore, rev: Number(x.rev) || 0, passato: val(x.passato), futuro: val(x.futuro), ricevute: Array.isArray(x.ricevute) ? x.ricevute.slice(-MAX_RICEVUTE) : [] }
  } catch { return null }
}
