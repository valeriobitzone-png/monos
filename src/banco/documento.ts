// Documento 3D universale (Studio): UN documento per progetto, versionato, con identità persistente delle parti.
// Qui sta solo la logica pura (si prova con node --test). Conserva sorgenti, gerarchia, trasformazioni, parametri, giunti, materiali,
// provenienza, azioni, prove e conversioni. Non finge conversioni senza perdita: ogni passaggio di formato dichiara cosa si perde.

export type Vec3 = [number, number, number]
export type Formato = 'step' | 'glb' | 'gltf' | 'stl' | '3mf' | 'obj' | 'usd' | 'urdf' | 'replicad'
export type OrigineSorgente = 'cad' | 'generato' | 'importato' | 'codice'
export type Valore = number | string | boolean

export interface Sorgente {
  id: string
  formato: Formato
  nome: string
  origine: OrigineSorgente
  /** Impronta del contenuto (FNV-1a a 64 bit su testo canonico o byte): serve a riconoscere un file uguale, NON è una firma. */
  impronta: string
  byte: number
  /** Geometria esatta (BREP/parametrica): solo qui si può esportare STEP con quote vere. Una mesh non lo è mai. */
  esatta: boolean
  provider?: string
  ts: number
}

export interface Trasformazione { pos: Vec3; rot: Vec3; scala: Vec3 }   // rot: gradi, ordine XYZ
export const IDENTITA: Trasformazione = { pos: [0, 0, 0], rot: [0, 0, 0], scala: [1, 1, 1] }

export interface ParteDoc {
  /** Identità persistente: non cambia con rinomina, spostamento o riesportazione. */
  id: string
  nome: string
  genitore: string | null
  sorgente: string | null
  /** Nome del nodo nel file di origine, per ritrovarla a ogni importazione. */
  nodo?: string
  trasf: Trasformazione
  materiale?: string
  parametri?: Record<string, Valore>
  quote?: Record<string, number>
  /** Non esiste nel file (mesh unica): l'ha suggerita il programma. Si dice sempre. */
  ipotizzata?: boolean
}

export type TipoGiunto = 'fisso' | 'rotoidale' | 'prismatico'
export interface Giunto { id: string; tipo: TipoGiunto; a: string; b: string; asse?: Vec3; limiti?: [number, number] }
export interface Materiale { id: string; nome: string; colore?: string; metallico?: number; ruvidezza?: number }

export interface Stato { parti: ParteDoc[]; giunti: Giunto[]; materiali: Materiale[] }

export type AzioneDoc =
  | { tipo: 'crea' }
  | { tipo: 'aggiungi-parte'; parte: ParteDoc }
  | { tipo: 'rimuovi-parte'; id: string }
  | { tipo: 'rinomina'; id: string; nome: string }
  | { tipo: 'trasforma'; id: string; trasf: Partial<Trasformazione>; posa?: boolean }
  | { tipo: 'imposta-parametro'; id: string; nome: string; valore: Valore }
  | { tipo: 'imposta-quota'; id: string; nome: string; valore: number }
  | { tipo: 'materiale'; id: string; materiale: string }
  | { tipo: 'giunto'; giunto: Giunto }
  | { tipo: 'sostituisci-sorgente'; id: string; sorgente: string }

export interface Versione {
  n: number
  ts: number
  autore: string
  nota: string
  azione: AzioneDoc
  stato: Stato
  impronta: string
}

export type EsitoProva = 'ok' | 'fallito' | 'incerto'
export interface Prova { id: string; tipo: 'validazione' | 'misura' | 'test' | 'verifica'; esito: EsitoProva; dettaglio: string; versione: number; ts: number }
export interface Conversione { da: Formato; a: Formato; versione: number; perde: string[]; sorgenteOut?: string; ts: number }

export interface Documento {
  id: string
  nome: string
  creato: number
  sorgenti: Sorgente[]
  versioni: Versione[]
  /** Indice della versione corrente (annulla/ripristina spostano questo indice, non cancellano). */
  corrente: number
  prove: Prova[]
  conversioni: Conversione[]
}

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T

