// Project Wall: logica delle tre viste (elenco, board, timeline). Nessuna percentuale: si mostra solo ciò che si può contare davvero.
export type StatoLavoro = 'da_fare' | 'in_corso' | 'fatto'
export type Priorita = 'alta' | 'media' | 'bassa'
export interface LavoroP { id: string; nome: string; stato: StatoLavoro; priorita: Priorita; chi: string; dopo: string[] }

export const STATI: { id: StatoLavoro; nome: string }[] = [
  { id: 'da_fare', nome: 'Da fare' },
  { id: 'in_corso', nome: 'In corso' },
  { id: 'fatto', nome: 'Fatto' },
]
export const PESO: Record<Priorita, number> = { alta: 0, media: 1, bassa: 2 }

/** Un lavoro è bloccato se non è finito e ne aspetta uno che non è «fatto» (o che non esiste più). */
export function bloccatoDa(l: LavoroP, tutti: LavoroP[]): LavoroP[] {
  if (l.stato === 'fatto') return []
  return l.dopo.map((id) => tutti.find((x) => x.id === id)).filter((x): x is LavoroP => !!x && x.stato !== 'fatto')
}

/** Ordine di esecuzione: prima chi non aspetta nessuno. A parità, priorità più alta. Un ciclo non rompe nulla: i lavori rimasti vanno in coda. */
export function ordineTimeline(lavori: LavoroP[]): LavoroP[] {
  const ids = new Set(lavori.map((l) => l.id))
  const messi = new Set<string>()
  const out: LavoroP[] = []
  let resto = [...lavori]
  while (resto.length) {
    const pronti = resto.filter((l) => l.dopo.filter((d) => ids.has(d)).every((d) => messi.has(d))).sort((a, b) => PESO[a.priorita] - PESO[b.priorita])
    if (!pronti.length) { out.push(...resto); break }
    for (const l of pronti) { out.push(l); messi.add(l.id) }
    resto = resto.filter((l) => !messi.has(l.id))
  }
  return out
}

/** Chi fa cosa: un gruppo per responsabile, con i lavori e a chi passa il testimone (i lavori che lo aspettano). */
export function perResponsabile(lavori: LavoroP[]): { chi: string; lavori: LavoroP[]; passaA: string[] }[] {
  const chi = [...new Set(lavori.map((l) => l.chi))]
  return chi.map((c) => {
    const miei = lavori.filter((l) => l.chi === c)
    const ids = new Set(miei.map((l) => l.id))
    const passaA = [...new Set(lavori.filter((l) => l.chi !== c && l.dopo.some((d) => ids.has(d))).map((l) => l.chi))]
    return { chi: c, lavori: miei, passaA }
  })
}
