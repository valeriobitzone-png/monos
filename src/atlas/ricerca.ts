// Atlas: ricerca nel catalogo, sempre locale e senza rete. Testo con BM25 (come l'FTS del catalogo SQLite) più qualche sinonimo italiano→inglese,
// poi un punteggio con i pesi del mandato. REGOLA: nessun numero inventato. Un criterio non misurato non entra nel punteggio e abbassa la «confidenza».
import type { StatoAudit } from './stati.ts'

export interface VoceCatalogo {
  id: string; nome: string; descrizione: string; categoria: string; usi: string; stile: string[]; stato: StatoAudit
  licenza: string | null; versione: string | null; peso: number | null; motivo: string; condizioni: string[]
  a11y: { axeViolazioni: number; axePassate: number; overflow320: boolean } | null
}
export interface Risultato { voce: VoceCatalogo; punteggio: number; confidenza: number; testo: number; perche: string[] }

const VUOTE = new Set(['il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'una', 'di', 'a', 'da', 'in', 'con', 'su', 'per', 'tra', 'fra', 'e', 'o', 'che', 'del', 'della', 'dei', 'delle', 'mi', 'fammi', 'fai', 'voglio', 'vorrei', 'the', 'a', 'an', 'of', 'for', 'to', 'and', 'with', 'in'])
const SINONIMI: Record<string, string[]> = {
  grafico: ['chart'], grafici: ['chart'], barre: ['bar', 'chart'], linee: ['line', 'chart'], serie: ['chart', 'timeseries'], tabella: ['table', 'data-table'], tabelle: ['table'],
  schema: ['diagram'], flusso: ['diagram', 'flow'], diagramma: ['diagram'], icone: ['icons', 'icon'], icona: ['icon'], animazione: ['motion', 'animated'], animazioni: ['motion'],
  bordo: ['border'], luce: ['glow', 'beam'], bagliore: ['glow'], voce: ['voice'], microfono: ['voice', 'microphone'], metallo: ['metal'], vetro: ['glass'], satinato: ['metal', 'glass'],
  pulsante: ['button'], bottone: ['button'], tela: ['canvas'], disegno: ['canvas', 'sketch'], schizzo: ['sketch', 'rough'], attesa: ['loading', 'status'], pensa: ['thinking'], ragiona: ['thinking'],
  agente: ['agent', 'bot'], avatar: ['avatar', 'bot'], immagine: ['image'], immagini: ['image'], video: ['video', 'motion'], tre: ['3d'], trascina: ['drag', 'draggable'], trascinabile: ['drag'],
}
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const stem = (w: string) => (w.length > 4 ? w.replace(/(?:i|e|o|a|he|ghe)$/, '') : w)
export function parole(testo: string): string[] {
  const base = norm(testo).split(/[^a-z0-9+#]+/).filter(w => w.length > 1 && !VUOTE.has(w))
  const out: string[] = []
  for (const w of base) { out.push(stem(w)); for (const s of SINONIMI[w] ?? []) out.push(stem(s)) }
  return out
}
const campi = (v: VoceCatalogo) => [...parole(v.nome), ...parole(v.nome), ...parole(v.nome), ...parole(v.categoria), ...parole(v.categoria), ...parole(v.usi), ...parole(v.usi), ...v.stile.flatMap(parole), ...v.stile.flatMap(parole), ...parole(v.descrizione)]

const K1 = 1.4, B = 0.75
/** BM25 su tutte le voci; restituisce un punteggio di testo per id, normalizzato 0..1 sul migliore. */
export function bm25(voci: VoceCatalogo[], richiesta: string): Map<string, { s: number; termini: string[] }> {
  const q = [...new Set(parole(richiesta))]
  const docs = voci.map(v => ({ v, t: campi(v) }))
  const N = docs.length || 1, medio = docs.reduce((a, d) => a + d.t.length, 0) / N || 1
  const df = new Map<string, number>()
  for (const d of docs) for (const w of new Set(d.t)) df.set(w, (df.get(w) ?? 0) + 1)
  const out = new Map<string, { s: number; termini: string[] }>()
  let max = 0
  for (const d of docs) {
    const tf = new Map<string, number>(); for (const w of d.t) tf.set(w, (tf.get(w) ?? 0) + 1)
    let s = 0; const hit: string[] = []
    for (const w of q) {
      const f = tf.get(w); if (!f) continue
      const idf = Math.log(1 + (N - (df.get(w) ?? 0) + 0.5) / ((df.get(w) ?? 0) + 0.5))
      s += idf * (f * (K1 + 1)) / (f + K1 * (1 - B + B * d.t.length / medio)); hit.push(w)
    }
    if (s > 0) { out.set(d.v.id, { s, termini: hit }); max = Math.max(max, s) }
  }
  for (const [k, x] of out) out.set(k, { ...x, s: x.s / max })
  return out
}

/** Pesi del mandato: 0.25 semantica + 0.20 resa visiva + 0.15 UX/accessibilità + 0.15 prestazioni + 0.10 modificabilità + 0.10 stabilità + 0.05 riuso. */
export const PESI = { semantica: 0.25, visiva: 0.20, ux: 0.15, prestazioni: 0.15, modificabilita: 0.10, stabilita: 0.10, riuso: 0.05 } as const

export interface Opzioni { solo?: StatoAudit[]; stile?: string[]; max?: number }
export function cerca(voci: VoceCatalogo[], richiesta: string, o: Opzioni = {}): Risultato[] {
  const ammessi = o.solo ?? ['APPROVED']
  const pool = voci.filter(v => ammessi.includes(v.stato))
  const t = bm25(pool, richiesta)
  const stile = (o.stile ?? []).map(norm)
  const ris: Risultato[] = []
  for (const v of pool) {
    const x = t.get(v.id); if (!x) continue
    const misure: [number, number][] = [[PESI.semantica, x.s]]
    const perche = [`corrisponde a: ${x.termini.join(', ')}`]
    if (stile.length) { const m = stile.filter(s => v.stile.map(norm).includes(s)).length / stile.length; misure.push([PESI.visiva, m]); perche.push(m ? `stile: ${stile.filter(s => v.stile.map(norm).includes(s)).join(', ')}` : 'stile richiesto non coperto') }
    if (v.a11y) { const ux = v.a11y.overflow320 ? 0 : Math.max(0, 1 - v.a11y.axeViolazioni / 3); misure.push([PESI.ux, ux]); perche.push(v.a11y.axeViolazioni ? `axe: ${v.a11y.axeViolazioni} violazioni` : 'axe: nessuna violazione') }
    if (v.peso != null) { const p = Math.min(1, Math.max(0, 1 - Math.log10(Math.max(v.peso, 2e4) / 2e4) / Math.log10(1e6 / 2e4))); misure.push([PESI.prestazioni, p]); perche.push(`pacchetto ${(v.peso / 1024).toFixed(0)} KB`) }
    const peso = misure.reduce((a, [w]) => a + w, 0)
    ris.push({ voce: v, testo: x.s, punteggio: misure.reduce((a, [w, val]) => a + w * val, 0) / peso, confidenza: peso, perche })
  }
  return ris.sort((a, b) => b.punteggio - a.punteggio || b.confidenza - a.confidenza || a.voce.nome.localeCompare(b.voce.nome)).slice(0, o.max ?? 10)
}

/** «Perché hai scelto quel componente?»: risposta con i dati veri. Se un candidato è stato escluso dal catalogo (BLOCKED, non approvato) lo dice con il motivo. */
export function spiega(voci: VoceCatalogo[], richiesta: string, o: Opzioni = {}): string {
  const r = cerca(voci, richiesta, o)
  if (!r.length) {
    const fuori = cerca(voci, richiesta, { solo: ['BLOCKED', 'DISCOVERED', 'SECURITY_CHECKED'], max: 3 })
    return `Nessun componente APPROVED corrisponde.${fuori.length ? ' Fuori catalogo: ' + fuori.map(f => `${f.voce.nome} (${f.voce.stato}${f.voce.stato === 'BLOCKED' ? ': ' + f.voce.motivo : ''})`).join('; ') : ''}`
  }
  const [a, ...resto] = r
  const cond = a.voce.condizioni.length ? ` Condizioni d'uso: ${a.voce.condizioni.join('; ')}.` : ''
  const alt = resto.slice(0, 2).map(x => `${x.voce.nome} (punteggio ${x.punteggio.toFixed(2)}${x.voce.peso && a.voce.peso && x.voce.peso > a.voce.peso ? ', più pesante' : ''})`).join(', ')
  return `Ho scelto ${a.voce.nome} ${a.voce.versione ?? ''} (${a.voce.licenza}): ${a.perche.join('; ')}. Punteggio ${a.punteggio.toFixed(2)} con confidenza ${a.confidenza.toFixed(2)} (i criteri non misurati non contano).${alt ? ` Alternative: ${alt}.` : ''}${cond}`
}