/** FNV-1a 64 bit, su testo. Sincrono e senza dipendenze: basta per riconoscere duplicati, non per sicurezza. */
export function impronta(dati: string | Uint8Array): string {
  let h = 0xcbf29ce484222325n
  const p = 0x100000001b3n
  const b = typeof dati === 'string' ? new TextEncoder().encode(dati) : dati
  for (let i = 0; i < b.length; i++) { h ^= BigInt(b[i]!); h = (h * p) & 0xffffffffffffffffn }
  return h.toString(16).padStart(16, '0')
}

function canonico(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(canonico).join(',')}]`
  if (x && typeof x === 'object') return `{${Object.keys(x as object).sort().map((k) => `${JSON.stringify(k)}:${canonico((x as Record<string, unknown>)[k])}`).join(',')}}`
  return JSON.stringify(x)
}

let contatore = 0
export const nuovoId = (prefisso: string): string => `${prefisso}-${Date.now().toString(36)}${(contatore++).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`

export function creaDocumento(nome: string, autore = 'utente', ts = Date.now()): Documento {
  const stato: Stato = { parti: [], giunti: [], materiali: [] }
  return {
    id: nuovoId('doc'), nome, creato: ts, sorgenti: [], prove: [], conversioni: [], corrente: 0,
    versioni: [{ n: 0, ts, autore, nota: 'Documento creato', azione: { tipo: 'crea' }, stato, impronta: impronta(canonico(stato)) }],
  }
}

export const statoCorrente = (d: Documento): Stato => d.versioni[d.corrente]!.stato
export const parteDi = (d: Documento, id: string): ParteDoc | undefined => statoCorrente(d).parti.find((p) => p.id === id)

export function figli(s: Stato, id: string): string[] {
  const out: string[] = []
  const vai = (x: string) => { for (const p of s.parti) if (p.genitore === x) { out.push(p.id); vai(p.id) } }
  vai(id)
  return out
}

export function aggiungiSorgente(d: Documento, s: Omit<Sorgente, 'id' | 'ts'> & { id?: string; ts?: number }): { doc: Documento; sorgente: Sorgente } {
  const esistente = d.sorgenti.find((x) => x.impronta === s.impronta && x.formato === s.formato)
  if (esistente) return { doc: d, sorgente: esistente }   // stesso contenuto: nessun doppione
  const sorgente: Sorgente = { ...s, id: s.id ?? nuovoId('src'), ts: s.ts ?? Date.now() }
  return { doc: { ...d, sorgenti: [...d.sorgenti, sorgente] }, sorgente }
}

export class ErroreDocumento extends Error {}

function applicaAlloStato(s: Stato, a: AzioneDoc): Stato {
  const n = clone(s)
  const trova = (id: string) => { const p = n.parti.find((x) => x.id === id); if (!p) throw new ErroreDocumento(`Parte inesistente: ${id}`); return p }
  switch (a.tipo) {
    case 'crea': return n
    case 'aggiungi-parte': {
      if (n.parti.some((p) => p.id === a.parte.id)) throw new ErroreDocumento(`Parte già presente: ${a.parte.id}`)
      if (a.parte.genitore && !n.parti.some((p) => p.id === a.parte.genitore)) throw new ErroreDocumento(`Genitore inesistente: ${a.parte.genitore}`)
      n.parti.push(clone(a.parte)); return n
    }
    case 'rimuovi-parte': {
      trova(a.id)
      const via = new Set([a.id, ...figli(n, a.id)])
      n.parti = n.parti.filter((p) => !via.has(p.id))
      n.giunti = n.giunti.filter((g) => !via.has(g.a) && !via.has(g.b))
      return n
    }
    case 'rinomina': { if (!a.nome.trim()) throw new ErroreDocumento('Nome vuoto'); trova(a.id).nome = a.nome.trim(); return n }
    case 'trasforma': {
      const p = trova(a.id)
      if (a.posa === false && p.parametri && Object.keys(p.parametri).length) throw new ErroreDocumento('Una parte parametrica si modifica con i parametri, non spostandola')
      p.trasf = { ...p.trasf, ...clone(a.trasf) }
      for (const v of [p.trasf.pos, p.trasf.rot, p.trasf.scala]) if (v.some((x) => !Number.isFinite(x))) throw new ErroreDocumento('Trasformazione non valida')
      if (p.trasf.scala.some((x) => x <= 0)) throw new ErroreDocumento('La scala deve essere positiva')
      return n
    }
    case 'imposta-parametro': { const p = trova(a.id); if (!p.parametri || !(a.nome in p.parametri)) throw new ErroreDocumento(`Parametro inesistente: ${a.nome}`); p.parametri[a.nome] = a.valore; return n }
    case 'imposta-quota': {
      const p = trova(a.id)
      if (!Number.isFinite(a.valore) || a.valore <= 0) throw new ErroreDocumento('La quota deve essere un numero positivo')
      p.quote = { ...(p.quote ?? {}), [a.nome]: a.valore }; return n
    }
    case 'materiale': { trova(a.id).materiale = a.materiale; return n }
    case 'giunto': {
      trova(a.giunto.a); trova(a.giunto.b)
      if (a.giunto.a === a.giunto.b) throw new ErroreDocumento('Un giunto collega due parti diverse')
      n.giunti = [...n.giunti.filter((g) => g.id !== a.giunto.id), clone(a.giunto)]; return n
    }
    case 'sostituisci-sorgente': { trova(a.id).sorgente = a.sorgente; return n }
  }
}

/** Applica un'azione e crea una nuova versione. Se si era tornati indietro, il ramo scartato viene tolto (come in ogni editor). */
export function applica(d: Documento, azione: AzioneDoc, autore = 'utente', nota = '', ts = Date.now()): Documento {
  const stato = applicaAlloStato(statoCorrente(d), azione)
  const tenute = d.versioni.slice(0, d.corrente + 1)
  const v: Versione = { n: tenute.length, ts, autore, nota: nota || descrivi(azione), azione, stato, impronta: impronta(canonico(stato)) }
  return { ...d, versioni: [...tenute, v], corrente: tenute.length }
}

export const puoAnnullare = (d: Documento): boolean => d.corrente > 0
export const puoRipristinare = (d: Documento): boolean => d.corrente < d.versioni.length - 1
export const annulla = (d: Documento): Documento => (puoAnnullare(d) ? { ...d, corrente: d.corrente - 1 } : d)
export const ripristina = (d: Documento): Documento => (puoRipristinare(d) ? { ...d, corrente: d.corrente + 1 } : d)

export function descrivi(a: AzioneDoc): string {
  switch (a.tipo) {
    case 'crea': return 'Documento creato'
    case 'aggiungi-parte': return `Aggiunta la parte «${a.parte.nome}»`
    case 'rimuovi-parte': return 'Parte rimossa'
    case 'rinomina': return `Parte rinominata «${a.nome}»`
    case 'trasforma': return a.posa ? 'Parte posizionata' : 'Parte trasformata'
    case 'imposta-parametro': return `Parametro ${a.nome} = ${String(a.valore)}`
    case 'imposta-quota': return `Quota ${a.nome} = ${a.valore}`
    case 'materiale': return 'Materiale cambiato'
    case 'giunto': return 'Giunto aggiunto'
    case 'sostituisci-sorgente': return 'Sorgente sostituita'
  }
}

export function registraProva(d: Documento, p: Omit<Prova, 'id' | 'versione' | 'ts'> & { ts?: number }): Documento {
  return { ...d, prove: [...d.prove, { ...p, id: nuovoId('prova'), versione: d.corrente, ts: p.ts ?? Date.now() }] }
}

// ── conversioni: cosa si perde davvero passando da un formato all'altro ──
const MESH: Formato[] = ['glb', 'gltf', 'stl', '3mf', 'obj']
export interface EsitoConversione { possibile: boolean; perde: string[]; nota: string }

export function valutaConversione(da: Formato, a: Formato, sorgenteEsatta: boolean): EsitoConversione {
  if (da === a) return { possibile: true, perde: [], nota: 'Stesso formato.' }
  if (a === 'step') {
    return sorgenteEsatta
      ? { possibile: true, perde: [], nota: 'La sorgente è esatta: lo STEP si riesporta dal modello parametrico.' }
      : { possibile: false, perde: [], nota: 'Una mesh non contiene superfici esatte né quote: non si ricostruisce uno STEP preciso da un GLB o da uno STL.' }
  }
  if (da === 'step' || da === 'replicad') {
    if (a === 'replicad') return { possibile: false, perde: [], nota: 'Lo script parametrico non si ricava da uno STEP.' }
    const perde = ['parametri', 'quote nominate', 'storia delle feature', 'superfici esatte (diventano triangoli)']
    if (a === 'stl') perde.push('colori e materiali', 'gerarchia delle parti')
    return { possibile: true, perde, nota: 'La tessellazione è una copia approssimata: non si torna indietro.' }
  }
  if (MESH.includes(da) && MESH.includes(a)) {
    const perde: string[] = []
    if (da === 'glb' || da === 'gltf') perde.push('animazioni e scheletro')
    if ((da === 'glb' || da === 'gltf') && (a === 'stl')) perde.push('colori e materiali', 'gerarchia delle parti', 'texture')
    if (a === 'obj' && (da === 'glb' || da === 'gltf')) perde.push('scheletro', 'animazioni')
    if (da === 'stl') perde.push('niente da perdere, ma STL non ha materiali né parti da conservare')
    return { possibile: true, perde, nota: 'Conversione tra mesh: la forma resta, cambia ciò che il formato sa descrivere.' }
  }
  if (a === 'urdf' || a === 'usd') return { possibile: true, perde: ['dipende dal convertitore usato'], nota: 'Formato per scenari specifici: da verificare caso per caso.' }
  return { possibile: false, perde: [], nota: 'Conversione non prevista.' }
}

export function registraConversione(d: Documento, da: Formato, a: Formato, sorgenteOut?: string, ts = Date.now()): { doc: Documento; esito: EsitoConversione } {
  const sorgenteEsatta = d.sorgenti.some((s) => s.esatta)
  const esito = valutaConversione(da, a, sorgenteEsatta)
  if (!esito.possibile) return { doc: d, esito }
  return { doc: { ...d, conversioni: [...d.conversioni, { da, a, versione: d.corrente, perde: esito.perde, sorgenteOut, ts }] }, esito }
}

export const haSorgenteEsatta = (d: Documento): boolean => d.sorgenti.some((s) => s.esatta)

/** Serializzazione stabile (ordine delle chiavi fisso): due salvataggi dello stesso documento sono identici byte per byte. */
export const serializza = (d: Documento): string => canonico(d)
export function deserializza(testo: string): Documento {
  const d = JSON.parse(testo) as Documento
  if (!d || typeof d.id !== 'string' || !Array.isArray(d.versioni) || !d.versioni.length || typeof d.corrente !== 'number' || d.corrente < 0 || d.corrente >= d.versioni.length) throw new ErroreDocumento('Documento non valido')
  for (const v of d.versioni) if (!v.stato || !Array.isArray(v.stato.parti)) throw new ErroreDocumento('Versione non valida')
  return d
}

/** Controlli di coerenza del documento: gerarchia senza cicli, id unici, giunti su parti esistenti. */
export function verifica(d: Documento): string[] {
  const s = statoCorrente(d)
  const problemi: string[] = []
  const ids = new Set<string>()
  for (const p of s.parti) { if (ids.has(p.id)) problemi.push(`Id doppio: ${p.id}`); ids.add(p.id) }
  for (const p of s.parti) {
    if (p.genitore && !ids.has(p.genitore)) problemi.push(`${p.nome}: genitore inesistente`)
    let c: string | null = p.genitore; let passi = 0
    while (c && passi++ < 10_000) { if (c === p.id) { problemi.push(`${p.nome}: ciclo nella gerarchia`); break }; c = s.parti.find((x) => x.id === c)?.genitore ?? null }
    if (p.sorgente && !d.sorgenti.some((x) => x.id === p.sorgente)) problemi.push(`${p.nome}: sorgente inesistente`)
  }
  for (const g of s.giunti) if (!ids.has(g.a) || !ids.has(g.b)) problemi.push(`Giunto ${g.id}: parte inesistente`)
  return problemi
}
