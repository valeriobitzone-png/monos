// Gli agenti dell'Ufficio 3D scrivono nello stesso registro dei MONOS (filo `<id agente>|-`, stato `agente.stato`).
// Nel Workspace non sono MONOS: si vedono in sola lettura. Il nome si ricava dall'id («r1.nikla» → «Nikla»).
import type { Messaggio } from './hermes.ts'
import type { StatoDi } from '../nucleo/registro.ts'

export function nomeDaId(id: string): string {
  const base = id.includes('.') ? id.slice(id.lastIndexOf('.') + 1) : id
  const pulito = base.replace(/[-_]+/g, ' ').trim()
  return pulito ? pulito.charAt(0).toUpperCase() + pulito.slice(1) : id
}

export interface AgenteUfficio { id: string; nome: string; messaggi: number }

/** Gli id che non sono MONOS del Workspace ma hanno una conversazione o uno stato nel registro. */
export function agentiUfficio(monosIds: string[], conversazioni: Record<string, Messaggio[]>, agenti: Record<string, StatoDi>): AgenteUfficio[] {
  const noti = new Set(monosIds)
  const visti = new Map<string, number>()
  for (const [filo, m] of Object.entries(conversazioni)) {
    if (!filo.endsWith('|-')) continue
    const id = filo.slice(0, -2)
    if (!noti.has(id) && m.length) visti.set(id, m.length)
  }
  for (const id of Object.keys(agenti)) if (!noti.has(id) && !visti.has(id)) visti.set(id, 0)
  return [...visti.entries()].map(([id, messaggi]) => ({ id, nome: nomeDaId(id), messaggi })).sort((a, b) => a.nome.localeCompare(b.nome, 'it'))
}
