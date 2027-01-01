// Frasi lente deterministiche (vecchia colonna ambientale, sostituita il 6 nov dal tema di `musica.ts`): restano solo le funzioni pure, con i loro test.
// Nessun brano di terzi: note di una scala fissa scelte da una sequenza deterministica (stesso stato → stessa frase), senza Math.random.
// L'intensità segue il lavoro VERO degli agenti (0 nessuno, 1 uno, 2 più d'uno); il volume è quello delle impostazioni.
export const SCALA = ['D3', 'F3', 'A3', 'C4', 'E4', 'A4', 'D4'] as const
export type Intensita = 0 | 1 | 2

/** Sequenza deterministica (LCG): nessun caso, quindi provabile. */
function prossimo(x: number): number { return (Math.imul(x, 1664525) + 1013904223) >>> 0 }
export function frase(seme: number, intensita: Intensita): string[] {
  const n = intensita === 0 ? 2 : intensita === 1 ? 3 : 4
  const out: string[] = []
  let x = (seme >>> 0) || 1
  for (let i = 0; i < n; i++) { x = prossimo(x); out.push(SCALA[(x >>> 8) % SCALA.length]) }
  return out
}
/** Ogni quanti secondi cade una frase: più lavoro, più vivace, ma sempre lento. */
export const PERIODO_S: Record<Intensita, number> = { 0: 14, 1: 9, 2: 6 }
export function volumeDb(volume: number): number { return volume <= 0 ? -Infinity : Math.max(-40, Math.min(-12, -40 + volume * 28)) }
