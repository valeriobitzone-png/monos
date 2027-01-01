import { locale } from '../i18n/lingua.ts'
// Nucleo del Tavolo 3D (Studio): è lui il protagonista dello Studio. Qui sta la logica pura, senza three.js, così si prova con node --test.
// Il modello vero vive in una scena a grafo; qui c'è lo STATO del tavolo (selezione, isolamento, trasparenza, esploso, sezione) e i calcoli
// che ne derivano (quote, controlli di pipeline, confronto di versioni). Il disegno lo fa Tavolo3D.tsx leggendo questo stato.

export type Vec3 = [number, number, number]
export interface Scatola { min: Vec3; max: Vec3 }

/** Una parte del modello. `ipotizzata`: non esiste nel file (mesh unica), l'ha suggerita il tavolo: si dice sempre. */
export interface Parte {
  id: string
  nome: string
  genitore: string | null
  scatola: Scatola
  triangoli: number
  materiali: number
  /** Bordi aperti (0 = chiusa). undefined = non calcolato. */
  bordiAperti?: number
  ipotizzata?: boolean
}

export type Asse = 'x' | 'y' | 'z'
export interface Sezione { attiva: boolean; asse: Asse; pos: number }   // pos: -1..1 lungo la scatola del modello

export interface StatoTavolo {
  selezione: string[]
  isolata: string | null
  nascoste: string[]
  /** 0 = pieno, 1 = quasi invisibile: vale per le parti NON selezionate quando c'è una selezione. */
  trasparenza: number
  esploso: number          // 0..1
  asseEsploso?: 'tutti' | 'x' | 'y' | 'z'   // come in Fusion «Manual Explode»: le parti si allargano da tutte le parti o lungo un solo asse
  sezione: Sezione
  /** Modifiche vere alla geometria: spostamento (unità del file) e scala uniforme di una parte. Si vedono sul tavolo, nelle quote e nell'esportazione. */
  modifiche: Record<string, Modifica>
}
export interface Modifica { sposta: Vec3; scala: number }

export const STATO_INIZIALE: StatoTavolo = { selezione: [], isolata: null, nascoste: [], trasparenza: 0.75, esploso: 0, sezione: { attiva: false, asse: 'y', pos: 0 }, modifiche: {} }

const limita = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, Number.isFinite(v) ? v : a))

/** Selezione: tocco semplice = una sola parte (o nessuna se tocchi la stessa); con `aggiungi` si compone. */
export function seleziona(s: StatoTavolo, id: string | null, aggiungi = false): StatoTavolo {
  if (id === null) return { ...s, selezione: [] }
  const c = s.selezione.includes(id)
  if (aggiungi) return { ...s, selezione: c ? s.selezione.filter((x) => x !== id) : [...s.selezione, id] }
  return { ...s, selezione: c && s.selezione.length === 1 ? [] : [id] }
}
export const isola = (s: StatoTavolo, id: string | null): StatoTavolo => ({ ...s, isolata: s.isolata === id ? null : id })
export const nascondi = (s: StatoTavolo, id: string): StatoTavolo => ({ ...s, nascoste: s.nascoste.includes(id) ? s.nascoste.filter((x) => x !== id) : [...s.nascoste, id] })
export const impostaAsseEsploso = (s: StatoTavolo, a: 'tutti' | 'x' | 'y' | 'z'): StatoTavolo => ({ ...s, asseEsploso: a })
export const impostaEsploso = (s: StatoTavolo, v: number): StatoTavolo => ({ ...s, esploso: limita(v) })
export const impostaTrasparenza = (s: StatoTavolo, v: number): StatoTavolo => ({ ...s, trasparenza: limita(v, 0, 0.95) })
export const impostaSezione = (s: StatoTavolo, p: Partial<Sezione>): StatoTavolo => ({ ...s, sezione: { ...s.sezione, ...p, pos: limita(p.pos ?? s.sezione.pos, -1, 1) } })

export function modifica(s: StatoTavolo, id: string, p: Partial<Modifica>): StatoTavolo {
  const m = s.modifiche[id] ?? { sposta: [0, 0, 0] as Vec3, scala: 1 }
  const n: Modifica = { sposta: p.sposta ?? m.sposta, scala: Math.max(0.05, Math.min(20, p.scala ?? m.scala)) }
  const nulla = n.scala === 1 && n.sposta.every((v) => v === 0)
  const resto = { ...s.modifiche }; if (nulla) delete resto[id]; else resto[id] = n
  return { ...s, modifiche: resto }
}
export const annullaModifiche = (s: StatoTavolo): StatoTavolo => ({ ...s, modifiche: {} })

