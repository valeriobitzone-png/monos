// Instradamento automatico dei modelli in chat (opzione in Impostazioni, spenta di base).
// Regole pensate perché non si rompano: (1) sceglie SOLO tra i modelli che l'utente ha già a disposizione (quello del MONOS, il ripiego,
// quelli del suo server); (2) non usa nomi fissi di modelli, ma una classificazione per taglia dedotta dal nome, e un modello
// non riconosciuto non viene mai scelto da solo; (3) nel dubbio resta il modello del MONOS; (4) con un'immagine allegata non cambia,
// perché non sappiamo quale modello la legge.
export type Livello = 'leggero' | 'medio' | 'forte'

const LEGGERI = /(haiku|mini|nano|flash|lite|small|tiny|instant|\b[1-9]b\b|\b1[0-3]b\b|e[24]b)/i
const FORTI = /(opus|ultra|max|pro\b|large|reason|thinking|\bo[134]\b|fable|mythos|\b(?:[4-9]\d|\d{3,})b\b)/i
const MEDI = /(sonnet|gpt-?\d|gemini|qwen|llama|mistral|deepseek|glm|kimi|gemma|claude)/i

/** Livello dedotto dal nome; null = non riconosciuto (non verrà mai scelto da solo). */
export function livelloDi(nome: string): Livello | null {
  if (LEGGERI.test(nome)) return 'leggero'
  if (FORTI.test(nome)) return 'forte'
  if (MEDI.test(nome)) return 'medio'
  return null
}

export interface Richiesta { testo: string; haImmagine: boolean; messaggiPrima: number }
/** Quanto è difficile il compito, da segnali semplici e visibili. */
export function difficolta(r: Richiesta): Livello {
  const t = r.testo.trim()
  const lungo = t.length > 1200
  const tecnico = /(```|function |class |import |stack ?trace|errore|bug|refactor|algoritm|dimostra|architettur|confronta|analizza|strategia|piano dettagliato|ricerca)/i.test(t)
  const breve = t.length < 160 && !tecnico && r.messaggiPrima < 6
  if (lungo && tecnico) return 'forte'
  if (tecnico || lungo || r.messaggiPrima > 14) return 'medio'
  return breve ? 'leggero' : 'medio'
}

export interface Scelta { modello: string; instradato: boolean; motivo: string }
/**
 * Sceglie il modello per questa richiesta. `principale` è quello del MONOS (resta se non c'è di meglio da scegliere).
 * `disponibili` sono solo i modelli che l'utente può davvero usare in questa chat.
 */
export function instrada(r: Richiesta, principale: string, disponibili: string[]): Scelta {
  const resta = (motivo: string): Scelta => ({ modello: principale, instradato: false, motivo })
  if (r.haImmagine) return resta('con un\'immagine resta il modello scelto')
  const lista = [...new Set([principale, ...disponibili])].filter(Boolean)
  const voci = lista.map((nome) => ({ nome, liv: livelloDi(nome) })).filter((x): x is { nome: string; liv: Livello } => x.liv !== null)
  if (voci.length < 2) return resta('un solo modello riconosciuto')
  const voluto = difficolta(r)
  // ordine di preferenza: il livello voluto, poi il più vicino verso l'alto; per un compito difficile mai uno più debole se c'è di meglio
  const PREFERENZA: Record<Livello, Livello[]> = { leggero: ['leggero', 'medio', 'forte'], medio: ['medio', 'forte'], forte: ['forte', 'medio'] }
  const scelto = PREFERENZA[voluto].map((l) => voci.find((x) => x.liv === l)).find(Boolean) ?? null
  if (!scelto || scelto.nome === principale) return resta('il modello del MONOS va già bene')
  return { modello: scelto.nome, instradato: true, motivo: `compito ${voluto}` }
}
