// Dal widget della chat a un pannello 3D: il widget (JSON validato) diventa un elenco piatto di righe da disegnare su una tela.
// Una sola logica per la chat e per l'Ufficio: il pannello legge le stesse proprietà, con lo stesso stato. Niente codice, niente HTML.
import type { Nodo, Widget } from './schema.ts'

export type RigaScena =
  | { k: 'testo'; t: string; tono: 'normale' | 'secondario' | 'forte' }
  | { k: 'etichetta'; t: string; segno: string }
  | { k: 'barre'; dati: { etichetta: string; valore: number }[]; max: number; unita: string }
  | { k: 'linea'; dati: { etichetta: string; valore: number }[]; unita: string }
  | { k: 'tabella'; colonne: string[]; righe: (string | number)[][] }
  | { k: 'elenco'; titolo: string; voci: string[] }
  | { k: 'controllo'; t: string }
export interface ScenaWidget { v: 1; id: string; titolo: string; demo: boolean; rev: number; righe: RigaScena[]; omessi: number }
export const MAX_RIGHE_SCENA = 12

const s = (x: unknown, d = '') => (typeof x === 'string' ? x : d)
function giu(n: Nodo, out: RigaScena[]): void {
  const p = (n.props ?? {}) as Record<string, unknown>
  switch (n.componente) {
    case 'Carta': if (p.titolo) out.push({ k: 'testo', t: s(p.titolo), tono: 'forte' }); break
    case 'Testo': out.push({ k: 'testo', t: s(p.testo), tono: (['normale', 'secondario', 'forte'].includes(s(p.tono)) ? s(p.tono) : 'normale') as 'normale' }); break
    case 'Etichetta': out.push({ k: 'etichetta', t: s(p.testo), segno: s(p.segno, 'esempio') }); break
    case 'GraficoBarre': { const dati = (p.dati ?? []) as { etichetta: string; valore: number }[]; out.push({ k: 'barre', dati, max: typeof p.max === 'number' && p.max > 0 ? p.max : Math.max(1, ...dati.map((d) => d.valore)), unita: s(p.unita) }); break }
    case 'GraficoLinea': out.push({ k: 'linea', dati: (p.dati ?? []) as { etichetta: string; valore: number }[], unita: s(p.unita) }); break
    case 'Tabella': out.push({ k: 'tabella', colonne: (p.colonne ?? []) as string[], righe: (p.righe ?? []) as (string | number)[][] }); break
    case 'Flusso': out.push({ k: 'elenco', titolo: 'Flusso', voci: ((p.archi ?? []) as { da: string; a: string }[]).map((a) => `${a.da} → ${a.a}`) }); break
    case 'Cronologia': out.push({ k: 'elenco', titolo: 'Cronologia', voci: ((p.voci ?? []) as { quando: string; testo: string }[]).map((v) => `${v.quando} · ${v.testo}`) }); break
    case 'Selettore': out.push({ k: 'controllo', t: `${s(p.etichetta, 'Scelta')}: ${s(p.valore, '—')}` }); break
    case 'Cursore': out.push({ k: 'controllo', t: `${s(p.etichetta, 'Valore')}: ${typeof p.valore === 'number' ? p.valore : '—'}` }); break
    case 'Pulsante': out.push({ k: 'controllo', t: `[${s(p.etichetta, 'Pulsante')}]${p.premuto === true ? ' attivo' : ''}` }); break
  }
  for (const f of n.figli ?? []) giu(f, out)
}

/** Appiattisce il widget (nello stato attuale) in una scena disegnabile; `rev` è la revisione di chi lo porta, così il pannello sa che versione mostra. */
export function appiattisci(doc: Widget, rev = 0): ScenaWidget {
  const tutte: RigaScena[] = []
  giu(doc.radice, tutte)
  return { v: 1, id: doc.id, titolo: doc.titolo ?? 'Widget', demo: doc.fonte === 'demo', rev, righe: tutte.slice(0, MAX_RIGHE_SCENA), omessi: Math.max(0, tutte.length - MAX_RIGHE_SCENA) }
}
export const CHIAVE_PIN = 'mono.atlas.pin.v1'
