// HarnessCapabilityScanner · scopre cosa c'è DAVVERO nel framework collegato (skill, subagenti, MCP, plugin, istruzioni) e conserva l'origine.
// La scansione la fa l'app Mac (sola lettura di cartelle note, mai di chiavi); qui si valida la risposta e si decide cosa vale.
// Senza l'app Mac nulla è verificato: le capacità restano «da verificare» e non vengono promesse.
import type { Monos } from '../monos.ts'

export type FrameworkId = 'hermes' | 'claude-code' | 'openclaw' | 'deepseek' | 'altro-harness' | 'programma' | 'modello'
export const FRAMEWORK: { id: FrameworkId; nome: string }[] = [
  { id: 'hermes', nome: 'Hermes Agent' }, { id: 'claude-code', nome: 'Claude Code' }, { id: 'openclaw', nome: 'OpenClaw' },
  { id: 'deepseek', nome: 'DeepSeek Harness' }, { id: 'altro-harness', nome: 'Altro harness' }, { id: 'programma', nome: 'Programma installato' }, { id: 'modello', nome: 'Modello diretto' },
]
export const nomeFramework = (f: FrameworkId): string => FRAMEWORK.find((x) => x.id === f)?.nome ?? f

/** Il framework è deciso dal collegamento del MONOS: cambiarlo cambia anche cosa il MONOS può fare, non chi è. */
export function frameworkDi(m: Pick<Monos, 'collegamento' | 'abbonamento' | 'harness'>): FrameworkId {
  if (m.collegamento === 'harness') return m.harness === 'hermes' ? 'hermes' : m.harness === 'openclaw' ? 'openclaw' : m.harness === 'deepseek' ? 'deepseek' : 'altro-harness'
  if (m.collegamento === 'abbonamento') return m.abbonamento === 'claude' ? 'claude-code' : m.abbonamento === 'chatgpt' || !m.abbonamento ? 'modello' : 'programma'
  return 'modello'
}

/**
 * Come arrivano al MONOS gli strumenti del framework nella chat di Monos:
 *  · harness: l'agente del programma lavora con i suoi strumenti (decide lui, con le sue conferme);
 *  · programma installato: Monos lo lancia in SOLA LETTURA e senza strumenti, quindi la chat non li usa;
 *  · modello diretto: nessuno strumento, solo istruzioni.
 */
export type Canale = 'harness' | 'programma' | 'diretto'
export function canaleDi(f: FrameworkId): Canale { return f === 'hermes' || f === 'openclaw' || f === 'deepseek' || f === 'altro-harness' ? 'harness' : f === 'claude-code' || f === 'programma' ? 'programma' : 'diretto' }
export const strumentiAttivi = (f: FrameworkId): boolean => canaleDi(f) === 'harness'

export type TipoVoce = 'skill' | 'subagente' | 'mcp' | 'plugin' | 'hook' | 'tool' | 'istruzioni'
export type OrigineVoce = 'utente' | 'progetto' | 'plugin' | 'nativo' | 'monos'
export interface VoceInventario { tipo: TipoVoce; nome: string; descrizione?: string; origine: OrigineVoce; /** Trovata nell'installazione (true) o solo dichiarata dalla documentazione del framework (false). */ verificata: boolean }
export interface Inventario {
  framework: FrameworkId
  /** La scansione è andata a buon fine su questo Mac. */
  rilevato: boolean
  voci: VoceInventario[]
  /** Dove MONOS può aggiungere un SkillPack, se il framework lo permette (percorso mostrato all'utente). */
  cartellaSkill?: string
  note: string[]
}

/** Strumenti che la documentazione di Claude Code dichiara come propri: contano come «dichiarati», non come verificati nell'installazione. */
const NATIVI_CLAUDE: [string, string][] = [
  ['Read', 'legge file e immagini (screenshot, PDF)'], ['Edit', 'modifica file di codice'], ['Write', 'scrive file'], ['Bash', 'terminale shell comandi'],
  ['Grep', 'cerca testo nel codice file'], ['Glob', 'cerca file per nome'], ['WebFetch', 'legge pagine web fetch'], ['WebSearch', 'ricerca web search'], ['Task', 'subagenti subagent task'],
]
const nativi = (f: FrameworkId): VoceInventario[] => f === 'claude-code' ? NATIVI_CLAUDE.map(([nome, descrizione]) => ({ tipo: 'tool' as const, nome, descrizione, origine: 'nativo' as const, verificata: false })) : []