export function discendenti(parti: Parte[], id: string): string[] {
  const out: string[] = []
  const visita = (x: string) => { for (const p of parti) if (p.genitore === x) { out.push(p.id); visita(p.id) } }
  visita(id)
  return out
}

/** Una parte è visibile se non è nascosta e, quando c'è un isolamento, se è la parte isolata o una sua discendente/ascendente. */
export function visibile(parti: Parte[], s: StatoTavolo, id: string): boolean {
  if (s.nascoste.includes(id)) return false
  if (!s.isolata) return true
  return id === s.isolata || discendenti(parti, s.isolata).includes(id) || discendenti(parti, id).includes(s.isolata)
}

/** Opacità di una parte: le non selezionate sfumano quando qualcosa è selezionato. */
export function opacita(s: StatoTavolo, id: string): number {
  if (s.selezione.length === 0) return 1
  return s.selezione.includes(id) ? 1 : 1 - s.trasparenza
}

export interface Nodo { parte: Parte; figli: Nodo[]; livello: number }
export function albero(parti: Parte[]): Nodo[] {
  const idx = new Set(parti.map((p) => p.id))
  const crea = (p: Parte, livello: number): Nodo => ({ parte: p, livello, figli: parti.filter((x) => x.genitore === p.id).map((x) => crea(x, livello + 1)) })
  return parti.filter((p) => p.genitore === null || !idx.has(p.genitore)).map((p) => crea(p, 0))
}

// ---- Quote ----
export const centro = (b: Scatola): Vec3 => [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2]
export const dimensioni = (b: Scatola): Vec3 => [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]]
export function unisci(bs: Scatola[]): Scatola {
  if (!bs.length) return { min: [0, 0, 0], max: [0, 0, 0] }
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity]
  for (const b of bs) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], b.min[i]); max[i] = Math.max(max[i], b.max[i]) }
  return { min, max }
}
/** Posizione del piano di sezione nello spazio del modello, da pos −1..1 sulla scatola. */
export function pianoSezione(b: Scatola, z: Sezione): number {
  const i = z.asse === 'x' ? 0 : z.asse === 'y' ? 1 : 2
  const c = (b.min[i] + b.max[i]) / 2, m = (b.max[i] - b.min[i]) / 2
  return c + z.pos * m
}
/** Formatta una misura. Il file glTF non porta l'unità: per convenzione 1 unità = 1 m, e il tavolo lo dichiara. */
export function misura(v: number, scalaMm = 1000): string {
  const mm = v * scalaMm
  if (Math.abs(mm) >= 1000) return `${(mm / 1000).toLocaleString(locale(), { maximumFractionDigits: 2 })} m`
  if (Math.abs(mm) >= 10) return `${mm.toLocaleString(locale(), { maximumFractionDigits: 1 })} mm`
  return `${mm.toLocaleString(locale(), { maximumFractionDigits: 2 })} mm`
}

// ---- Mesh unica: ricostruzione IPOTIZZATA ----
/** Un file con una sola mesh non dice di quali componenti è fatto. Il tavolo può solo proporre una divisione geometrica a fette, sempre marcata come ipotesi. */
export function ipotizzaParti(radice: Parte, n = 4, asse: Asse = 'y'): Parte[] {
  const i = asse === 'x' ? 0 : asse === 'y' ? 1 : 2
  const { min, max } = radice.scatola
  const passo = (max[i] - min[i]) / Math.max(1, n)
  return Array.from({ length: Math.max(1, n) }, (_, k) => {
    const a: Vec3 = [...min], b: Vec3 = [...max]
    a[i] = min[i] + passo * k; b[i] = min[i] + passo * (k + 1)
    return { id: `${radice.id}#ip${k + 1}`, nome: `Zona ${k + 1} (ipotesi)`, genitore: radice.id, scatola: { min: a, max: b }, triangoli: Math.round(radice.triangoli / Math.max(1, n)), materiali: radice.materiali, ipotizzata: true }
  })
}

// ---- Controlli di pipeline (reali, calcolati sul modello) ----
export type Pipeline = 'gioco' | 'stampa'
export interface Controllo { id: string; nome: string; esito: 'ok' | 'attenzione' | 'non-eseguito'; dettaglio: string }

