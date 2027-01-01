// Agent Avatar Bridge: gli eventi VERI degli agenti (nucleo di Mono) diventano gesto, occhi ed etichetta del loro MONOS.
// Il compagno non pensa: rappresenta. Ogni subagente è un MONOS con la sua identità (dal roster): se non c'è, non si disegna nessun clone.
import type { Evento } from '../nucleo/registro.ts'
import type { Occhi } from '../monos.ts'
import type { Categoria, EventoReazione } from './reazioni.ts'

export type Posa = 'riposo' | 'parla' | 'saluto' | 'cammina' | 'ascolto' | 'pensa' | 'spalle' | 'lavora' | 'esulta'
export interface Rappresentazione {
  monosId: string
  categoria: Categoria
  posa: Posa
  occhi: Occhi
  /** Cosa mostrare accanto: testo vero dell'evento (compito, strumento, motivo). Mai inventato. */
  etichetta?: string
  /** Per la delega: l'altro MONOS coinvolto (identità propria, non un clone). */
  altroMonosId?: string
  /** La delega verso qualcuno che non è nel roster: nessun clone, solo la dichiarazione. */
  senzaMonos?: boolean
  priorita: number
}

export type TipoStrumento = 'legge' | 'modifica' | 'esegue' | 'altro'
/** Cosa sta facendo uno strumento, dal suo nome (come lo dichiara l'agente). */
export function tipoStrumento(nome: string): TipoStrumento {
  const n = nome.toLowerCase()
  if (/(^|\b)(read|grep|glob|search|cerca|leggi|ricerca|fetch|web|list|ls|find|apri)/.test(n)) return 'legge'
  if (/(^|\b)(edit|write|scrivi|modifica|patch|apply|salva|crea|notebook)/.test(n)) return 'modifica'
  if (/(bash|terminal|shell|esegui|run|exec|comando|test|build)/.test(n)) return 'esegue'
  return 'altro'
}

export function rappresenta(e: Evento, roster: { id: string; nome: string }[]): Rappresentazione | null {
  if (e.tipo === 'agente.stato' && e.stato) {
    const id = e.filo, t = e.testo?.slice(0, 80)
    switch (e.stato) {
      case 'lavora': return { monosId: id, categoria: 'agente.incarico', posa: 'lavora', occhi: 'curioso', etichetta: t, priorita: 35 }
      case 'pensa': return { monosId: id, categoria: 'agente.pensa', posa: 'pensa', occhi: 'curioso', priorita: 15 }
      case 'ascolta': return { monosId: id, categoria: 'agente.pensa', posa: 'ascolto', occhi: 'ascolto', priorita: 10 }
      case 'revisione': return { monosId: id, categoria: 'agente.pensa', posa: 'pensa', occhi: 'naturale', etichetta: 'Revisiona', priorita: 30 }
      case 'attende': return { monosId: id, categoria: 'agente.approvazione', posa: 'saluto', occhi: 'sorpreso', etichetta: t ?? 'Serve una tua decisione', priorita: 95 }
      case 'bloccato': return { monosId: id, categoria: 'agente.blocco', posa: 'riposo', occhi: 'infastidito', etichetta: t ?? 'Bloccato', priorita: 80 }
      case 'errore': return { monosId: id, categoria: 'agente.errore', posa: 'riposo', occhi: 'infastidito', etichetta: t ?? 'Errore', priorita: 85 }
      case 'finito': return { monosId: id, categoria: 'agente.fine', posa: 'esulta', occhi: 'felice', etichetta: t ?? 'Finito', priorita: 60 }
      default: return null
    }
  }
  if (e.tipo === 'agente.strumento' && e.testo) {
    const nome = e.testo.slice(0, 60)
    if (e.esito === 'errore') return { monosId: e.filo, categoria: 'agente.errore', posa: 'riposo', occhi: 'infastidito', etichetta: `${nome}: non riuscito`, priorita: 70 }
    if (e.esito === 'avvio') {
      const k = tipoStrumento(nome)
      return { monosId: e.filo, categoria: 'agente.strumento', posa: 'lavora', occhi: k === 'legge' ? 'curioso' : 'naturale', etichetta: k === 'legge' ? `Legge · ${nome}` : k === 'modifica' ? `Modifica · ${nome}` : nome, priorita: 25 }
    }
    return null
  }
  if (e.tipo === 'agente.passa' && e.verso) {
    const altro = roster.find((m) => m.id === e.verso)
    const consegna = e.modo === 'consegna'
    return { monosId: e.filo, categoria: consegna ? 'agente.consegna' : 'agente.subagente', posa: consegna ? 'saluto' : 'parla', occhi: 'naturale',
      etichetta: e.testo?.slice(0, 80) ?? (altro ? `${consegna ? 'Consegna a' : 'Passa a'} ${altro.nome}` : undefined),
      altroMonosId: altro?.id, senzaMonos: !altro, priorita: consegna ? 45 : 40 }
  }
  return null
}

export function comeReazione(r: Rappresentazione, ts: number): EventoReazione {
  return { categoria: r.categoria, ts, priorita: r.priorita, chiave: r.monosId, testo: r.etichetta }
}
