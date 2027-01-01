// Il dizionario: chiave = testo italiano così com'è nell'interfaccia (spazi ridotti, numeri sostituiti da {n}),
// valore = traduzioni nell'ordine di TRADOTTE (en, zh, hi, es, fr). Un testo non presente resta in italiano.
import { TRADOTTE, type LinguaId } from './lingua.ts'

/** `esatti`: frase intera → traduzione. `modelli`: frasi con un pezzo libero «{x}» (un nome che non si traduce): «Consenti {x}». */
export interface Dizionario { esatti: Map<string, string>; modelli: { re: RegExp; t: string }[]; size: number }
export const dizionarioVuoto = (): Dizionario => ({ esatti: new Map(), modelli: [], size: 0 })
const escapa = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const NUMERO = /\d+(?:[.,]\d+)*/g

/** Spazi ridotti e numeri sostituiti da {n}: «scade tra 12 min» e «scade tra 40 min» sono la stessa frase. */
export function normalizza(testo: string): { chiave: string; numeri: string[] } {
  const numeri: string[] = []
  const chiave = testo.replace(/\s+/g, ' ').trim().replace(NUMERO, (m) => { numeri.push(m); return '{n}' })
  return { chiave, numeri }
}
const rimetti = (modello: string, numeri: string[]): string => { let i = 0; return modello.replace(/\{n\}/g, () => numeri[i++] ?? '') }

/** I testi si traducono a pezzi separati da « · » o da «\n»: ogni pezzo ha la sua voce nel dizionario. */
const SEPARATORE = /(\s·\s)/

export function traduci(testo: string, d: Dizionario): string {
  const dritto = cerca(testo, d)
  if (dritto !== null) return dritto
  if (SEPARATORE.test(testo)) {
    let cambiato = false
    const pezzi = testo.split(SEPARATORE).map((p) => { if (SEPARATORE.test(p) && p.length <= 3) return p; const t = cerca(p, d); if (t !== null) { cambiato = true; return t } return p })
    if (cambiato) return pezzi.join('')
  }
  return testo
}
function cerca(testo: string, d: Dizionario): string | null {
  const { chiave, numeri } = normalizza(testo)
  if (!chiave || !/\p{L}/u.test(chiave)) return null
  let t = d.esatti.get(chiave)
  if (t === undefined) {
    for (const m of d.modelli) { const r = m.re.exec(chiave); if (r) { let k = 0; t = m.t.replace(/\{x\}/g, () => r[++k] ?? ''); break } }
    if (t === undefined) return null
  }
  // si conservano gli spazi di testa e di coda del testo originale (React li mette fra elementi)
  const testa = /^\s*/.exec(testo)?.[0] ?? '', coda = /\s*$/.exec(testo)?.[0] ?? ''
  return testa + rimetti(t, numeri) + coda
}

export type Testi = Record<string, string[]>
export function dizionarioDa(testi: Testi, lingua: LinguaId): Dizionario {
  const i = TRADOTTE.indexOf(lingua)
  const d = dizionarioVuoto()
  if (i < 0) return d
  for (const [it, tr] of Object.entries(testi)) {
    const t = tr[i]; if (!t) continue
    if (it.includes('{x}')) d.modelli.push({ re: new RegExp('^' + it.split('{x}').map(escapa).join('(.+?)') + '$'), t })
    else d.esatti.set(it, t)
  }
  d.size = d.esatti.size + d.modelli.length
  return d
}

const cache = new Map<LinguaId, Dizionario>()
/** Carica il dizionario di una lingua (un solo file per tutte: si legge quando serve la prima volta). */
export async function caricaDizionario(lingua: LinguaId): Promise<Dizionario> {
  if (lingua === 'it') return dizionarioVuoto()
  const c = cache.get(lingua); if (c) return c
  const testi = (await import('./testi.ts')).TESTI
  const d = dizionarioDa(testi, lingua)
  cache.set(lingua, d)
  return d
}