const NOTA_SENZA_APP = 'Per vedere cosa c’è davvero in questo framework serve l’app Monos sul Mac: finché non c’è, nulla è verificato.'

export function inventarioNonVerificato(f: FrameworkId, nota = NOTA_SENZA_APP): Inventario {
  const note = [nota]
  if (f === 'modello') note.push('Un modello diretto non ha strumenti propri: MONOS gli dà istruzioni, non capacità operative.')
  if (f === 'deepseek') note.push('DeepSeek Harness è un prototipo orientato al coding: MONOS non gli attribuisce capacità che non espone.')
  return { framework: f, rilevato: false, voci: nativi(f), note }
}

const TIPI: TipoVoce[] = ['skill', 'subagente', 'mcp', 'plugin', 'hook', 'tool', 'istruzioni']
const ORIGINI: OrigineVoce[] = ['utente', 'progetto', 'plugin', 'nativo', 'monos']
const taglia = (v: unknown, n: number): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : undefined)

/** Valida la risposta dell'app Mac: scarta ciò che non è nel formato e limita le dimensioni. */
export function leggiInventario(grezzo: unknown, f: FrameworkId): Inventario {
  if (!grezzo || typeof grezzo !== 'object') return inventarioNonVerificato(f, 'L’app Monos non ha risposto con un elenco leggibile.')
  const o = grezzo as Record<string, unknown>
  const voci: VoceInventario[] = []
  const visti = new Set<string>()
  if (Array.isArray(o.voci)) for (const x of o.voci.slice(0, 600)) {
    if (!x || typeof x !== 'object') continue
    const v = x as Record<string, unknown>
    const nome = taglia(v.nome, 80)
    if (!nome || !TIPI.includes(v.tipo as TipoVoce)) continue
    const origine = ORIGINI.includes(v.origine as OrigineVoce) ? (v.origine as OrigineVoce) : 'utente'
    const chiave = `${v.tipo}|${nome}|${origine}`
    if (visti.has(chiave)) continue
    visti.add(chiave)
    voci.push({ tipo: v.tipo as TipoVoce, nome, descrizione: taglia(v.descrizione, 200), origine, verificata: true })
  }
  const rilevato = o.rilevato === true
  const note = Array.isArray(o.note) ? o.note.filter((n): n is string => typeof n === 'string').slice(0, 6).map((n) => n.slice(0, 200)) : []
  // gli strumenti dichiarati dalla documentazione si aggiungono solo se la scansione non li ha già trovati
  const dich = nativi(f).filter((n) => !voci.some((v) => v.nome.toLowerCase() === n.nome.toLowerCase()))
  return { framework: f, rilevato, voci: [...voci, ...(rilevato ? dich : nativi(f))], cartellaSkill: taglia(o.cartellaSkill, 120), note }
}

export interface Ponte { base: string; codice?: string }
/** Chiede all'app Mac l'inventario del framework. Senza app o senza risposta: tutto «da verificare». */
export async function scansiona(ponte: Ponte | null, f: FrameworkId, segnale?: AbortSignal): Promise<Inventario> {
  if (!ponte) return inventarioNonVerificato(f)
  if (f === 'modello' || f === 'deepseek' || f === 'altro-harness' || f === 'programma') return inventarioNonVerificato(f, f === 'modello' ? 'Nessun framework da esaminare.' : 'Questo framework non espone un elenco che MONOS possa leggere in sicurezza.')
  try {
    const r = await fetch(`${ponte.base.replace(/\/+$/, '')}/mono/v1/capacita?framework=${encodeURIComponent(f)}`, { headers: ponte.codice ? { Authorization: `Bearer ${ponte.codice}` } : {}, signal: segnale })
    if (!r.ok) return inventarioNonVerificato(f, 'L’app Monos non ha potuto leggere il framework (versione non aggiornata?).')
    return leggiInventario(await r.json(), f)
  } catch { return inventarioNonVerificato(f, 'Impossibile raggiungere l’app Monos sul Mac. Controlla che sia aperta.') }
}

