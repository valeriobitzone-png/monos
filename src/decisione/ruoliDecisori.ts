// Quale decisore usare per ciascun ruolo di Monos (Cognitive Core, bracci, visione). Non sceglie per nome o per fama: sceglie tra
// quelli collegati sul Mac in base alle PROVE (stesso banco per tutti, `confronta`), con requisiti per ruolo. Se nessuno li soddisfa
// resta il decisore a regole, sempre disponibile. I decisori che mandano lo stato fuori dal Mac contano solo con il consenso esplicito.
import type { InfoAdattatore } from './adattatori/comune.ts'
import type { RigaConfronto } from './adattatori/registro.ts'

export type RuoloDecisore = 'cognitive-core' | 'bracci' | 'visione'
export interface Requisiti { descrizione: string; soloLocale: boolean; serveVisione: boolean; accuratezzaMin: number; robustezzaMin: number; p95MaxMs: number }
export const REQUISITI: Record<RuoloDecisore, Requisiti> = {
  'cognitive-core': { descrizione: 'giudizio su scelte complesse: conta l\'accuratezza e la stabilità rispetto all\'ordine delle opzioni', soloLocale: false, serveVisione: false, accuratezzaMin: 0.7, robustezzaMin: 0.85, p95MaxMs: 5000 },
  bracci: { descrizione: 'scelte rapide e ripetute: locale e veloce', soloLocale: true, serveVisione: false, accuratezzaMin: 0.7, robustezzaMin: 0.85, p95MaxMs: 500 },
  visione: { descrizione: 'sceglie guardando immagini: deve accettarle', soloLocale: false, serveVisione: true, accuratezzaMin: 0.7, robustezzaMin: 0.85, p95MaxMs: 8000 },
}
/** Decisori che sappiamo accettare immagini (dichiarato dal loro adattatore). */
const CON_VISIONE = new Set(['thx-02'])

export interface Scelto { id: string | null; nome: string; motivo: string }
/** `righe` viene da `confronta`; `info` descrive gli adattatori (locale/nuvola); `consensoNuvola` è il consenso esplicito dell'utente. */
export function sceglieDecisore(ruolo: RuoloDecisore, righe: RigaConfronto[], info: InfoAdattatore[], consensoNuvola = false): Scelto {
  const q = REQUISITI[ruolo]
  const candidati = righe.flatMap((r) => {
    const i = info.find((x) => x.nome === r.nome)
    if (!i || !r.misura) return []
    if (q.soloLocale && i.esecuzione !== 'locale') return []
    if (i.esecuzione === 'nuvola' && !consensoNuvola) return []
    if (q.serveVisione && !CON_VISIONE.has(i.id)) return []
    const m = r.misura
    if (m.accuratezza < q.accuratezzaMin || m.robustezzaOrdine < q.robustezzaMin || m.p95ms > q.p95MaxMs) return []
    return [{ i, m }]
  })
  if (!candidati.length) return { id: null, nome: 'decisore a regole', motivo: 'nessun modello collegato supera le prove per questo ruolo' }
  candidati.sort((a, b) => b.m.accuratezza - a.m.accuratezza || b.m.robustezzaOrdine - a.m.robustezzaOrdine || a.m.p95ms - b.m.p95ms)
  const v = candidati[0]
  return { id: v.i.id, nome: v.i.nome, motivo: `accuratezza ${Math.round(v.m.accuratezza * 100)}%, p95 ${Math.round(v.m.p95ms)} ms sul banco di prova` }
}