/** Bordi aperti di una mesh: spigoli usati da un solo triangolo. 0 = chiusa (stampabile in modo solido). Posizioni quantizzate per saldare i vertici duplicati. */
export function bordiAperti(pos: ArrayLike<number>, indice?: ArrayLike<number>, quanto = 1e-5): number {
  const chiave = new Map<string, number>()
  const id = (i: number) => {
    const k = `${Math.round(pos[i * 3] / quanto)},${Math.round(pos[i * 3 + 1] / quanto)},${Math.round(pos[i * 3 + 2] / quanto)}`
    let v = chiave.get(k); if (v === undefined) { v = chiave.size; chiave.set(k, v) }
    return v
  }
  const n = indice ? indice.length : Math.floor(pos.length / 3)
  const spigoli = new Map<string, number>()
  for (let t = 0; t + 2 < n; t += 3) {
    const v = [0, 1, 2].map((j) => id(indice ? indice[t + j] : t + j))
    for (let j = 0; j < 3; j++) {
      const a = v[j], b = v[(j + 1) % 3]
      if (a === b) continue
      const k = a < b ? `${a}_${b}` : `${b}_${a}`
      spigoli.set(k, (spigoli.get(k) ?? 0) + 1)
    }
  }
  let aperti = 0
  for (const c of spigoli.values()) if (c !== 2) aperti++
  return aperti
}

export interface Analisi {
  spessore?: { min: number; p5: number; validi: number; campioni: number }
  sbalzi?: { percento: number; triangoliSbalzo: number }
  uv?: { mesh: number; conUv: number; senzaUv: number; fuoriRange: number; degeneri: number }
  lod?: { rapporto: number; prima: number; dopo: number }[]
}
export interface Misure { parti: number; triangoli: number; materiali: number; scatola: Scatola; bordiAperti?: number; analisi?: Analisi }
export function controlli(p: Pipeline, m: Misure): Controllo[] {
  const [dx, dy, dz] = dimensioni(m.scatola)
  const { uv, lod, spessore: sp, sbalzi: sb } = m.analisi ?? {}
  if (p === 'gioco') {
    const budget = 100_000
    return [
      { id: 'tri', nome: 'Triangoli', esito: m.triangoli <= budget ? 'ok' : 'attenzione', dettaglio: `${m.triangoli.toLocaleString(locale())} (soglia di lavoro ${budget.toLocaleString(locale())} per un oggetto di scena)` },
      { id: 'mat', nome: 'Materiali', esito: m.materiali <= 8 ? 'ok' : 'attenzione', dettaglio: `${m.materiali} (meno sono, meno chiamate di disegno)` },
      { id: 'parti', nome: 'Parti separate', esito: m.parti > 1 ? 'ok' : 'attenzione', dettaglio: m.parti > 1 ? `${m.parti} parti selezionabili` : 'Mesh unica: componenti non distinguibili' },
      uv === undefined
        ? { id: 'uv', nome: 'UV e texture', esito: 'non-eseguito', dettaglio: 'Premi «Analizza» per misurarle' }
        : { id: 'uv', nome: 'UV e texture', esito: uv.senzaUv === 0 && uv.degeneri === 0 ? 'ok' : 'attenzione', dettaglio: `${uv.conUv}/${uv.mesh} mesh con UV · ${Math.round(uv.fuoriRange * 100)}% fuori da 0–1 (ripetizione) · ${uv.degeneri} triangoli UV nulli` },
      lod === undefined
        ? { id: 'lod', nome: 'LOD', esito: 'non-eseguito', dettaglio: 'Premi «Analizza» per generarli' }
        : { id: 'lod', nome: 'LOD', esito: 'ok', dettaglio: lod.map((l) => `${Math.round(l.rapporto * 100)}% → ${l.dopo.toLocaleString(locale())} triangoli`).join(' · ') },
    ]
  }
  const chiusa = m.bordiAperti === undefined ? undefined : m.bordiAperti === 0
  return [
    { id: 'chiusa', nome: 'Mesh chiusa', esito: chiusa === undefined ? 'non-eseguito' : chiusa ? 'ok' : 'attenzione', dettaglio: chiusa === undefined ? 'Non calcolata' : chiusa ? 'Nessun bordo aperto' : `${m.bordiAperti} bordi aperti: lo slicer può fallire` },
    { id: 'ingombro', nome: 'Ingombro', esito: 'ok', dettaglio: `${misura(dx)} × ${misura(dy)} × ${misura(dz)} (1 unità = 1 m)` },
    sp === undefined
      ? { id: 'spessore', nome: 'Spessore minimo', esito: 'non-eseguito', dettaglio: 'Premi «Analizza» per misurarlo' }
      : { id: 'spessore', nome: 'Spessore minimo', esito: sp.validi === 0 ? 'non-eseguito' : sp.min * 1000 >= 0.8 ? 'ok' : 'attenzione', dettaglio: sp.validi === 0 ? 'Nessuna misura valida (mesh aperta?)' : `${misura(sp.min)} minimo, ${misura(sp.p5)} al 5° percentile · ${sp.validi}/${sp.campioni} campioni (soglia tipica FDM: 0,8 mm)` },
    sb === undefined
      ? { id: 'sbalzi', nome: 'Sbalzi e supporti', esito: 'non-eseguito', dettaglio: 'Premi «Analizza» per misurarli' }
      : { id: 'sbalzi', nome: 'Sbalzi e supporti', esito: sb.percento < 5 ? 'ok' : 'attenzione', dettaglio: `${sb.percento.toFixed(1)}% della superficie oltre 45° (${sb.triangoliSbalzo} triangoli): ${sb.percento < 5 ? 'pochi supporti' : 'servono supporti o un altro orientamento'}` },
  ]
}

