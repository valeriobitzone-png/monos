import test from 'node:test'
import assert from 'node:assert/strict'
import { risolvi, inCollisione, type V } from './ik.ts'

const lung = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const base: V = [0, 0, 0]

test('raggiunge un bersaglio dentro la portata e le lunghezze dei segmenti restano rigide', () => {
  const r = risolvi([1.2, 0.8, 0.5], { lunghezze: [1, 1, 0.8], base })
  assert.ok(r.raggiunto, `errore ${r.errore}`)
  const L = [1, 1, 0.8]
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(lung(r.punti[i]!, r.punti[i + 1]!) - L[i]!) < 1e-6)
  assert.deepEqual(r.punti[0], base)
})

test('oltre la portata: non raggiunto, dice perché, e la punta punta verso il bersaglio', () => {
  const r = risolvi([10, 0, 0], { lunghezze: [1, 1], base })
  assert.ok(!r.raggiunto); assert.match(r.motivo!, /portata/)
  assert.ok(r.errore < 10 && r.punti[2]![0] > 1.9)
})

test('limiti dei giunti: la piegatura non supera il massimo, anche se così il bersaglio non si raggiunge', () => {
  // con 30° massimi non si può piegare per toccare un punto vicino alla base
  const r = risolvi([0.3, 0.5, 0], { lunghezze: [1, 1, 1], base, limitiGradi: [30, 30] })
  assert.ok(r.limitiRispettati)
  assert.ok(!r.raggiunto)
  assert.match(r.motivo!, /limiti|ostacolo|convergenza/)
})

test('con limiti larghi lo stesso bersaglio si raggiunge', () => {
  assert.ok(risolvi([0.3, 0.5, 0], { lunghezze: [1, 1, 1], base, limitiGradi: [170, 170] }).raggiunto)
})

test('ostacolo: la soluzione trovata non lo attraversa; se è bloccato lo dice', () => {
  const ostacoli = [{ centro: [1, 0.05, 0] as V, raggio: 0.2 }]
  const r = risolvi([2, 0, 0], { lunghezze: [1, 1], base, ostacoli })
  assert.ok(!inCollisione(r.punti, ostacoli) || !r.raggiunto)
  assert.equal(r.collisione, inCollisione(r.punti, ostacoli))
})

test('ingressi non validi gestiti senza eccezioni', () => {
  assert.ok(!risolvi([1, 1, 1], { lunghezze: [], base }).raggiunto)
  assert.ok(!risolvi([1, 1, 1], { lunghezze: [1, -1], base }).raggiunto)
  assert.ok(!risolvi([1, 1, 1], { lunghezze: [1, Number.NaN], base }).raggiunto)
})

test('bersaglio già sulla punta: nessun movimento', () => {
  const r = risolvi([2, 0, 0], { lunghezze: [1, 1], base, iniziale: [[0, 0, 0], [1, 0, 0], [2, 0, 0]] })
  assert.ok(r.raggiunto && r.iterazioni === 0)
})
