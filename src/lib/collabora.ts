// Collabora: un MONOS passa davvero un lavoro a un altro. Il primo lo prepara con la sua intelligenza, il secondo lo rivede con la SUA:
// due chiamate vere, ciascuna nel filo di chat del proprio MONOS, più gli eventi di passaggio nel registro (l'Ufficio fa muovere il collega solo per questi).
// Niente risposta finta: se uno dei due non è collegato, non parte nulla e si dice quale.
import { leggiStato, azioni, chiaveChat } from '../stato.ts'
import { connessione } from './collega.ts'
import { chiaveDi } from './chiavi.ts'
import { chatPunto } from './provider.ts'
import { sistemaMonos } from './utente.ts'
import type { Messaggio } from './hermes.ts'
import type { Monos } from '../monos.ts'

/** Una chiamata a un MONOS: storia + istruzioni → testo della risposta. Iniettabile per le prove. */
export type Chiamata = (m: Monos, storia: Messaggio[], sistema: string, segnale?: AbortSignal) => Promise<string>

export const testoPerSecondo = (da: string, compito: string, lavoro: string): string =>
  `${da} ti passa questo lavoro da rivedere insieme.\n\nRichiesta: ${compito}\n\nCosa ha preparato ${da}:\n${lavoro}\n\nRivedilo: dì cosa va bene, cosa cambieresti e cosa manca. Sii concreto e breve.`
export const sistemaCollab = (m: Monos, con: string, nomeUtente: string): string =>
  `${sistemaMonos(m, nomeUtente)}\nStai collaborando con ${con}: un altro MONOS con la sua intelligenza. Rispondi in italiano, in modo concreto, senza ripetere la richiesta.`

function contestoHermes() {
  const s = leggiStato()
  return { url: s.impostazioni.url, chiave: s.chiave, collegato: s.collegamento.stato === 'collegato', modelli: s.collegamento.modelli }
}
const connDi = (m: Monos) => connessione(m, contestoHermes(), chiaveDi(m.id))

/** Chiamata vera: usa il collegamento del MONOS (modello, programma installato o Hermes) e raccoglie il testo. */
export const chiamaVera: Chiamata = async (m, storia, sistema, segnale) => {
  const c = connDi(m)
  if (!c.pronto) throw new Error(c.motivo)
  let acc = ''
  for await (const e of chatPunto(c.punto, { modello: c.modello, storia, segnale, sistema })) if (e.t === 'testo') acc += e.v
  if (!acc.trim()) throw new Error(`${m.nome} non ha risposto.`)
  return acc.trim()
}

export interface EsitoCollab { ok: boolean; errore?: string; lavoro?: string; revisione?: string }

export async function collabora(p: { da: Monos; a: Monos; compito: string; segnale?: AbortSignal; chiama?: Chiamata }): Promise<EsitoCollab> {
  const { da, a, segnale } = p, compito = p.compito.trim().slice(0, 2000)
  const chiama = p.chiama ?? chiamaVera
  if (!compito) return { ok: false, errore: 'Scrivi cosa volete fare insieme.' }
  if (da.id === a.id) return { ok: false, errore: 'Serve un altro MONOS.' }
  if (!p.chiama) {
    for (const m of [da, a]) { const c = connDi(m); if (!c.pronto) return { ok: false, errore: `${m.nome} non è collegato: ${c.motivo}` } }
  }
  const nomeUtente = leggiStato().impostazioni.nomeUtente
  const kDa = chiaveChat(da.id, null), kA = chiaveChat(a.id, null)
  azioni.aggiungiMessaggio(kDa, 'utente', `Collabora con ${a.nome}: ${compito}`)
  azioni.passa(da.id, a.id, 'delega', compito)
  azioni.statoAgente(da.id, 'lavora', `prepara il lavoro per ${a.nome}`)
  let lavoro = '', revisione = ''
  try {
    lavoro = await chiama(da, [...(leggiStato().conversazioni[kDa] ?? [])], sistemaCollab(da, a.nome, nomeUtente), segnale)
    azioni.aggiungiMessaggio(kDa, 'monos', lavoro)
    azioni.statoAgente(da.id, 'attende', `attende il parere di ${a.nome}`)
    azioni.statoAgente(a.id, 'revisione', `rivede il lavoro di ${da.nome}`)
    const richiesta = testoPerSecondo(da.nome, compito, lavoro)
    azioni.aggiungiMessaggio(kA, 'utente', richiesta)
    revisione = await chiama(a, [...(leggiStato().conversazioni[kA] ?? [])], sistemaCollab(a, da.nome, nomeUtente), segnale)
    azioni.aggiungiMessaggio(kA, 'monos', revisione)
    azioni.aggiungiMessaggio(kDa, 'monos', `Parere di ${a.nome}:\n${revisione}`)
    azioni.passa(a.id, da.id, 'consegna', 'revisione pronta')
    azioni.statoAgente(da.id, 'finito'); azioni.statoAgente(a.id, 'finito')
    return { ok: true, lavoro, revisione }
  } catch (e) {
    const annullato = (e as Error).name === 'AbortError'
    azioni.statoAgente(da.id, annullato ? 'libero' : 'errore', annullato ? undefined : 'collaborazione non riuscita')
    azioni.statoAgente(a.id, annullato ? 'libero' : 'errore', annullato ? undefined : 'revisione non riuscita')
    return { ok: false, errore: annullato ? 'Interrotto.' : (e as Error).message || 'Nessuna risposta.', lavoro: lavoro || undefined }
  }
}
