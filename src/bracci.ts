import { PRESET, presetDi } from './monos.ts'

// I bracci robotici dell'Ufficio, creati qui come i MONOS. A differenza dei MONOS non pensano con un provider: obbediscono a un
// decisore (il motore decisionale di MONO) che sceglie chi sposta cosa, e restano fuori dal passo di chi cammina.
export const DECISORI = [
  { id: 'motore', nome: 'Motore di MONO', nota: 'Sceglie da solo il braccio libero più vicino al lavoro.' },
  { id: 'guidato', nome: 'Al servizio di un MONOS', nota: 'Ha la precedenza sui passaggi e sui pezzi di quel MONOS.' },
] as const
export type DecisoreId = (typeof DECISORI)[number]['id']

export interface Braccio {
  id: string
  nome: string
  /** Colore: uno degli 11 preset (il modello del braccio ha un materiale per ognuno). */
  tuta: string
  decisore: DecisoreId
  /** Con `decisore: 'guidato'`: l'id del MONOS che serve. */
  guidatoDa?: string
  /** Cosa gli è permesso fare in scena. */
  puo: { sposta: boolean; presenta: boolean }
}

export const NUOVO_BRACCIO: Omit<Braccio, 'id'> = { nome: '', tuta: '#E6E3EE', decisore: 'motore', puo: { sposta: true, presenta: true } }
export const CHIAVE_BRACCI = 'mono.bracci.v1'
export const MAX_BRACCI = 6

export function nuovoIdBraccio(): string { return `b-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` }

export function normalizzaBracci(grezzo: unknown): Braccio[] {
  if (!Array.isArray(grezzo)) return []
  const visti = new Set<string>()
  const out: Braccio[] = []
  for (const x of grezzo) {
    if (!x || typeof x !== 'object' || out.length >= MAX_BRACCI) continue
    const o = x as Record<string, unknown>
    if (typeof o.nome !== 'string' || !o.nome.trim()) continue
    let id = typeof o.id === 'string' && o.id ? o.id : `b-${o.nome.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
    while (visti.has(id)) id += '-2'
    visti.add(id)
    const p = (o.puo && typeof o.puo === 'object' ? o.puo : {}) as Record<string, unknown>
    const guidato = o.decisore === 'guidato' && typeof o.guidatoDa === 'string' && o.guidatoDa
    out.push({
      id, nome: o.nome.trim().slice(0, 24),
      tuta: presetDi(typeof o.tuta === 'string' ? o.tuta : NUOVO_BRACCIO.tuta).hex,
      decisore: guidato ? 'guidato' : 'motore',
      ...(guidato ? { guidatoDa: o.guidatoDa as string } : {}),
      puo: { sposta: p.sposta !== false, presenta: p.presenta !== false },
    })
  }
  return out
}

export function caricaBracci(): Braccio[] {
  try { return normalizzaBracci(JSON.parse(localStorage.getItem(CHIAVE_BRACCI) || '[]')) } catch { return [] }
}
export function salvaBracci(l: Braccio[]) {
  try { localStorage.setItem(CHIAVE_BRACCI, JSON.stringify(l)) } catch { /* archivio non disponibile */ }
}
/** Id del preset del colore (per il materiale `braccio_<preset>` del modello). */
export const presetBraccio = (b: Pick<Braccio, 'tuta'>): string => presetDi(b.tuta).id
export { PRESET }
