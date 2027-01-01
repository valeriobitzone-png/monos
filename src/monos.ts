import { normalizzaPermessi, type PermessiProgramma } from './lib/permessiProgramma.ts'
import type { ServizioId } from './lib/provider.ts'
import { ABBONAMENTO_ID, type AbbonamentoId } from './lib/abbonamenti.ts'

// I MONOS del Workspace: stessi campi dell'editor 3D (chiave `mono.monos.v1`), così 2D e 3D combaciano.
export const OCCHI = ['naturale', 'felice', 'arrabbiato', 'sorpreso', 'infastidito', 'curioso', 'blink', 'ascolto'] as const
export type Occhi = (typeof OCCHI)[number]
/** Forma degli occhi: scelta dell'utente. Le espressioni (felice, curioso…) non si scelgono: le prende da solo secondo le reazioni. */
export const FORME_OCCHI = [{ id: 'nostri', nome: 'I nostri' }, { id: 'tondi', nome: 'Tondi' }, { id: 'capsula', nome: 'A capsula' }] as const
export type FormaOcchi = (typeof FORME_OCCHI)[number]['id']
export const CARATTERI = ['Calmo', 'Curioso', 'Energico', 'Meticoloso', 'Giocoso'] as const
export const COLLEGAMENTI = [
  { id: 'nessuno', nome: 'Nessuno' },
  { id: 'locale', nome: 'Locale' },
  { id: 'abbonamento', nome: 'Abbonamento' },
  { id: 'api', nome: 'Chiave API' },
  { id: 'harness', nome: 'Harness' },
] as const
export type Collegamento = (typeof COLLEGAMENTI)[number]['id']
/** Programmi che ospitano agenti e si parlano via API compatibile OpenAI. Hermes è quello del Mac (Impostazioni). */
export const HARNESS = [
  { id: 'hermes', nome: 'Hermes' },
  { id: 'openclaw', nome: 'OpenClaw' },
  { id: 'deepseek', nome: 'DeepSeek Harness' },
  { id: 'altro', nome: 'Altro harness' },
] as const
export type HarnessId = (typeof HARNESS)[number]['id']
/** Gli harness che si raggiungono con indirizzo (e token), cioè tutti tranne Hermes, che è quello del Mac. */
export const harnessConIndirizzo = (h: HarnessId | undefined): boolean => h === 'openclaw' || h === 'deepseek' || h === 'altro'
/** Server di modelli sul Mac: preimpostano l'indirizzo. */
export const LOCALI = [
  { id: 'ollama', nome: 'Ollama', url: 'http://localhost:11434' },
  { id: 'lmstudio', nome: 'LM Studio', url: 'http://localhost:1234' },
  { id: 'mlx', nome: 'MLX', url: 'http://localhost:8080' },
  { id: 'llamacpp', nome: 'llama.cpp', url: 'http://localhost:8080' },
  { id: 'vllm', nome: 'vLLM', url: 'http://localhost:8000' },
  { id: 'jan', nome: 'Jan', url: 'http://localhost:1337' },
  { id: 'localai', nome: 'LocalAI', url: 'http://localhost:8080' },
  { id: 'llamafile', nome: 'llamafile', url: 'http://localhost:8080' },
  { id: 'koboldcpp', nome: 'KoboldCpp', url: 'http://localhost:5001' },
  { id: 'altro', nome: 'Altro', url: '' },
] as const
export type LocaleId = (typeof LOCALI)[number]['id']

