// Modelli da proporre quando si sceglie il modello di un MONOS (principale o di ripiego).
// Se il servizio ha dato l'elenco vero, i suggeriti si scelgono DA QUELLO, per livello (il più forte, uno medio, uno leggero),
// così non si rompono quando i nomi cambiano. Senza elenco (login ChatGPT, programmi) si usano solo nomi che quel programma accetta davvero.
import { livelloDi, type Livello } from './instradaModello.ts'

export interface Suggerito { nome: string; ruolo: string }
const RUOLO: Record<Livello, string> = { forte: 'Il più capace: compiti difficili', medio: 'Equilibrato: uso di ogni giorno', leggero: 'Veloce ed economico: risposte brevi' }

/** Alias che i programmi accettano da soli (documentati dai loro autori): nessun numero di versione, quindi non invecchiano. */
const ALIAS: Record<string, Suggerito[]> = {
  claude: [{ nome: 'opus', ruolo: RUOLO.forte }, { nome: 'sonnet', ruolo: RUOLO.medio }, { nome: 'haiku', ruolo: RUOLO.leggero }],
}

const piuRecente = (v: string[]) => [...v].sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))[0]

export function suggeriti(elenco: string[], programma?: string, escludi?: string): Suggerito[] {
  const lista = elenco.filter((x) => x !== escludi)
  if (lista.length) {
    const per: Record<Livello, string[]> = { forte: [], medio: [], leggero: [] }
    for (const n of lista) { const l = livelloDi(n); if (l) per[l].push(n) }
    const out: Suggerito[] = []
    for (const l of ['forte', 'medio', 'leggero'] as Livello[]) if (per[l].length) out.push({ nome: piuRecente(per[l]), ruolo: RUOLO[l] })
    return out
  }
  return (ALIAS[programma ?? ''] ?? []).filter((x) => x.nome !== escludi)
}
