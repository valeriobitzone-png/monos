// Atlas: stati di audit con transizione in avanti, mai indietro da soli. Qualunque errore porta a BLOCKED con il motivo.
// L'identità di un componente comprende il commit: se cambia il commit o la versione, l'approvazione decade e si riparte.

export const PERCORSO = [
  'DISCOVERED', 'LICENSE_ROOT_VERIFIED', 'ITEM_SOURCE_VERIFIED', 'RUNTIME_CLOSURE_MIT_VERIFIED',
  'ASSETS_MIT_VERIFIED', 'SECURITY_CHECKED', 'A11Y_VISUAL_CHECKED', 'APPROVED',
] as const
export type StatoAudit = typeof PERCORSO[number] | 'BLOCKED'

export interface Candidato {
  id: string
  stato: StatoAudit
  motivoBlocco?: string
  /** Commit o versione pinnata: fa parte dell'identità. */
  commit: string | null
  versione: string | null
}

export const identita = (c: Pick<Candidato, 'id' | 'commit' | 'versione'>) => `${c.id}@${c.commit ?? c.versione ?? 'non-pinnato'}`

const indice = (s: StatoAudit) => PERCORSO.indexOf(s as typeof PERCORSO[number])

/** Un passo alla volta: da uno stato si può andare solo al successivo. Saltare passi è vietato. */
export function avanza(c: Candidato, verso: typeof PERCORSO[number]): Candidato {
  if (c.stato === 'BLOCKED') throw new Error(`«${c.id}» è BLOCKED (${c.motivoBlocco ?? 'senza motivo'}): non si sblocca da sola`)
  if (!c.commit && !c.versione) throw new Error(`«${c.id}» non è pinnato a un commit o a una versione: non si avanza`)
  if (indice(verso) !== indice(c.stato) + 1) throw new Error(`Passo non consentito: ${c.stato} → ${verso}`)
  return { ...c, stato: verso }
}

export function bloccaCon(c: Candidato, motivo: string): Candidato {
  if (!motivo.trim()) throw new Error('Un blocco senza motivo non è ammesso')
  return { ...c, stato: 'BLOCKED', motivoBlocco: motivo }
}

/** Se commit o versione cambiano, l'approvazione decade: si riparte da DISCOVERED (il nuovo è un «nuovo candidato»). */
export function aggiorna(c: Candidato, nuovo: { commit: string | null; versione: string | null }): Candidato {
  if (nuovo.commit === c.commit && nuovo.versione === c.versione) return c
  return { id: c.id, stato: 'DISCOVERED', commit: nuovo.commit, versione: nuovo.versione }
}

export const eApprovato = (c: Candidato) => c.stato === 'APPROVED'
/** Si propone o si esporta solo ciò che è APPROVED. Tutto il resto resta nel catalogo come descrizione e link. */
export const installabile = eApprovato
