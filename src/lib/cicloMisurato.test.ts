import test from 'node:test'
import assert from 'node:assert/strict'
import { nuovo, registra, puoContinuare, riepilogo } from './cicloMisurato.ts'
const o = { nome: 'recupero', metrica: 'richiamo', direzione: 'sale' as const, margine: 0.01, maxProve: 3, maxMs: 1000 }
test('tiene solo oltre il margine, altrimenti ripristina', () => {
  let s = nuovo(o, 0.5)
  s = registra(s, 'a', 0.505, 1); assert.equal(s.base, 0.5); assert.equal(s.prove[0].esito, 'ripristinata')
  s = registra(s, 'b', 0.6, 2); assert.equal(s.base, 0.6); assert.equal(s.prove[1].esito, 'tenuta')
})
test('direzione scende', () => {
  let s = nuovo({ ...o, direzione: 'scende' }, 10); s = registra(s, 'x', 8, 1); assert.equal(s.base, 8)
})
test('errore e limite di prove fermano il ciclo', () => {
  let s = registra(nuovo(o, 1), 'a', null, 1); assert.equal(s.fermo, 'errore'); assert.equal(registra(s, 'b', 9, 2).prove.length, 1)
  let t = nuovo(o, 0); for (const m of [0.1, 0.2, 0.3]) t = registra(t, 'i', m, 1)
  assert.equal(t.fermo, 'limite_prove'); assert.equal(puoContinuare(t, 0, 1), false)
  assert.equal(puoContinuare(nuovo(o, 0), 0, 2000), false)
})
test('riepilogo con numeri veri', () => {
  const s = registra(nuovo(o, 0.5), 'a', 0.7, 1)
  assert.match(riepilogo(s, 0.5), /1 prove, 1 tenute, 0 scartate; richiamo da 0.5 a 0.7/)
})