// ---- Operazioni: cosa è davvero eseguito e cosa no ----
/** `reale`: eseguita e provata. `non-provato`: scritta ma mai provata sul dispositivo vero. `non-ancora`: non esiste. */
export interface Operazione { id: string; nome: string; esecuzione: 'reale' | 'non-provato' | 'non-ancora' }
export const OPERAZIONI: Operazione[] = [
  { id: 'orbita', nome: 'Ruotare e ingrandire', esecuzione: 'reale' },
  { id: 'seleziona', nome: 'Selezionare parti', esecuzione: 'reale' },
  { id: 'isola', nome: 'Isolare e rendere trasparente', esecuzione: 'reale' },
  { id: 'sezione', nome: 'Sezione con piano', esecuzione: 'reale' },
  { id: 'esploso', nome: 'Esploso e ricomposizione', esecuzione: 'reale' },
  { id: 'quote', nome: 'Quote dell’ingombro', esecuzione: 'reale' },
  { id: 'chiusa', nome: 'Controllo mesh chiusa', esecuzione: 'reale' },
  { id: 'spessore', nome: 'Spessore minimo (campionato)', esecuzione: 'reale' },
  { id: 'sbalzi', nome: 'Sbalzi per la stampa', esecuzione: 'reale' },
  { id: 'uv', nome: 'Controllo UV e texture', esecuzione: 'reale' },
  { id: 'lod', nome: 'LOD con meshoptimizer', esecuzione: 'reale' },
  { id: 'confronto', nome: 'Confronto fra versioni', esecuzione: 'reale' },
  { id: 'modifica', nome: 'Spostare e scalare parti', esecuzione: 'reale' },
  { id: 'esporta-glb', nome: 'Esportare .glb per Godot, Unity, Unreal', esecuzione: 'reale' },
  { id: 'esporta-stl', nome: 'Esportare .stl per lo slicer', esecuzione: 'reale' },
  { id: 'voce', nome: 'Comandi a parole e a voce', esecuzione: 'reale' },
  { id: 'mani', nome: 'Mani e Quest 3 (WebXR)', esecuzione: 'non-provato' },
  { id: 'motori', nome: 'Invio diretto al motore o allo slicer', esecuzione: 'non-ancora' },
  { id: 'rifare', nome: 'Rifare la geometria (modellazione vera)', esecuzione: 'non-ancora' },
]

