// Collega i decisori ai ruoli: misura quelli configurati con lo stesso banco di prova e dice chi vince per ruolo.
// Nessun decisore è dato per presente: se non ne risponde nessuno, ogni ruolo resta sul decisore a regole.
import type { Fetch } from '../banco/gateway.ts'
import type { Caso, Azione, Situazione } from './piano.ts'
import { creaAdattatori, confronta, type ConfigAdattatori, type RigaConfronto } from './adattatori/registro.ts'
import { INFO } from './adattatori/modelli.ts'
import { sceglieDecisore, type RuoloDecisore, type Scelto } from './ruoliDecisori.ts'

const sit = (evento: string, ...a: Azione[]): Situazione => ({ evento, opzioni: a.map((azione) => ({ azione })) })
/** Banco base: poche situazioni con la risposta giusta decisa a mano (non ricavata dalle regole). Indicativo, non un benchmark. */
export const CASI_BASE: Caso[] = [
  { s: sit('agente.attende', 'WAIT', 'ASK_USER', 'REACT'), attesa: 'ASK_USER' },
  { s: sit('agente.finito', 'WAIT', 'REACT', 'LOOK'), attesa: 'REACT' },
  { s: sit('agente.errore', 'REACT', 'ASK_USER', 'WAIT'), attesa: 'ASK_USER' },
  { s: sit('utente.scrive', 'REACT', 'WAIT', 'MOVE'), attesa: 'WAIT' },
  { s: sit('utente.tocca', 'WAIT', 'REACT', 'LOOK'), attesa: 'REACT' },
  { s: sit('agente.passa', 'LOOK', 'COLLABORATE', 'WAIT'), attesa: 'COLLABORATE' },
  { s: sit('evento.mai-visto', 'MOVE', 'CLICK'), attesa: null },
]
export const RUOLI: RuoloDecisore[] = ['cognitive-core', 'bracci', 'visione']
export const NOME_RUOLO: Record<RuoloDecisore, string> = { 'cognitive-core': 'Cognitive Core', bracci: 'Bracci', visione: 'Visione' }

export interface EsitoRuoli { righe: RigaConfronto[]; scelti: Record<RuoloDecisore, Scelto> }
export async function valutaRuoli(cfg: ConfigAdattatori, f: Fetch, casi: Caso[] = CASI_BASE, consensoNuvola = false): Promise<EsitoRuoli> {
  const a = Object.values(creaAdattatori(cfg, f))
  const righe = await confronta(a, casi)
  const info = Object.values(INFO)
  const scelti = Object.fromEntries(RUOLI.map((r) => [r, sceglieDecisore(r, righe, info, consensoNuvola)])) as Record<RuoloDecisore, Scelto>
  return { righe, scelti }
}
