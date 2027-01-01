/**
 * Cinematica inversa per i bracci della tavola: catena di segmenti rigidi, base fissa, punta che insegue un bersaglio.
 * Metodo CCD (Cyclic Coordinate Descent) con limite di piegatura per ogni giunto e ostacoli sferici.
 *
 * Onestà: è un risolutore geometrico a catena aperta, non un controllo di motori reali. Dice sempre se ha raggiunto
 * il bersaglio, quanto manca e se un vincolo è stato violato; non finge soluzioni.
 */
export type V = [number, number, number]
export interface Ostacolo { centro: V; raggio: number }
export interface OpzioniIk { lunghezze: number[]; base: V; /** angolo massimo (gradi) tra un segmento e il precedente, uno per giunto da 1 a n-1; il primo giunto (base) è libero */ limitiGradi?: number[]; ostacoli?: Ostacolo[]; iterazioni?: number; tolleranza?: number; iniziale?: V[] }
export interface RisultatoIk { punti: V[]; errore: number; raggiunto: boolean; limitiRispettati: boolean; collisione: boolean; iterazioni: number; motivo?: string }

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const len = (a: V) => Math.hypot(a[0], a[1], a[2])
const norm = (a: V): V => { const l = len(a); return l < 1e-12 ? [0, 0, 0] : mul(a, 1 / l) }
/** Rotazione di Rodrigues di `p` attorno all'asse unitario `k` di `ang` radianti. */
function ruota(p: V, k: V, ang: number): V {
  const c = Math.cos(ang), s = Math.sin(ang)
  return add(add(mul(p, c), mul(cross(k, p), s)), mul(k, dot(k, p) * (1 - c)))
}
const angolo = (a: V, b: V) => Math.acos(Math.max(-1, Math.min(1, dot(norm(a), norm(b)))))

function distPuntoSegmento(p: V, a: V, b: V): number {
  const ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
  return len(sub(p, add(a, mul(ab, t))))
}
export function inCollisione(punti: V[], ostacoli: Ostacolo[]): boolean {
  for (const o of ostacoli) for (let i = 0; i + 1 < punti.length; i++) if (distPuntoSegmento(o.centro, punti[i]!, punti[i + 1]!) < o.raggio) return true
  return false
}
function limitiOk(punti: V[], lim: number[] | undefined): boolean {
  if (!lim) return true
  for (let i = 1; i + 1 < punti.length; i++) {
    const l = lim[i - 1]; if (l === undefined) continue
    if (angolo(sub(punti[i]!, punti[i - 1]!), sub(punti[i + 1]!, punti[i]!)) > (l * Math.PI) / 180 + 1e-6) return false
  }
  return true
}

export function risolvi(bersaglio: V, o: OpzioniIk): RisultatoIk {
  const n = o.lunghezze.length
  if (n < 1 || o.lunghezze.some((l) => !(l > 0) || !Number.isFinite(l))) return { punti: [o.base], errore: Infinity, raggiunto: false, limitiRispettati: true, collisione: false, iterazioni: 0, motivo: 'Lunghezze dei segmenti non valide.' }
  const ostacoli = o.ostacoli ?? [], lim = o.limitiGradi, tol = o.tolleranza ?? 1e-3, maxIt = o.iterazioni ?? 200
  // posa di partenza: quella data oppure la catena stesa verso il bersaglio ma leggermente piegata (evita il caso degenere in linea retta)
  let p: V[] = o.iniziale && o.iniziale.length === n + 1 ? o.iniziale.map((x) => [...x] as V) : (() => {
    const d = norm(sub(bersaglio, o.base)); const perp = Math.abs(d[2]) < 0.9 ? norm(cross(d, [0, 0, 1])) : norm(cross(d, [1, 0, 0]))
    const r: V[] = [[...o.base] as V]; let dir = d
    for (let i = 0; i < n; i++) { dir = norm(add(dir, mul(perp, i % 2 ? -0.15 : 0.15))); r.push(add(r[i]!, mul(dir, o.lunghezze[i]!))) }
    return r
  })()
  p[0] = [...o.base] as V
  const portata = o.lunghezze.reduce((a, b) => a + b, 0)
  let it = 0
  for (; it < maxIt; it++) {
    if (len(sub(p[n]!, bersaglio)) <= tol) break
    for (let j = n - 1; j >= 0; j--) {
      const perno = p[j]!
      const aPunta = sub(p[n]!, perno), aBers = sub(bersaglio, perno)
      const asse = cross(aPunta, aBers); if (len(asse) < 1e-12) continue
      const k = norm(asse); let ang = angolo(aPunta, aBers)
      // si prova l'angolo intero e, se viola i limiti o urta un ostacolo, lo si riduce a metà finché va bene
      for (let t = 0; t < 8; t++) {
        const nuovo = p.slice(); for (let i = j + 1; i <= n; i++) nuovo[i] = add(perno, ruota(sub(p[i]!, perno), k, ang))
        if (limitiOk(nuovo, lim) && !inCollisione(nuovo, ostacoli)) { p = nuovo; break }
        ang /= 2
      }
    }
  }
  const errore = len(sub(p[n]!, bersaglio))
  const rag = errore <= tol * 5
  const coll = inCollisione(p, ostacoli), lok = limitiOk(p, lim)
  const motivo = rag ? undefined : len(sub(bersaglio, o.base)) > portata ? 'Il bersaglio è oltre la portata del braccio.' : coll ? 'Un ostacolo blocca il percorso.' : !lok ? 'I limiti dei giunti non permettono di arrivarci.' : 'Non convergenza entro le iterazioni.'
  return { punti: p, errore, raggiunto: rag, limitiRispettati: lok, collisione: coll, iterazioni: it, ...(motivo ? { motivo } : {}) }
}
