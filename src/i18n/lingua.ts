// Lingua dell'interfaccia: di base quella del sistema, oppure una scelta in Impostazioni.
// L'italiano è la lingua di partenza dei testi; le altre cinque (le più parlate al mondo dopo l'arabo) sono tradotte nel dizionario.
export type LinguaId = 'it' | 'en' | 'zh' | 'hi' | 'es' | 'fr'
export type SceltaLingua = 'sistema' | LinguaId

export interface InfoLingua { id: LinguaId; /** Il nome nella propria lingua. */ nome: string; /** Etichetta BCP-47 per date, numeri e riconoscimento vocale. */ locale: string }
/** L'ordine è quello del dizionario: `testi/*.json` mette le traduzioni nello stesso ordine (en, zh, hi, es, fr). */
export const TRADOTTE: LinguaId[] = ['en', 'zh', 'hi', 'es', 'fr']
export const LINGUE: InfoLingua[] = [
  { id: 'it', nome: 'Italiano', locale: 'it-IT' },
  { id: 'en', nome: 'English', locale: 'en-US' },
  { id: 'zh', nome: '中文', locale: 'zh-CN' },
  { id: 'hi', nome: 'हिन्दी', locale: 'hi-IN' },
  { id: 'es', nome: 'Español', locale: 'es-ES' },
  { id: 'fr', nome: 'Français', locale: 'fr-FR' },
]
export const infoLingua = (id: LinguaId): InfoLingua => LINGUE.find((l) => l.id === id) ?? LINGUE[0]!

/** Dalla lista di lingue del sistema alla prima che l'app conosce; se nessuna, l'inglese (la lingua franca). */
export function daSistema(lista: readonly string[] = typeof navigator === 'undefined' ? [] : (navigator.languages?.length ? navigator.languages : [navigator.language])): LinguaId {
  for (const l of lista) {
    const base = l.toLowerCase().split(/[-_]/)[0]
    const trovata = LINGUE.find((x) => x.id === base)
    if (trovata) return trovata.id
  }
  return 'en'
}
export const risolvi = (scelta: SceltaLingua | undefined, lista?: readonly string[]): LinguaId => (!scelta || scelta === 'sistema' ? daSistema(lista) : LINGUE.some((l) => l.id === scelta) ? scelta : daSistema(lista))
export const sceltaValida = (v: unknown): SceltaLingua => (v === 'sistema' || LINGUE.some((l) => l.id === v) ? (v as SceltaLingua) : 'sistema')

let attuale: LinguaId = 'it'
const ascoltatori = new Set<() => void>()
export const lingua = (): LinguaId => attuale
/** Etichetta per Intl, date e voce. */
export const locale = (): string => infoLingua(attuale).locale
export function impostaLingua(id: LinguaId): void {
  if (id === attuale) return
  attuale = id
  if (typeof document !== 'undefined') document.documentElement.lang = id === 'zh' ? 'zh-Hans' : id
  ascoltatori.forEach((f) => f())
}
export const ascoltaLingua = (f: () => void): (() => void) => { ascoltatori.add(f); return () => { ascoltatori.delete(f) } }
