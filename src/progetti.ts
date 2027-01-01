import { STATI, type LavoroP, type StatoLavoro, type Priorita } from './lib/progetto.ts'

// I progetti veri, creati qui (o sul telefono) e visti anche nell'Ufficio: Project Wall e Galleria leggono da questo elenco.
// Dentro ci sono solo nomi, stati e responsabili: mai chiavi o credenziali.
export type Categoria = 'Hardware' | 'Software' | 'Design' | 'Ricerca'
export const CATEGORIE: Categoria[] = ['Hardware', 'Software', 'Design', 'Ricerca']

export interface LavoroV extends LavoroP { tipo: '3D' | 'Canvas' | 'Documento'; fattoIl?: number }
export interface ProgettoV { id: string; nome: string; categoria: Categoria; lavori: LavoroV[]; creato: number }

export const CHIAVE_PROGETTI = 'mono.progetti.v1'
export const MAX_PROGETTI = 24
export const MAX_LAVORI = 40
export const TIPI_LAVORO: LavoroV['tipo'][] = ['Documento', 'Canvas', '3D']

const idNuovo = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
export const nuovoIdProgetto = () => idNuovo('pr')
export const nuovoIdLavoro = () => idNuovo('lv')

const ok = <T extends string>(v: unknown, lista: readonly T[], def: T): T => (typeof v === 'string' && (lista as readonly string[]).includes(v) ? (v as T) : def)

function lavoriDa(grezzo: unknown): LavoroV[] {
  if (!Array.isArray(grezzo)) return []
  const visti = new Set<string>()
  const out: LavoroV[] = []
  for (const x of grezzo) {
    if (!x || typeof x !== 'object' || out.length >= MAX_LAVORI) continue
    const o = x as Record<string, unknown>
    if (typeof o.nome !== 'string' || !o.nome.trim()) continue
    let id = typeof o.id === 'string' && o.id ? o.id : nuovoIdLavoro()
    while (visti.has(id)) id += '-2'
    visti.add(id)
    const stato = ok<StatoLavoro>(o.stato, STATI.map((s) => s.id), 'da_fare')
    out.push({
      id, nome: o.nome.trim().slice(0, 60), stato,
      priorita: ok<Priorita>(o.priorita, ['alta', 'media', 'bassa'], 'media'),
      chi: typeof o.chi === 'string' && o.chi.trim() ? o.chi.trim().slice(0, 24) : 'Valerio',
      dopo: Array.isArray(o.dopo) ? o.dopo.filter((d): d is string => typeof d === 'string').slice(0, 8) : [],
      tipo: ok(o.tipo, TIPI_LAVORO, 'Documento'),
      ...(stato === 'fatto' && typeof o.fattoIl === 'number' && Number.isFinite(o.fattoIl) ? { fattoIl: o.fattoIl } : {}),
    })
  }
  // un lavoro non può aspettare se stesso né uno che non c'è più
  const ids = new Set(out.map((l) => l.id))
  return out.map((l) => ({ ...l, dopo: l.dopo.filter((d) => d !== l.id && ids.has(d)) }))
}

export function normalizzaProgetti(grezzo: unknown): ProgettoV[] {
  if (!Array.isArray(grezzo)) return []
  const visti = new Set<string>()
  const out: ProgettoV[] = []
  for (const x of grezzo) {
    if (!x || typeof x !== 'object' || out.length >= MAX_PROGETTI) continue
    const o = x as Record<string, unknown>
    if (typeof o.nome !== 'string' || !o.nome.trim()) continue
    let id = typeof o.id === 'string' && o.id ? o.id : nuovoIdProgetto()
    while (visti.has(id)) id += '-2'
    visti.add(id)
    out.push({
      id, nome: o.nome.trim().slice(0, 40), categoria: ok<Categoria>(o.categoria, CATEGORIE, 'Software'),
      lavori: lavoriDa(o.lavori), creato: typeof o.creato === 'number' && Number.isFinite(o.creato) ? o.creato : 0,
    })
  }
  return out
}

export function caricaProgetti(): ProgettoV[] {
  try { return normalizzaProgetti(JSON.parse(localStorage.getItem(CHIAVE_PROGETTI) || '[]')) } catch { return [] }
}
export function salvaProgetti(l: ProgettoV[]) {
  try { localStorage.setItem(CHIAVE_PROGETTI, JSON.stringify(l)) } catch { /* archivio non disponibile */ }
}

/** Un progetto è finito solo se ha almeno un lavoro e tutti i lavori sono «fatto». */
export const finito = (p: ProgettoV): boolean => p.lavori.length > 0 && p.lavori.every((l) => l.stato === 'fatto')

const ORDINE_PARETE = { 'In esecuzione': 0, 'Da fare': 1, 'Completato': 2 } as const

/** Le righe della Project Wall dell'Ufficio: ogni progetto con il suo stato vero, prima ciò che è in corso. Nessuna percentuale. */
export function righeParete(progetti: ProgettoV[]): { nome: string; stato: 'Da fare' | 'In esecuzione' | 'Completato' }[] {
  return progetti.map((p) => ({
    nome: p.nome,
    stato: finito(p) ? 'Completato' as const : p.lavori.some((l) => l.stato === 'in_corso' || l.stato === 'fatto') ? 'In esecuzione' as const : 'Da fare' as const,
  })).map((r, i) => ({ r, i })).sort((a, b) => ORDINE_PARETE[a.r.stato] - ORDINE_PARETE[b.r.stato] || a.i - b.i).map((x) => x.r)
}

const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic']
const giorno = (t: number) => { const d = new Date(t); return `${d.getDate()} ${MESI[d.getMonth()]}` }

/** La Galleria dell'Ufficio: solo i progetti finiti. Niente modelli o anteprime inventati: se non c'è un file vero, si mostra la scheda. */
export interface SchedaVetrina { lavori: { titolo: string; tipo: string; fatto: boolean }[]; totale: number }
export function vetrina(progetti: ProgettoV[]): { id: string; nome: string; categoria: Categoria; versione: ''; consegnato: string; origine: string; scheda: SchedaVetrina }[] {
  return progetti.filter(finito).map((p) => {
    const ultimo = Math.max(0, ...p.lavori.map((l) => l.fattoIl ?? 0))
    return {
      id: p.id, nome: p.nome, categoria: p.categoria, versione: '',
      consegnato: ultimo ? giorno(ultimo) : '', origine: `${p.lavori.length} ${p.lavori.length === 1 ? 'lavoro' : 'lavori'} completati`,
      // lo schermo dentro la capsula è il doppione della pagina del progetto: stesso nome, stessi lavori
      scheda: { lavori: p.lavori.slice(0, 5).map((w) => ({ titolo: String(w.nome || w.tipo || 'Lavoro').slice(0, 60), tipo: String(w.tipo || ''), fatto: w.stato === 'fatto' })), totale: p.lavori.length },
    }
  })
}