export interface Monos {
  id: string
  nome: string
  /** Colore della tuta: sempre uno degli 11 preset dell'Ufficio (vedi `PRESET`). La visiera è sempre nera. */
  tuta: string
  occhi: Occhi
  /** Forma degli occhi (di base «nostri»). */
  forma?: FormaOcchi
  carattere: (typeof CARATTERI)[number]
  collegamento: Collegamento
  /** Con `collegamento: 'api'`: quale servizio. La chiave NON sta qui: sta nel Vault del Mac (o, senza app, in `lib/chiavi.ts`). */
  servizio?: ServizioId
  /** Con `collegamento: 'abbonamento'`: quale abbonamento (ChatGPT con login, oppure un programma installato sul Mac). */
  abbonamento?: AbbonamentoId
  /** Con `collegamento: 'harness'`: quale. */
  harness?: HarnessId
  /** Con `collegamento: 'locale'`: quale server (solo per riproporre l'indirizzo giusto). */
  locale?: LocaleId
  /** Indirizzo, per «Altro servizio», il server locale e gli harness diversi da Hermes. */
  urlApi?: string
  /** Modello scelto nel servizio collegato. Il 3D lo ignora. */
  modello?: string
  /** Come deve comportarsi: va al modello come messaggio di sistema. */
  istruzioni?: string
  /** Per le azioni sul desktop: «delicate» = semi-automatico: chiede per le cose sensibili (di base); «sempre» = chiede prima di ogni passo; «automatico» = lavora da solo entro i permessi (le firme restano separate). */
  autonomia?: Autonomia
  /** Profilo di specializzazione (Smart Preset): id del catalogo. Non cambia chi è il MONOS: cambia cosa sa fare e come lavora nell'Ufficio. */
  profilo?: string
  /** Skill DNA: ciò che l'utente ha approvato per questo MONOS. Le capacità vere si ricalcolano dal framework collegato. */
  dna?: DnaMono
  /** Un secondo modello dello stesso collegamento: lo usa se il principale non risponde (prima che abbia scritto qualcosa). */
  ripiego?: string
  /** Cose che questo MONOS deve portare avanti: vanno al modello come promemoria insieme al carattere. */
  missioni?: Missione[]
  /** Se e come legge ad alta voce le risposte (la voce è quella del dispositivo). */
  voce?: VoceMonos
  /** Cosa può fare il programma installato che dà l'intelligenza (solo `abbonamento` con programma). Di base solo risposta. */
  permessiProgramma?: PermessiProgramma
}
/** Un passo di una missione: scritto da chi la dà (Valerio), spuntato a mano. Niente passi inventati: se non ci sono, la missione non ha un piano. */
export interface Passo { id: string; testo: string; fatto: boolean }
export interface Missione { id: string; testo: string; attiva: boolean; passi?: Passo[] }
export const MAX_PASSI = 10
export interface VoceMonos { parla: boolean; nome?: string; velocita: number; /** Chi genera la voce: quella del dispositivo (di base) o quella di Monos, che gira sul Mac. */ motore?: 'dispositivo' | 'monos'; /** Voce di Monos scelta (id). */ vocale?: string }
export const MAX_MISSIONI = 8
export interface DnaMono { v: 1; framework: string; /** Permessi dedicati concessi (id delle capacità). */ consensi: string[]; /** Preferenze libere dell'utente. */ aggiunte: string[]; ts: number }
export type Autonomia = 'delicate' | 'sempre' | 'automatico'

export const NUOVO: Omit<Monos, 'id'> = {
  nome: '', tuta: '#E6E3EE', occhi: 'naturale', carattere: 'Curioso', collegamento: 'nessuno',
}

/** I 11 colori approvati da Valerio (4 nov): ognuno ha il suo materiale nel modello dell'Ufficio (`body_skin_<id>`). */
export const PRESET = [
  { id: 'pearl_white', nome: 'Bianco', hex: '#E6E3EE' },
  { id: 'electric_blue', nome: 'Blu', hex: '#0B55F0' },
  { id: 'crimson_red', nome: 'Rosso', hex: '#E01A2E' },
  { id: 'vermilion', nome: 'Vermiglio', hex: '#F2461F' },
  { id: 'golden_yellow', nome: 'Giallo', hex: '#FFC61A' },
  { id: 'emerald_green', nome: 'Verde', hex: '#12A86B' },
  { id: 'vivid_violet', nome: 'Viola', hex: '#7B35E6' },
  { id: 'coral_red', nome: 'Rosa', hex: '#EE2F7E' },
  { id: 'warm_amber', nome: 'Arancione', hex: '#F58A14' },
  { id: 'onyx_black', nome: 'Nero', hex: '#25262E' },
  { id: 'storm_grey', nome: 'Grigio', hex: '#9497A3' },
] as const
export type PresetId = (typeof PRESET)[number]['id']

/** Il preset più vicino a un colore qualsiasi (un file del vecchio editor può avere un esadecimale libero). */
export function presetDi(hex: string): (typeof PRESET)[number] {
  const v = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const [r, g, b] = HEX.test(hex) ? v(hex) : v(NUOVO.tuta)
  let best: (typeof PRESET)[number] = PRESET[0], bd = Infinity
  for (const p of PRESET) {
    const [pr, pg, pb] = v(p.hex)
    const d = (r - pr) ** 2 * 0.3 + (g - pg) ** 2 * 0.59 + (b - pb) ** 2 * 0.11
    if (d < bd) { bd = d; best = p }
  }
  return best
}