// ---- Confronto fra versioni ----
export interface Differenza { aggiunte: string[]; rimosse: string[]; cambiate: { nome: string; cosa: string }[]; uguali: number }
export function confronta(a: Parte[], b: Parte[], tolleranza = 1e-4): Differenza {
  const nomi = (l: Parte[]) => new Map(l.filter((p) => !p.ipotizzata).map((p) => [p.nome, p]))
  const A = nomi(a), B = nomi(b)
  const agg: string[] = [], ri: string[] = [], ca: { nome: string; cosa: string }[] = []
  let uguali = 0
  for (const [n, pb] of B) {
    const pa = A.get(n)
    if (!pa) { agg.push(n); continue }
    const da = dimensioni(pa.scatola), db = dimensioni(pb.scatola)
    const mov = Math.max(...[0, 1, 2].map((i) => Math.abs(centro(pa.scatola)[i] - centro(pb.scatola)[i])))
    const cosa: string[] = []
    if (Math.max(...[0, 1, 2].map((i) => Math.abs(da[i] - db[i]))) > tolleranza) cosa.push(`dimensioni ${da.map((v) => misura(v)).join('×')} → ${db.map((v) => misura(v)).join('×')}`)
    if (mov > tolleranza) cosa.push(`spostata di ${misura(mov)}`)
    if (pa.triangoli !== pb.triangoli) cosa.push(`triangoli ${pa.triangoli} → ${pb.triangoli}`)
    cosa.length ? ca.push({ nome: n, cosa: cosa.join('; ') }) : uguali++
  }
  for (const n of A.keys()) if (!B.has(n)) ri.push(n)
  return { aggiunte: agg, rimosse: ri, cambiate: ca, uguali }
}

/** Testo per chiedere una modifica a un MONOS: contiene SOLO ciò che il tavolo sa (parti scelte, misure), niente invenzioni. */
export function richiestaModifica(nomeModello: string, parti: Parte[], sel: string[], testo: string): string {
  const scelte = parti.filter((p) => sel.includes(p.id))
  const riga = scelte.length
    ? scelte.map((p) => `- ${p.nome}${p.ipotizzata ? ' (ipotesi del tavolo)' : ''}: ${dimensioni(p.scatola).map((v) => misura(v)).join(' × ')}, ${p.triangoli} triangoli`).join('\n')
    : '- nessuna parte selezionata (riguarda tutto il modello)'
  return `Modello: ${nomeModello}\nParti:\n${riga}\n\nRichiesta: ${testo.trim() || '…'}`
}

// ---- Comandi a parole (scritti o dettati) ----
export type Comando =
  | { t: 'esploso'; v: number } | { t: 'ricomponi' } | { t: 'deseleziona' } | { t: 'trasparenza'; v: number }
  | { t: 'seleziona' | 'isola' | 'nascondi'; id: string; nome: string }
  | { t: 'sezione'; attiva: boolean; asse?: Asse; pos?: number }
  | { t: 'vista'; v: 'iso' | 'fronte' | 'alto' | 'lato' }
  | { t: 'scala'; id: string; nome: string; v: number } | { t: 'sposta'; id: string; nome: string; asse: Asse; v: number }

const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9.,% +-]/g, ' ').replace(/\s+/g, ' ').trim()
const num = (t: string): number | null => { const m = t.match(/(-?\d+(?:[.,]\d+)?)/); return m ? Number(m[1].replace(',', '.')) : null }
const UNITA: Record<string, number> = { mm: 0.001, millimetri: 0.001, cm: 0.01, centimetri: 0.01, m: 1, metri: 1, metro: 1 }

/** Trova la parte nominata nella frase (nome più lungo che compare). */
export function trovaParte(parti: Parte[], frase: string): Parte | null {
  const f = norm(frase)
  let best: Parte | null = null
  for (const p of parti) { const n = norm(p.nome.replace(/\(.*?\)/g, '')); if (n && f.includes(n) && (!best || n.length > norm(best.nome.replace(/\(.*?\)/g, '')).length)) best = p }
  return best
}

