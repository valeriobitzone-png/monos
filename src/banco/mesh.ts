/**
 * Divisione di una mesh in parti: componenti connesse.
 * Le mesh generate o da STL hanno vertici duplicati: prima si saldano i vertici che coincidono (entro `tol`),
 * poi si uniscono i triangoli che condividono un vertice saldato. Dal risultato nascono le parti del documento.
 * Non è una "ricostruzione" CAD: restituisce mesh separate, nient'altro.
 */
export interface MeshGrezza { vertici: ArrayLike<number>; indici: ArrayLike<number> }
export interface ParteMesh { vertici: Float32Array; indici: Uint32Array; triangoli: number; min: [number, number, number]; max: [number, number, number] }

export function componenti(m: MeshGrezza, tol = 1e-4): ParteMesh[] {
  const nv = Math.floor(m.vertici.length / 3), nt = Math.floor(m.indici.length / 3)
  // 1. saldatura per posizione (griglia di lato `tol`, con controllo dei vicini sulle celle adiacenti)
  const canon = new Int32Array(nv).fill(-1)
  const celle = new Map<string, number[]>()
  const chiave = (x: number, y: number, z: number) => `${Math.round(x / tol)},${Math.round(y / tol)},${Math.round(z / tol)}`
  for (let i = 0; i < nv; i++) {
    const x = m.vertici[i * 3]!, y = m.vertici[i * 3 + 1]!, z = m.vertici[i * 3 + 2]!
    let trovato = -1
    const cx = Math.round(x / tol), cy = Math.round(y / tol), cz = Math.round(z / tol)
    outer: for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const lista = celle.get(`${cx + a},${cy + b},${cz + c}`); if (!lista) continue
      for (const j of lista) { if (Math.hypot(m.vertici[j * 3]! - x, m.vertici[j * 3 + 1]! - y, m.vertici[j * 3 + 2]! - z) <= tol) { trovato = canon[j]!; break outer } }
    }
    canon[i] = trovato >= 0 ? trovato : i
    const k = chiave(x, y, z); const l = celle.get(k); if (l) l.push(i); else celle.set(k, [i])
  }
  // 2. union-find sui vertici canonici
  const padre = new Int32Array(nv); for (let i = 0; i < nv; i++) padre[i] = i
  const trova = (a: number): number => { while (padre[a] !== a) { padre[a] = padre[padre[a]!]!; a = padre[a]! } return a }
  const unisci = (a: number, b: number) => { const ra = trova(a), rb = trova(b); if (ra !== rb) padre[ra] = rb }
  for (let t = 0; t < nt; t++) {
    const a = canon[m.indici[t * 3]!]!, b = canon[m.indici[t * 3 + 1]!]!, c = canon[m.indici[t * 3 + 2]!]!
    unisci(a, b); unisci(b, c)
  }
  // 3. raggruppa i triangoli per radice
  const gruppi = new Map<number, number[]>()
  for (let t = 0; t < nt; t++) { const r = trova(canon[m.indici[t * 3]!]!); const g = gruppi.get(r); if (g) g.push(t); else gruppi.set(r, [t]) }
  const out: ParteMesh[] = []
  for (const tri of gruppi.values()) {
    const remap = new Map<number, number>(); const v: number[] = []; const idx: number[] = []
    const min: [number, number, number] = [Infinity, Infinity, Infinity], max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
    for (const t of tri) for (let k = 0; k < 3; k++) {
      const o = m.indici[t * 3 + k]!
      let n = remap.get(o)
      if (n === undefined) {
        n = v.length / 3; remap.set(o, n)
        const p = [m.vertici[o * 3]!, m.vertici[o * 3 + 1]!, m.vertici[o * 3 + 2]!]
        v.push(...p); for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i]!, p[i]!); max[i] = Math.max(max[i]!, p[i]!) }
      }
      idx.push(n)
    }
    out.push({ vertici: Float32Array.from(v), indici: Uint32Array.from(idx), triangoli: tri.length, min, max })
  }
  return out.sort((a, b) => b.triangoli - a.triangoli)
}
