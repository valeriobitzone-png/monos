// Lo Studio 2D: gli artefatti su cui si lavora (documenti, codice, immagini). Solo ciò che l'utente crea o importa:
// nessun artefatto inventato. Ogni salvataggio tiene una versione, così si può tornare indietro.
export type TipoArtefatto = 'documento' | 'codice' | 'immagine'
export interface Versione { quando: number; testo: string }
export interface Artefatto {
  id: string
  nome: string
  tipo: TipoArtefatto
  /** Testo del documento/codice; per le immagini, il data URL. */
  contenuto: string
  creato: number
  aggiornato: number
  versioni: Versione[]
}

export const CH_STUDIO = 'mono.ws.studio.v1'
export const MAX_VERSIONI = 10
export const MAX_BYTE = 1_500_000

const CODICE = /\.(ts|tsx|js|jsx|mjs|py|swift|json|css|html|sh|go|rs|java|kt|c|h|cpp|sql|yml|yaml|toml)$/i
const IMMAGINE = /\.(png|jpe?g|gif|webp|svg)$/i

export function tipoDaNome(nome: string, mime = ''): TipoArtefatto {
  if (mime.startsWith('image/') || IMMAGINE.test(nome)) return 'immagine'
  return CODICE.test(nome) ? 'codice' : 'documento'
}

export function nuovoIdArtefatto(): string { return `a-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` }

export function creaArtefatto(nome: string, tipo: TipoArtefatto, contenuto: string, adesso = Date.now()): Artefatto {
  return { id: nuovoIdArtefatto(), nome: nome.trim() || 'Senza titolo', tipo, contenuto, creato: adesso, aggiornato: adesso, versioni: [] }
}

/** Salva un nuovo testo: se è cambiato, il precedente diventa una versione (al massimo MAX_VERSIONI). */
export function salvaTesto(a: Artefatto, testo: string, adesso = Date.now()): Artefatto {
  if (testo === a.contenuto) return a
  // il vuoto di partenza non è una versione da tenere
  const versioni = (a.contenuto ? [{ quando: a.aggiornato, testo: a.contenuto }, ...a.versioni] : a.versioni).slice(0, MAX_VERSIONI)
  return { ...a, contenuto: testo, aggiornato: adesso, versioni }
}

export function ripristina(a: Artefatto, quando: number, adesso = Date.now()): Artefatto {
  const v = a.versioni.find((x) => x.quando === quando)
  return v ? salvaTesto(a, v.testo, adesso) : a
}

export function normalizzaArtefatti(grezzo: unknown): Artefatto[] {
  if (!Array.isArray(grezzo)) return []
  const out: Artefatto[] = []
  const visti = new Set<string>()
  for (const x of grezzo) {
    if (!x || typeof x !== 'object') continue
    const o = x as Record<string, unknown>
    if (typeof o.id !== 'string' || visti.has(o.id) || typeof o.nome !== 'string' || typeof o.contenuto !== 'string') continue
    if (o.tipo !== 'documento' && o.tipo !== 'codice' && o.tipo !== 'immagine') continue
    visti.add(o.id)
    const versioni = Array.isArray(o.versioni) ? (o.versioni as unknown[]).filter((v): v is Versione => !!v && typeof (v as Versione).quando === 'number' && typeof (v as Versione).testo === 'string').slice(0, MAX_VERSIONI) : []
    out.push({ id: o.id, nome: o.nome.slice(0, 120), tipo: o.tipo, contenuto: o.contenuto, creato: Number(o.creato) || 0, aggiornato: Number(o.aggiornato) || 0, versioni })
  }
  return out
}

export function carica(): Artefatto[] {
  try { return normalizzaArtefatti(JSON.parse(localStorage.getItem(CH_STUDIO) ?? '[]')) } catch { return [] }
}
/** Falso se l'archivio è pieno o non disponibile: chi chiama lo dice all'utente. */
export function salva(lista: Artefatto[]): boolean {
  try { localStorage.setItem(CH_STUDIO, JSON.stringify(lista)); return true } catch { return false }
}

/** Il testo con cui si chiede a un MONOS di lavorare su un artefatto. Le immagini non si incollano: si allegano. */
export function richiestaPer(a: Artefatto): string {
  if (a.tipo === 'immagine') return `Guarda l'immagine «${a.nome}» (allegata).`
  const fence = a.tipo === 'codice' ? '```' : ''
  return `Lavora su «${a.nome}»:\n\n${fence}${fence ? '\n' : ''}${a.contenuto.slice(0, 12_000)}${fence ? '\n```' : ''}`
}