/** Capisce una frase breve in italiano e la trasforma in UN comando del tavolo; se non capisce restituisce null (il tavolo non indovina). */
export function interpretaComando(testo: string, parti: Parte[]): Comando | null {
  const t = norm(testo); if (!t) return null
  if (/\b(ricompon|rimett|reset|azzera|come prima)/.test(t)) return { t: 'ricomponi' }
  if (/\b(deselezion|nessuna selezione)/.test(t)) return { t: 'deseleziona' }
  const v = /\b(alto|dall alto|sopra)\b/.test(t) ? 'alto' : /\b(fronte|davanti|frontale)\b/.test(t) ? 'fronte' : /\b(lato|laterale)\b/.test(t) ? 'lato' : /\b(prospettiva|isometric)/.test(t) ? 'iso' : null
  if (v && /\b(vista|guarda|mostra|inquadra|da)\b/.test(t)) return { t: 'vista', v }
  if (/\b(esplod|esploso|scompon|apri tutto|separa)/.test(t)) { const n = num(t); return { t: 'esploso', v: n === null ? 1 : Math.max(0, Math.min(1, n > 1 ? n / 100 : n)) } }
  if (/\b(trasparen)/.test(t)) { const n = num(t); return { t: 'trasparenza', v: n === null ? 0.75 : Math.max(0, Math.min(0.95, n > 1 ? n / 100 : n)) } }
  if (/\bsezion/.test(t)) {
    if (/\b(togli|chiudi|spegni|disattiva|rimuovi)/.test(t)) return { t: 'sezione', attiva: false }
    const asse: Asse | undefined = /\basse x\b|\bx\b/.test(t) ? 'x' : /\basse z\b|\bz\b/.test(t) ? 'z' : /\basse y\b|\by\b|\balto\b|\borizzontal/.test(t) ? 'y' : undefined
    const n = num(t.replace(/\b[xyz]\b/g, ''))
    return { t: 'sezione', attiva: true, asse, pos: n === null ? undefined : Math.max(-1, Math.min(1, n > 1 || n < -1 ? n / 100 : n)) }
  }
  const p = trovaParte(parti, t)
  if (p) {
    const base = { id: p.id, nome: p.nome }
    if (/\b(isola|isolami|solo)\b/.test(t)) return { t: 'isola', ...base }
    if (/\b(nascond|togli|rimuovi)/.test(t)) return { t: 'nascondi', ...base }
    if (/\b(scala|ingrand|rimpicc|riduc)/.test(t)) {
      const n = num(t); if (n === null) return null
      const f = /%/.test(t) ? n / 100 : /\bx\b|volte/.test(t) ? n : n > 10 ? n / 100 : n
      return { t: 'scala', ...base, v: f }
    }
    if (/\b(sposta|muovi|alza|abbassa|avvicina|allontana)/.test(t)) {
      const n = num(t); if (n === null) return null
      const un = Object.keys(UNITA).find((u) => new RegExp(`\\b${u}\\b`).test(t)) ?? 'mm'
      let d = n * UNITA[un]
      if (/\babbassa\b/.test(t)) d = -Math.abs(d)
      const asse: Asse = /\b(alza|abbassa)\b/.test(t) ? 'y' : /\basse x\b|\bx\b/.test(t) ? 'x' : /\basse z\b|\bz\b/.test(t) ? 'z' : 'x'
      return { t: 'sposta', ...base, asse, v: d }
    }
    if (/\b(seleziona|scegli|prendi|mostra|evidenzia)/.test(t)) return { t: 'seleziona', ...base }
  }
  return null
}

/** Applica un comando allo stato. `vista` va girata alla scena (camera), non è stato del tavolo. */
export function eseguiComando(s: StatoTavolo, c: Comando): { stato: StatoTavolo; vista?: 'iso' | 'fronte' | 'alto' | 'lato'; frase: string } {
  switch (c.t) {
    case 'esploso': return { stato: impostaEsploso(s, c.v), frase: `Esploso al ${Math.round(c.v * 100)}%` }
    case 'ricomponi': return { stato: { ...STATO_INIZIALE }, frase: 'Tutto ricomposto' }
    case 'deseleziona': return { stato: seleziona(s, null), frase: 'Selezione tolta' }
    case 'trasparenza': return { stato: impostaTrasparenza(s, c.v), frase: `Trasparenza al ${Math.round(c.v * 100)}%` }
    case 'seleziona': return { stato: { ...s, selezione: [c.id] }, frase: `Scelta: ${c.nome}` }
    case 'isola': return { stato: isola(s, c.id), frase: `Isolata: ${c.nome}` }
    case 'nascondi': return { stato: nascondi(s, c.id), frase: `${c.nome}: nascosta o mostrata` }
    case 'sezione': return { stato: impostaSezione(s, { attiva: c.attiva, ...(c.asse ? { asse: c.asse } : {}), ...(c.pos !== undefined ? { pos: c.pos } : {}) }), frase: c.attiva ? 'Sezione attiva' : 'Sezione tolta' }
    case 'vista': return { stato: s, vista: c.v, frase: `Vista: ${c.v}` }
    case 'scala': return { stato: modifica(s, c.id, { scala: (s.modifiche[c.id]?.scala ?? 1) * c.v }), frase: `${c.nome}: scala ×${c.v}` }
    case 'sposta': { const m = s.modifiche[c.id]?.sposta ?? [0, 0, 0]; const n: Vec3 = [...m]; n[c.asse === 'x' ? 0 : c.asse === 'y' ? 1 : 2] += c.v; return { stato: modifica(s, c.id, { sposta: n }), frase: `${c.nome}: spostata di ${misura(Math.abs(c.v))}` } }
  }
}
