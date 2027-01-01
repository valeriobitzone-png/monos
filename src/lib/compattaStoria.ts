// Risparmio di token per chi usa un abbonamento (o una chiave): ogni messaggio rimanda al modello tutta la conversazione, quindi
// una chat lunga consuma sempre di più. Qui i messaggi recenti restano interi (il modello ne ha bisogno per rispondere bene),
// quelli vecchi si accorciano: codice lungo ridotto a poche righe, testo lungo tagliato a una parola intera. Mai l'ultimo messaggio.
import type { Messaggio } from './hermes.ts'

export interface OpzioniCompatta { interi?: number; maxVecchio?: number; righeCodice?: number }

const taglia = (t: string, max: number): string => {
  if (t.length <= max) return t
  const pezzo = t.slice(0, max)
  const sp = pezzo.lastIndexOf(' ')
  return `${(sp > max * 0.6 ? pezzo.slice(0, sp) : pezzo).trimEnd()}… [accorciato]`
}

const accorciaCodice = (t: string, righe: number): string =>
  t.replace(/```([^\n`]*)\n([\s\S]*?)```/g, (tutto, lingua: string, corpo: string) => {
    const r = corpo.split('\n')
    return r.length <= righe + 1 ? tutto : `\`\`\`${lingua}\n${r.slice(0, righe).join('\n')}\n[… ${r.length - righe} righe di codice omesse]\n\`\`\``
  })

/** Gli ultimi `interi` messaggi restano com'erano; i precedenti si accorciano. La lista di partenza non si modifica. */
export function compattaStoria<T extends Pick<Messaggio, 'ruolo' | 'testo'>>(storia: T[], o: OpzioniCompatta = {}): T[] {
  const interi = Math.max(2, o.interi ?? 8), maxVecchio = Math.max(80, o.maxVecchio ?? 320), righe = Math.max(1, o.righeCodice ?? 4)
  if (storia.length <= interi) return storia
  const limite = storia.length - interi
  return storia.map((m, i) => (i >= limite ? m : { ...m, testo: taglia(accorciaCodice(m.testo, righe), maxVecchio) }))
}

/** Caratteri risparmiati (stima: circa 4 caratteri per token): serve solo a mostrare all'utente quanto ha tolto. */
export const caratteriRisparmiati = (prima: { testo: string }[], dopo: { testo: string }[]): number =>
  Math.max(0, prima.reduce((n, x) => n + x.testo.length, 0) - dopo.reduce((n, x) => n + x.testo.length, 0))
