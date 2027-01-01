// Analisi reali sulla geometria (nessuna stima inventata). Le coordinate sono nelle unità del file (per convenzione 1 unità = 1 m).
// Ogni funzione dice cosa ha davvero misurato; quello che non si può misurare qui resta «non eseguito» (vedi tavolo.ts).
export interface MeshDati { pos: ArrayLike<number>; indice?: ArrayLike<number>; uv?: ArrayLike<number> }
type V = [number, number, number]

function* triangoli(m: MeshDati): Generator<[V, V, V]> {
  const n = m.indice ? m.indice.length : Math.floor(m.pos.length / 3)
  const p = (i: number): V => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]]
  for (let t = 0; t + 2 < n; t += 3) yield m.indice ? [p(m.indice[t]), p(m.indice[t + 1]), p(m.indice[t + 2])] : [p(t), p(t + 1), p(t + 2)]
}
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const lung = (a: V) => Math.hypot(a[0], a[1], a[2])

export interface EsitoSbalzi { areaTotale: number; areaSbalzo: number; percento: number; triangoliSbalzo: number }
/** Sbalzi per stampa: area delle facce rivolte verso il basso più inclinate di `angolo` gradi rispetto alla verticale, escluse quelle appoggiate sul piatto (quota minima). `su` = direzione di costruzione. */
export function sbalzi(mesh: MeshDati[], angolo = 45, su: V = [0, 1, 0]): EsitoSbalzi {
  const soglia = Math.sin((angolo * Math.PI) / 180)
  let minQ = Infinity
  for (const m of mesh) for (let i = 0; i + 2 < m.pos.length; i += 3) minQ = Math.min(minQ, dot([m.pos[i], m.pos[i + 1], m.pos[i + 2]], su))
  let tot = 0, sb = 0, nSb = 0
  for (const m of mesh) for (const [a, b, c] of triangoli(m)) {
    const n = cross(sub(b, a), sub(c, a)), area = lung(n) / 2
    if (area < 1e-18) continue
    tot += area
    const giu = -dot(n, su) / (2 * area)                 // 1 = guarda dritto in basso
    const quota = Math.max(dot(a, su), dot(b, su), dot(c, su))
    if (quota - minQ < 1e-6 * Math.max(1, Math.abs(minQ))) continue   // sul piatto
    if (giu > soglia) { sb += area; nSb++ }
  }
  return { areaTotale: tot, areaSbalzo: sb, percento: tot > 0 ? (sb / tot) * 100 : 0, triangoliSbalzo: nSb }
}

export interface EsitoSpessore { min: number; p5: number; mediana: number; campioni: number; validi: number }
/** Spessore: da punti campione sulla superficie si lancia un raggio verso l'interno (contro la normale) e si misura fino alla prima faccia opposta.
 *  È una misura per campionamento: dice lo spessore dove ha misurato, non garantisce che non ci siano zone più sottili tra i campioni. Le mesh aperte danno meno campioni validi. */
