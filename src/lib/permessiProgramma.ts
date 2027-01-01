// Cosa può fare, in chat, il programma installato (Claude Code, Codex…) che dà l'intelligenza a un MONOS.
// Di base solo rispondere. L'utente concede categorie di permessi, una per una; Monos le traduce nelle opzioni del programma
// e dice con chiarezza quali il programma sa davvero far rispettare. Cosa è delicato (acquisti, accessi, eliminazioni…) resta a conferma.
export type Categoria = 'leggi' | 'scrivi' | 'comandi' | 'web' | 'connettori' | 'invii'
export interface PermessiProgramma { leggi: boolean; scrivi: boolean; comandi: boolean; web: boolean; connettori: boolean; invii: boolean; /** Cartella di lavoro scelta dall'utente (assoluta). Vuota = cartella riservata di Monos. */ cartella?: string }
export const NESSUN_PERMESSO: PermessiProgramma = { leggi: false, scrivi: false, comandi: false, web: false, connettori: false, invii: false }
export const CATEGORIE: { id: Categoria; nome: string; spiega: string }[] = [
  { id: 'leggi', nome: 'Leggere file', spiega: 'Può aprire e cercare i file della cartella di lavoro.' },
  { id: 'scrivi', nome: 'Scrivere file', spiega: 'Può creare e modificare file nella cartella di lavoro.' },
  { id: 'comandi', nome: 'Eseguire comandi', spiega: 'Può lanciare programmi nel Terminale, dentro la cartella di lavoro.' },
  { id: 'web', nome: 'Usare il web', spiega: 'Può cercare e leggere pagine su internet.' },
  { id: 'connettori', nome: 'Usare i connettori', spiega: 'Mail, calendario e altri servizi collegati al programma: legge, cerca e prepara bozze. Non invia nulla finché non confermi tu in chat.' },
  { id: 'invii', nome: 'Inviare senza chiedere', spiega: 'Può anche inviare e modificare a tuo nome senza la tua conferma. Spento: prepara la bozza e aspetta il tuo «Conferma e invia».' },
]
/** Quali categorie ogni programma sa far rispettare davvero. Gli altri restano in sola risposta, e l'interfaccia lo dice. */
export const SUPPORTATE: Record<string, Categoria[]> = {
  claude: ['leggi', 'scrivi', 'comandi', 'web', 'connettori', 'invii'],
  codex: ['leggi', 'scrivi', 'comandi'],
  gemini: ['leggi', 'scrivi'],
}
export const supportate = (programma: string | undefined): Categoria[] => (programma ? SUPPORTATE[programma] ?? [] : [])

export const attivi = (p: PermessiProgramma | undefined, programma: string | undefined): Categoria[] => {
  if (!p) return []
  const ok = supportate(programma)
  return CATEGORIE.map((c) => c.id).filter((c) => p[c] && ok.includes(c) && (c !== 'invii' || p.connettori))
}

export function normalizzaPermessi(x: unknown): PermessiProgramma | undefined {
  if (!x || typeof x !== 'object') return undefined
  const o = x as Record<string, unknown>
  const p: PermessiProgramma = { leggi: o.leggi === true, scrivi: o.scrivi === true, comandi: o.comandi === true, web: o.web === true, connettori: o.connettori === true, invii: o.invii === true }
  const c = typeof o.cartella === 'string' && /^\/[^\0]{1,300}$/.test(o.cartella) && !o.cartella.includes('..') ? o.cartella : undefined
  if (c) p.cartella = c
  return CATEGORIE.some((k) => p[k.id]) || p.cartella ? p : undefined
}
