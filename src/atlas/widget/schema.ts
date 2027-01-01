// Grammatica `monos.inline-ui.v1`: un widget dentro un messaggio è JSON, mai codice.
// Lista chiusa di componenti, proprietà tipizzate, limiti di profondità e di nodi. Qualunque cosa fuori lista viene rifiutata (fail-closed).

export const SCHEMA = 'monos.inline-ui.v1' as const
export const LIMITI = { profondita: 5, nodi: 80, righe: 40, punti: 60, testo: 400, json: 24_000 } as const

export type Fonte = 'demo' | 'dato'
export type Dato = { etichetta: string; valore: number }
export type Azione = { id: string; tipo: 'imposta'; nodo: string; prop: string; valore: string | number | boolean } | { id: string; tipo: 'delta'; nodo: string; prop: string; passo: number }

export type Nodo = {
  componente: string
  id?: string
  props?: Record<string, unknown>
  figli?: Nodo[]
}
export type Widget = { schema: typeof SCHEMA; id: string; titolo?: string; fonte: Fonte; radice: Nodo }

type Tipo = 'testo' | 'numero' | 'booleano' | 'dati' | 'colonne' | 'righe' | 'nodiFlusso' | 'archi' | 'voci' | 'opzioni' | 'enum'
type Specifica = Record<string, { tipo: Tipo; valori?: readonly string[]; min?: number; max?: number }>

/** Cosa accetta ogni componente. Fuori da qui: rifiuto. */
export const COMPONENTI: Record<string, { props: Specifica; figli: boolean }> = {
  Carta: { props: { titolo: { tipo: 'testo' } }, figli: true },
  Pila: { props: { direzione: { tipo: 'enum', valori: ['colonna', 'riga'] } }, figli: true },
  Testo: { props: { testo: { tipo: 'testo' }, tono: { tipo: 'enum', valori: ['normale', 'secondario', 'forte'] } }, figli: false },
  Etichetta: { props: { testo: { tipo: 'testo' }, segno: { tipo: 'enum', valori: ['esempio', 'viva', 'attesa', 'errore', 'fatto'] } }, figli: false },
  Pulsante: { props: { etichetta: { tipo: 'testo' }, azione: { tipo: 'testo' }, premuto: { tipo: 'booleano' } }, figli: false },
  Tabella: { props: { colonne: { tipo: 'colonne' }, righe: { tipo: 'righe' } }, figli: false },
  GraficoBarre: { props: { dati: { tipo: 'dati' }, unita: { tipo: 'testo' }, max: { tipo: 'numero', min: 0, max: 1_000_000_000 } }, figli: false },
  GraficoLinea: { props: { dati: { tipo: 'dati' }, unita: { tipo: 'testo' } }, figli: false },
  Flusso: { props: { nodi: { tipo: 'nodiFlusso' }, archi: { tipo: 'archi' } }, figli: false },
  Cronologia: { props: { voci: { tipo: 'voci' } }, figli: false },
  Selettore: { props: { opzioni: { tipo: 'opzioni' }, valore: { tipo: 'testo' }, etichetta: { tipo: 'testo' } }, figli: false },
  Cursore: { props: { etichetta: { tipo: 'testo' }, valore: { tipo: 'numero' }, min: { tipo: 'numero' }, max: { tipo: 'numero' }, passo: { tipo: 'numero', min: 0 } }, figli: false },
}

const èOgg = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const èTesto = (x: unknown, max: number = LIMITI.testo): x is string => typeof x === 'string' && x.length <= max
const èNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e12
// niente URL, niente markup: il testo di un widget è solo testo
const PERICOLOSO = /<[a-z!/]|javascript:|data:|https?:\/\/|on\w+\s*=/i
const testoPulito = (x: unknown, max: number = LIMITI.testo): x is string => èTesto(x, max) && !PERICOLOSO.test(x)

function valoreValido(sp: Specifica[string], v: unknown): string | null {
  switch (sp.tipo) {
    case 'testo': return testoPulito(v) ? null : 'testo non valido (lungo, con markup o con URL)'
    case 'numero': return èNum(v) && (sp.min === undefined || v >= sp.min) && (sp.max === undefined || v <= sp.max) ? null : 'numero non valido'
    case 'booleano': return typeof v === 'boolean' ? null : 'deve essere vero o falso'
    case 'enum': return typeof v === 'string' && sp.valori!.includes(v) ? null : `valore ammesso: ${sp.valori!.join(', ')}`
    case 'dati': return Array.isArray(v) && v.length <= LIMITI.punti && v.every((d) => èOgg(d) && testoPulito(d.etichetta, 60) && èNum(d.valore)) ? null : 'dati: elenco di {etichetta, valore}'
    case 'colonne': return Array.isArray(v) && v.length >= 1 && v.length <= 8 && v.every((c) => testoPulito(c, 60)) ? null : 'colonne: elenco di testi'
    case 'righe': return Array.isArray(v) && v.length <= LIMITI.righe && v.every((r) => Array.isArray(r) && r.length <= 8 && r.every((c) => testoPulito(c, 80) || èNum(c))) ? null : 'righe: elenco di elenchi di testo o numero'
    case 'nodiFlusso': return Array.isArray(v) && v.length >= 1 && v.length <= 12 && v.every((n) => èOgg(n) && testoPulito(n.id, 24) && testoPulito(n.etichetta, 40)) ? null : 'nodi: elenco di {id, etichetta}'
    case 'archi': return Array.isArray(v) && v.length <= 24 && v.every((a) => èOgg(a) && testoPulito(a.da, 24) && testoPulito(a.a, 24)) ? null : 'archi: elenco di {da, a}'
    case 'voci': return Array.isArray(v) && v.length <= 20 && v.every((x) => èOgg(x) && testoPulito(x.quando, 40) && testoPulito(x.testo, 160)) ? null : 'voci: elenco di {quando, testo}'
    case 'opzioni': return Array.isArray(v) && v.length >= 1 && v.length <= 8 && v.every((o) => testoPulito(o, 40)) ? null : 'opzioni: elenco di testi'
  }
}

