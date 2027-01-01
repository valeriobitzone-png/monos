import { locale } from '../i18n/lingua.ts'
// Monitor d'uso dei servizi, per MONOS, su questo dispositivo. Si contano solo cose misurate qui:
// richieste, errori, ripieghi, tempo dell'ultima risposta. I token sono una STIMA (caratteri ÷ 4); i limiti del servizio
// (quota, minuti, crediti) non li espone nessuno in modo uniforme: si scrivono «Non disponibile», mai inventati.
const CH = 'mono.uso.v1'
export interface UsoMonos { richieste: number; errori: number; ripieghi: number; ultimaMs: number; totaleMs: number; carIn: number; carOut: number; ultimoErrore: string; ts: number
  /** Misure vere, solo quando il servizio le dichiara: token mandati, token tornati, token letti dalla cache; caratteri prima del risparmio (per mostrare quanto si è tolto). */
  tokIn?: number; tokOut?: number; tokCache?: number; richiesteMisurate?: number; carPrima?: number }
export const nuovoUso = (): UsoMonos => ({ richieste: 0, errori: 0, ripieghi: 0, ultimaMs: 0, totaleMs: 0, carIn: 0, carOut: 0, ultimoErrore: '', ts: 0 })

export function leggiUso(): Record<string, UsoMonos> {
  try { const j = JSON.parse(localStorage.getItem(CH) || '{}'); return j && typeof j === 'object' ? j : {} } catch { return {} }
}
export interface Misura { ok: boolean; ms: number; carIn: number; carOut: number; ripiego?: boolean; errore?: string; tokIn?: number; tokOut?: number; tokCache?: number; carPrima?: number }
export function aggiungi(u: UsoMonos | undefined, x: Misura, ts: number): UsoMonos {
  const b = u ?? nuovoUso()
  return {
    richieste: b.richieste + 1, errori: b.errori + (x.ok ? 0 : 1), ripieghi: b.ripieghi + (x.ripiego ? 1 : 0),
    ultimaMs: Math.round(x.ms), totaleMs: b.totaleMs + (x.ok ? Math.round(x.ms) : 0), carIn: b.carIn + Math.max(0, x.carIn), carOut: b.carOut + Math.max(0, x.carOut),
    ultimoErrore: x.ok ? b.ultimoErrore : (x.errore ?? '').slice(0, 160), ts,
    tokIn: (b.tokIn ?? 0) + (x.tokIn ?? 0), tokOut: (b.tokOut ?? 0) + (x.tokOut ?? 0), tokCache: (b.tokCache ?? 0) + (x.tokCache ?? 0),
    richiesteMisurate: (b.richiesteMisurate ?? 0) + (x.tokIn !== undefined ? 1 : 0), carPrima: (b.carPrima ?? 0) + (x.carPrima ?? x.carIn),
  }
}
export function registraUso(monosId: string, x: Misura) {
  try { const t = leggiUso(); t[monosId] = aggiungi(t[monosId], x, Date.now()); localStorage.setItem(CH, JSON.stringify(t)); window.dispatchEvent(new Event('mono-uso')) } catch { /* archivio non disponibile */ }
}
export function azzeraUso(monosId: string) {
  try { const t = leggiUso(); delete t[monosId]; localStorage.setItem(CH, JSON.stringify(t)); window.dispatchEvent(new Event('mono-uso')) } catch { /* archivio non disponibile */ }
}
export interface Riepilogo { richieste: number; errori: number; ripieghi: number; ultima: string; media: string; token: string; limiti: string }
export function riepilogo(u: UsoMonos | undefined): Riepilogo {
  const b = u ?? nuovoUso()
  const ok = b.richieste - b.errori
  return {
    richieste: b.richieste, errori: b.errori, ripieghi: b.ripieghi,
    ultima: b.ultimaMs ? `${(b.ultimaMs / 1000).toFixed(1).replace('.', ',')} s` : '—',
    media: ok > 0 ? `${(b.totaleMs / ok / 1000).toFixed(1).replace('.', ',')} s` : '—',
    token: b.richiesteMisurate ? `Misurati · ${((b.tokIn ?? 0) + (b.tokOut ?? 0)).toLocaleString(locale())}${b.tokCache ? ` (di cui ${b.tokCache.toLocaleString(locale())} dalla cache)` : ''}` : b.richieste ? `Stima · circa ${Math.round((b.carIn + b.carOut) / 4).toLocaleString(locale())}` : '—',
    limiti: 'Non disponibile',
  }
}
