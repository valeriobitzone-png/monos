import type { StatoAgente } from '../nucleo/registro.ts'
// L'Inbox unica: una sola lista, sei categorie. Ogni voce viene da un fatto vero (una richiesta, un agente fermo, un messaggio, un problema di collegamento).
// Le richieste sono ancora d'esempio e dicono di esserlo. Revisioni e risultati arriveranno dal Project Wall.
import { nomeDaId } from './ufficio.ts'

export type CategoriaInbox = 'approvazioni' | 'blocchi' | 'revisioni' | 'risultati' | 'messaggi' | 'avvisi'
export const CATEGORIE_INBOX: { id: CategoriaInbox; nome: string; vuoto: string }[] = [
  { id: 'approvazioni', nome: 'Approvazioni', vuoto: 'Nessuna richiesta di consenso.' },
  { id: 'blocchi', nome: 'Blocchi', vuoto: 'Nessun MONOS fermo.' },
  { id: 'revisioni', nome: 'Revisioni', vuoto: 'Le modifiche da controllare arriveranno dai progetti.' },
  { id: 'risultati', nome: 'Risultati', vuoto: 'I lavori conclusi e verificati compariranno qui.' },
  { id: 'messaggi', nome: 'Messaggi', vuoto: 'Nessuna risposta nuova dai MONOS.' },
  { id: 'avvisi', nome: 'Avvisi', vuoto: 'Nessun problema di collegamento.' },
]

export interface VoceInbox {
  id: string
  categoria: CategoriaInbox
  titolo: string
  dettaglio: string
  quando?: number
  esempio?: boolean
  /** Dove porta il clic. */
  vai: { tipo: 'richiesta'; id: string } | { tipo: 'chat'; monosId: string } | { tipo: 'impostazioni' }
}

export interface DatiInbox {
  richieste: { id: string; cosa: string; chi: string; cambia: string; scade: number }[]
  agenti: Record<string, { stato: StatoAgente; compito: string; ts: number }>
  conversazioni: Record<string, { ruolo: 'utente' | 'monos'; testo: string; id?: string }[]>
  /** Ciò che hai già visto, per filo: una volta visto non torna. */
  letti?: Record<string, { verso: string; ts: number }>
  monos: { id: string; nome: string }[]
  collegamento: { stato: string; messaggio: string }
  sincronia: { attiva: boolean; collegato: boolean; errore: string; inCoda: number }
}

export function costruisciInbox(d: DatiInbox): VoceInbox[] {
  const nomi = new Map(d.monos.map((m) => [m.id, m.nome]))
  const nome = (id: string) => nomi.get(id) ?? nomeDaId(id)
  const out: VoceInbox[] = []
  for (const r of d.richieste) out.push({ id: `r-${r.id}`, categoria: 'approvazioni', titolo: r.cosa, dettaglio: `${r.chi} · ${r.cambia}`, quando: r.scade, esempio: true, vai: { tipo: 'richiesta', id: r.id } })
  for (const [id, a] of Object.entries(d.agenti)) {
    if (a.stato === 'attende' && (d.letti?.[id]?.ts ?? 0) < a.ts) out.push({ id: `n-${id}`, categoria: 'approvazioni', titolo: `${nome(id)} ha una novità per te`, dettaglio: a.compito || 'Aspetta una tua decisione.', quando: a.ts, vai: { tipo: 'chat', monosId: id } })
    if (a.stato === 'errore' || a.stato === 'bloccato') out.push({ id: `b-${id}`, categoria: 'blocchi', titolo: `${nome(id)} si è fermato`, dettaglio: a.compito || (a.stato === 'bloccato' ? 'È bloccato.' : 'Nessuna risposta.'), quando: a.ts, vai: { tipo: 'chat', monosId: id } })
  }
  for (const [filo, msgs] of Object.entries(d.conversazioni)) {
    const ultimo = msgs[msgs.length - 1]
    if (!ultimo || ultimo.ruolo !== 'monos') continue
    if (ultimo.id && d.letti?.[filo]?.verso === ultimo.id) continue   // già visto (anche da un altro dispositivo)
    const id = filo.split('|')[0]
    out.push({ id: `m-${filo}`, categoria: 'messaggi', titolo: nome(id), dettaglio: ultimo.testo.replace(/\s+/g, ' ').slice(0, 140), vai: { tipo: 'chat', monosId: id } })
  }
  if (d.collegamento.stato === 'errore') out.push({ id: 'a-mac', categoria: 'avvisi', titolo: 'Il Mac non risponde', dettaglio: d.collegamento.messaggio, vai: { tipo: 'impostazioni' } })
  if (d.sincronia.attiva && !d.sincronia.collegato && d.sincronia.errore) out.push({ id: 'a-sync', categoria: 'avvisi', titolo: 'Le chat non si sincronizzano', dettaglio: d.sincronia.errore, vai: { tipo: 'impostazioni' } })
  if (d.sincronia.inCoda > 0) out.push({ id: 'a-coda', categoria: 'avvisi', titolo: `${d.sincronia.inCoda} messaggi in attesa di invio`, dettaglio: 'Partono appena il collegamento torna.', vai: { tipo: 'impostazioni' } })
  return out
}

/** Quante voci chiedono qualcosa a te adesso (il numero sulla barra): consensi e blocchi. */
export const daFare = (v: VoceInbox[]) => v.filter((x) => x.categoria === 'approvazioni' || x.categoria === 'blocchi').length