export type Esito<T> = { ok: true; valore: T } | { ok: false; errori: string[] }

/** Controlla un nodo (proprietà e figli) contando profondità e nodi. */
function nodo(n: unknown, prof: number, conta: { n: number }, ids: Set<string>, percorso: string, err: string[]) {
  if (prof > LIMITI.profondita) { err.push(`${percorso}: troppo profondo (massimo ${LIMITI.profondita})`); return }
  if (++conta.n > LIMITI.nodi) { if (conta.n === LIMITI.nodi + 1) err.push(`troppi nodi (massimo ${LIMITI.nodi})`); return }
  if (!èOgg(n)) { err.push(`${percorso}: nodo non valido`); return }
  const extra = Object.keys(n).filter((k) => !['componente', 'id', 'props', 'figli'].includes(k))
  if (extra.length) err.push(`${percorso}: campi non ammessi (${extra.join(', ')})`)
  const def = typeof n.componente === 'string' && Object.hasOwn(COMPONENTI, n.componente) ? COMPONENTI[n.componente] : null
  if (!def) { err.push(`${percorso}: componente fuori lista (${String(n.componente).slice(0, 30)})`); return }
  if (n.id !== undefined) {
    if (typeof n.id !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(n.id)) err.push(`${percorso}: id non valido`)
    else if (ids.has(n.id)) err.push(`${percorso}: id duplicato (${n.id})`)
    else ids.add(n.id)
  }
  if (n.props !== undefined) {
    if (!èOgg(n.props)) err.push(`${percorso}.props: deve essere un oggetto`)
    else for (const [k, v] of Object.entries(n.props)) {
      const sp = Object.hasOwn(def.props, k) ? def.props[k] : undefined
      if (!sp) { err.push(`${percorso}.props.${k}: proprietà non ammessa per ${n.componente}`); continue }
      const m = valoreValido(sp, v)
      if (m) err.push(`${percorso}.props.${k}: ${m}`)
    }
  }
  if (n.figli !== undefined) {
    if (!def.figli) err.push(`${percorso}: ${n.componente} non ha figli`)
    else if (!Array.isArray(n.figli) || n.figli.length > 24) err.push(`${percorso}.figli: elenco non valido`)
    else n.figli.forEach((f, i) => nodo(f, prof + 1, conta, ids, `${percorso}.figli[${i}]`, err))
  }
}

export function validaWidget(x: unknown): Esito<Widget> {
  const err: string[] = []
  if (!èOgg(x)) return { ok: false, errori: ['il widget deve essere un oggetto JSON'] }
  if (x.schema !== SCHEMA) err.push(`schema deve essere ${SCHEMA}`)
  if (typeof x.id !== 'string' || !/^[a-z][a-z0-9-]{2,47}$/.test(x.id)) err.push('id non valido (minuscole, cifre, trattini)')
  if (x.titolo !== undefined && !testoPulito(x.titolo, 120)) err.push('titolo non valido')
  if (x.fonte !== 'demo' && x.fonte !== 'dato') err.push('fonte deve essere "demo" o "dato": i dati d\'esempio si dichiarano')
  const extra = Object.keys(x).filter((k) => !['schema', 'id', 'titolo', 'fonte', 'radice'].includes(k))
  if (extra.length) err.push(`campi non ammessi: ${extra.join(', ')}`)
  nodo(x.radice, 1, { n: 0 }, new Set(), 'radice', err)
  return err.length ? { ok: false, errori: err } : { ok: true, valore: x as unknown as Widget }
}

export function leggiWidget(json: string): Esito<Widget> {
  if (json.length > LIMITI.json) return { ok: false, errori: ['widget troppo grande'] }
  let x: unknown
  try { x = JSON.parse(json) } catch { return { ok: false, errori: ['JSON non valido'] } }
  return validaWidget(x)
}

export function trova(r: Nodo, id: string): Nodo | null {
  if (r.id === id) return r
  for (const f of r.figli ?? []) { const t = trova(f, id); if (t) return t }
  return null
}
export function tutti(r: Nodo): Nodo[] { return [r, ...(r.figli ?? []).flatMap(tutti)] }

/** Arrotonda per eccesso a un numero «tondo» (1, 2, 2,5, 5, 10 per la potenza di dieci). */
export function tondo(x: number): number {
  if (x <= 0) return 1
  const e = 10 ** Math.floor(Math.log10(x))
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * e >= x - 1e-9) return m * e
  return 10 * e
}
/** Dominio di un grafico a barre: `max` se dichiarato, altrimenti il valore più alto con un po' d'aria, arrotondato. Così un'estensione si vede. */
export function dominio(dati: Dato[], max?: number): number { return max && max > 0 ? max : tondo(Math.max(1, ...dati.map((d) => d.valore)) * 1.25) }
