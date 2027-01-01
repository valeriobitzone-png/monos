import test from 'node:test'
import assert from 'node:assert/strict'
import { sbalzi, spessore, controlloUv, stlBinario, type MeshDati } from './analisi.ts'
import { bordiAperti } from './tavolo.ts'

/** Parallelepipedo come mesh indicizzata; `dentro` inverte le normali (parete interna di un guscio cavo). */
function scatola(min: number[], max: number[], dentro = false): MeshDati {
  const [x0, y0, z0] = min, [x1, y1, z1] = max
  const pos = [x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1]
  const idx = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5]
  if (dentro) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t }
  return { pos, indice: idx }
}

/** Gira i triangoli in modo che le normali guardino lontano da `centro`. */
function orienta(pos: number[], idx: number[], centro: number[]): number[] {
  const out = [...idx]
  for (let t = 0; t < out.length; t += 3) {
    const P = [0, 1, 2].map((k) => [pos[out[t + k] * 3], pos[out[t + k] * 3 + 1], pos[out[t + k] * 3 + 2]])
    const u = P[1].map((v, i) => v - P[0][i]), w = P[2].map((v, i) => v - P[0][i])
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
    const c = [0, 1, 2].map((i) => (P[0][i] + P[1][i] + P[2][i]) / 3 - centro[i])
    if (n[0] * c[0] + n[1] * c[1] + n[2] * c[2] < 0) { const x = out[t + 1]; out[t + 1] = out[t + 2]; out[t + 2] = x }
  }
  return out
}

test('sbalzi: un cubo appoggiato non ne ha; una piramide capovolta sì', () => {
  const cubo = sbalzi([scatola([0, 0, 0], [1, 1, 1])])
  assert.equal(cubo.triangoliSbalzo, 0); assert.equal(cubo.percento, 0)
  // piramide con la punta in basso: 4 facce inclinate a ~63° dalla verticale, la base sta in alto
  const pos = [0, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 0.5, 0.7, 0.5]
  const idx = orienta(pos, [0, 1, 2, 0, 2, 3, 4, 1, 0, 4, 2, 1, 4, 3, 2, 4, 0, 3], [0.5, 0.9, 0.5])
  const p = sbalzi([{ pos, indice: idx }])
  assert.ok(p.percento > 50, `percento ${p.percento}`)   // le 4 facce inclinate guardano in basso, la base in alto no
  // con soglia a 80° le facce a ~59° dalla verticale non sono più sbalzi
  assert.equal(sbalzi([{ pos, indice: idx }], 80).triangoliSbalzo, 0)
})

test('spessore: guscio cavo di 0,1 → misura ≈ 0,1', () => {
  const guscio = [scatola([0, 0, 0], [2, 2, 2]), scatola([0.1, 0.1, 0.1], [1.9, 1.9, 1.9], true)]
  const s = spessore(guscio, 200)
  assert.ok(s.validi >= 20, `validi ${s.validi}`)
  assert.ok(Math.abs(s.min - 0.1) < 0.02, `min ${s.min}`)
  assert.ok(s.mediana >= 0.09 && s.mediana <= 0.2, `mediana ${s.mediana}`)
  // pieno: attraversa tutto il cubo
  const pieno = spessore([scatola([0, 0, 0], [2, 2, 2])], 100)
  assert.ok(pieno.min > 1.9 || pieno.validi === 0 || pieno.min >= 1.99, `pieno ${pieno.min}`)
})

test('UV: assenti, fuori range, degeneri', () => {
  const senza = controlloUv([scatola([0, 0, 0], [1, 1, 1])]); assert.equal(senza.senzaUv, 1); assert.equal(senza.conUv, 0)
  const m: MeshDati = { pos: [0, 0, 0, 1, 0, 0, 0, 1, 0], indice: [0, 1, 2], uv: [0, 0, 2, 0, 0, 1] }
  const e = controlloUv([m]); assert.equal(e.conUv, 1); assert.ok(e.fuoriRange > 0); assert.equal(e.degeneri, 0)
  assert.equal(controlloUv([{ ...m, uv: [0, 0, 0, 0, 0, 0] }]).degeneri, 1)
})

test('STL binario: intestazione, conteggio e scala in mm', () => {
  const b = stlBinario([scatola([0, 0, 0], [0.01, 0.02, 0.03])], 1000)
  const dv = new DataView(b.buffer)
  assert.equal(dv.getUint32(80, true), 12); assert.equal(b.byteLength, 84 + 12 * 50)
  let max = 0; for (let t = 0; t < 12; t++) for (let k = 0; k < 9; k++) max = Math.max(max, dv.getFloat32(84 + t * 50 + 12 + k * 4, true))
  assert.ok(Math.abs(max - 30) < 1e-3, `max ${max}`)
  // la normale è unitaria
  const nx = dv.getFloat32(84, true), ny = dv.getFloat32(88, true), nz = dv.getFloat32(92, true)
  assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 1e-4)
  // il cubo è chiuso anche secondo il controllo dei bordi
  const s = scatola([0, 0, 0], [1, 1, 1]); assert.equal(bordiAperti(s.pos, s.indice), 0)
})