export function spessore(mesh: MeshDati[], campioni = 300): EsitoSpessore {
  const tri: number[] = []
  for (const m of mesh) for (const [a, b, c] of triangoli(m)) tri.push(...a, ...b, ...c)
  const N = tri.length / 9
  if (N === 0) return { min: 0, p5: 0, mediana: 0, campioni: 0, validi: 0 }
  const passo = Math.max(1, Math.floor(N / campioni)), misure: number[] = []
  let usati = 0
  for (let s = 0; s < N && usati < campioni; s += passo) {
    usati++
    const o = s * 9
    const a: V = [tri[o], tri[o + 1], tri[o + 2]], b: V = [tri[o + 3], tri[o + 4], tri[o + 5]], c: V = [tri[o + 6], tri[o + 7], tri[o + 8]]
    const n0 = cross(sub(b, a), sub(c, a)), L = lung(n0); if (L < 1e-18) continue
    const d: V = [-n0[0] / L, -n0[1] / L, -n0[2] / L]
    const cen: V = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]
    const eps = 1e-7 * Math.max(1, lung(cen))
    const orig: V = [cen[0] + d[0] * eps, cen[1] + d[1] * eps, cen[2] + d[2] * eps]
    let best = Infinity
    for (let t = 0; t < N; t++) {
      if (t === s) continue
      const q = t * 9
      const v0: V = [tri[q], tri[q + 1], tri[q + 2]], e1: V = [tri[q + 3] - v0[0], tri[q + 4] - v0[1], tri[q + 5] - v0[2]], e2: V = [tri[q + 6] - v0[0], tri[q + 7] - v0[1], tri[q + 8] - v0[2]]
      const h = cross(d, e2), det = dot(e1, h)
      if (Math.abs(det) < 1e-14) continue
      const f = 1 / det, sv = sub(orig, v0), u = f * dot(sv, h)
      if (u < 0 || u > 1) continue
      const qv = cross(sv, e1), v = f * dot(d, qv)
      if (v < 0 || u + v > 1) continue
      const tt = f * dot(e2, qv)
      if (tt > eps && tt < best) best = tt
    }
    if (Number.isFinite(best)) misure.push(best)
  }
  misure.sort((x, y) => x - y)
  const at = (p: number) => misure.length ? misure[Math.min(misure.length - 1, Math.floor(p * misure.length))] : 0
  return { min: misure[0] ?? 0, p5: at(0.05), mediana: at(0.5), campioni: usati, validi: misure.length }
}

export interface EsitoUv { mesh: number; conUv: number; senzaUv: number; fuoriRange: number; degeneri: number }
/** UV: quante mesh hanno coordinate texture, quante coordinate cadono fuori da 0–1 (ripetizione) e quanti triangoli hanno area UV nulla. */
export function controlloUv(mesh: MeshDati[]): EsitoUv {
  let conUv = 0, fuori = 0, deg = 0, tot = 0
  for (const m of mesh) {
    if (!m.uv || m.uv.length === 0) continue
    conUv++
    for (let i = 0; i < m.uv.length; i++) { tot++; if (m.uv[i] < -1e-6 || m.uv[i] > 1 + 1e-6) fuori++ }
    const n = m.indice ? m.indice.length : Math.floor(m.uv.length / 2)
    for (let t = 0; t + 2 < n; t += 3) {
      const ix = m.indice ? [m.indice[t], m.indice[t + 1], m.indice[t + 2]] : [t, t + 1, t + 2]
      const [a, b, c] = ix.map((i) => [m.uv![i * 2], m.uv![i * 2 + 1]])
      if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) < 1e-12) deg++
    }
  }
  return { mesh: mesh.length, conUv, senzaUv: mesh.length - conUv, fuoriRange: tot ? fuori / tot : 0, degeneri: deg }
}

/** STL binario (stampa): triangoli nelle unità del file moltiplicate per `scala` (di solito 1000: da metri a millimetri, l'unità degli slicer). */
export function stlBinario(mesh: MeshDati[], scala = 1000): Uint8Array {
  let n = 0
  for (const m of mesh) n += (m.indice ? m.indice.length : Math.floor(m.pos.length / 3)) / 3
  const buf = new ArrayBuffer(84 + n * 50), dv = new DataView(buf)
  const nome = 'MONOS laboratorio 3D'; for (let i = 0; i < nome.length; i++) dv.setUint8(i, nome.charCodeAt(i))
  dv.setUint32(80, n, true)
  let o = 84
  for (const m of mesh) for (const [a, b, c] of triangoli(m)) {
    const nn = cross(sub(b, a), sub(c, a)), L = lung(nn) || 1
    const valori = [nn[0] / L, nn[1] / L, nn[2] / L, ...a, ...b, ...c]
    valori.forEach((x, k) => { dv.setFloat32(o, k < 3 ? x : x * scala, true); o += 4 })
    dv.setUint16(o, 0, true); o += 2
  }
  return new Uint8Array(buf)
}
