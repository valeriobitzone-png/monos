// Atlas: giudizio sulla prova di resa reale (browser). Ultimo passo prima di APPROVED. Logica pura: i numeri arrivano da prove/atlas_resa.py.
// Non invento punteggi: ogni criterio ha una soglia scritta qui, e ciò che la prova NON misura è elencato in `NON_MISURATO`.

export interface Resa {
  erroriConsole: string[]
  colori: number
  areaNonSfondo: number
  overflow320: boolean
  axe: { regola: string; impatto: string | null }[]
  animazioniCss: number
  cambioFotogrammi: number
  ridotto: { animazioniCss: number; cambioFotogrammi: number }
}
export interface GiudizioResa { ok: boolean; bloccanti: string[]; avvisi: string[]; condizioni: string[] }

/** Cosa questa prova NON copre: va scritto nei limiti di ogni componente approvato. */
export const NON_MISURATO = [
  'Lettore di schermo reale (VoiceOver/NVDA): axe controlla le regole automatiche, non l\'esperienza d\'uso.',
  'Contrasto di colore nei temi di Monos: la prova usa lo sfondo di prova, non i token del prodotto.',
  'Prestazioni su GPU reale (Mac mini M4): il browser di prova usa WebGL software.',
  'Tocco su telefono vero e tastiera su ogni stato del componente.',
]
const anima = (a: number, f: number) => a > 0 || f > 0.001

export function giudicaResa(r: Resa): GiudizioResa {
  const bloccanti: string[] = [], avvisi: string[] = [], condizioni: string[] = []
  if (r.erroriConsole.length) bloccanti.push(`errori in console: ${r.erroriConsole.slice(0, 2).join(' | ')}`)
  if (r.colori < 3 || r.areaNonSfondo < 0.002) bloccanti.push('la resa è vuota o quasi (nessun contenuto visibile)')
  if (r.overflow320) bloccanti.push('scorrimento orizzontale a 320 px')
  const gravi = r.axe.filter(v => v.impatto === 'serious' || v.impatto === 'critical')
  if (gravi.length) bloccanti.push(`axe, violazioni gravi: ${gravi.map(v => v.regola).join(', ')}`)
  const lievi = r.axe.filter(v => !(v.impatto === 'serious' || v.impatto === 'critical'))
  if (lievi.length) avvisi.push(`axe, violazioni lievi: ${lievi.map(v => v.regola).join(', ')}`)
  if (anima(r.animazioniCss, r.cambioFotogrammi) && anima(r.ridotto.animazioniCss, r.ridotto.cambioFotogrammi)) {
    condizioni.push('anima anche con «riduci movimento»: si usa solo dietro il nostro guard (useRiduci), che lo ferma o lo sostituisce')
  }
  return { ok: bloccanti.length === 0, bloccanti, avvisi, condizioni }
}
