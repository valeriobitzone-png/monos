// Sicurezza del compagno sul desktop: interruttore di arresto, modalità sola lettura, validazione di URL e coordinate.
// Regola: l'arresto resta attivo finché Valerio non riprende ESPLICITAMENTE (non scade, non si riattiva da solo, sopravvive al riavvio).
import { decidi, type Azione, type Esito, type Permessi } from '../lib/politica.ts'

export type ModoControllo = 'lettura' | 'azioni'
export interface StatoSicurezza { fermato: boolean; modo: ModoControllo; fermatoTs?: number; motivo?: string }
export const STATO_INIZIALE: StatoSicurezza = { fermato: false, modo: 'lettura' }

export function normalizza(x: unknown): StatoSicurezza {
  if (!x || typeof x !== 'object') return { ...STATO_INIZIALE }
  const o = x as Record<string, unknown>
  return {
    fermato: o.fermato === true,
    modo: o.modo === 'azioni' ? 'azioni' : 'lettura',
    ...(typeof o.fermatoTs === 'number' ? { fermatoTs: o.fermatoTs } : {}),
    ...(typeof o.motivo === 'string' ? { motivo: o.motivo.slice(0, 120) } : {}),
  }
}
export function ferma(s: StatoSicurezza, ts: number, motivo = 'Arresto manuale'): StatoSicurezza { return { ...s, fermato: true, fermatoTs: ts, motivo } }
/** Unico modo di togliere l'arresto: una richiesta esplicita di Valerio. */
export function riprendi(s: StatoSicurezza): StatoSicurezza { const { fermatoTs: _t, motivo: _m, ...resto } = s; return { ...resto, fermato: false } }
export function impostaModo(s: StatoSicurezza, modo: ModoControllo): StatoSicurezza { return { ...s, modo } }

export type Consenso = { ok: true; scheda: boolean; motivo: string } | { ok: false; motivo: string }
/** Può il compagno compiere questa azione ADESSO? Arresto e sola lettura vincono su tutto; poi vale la politica del consenso. */
export function puoAgire(s: StatoSicurezza, a: Azione, permessi?: Permessi): Consenso {
  if (s.fermato) return { ok: false, motivo: 'Arresto attivo: il compagno non fa nulla finché non riprendi.' }
  if (a.tipo === 'lettura') return { ok: true, scheda: false, motivo: 'Sola lettura.' }
  if (s.modo === 'lettura') return { ok: false, motivo: 'Modalità sola lettura: il compagno guarda ma non tocca.' }
  const e: Esito = decidi(a, permessi)
  return { ok: true, scheda: e.esito === 'scheda', motivo: e.motivo }
}

const SCHEMI_OK = ['https:', 'http:']
const LOCALI = /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/
/** Solo http/https verso host pubblici; niente file:, javascript:, data:, credenziali nell'URL, rete locale. Ritorna l'URL normalizzato o null. */
export function urlSicuro(x: string): string | null {
  let u: URL
  try { u = new URL(x.trim()) } catch { return null }
  if (!SCHEMI_OK.includes(u.protocol)) return null
  if (u.username || u.password) return null
  if (LOCALI.test(u.hostname)) return null
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(u.hostname)) return null
  if (!u.hostname.includes('.')) return null
  return u.toString()
}
/** Le coordinate dello schermo devono stare dentro lo schermo: un click fuori è un errore, non si «aggiusta». */
export function puntoValido(p: { x: number; y: number }, schermo: { w: number; h: number }): boolean {
  return Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.y >= 0 && p.x < schermo.w && p.y < schermo.h
}
