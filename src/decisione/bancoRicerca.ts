// Banco misurato del Cognitive Core (parte di WHAT IF): confronta strategie di ricerca nelle conversazioni
// con una metrica fissa (richiamo sulle domande di prova) usando il ciclo misurato. Si tiene solo ciò che misura meglio.
import { nuovo, registra, type Stato } from '../lib/cicloMisurato.ts'

export interface Caso { domanda: string; atteso: string }          // atteso = id del brano che deve uscire
export interface Brano { id: string; testo: string }
export type Strategia = (domanda: string, brani: Brano[]) => string[]

const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
export const sottostringa: Strategia = (q, b) => b.filter((x) => norm(x.testo).includes(norm(q).trim())).map((x) => x.id)
export const tutteLeParole: Strategia = (q, b) => {
  const p = norm(q).split(/\W+/).filter((w) => w.length > 2)
  return p.length ? b.filter((x) => p.every((w) => norm(x.testo).includes(w))).map((x) => x.id) : []
}
export const alcuneParole: Strategia = (q, b) => {
  const p = norm(q).split(/\W+/).filter((w) => w.length > 2)
  const pt = (x: Brano) => p.filter((w) => norm(x.testo).includes(w)).length
  return b.map((x) => ({ id: x.id, n: pt(x) })).filter((x) => x.n >= Math.ceil(p.length / 2)).sort((a, c) => c.n - a.n).map((x) => x.id)
}

/** Richiamo@k: quota di domande il cui brano atteso compare nei primi k risultati. */
export function richiamo(s: Strategia, casi: Caso[], brani: Brano[], k = 3): number {
  if (!casi.length) return 0
  return casi.filter((c) => s(c.domanda, brani).slice(0, k).includes(c.atteso)).length / casi.length
}

/** Parte dalla strategia di base e prova le altre una alla volta: tiene solo quelle che migliorano oltre il margine. */
export function confronta(base: { nome: string; s: Strategia }, candidate: { nome: string; s: Strategia }[], casi: Caso[], brani: Brano[], ts = 0): { stato: Stato; scelta: string } {
  let stato = nuovo({ nome: 'ricerca nelle conversazioni', metrica: 'richiamo@3', direzione: 'sale', margine: 0.01, maxProve: candidate.length || 1, maxMs: 60_000 }, richiamo(base.s, casi, brani))
  let scelta = base.nome
  for (const c of candidate) {
    const prima = stato.base
    stato = registra(stato, c.nome, richiamo(c.s, casi, brani), ts)
    if (stato.base > prima) scelta = c.nome
  }
  return { stato, scelta }
}