const SERVIZI_ID: string[] = ['anthropic', 'openai', 'gemini', 'openrouter', 'xai', 'deepseek', 'moonshot', 'qwen', 'mistral', 'groq', 'together', 'fireworks', 'cerebras', 'nvidia', 'huggingface', 'deepinfra', 'sambanova', 'cohere', 'vercel', 'altro']
export const CHIAVE_MONOS = 'mono.monos.v1'
const HEX = /^#[0-9a-fA-F]{6}$/

export function nuovoId(): string { return `m-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` }

/** Accetta sia la lista salvata dal 3D (senza id) sia la nostra. Scarta ciò che non è valido. */
export function normalizza(grezzo: unknown): Monos[] {
  if (!Array.isArray(grezzo)) return []
  const visti = new Set<string>()
  const out: Monos[] = []
  for (const x of grezzo) {
    if (!x || typeof x !== 'object') continue
    const o = x as Record<string, unknown>
    if (typeof o.nome !== 'string' || !o.nome.trim()) continue
    const col = (v: unknown, d: string) => (typeof v === 'string' && HEX.test(v) ? v : d)
    let id = typeof o.id === 'string' && o.id ? o.id : `n-${o.nome.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
    while (visti.has(id)) id += '-2'
    visti.add(id)
    // `hermes` era un collegamento a sé: ora è un harness
    const vecchioHermes = o.collegamento === 'hermes'
    const collegamento: Collegamento = vecchioHermes ? 'harness' : COLLEGAMENTI.some((c) => c.id === o.collegamento) ? (o.collegamento as Collegamento) : 'nessuno'
    out.push({
      id,
      nome: o.nome.trim().slice(0, 24),
      tuta: presetDi(col(o.tuta, NUOVO.tuta)).hex,
      occhi: (OCCHI as readonly string[]).includes(o.occhi as string) ? (o.occhi as Occhi) : 'naturale',
      forma: o.forma === 'tondi' || o.forma === 'capsula' ? o.forma : undefined,
      carattere: (CARATTERI as readonly string[]).includes(o.carattere as string) ? (o.carattere as Monos['carattere']) : 'Curioso',
      collegamento,
      abbonamento: ABBONAMENTO_ID.includes(o.abbonamento as string) ? (o.abbonamento as AbbonamentoId) : undefined,
      harness: collegamento === 'harness' ? (vecchioHermes ? 'hermes' : HARNESS.some((h) => h.id === o.harness) ? (o.harness as HarnessId) : undefined) : undefined,
      locale: LOCALI.some((l) => l.id === o.locale) ? (o.locale as LocaleId) : undefined,
      servizio: SERVIZI_ID.includes(o.servizio as ServizioId) ? (o.servizio as ServizioId) : undefined,
      urlApi: typeof o.urlApi === 'string' && o.urlApi.trim() ? o.urlApi.trim().slice(0, 200) : undefined,
      modello: typeof o.modello === 'string' && o.modello ? o.modello : undefined,
      istruzioni: typeof o.istruzioni === 'string' && o.istruzioni.trim() ? o.istruzioni.slice(0, 1500) : undefined,
      autonomia: o.autonomia === 'sempre' || o.autonomia === 'automatico' ? o.autonomia : undefined,
      profilo: typeof o.profilo === 'string' && ID_PROFILO.test(o.profilo) ? o.profilo : undefined,
      dna: normalizzaDna(o.dna),
      ripiego: typeof o.ripiego === 'string' && o.ripiego.trim() && o.ripiego !== o.modello ? o.ripiego.trim().slice(0, 120) : undefined,
      missioni: normalizzaMissioni(o.missioni),
      voce: normalizzaVoce(o.voce),
      permessiProgramma: normalizzaPermessi(o.permessiProgramma),
    })
  }
  return out
}

function normalizzaMissioni(x: unknown): Missione[] | undefined {
  if (!Array.isArray(x)) return undefined
  const visti = new Set<string>()
  const out: Missione[] = []
  for (const m of x) {
    if (!m || typeof m !== 'object' || out.length >= MAX_MISSIONI) continue
    const o = m as Record<string, unknown>
    if (typeof o.testo !== 'string' || !o.testo.trim()) continue
    let id = typeof o.id === 'string' && o.id ? o.id : `ms-${out.length + 1}`
    while (visti.has(id)) id += '-2'
    visti.add(id)
    const passi = normalizzaPassi(o.passi)
    out.push({ id, testo: o.testo.trim().slice(0, 200), attiva: o.attiva !== false, ...(passi ? { passi } : {}) })
  }
  return out.length ? out : undefined
}
function normalizzaPassi(x: unknown): Passo[] | undefined {
  if (!Array.isArray(x)) return undefined
  const visti = new Set<string>()
  const out: Passo[] = []
  for (const p of x) {
    if (!p || typeof p !== 'object' || out.length >= MAX_PASSI) continue
    const o = p as Record<string, unknown>
    if (typeof o.testo !== 'string' || !o.testo.trim()) continue
    let id = typeof o.id === 'string' && o.id ? o.id : `ps-${out.length + 1}`
    while (visti.has(id)) id += '-2'
    visti.add(id)
    out.push({ id, testo: o.testo.trim().slice(0, 160), fatto: o.fatto === true })
  }
  return out.length ? out : undefined
}
/** Avanzamento di una missione: passi fatti su passi totali. Senza passi non c'è avanzamento (null), mai una percentuale inventata. */
export function avanzamento(m: Pick<Missione, 'passi'>): { fatti: number; totale: number } | null {
  const p = m.passi ?? []
  return p.length ? { fatti: p.filter((x) => x.fatto).length, totale: p.length } : null
}
function normalizzaVoce(x: unknown): VoceMonos | undefined {
  if (!x || typeof x !== 'object') return undefined
  const o = x as Record<string, unknown>
  const v = typeof o.velocita === 'number' && Number.isFinite(o.velocita) ? Math.min(1.6, Math.max(0.6, o.velocita)) : 1
  const monos = o.motore === 'monos'
  return o.parla === true ? { parla: true, ...(typeof o.nome === 'string' && o.nome ? { nome: o.nome.slice(0, 80) } : {}), velocita: v, ...(monos ? { motore: 'monos' as const } : {}), ...(monos && typeof o.vocale === 'string' && /^[a-z_]{2,20}$/.test(o.vocale) ? { vocale: o.vocale } : {}) } : undefined
}
/** Le missioni attive, scritte per il modello. */
export function testoMissioni(m: Pick<Monos, 'missioni'>): string {
  const a = (m.missioni ?? []).filter((x) => x.attiva)
  const riga = (x: Missione) => `- ${x.testo}${(x.passi ?? []).map((p) => `\n  ${p.fatto ? '[x]' : '[ ]'} ${p.testo}`).join('')}`
  return a.length ? `Missioni che porti avanti:\n${a.map(riga).join('\n')}` : ''
}

const ID_PROFILO = /^[a-z0-9][a-z0-9-]{1,40}$/
function normalizzaDna(x: unknown): DnaMono | undefined {
  if (!x || typeof x !== 'object') return undefined
  const o = x as Record<string, unknown>
  const lista = (v: unknown, n: number, max: number) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim().slice(0, max)).slice(0, n) : [])
  return { v: 1, framework: typeof o.framework === 'string' ? o.framework.slice(0, 30) : '', consensi: lista(o.consensi, 20, 40), aggiunte: lista(o.aggiunte, 12, 120), ts: typeof o.ts === 'number' && Number.isFinite(o.ts) ? o.ts : 0 }
}

export function carica(): Monos[] {
  try { return normalizza(JSON.parse(localStorage.getItem(CHIAVE_MONOS) || '[]')) } catch { return [] }
}
export function salva(l: Monos[]) {
  try { localStorage.setItem(CHIAVE_MONOS, JSON.stringify(l)) } catch { /* archivio non disponibile */ }
}
export function importa(testo: string): { ok: true; monos: Monos[] } | { ok: false; motivo: string } {
  let j: unknown
  try { j = JSON.parse(testo) } catch { return { ok: false, motivo: 'Il file non è un JSON valido.' } }
  const m = normalizza(j)
  return m.length ? { ok: true, monos: m } : { ok: false, motivo: 'Nessun MONOS valido nel file.' }
}
