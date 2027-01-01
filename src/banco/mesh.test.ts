import test from 'node:test'
import assert from 'node:assert/strict'
import { componenti } from './mesh.ts'

/** Cubo di lato 1 con vertici NON saldati (come uno STL): 12 triangoli, 36 vertici. */
function cubo(ox: number, oy = 0, oz = 0) {
  const P = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]]
  const F = [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[2,3,7],[2,7,6],[1,2,6],[1,6,5],[3,0,4],[3,4,7]]
  const v: number[] = [], i: number[] = []
  for (const f of F) for (const k of f) { const p = P[k]!; i.push(v.length / 3); v.push(p[0]! + ox, p[1]! + oy, p[2]! + oz) }
  return { v, i }
}
function unisci(...m: { v: number[]; i: number[] }[]) { const v: number[] = [], i: number[] = []; for (const x of m) { const o = v.length / 3; v.push(...x.v); i.push(...x.i.map((n) => n + o)) } return { vertici: v, indici: i } }

test('due cubi lontani, vertici non saldati: due parti da 12 triangoli', () => {
  const c = componenti(unisci(cubo(0), cubo(5)))
  assert.equal(c.length, 2)
  assert.deepEqual(c.map((p) => p.triangoli), [12, 12])
  assert.ok(c.some((p) => p.min[0] === 0 && p.max[0] === 1) && c.some((p) => p.min[0] === 5 && p.max[0] === 6))
})

test('due cubi che condividono una faccia (vertici coincidenti): una sola parte', () => {
  assert.equal(componenti(unisci(cubo(0), cubo(1))).length, 1)
})

test('cubi separati da una fessura più grande della tolleranza restano separati; più piccola si saldano', () => {
  assert.equal(componenti(unisci(cubo(0), cubo(1.01)), 1e-4).length, 2)
  assert.equal(componenti(unisci(cubo(0), cubo(1.00005)), 1e-3).length, 1)
})

test('tre parti ordinate per dimensione; indici validi e vuoto gestito', () => {
  const grande = cubo(0), p = unisci(grande, cubo(10), cubo(20))
  const c = componenti({ vertici: p.vertici, indici: p.indici.slice(0, 12 * 3 + 6) })   // secondo cubo a metà
  assert.equal(c.length, 2)
  assert.ok(c[0]!.triangoli >= c[1]!.triangoli)
  for (const x of c) assert.ok(x.indici.every((n) => n < x.vertici.length / 3))
  assert.deepEqual(componenti({ vertici: [], indici: [] }), [])
})
