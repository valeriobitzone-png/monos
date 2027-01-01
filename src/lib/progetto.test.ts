import test from 'node:test'
import assert from 'node:assert/strict'
import { bloccatoDa, ordineTimeline, perResponsabile, type LavoroP } from './progetto.ts'

const L = (id: string, o: Partial<LavoroP> = {}): LavoroP => ({ id, nome: id, stato: 'da_fare', priorita: 'media', chi: 'A', dopo: [], ...o })

test('bloccato solo se aspetta un lavoro non finito', () => {
  const a = L('a'), b = L('b', { dopo: ['a'] })
  assert.deepEqual(bloccatoDa(b, [a, b]).map((x) => x.id), ['a'])
  assert.equal(bloccatoDa(b, [{ ...a, stato: 'fatto' }, b]).length, 0)
  assert.equal(bloccatoDa({ ...b, stato: 'fatto' }, [a]).length, 0)
})
test('la timeline mette prima ciò che non aspetta nessuno, poi per priorità', () => {
  const o = ordineTimeline([L('c', { dopo: ['b'] }), L('b', { dopo: ['a'] }), L('a', { priorita: 'bassa' }), L('z', { priorita: 'alta' })])
  assert.deepEqual(o.map((x) => x.id), ['z', 'a', 'b', 'c'])
})
test('un ciclo non blocca la timeline', () => {
  const o = ordineTimeline([L('a', { dopo: ['b'] }), L('b', { dopo: ['a'] })])
  assert.equal(o.length, 2)
})
test('una dipendenza da un lavoro che non c’è più non blocca', () => {
  assert.deepEqual(ordineTimeline([L('a', { dopo: ['sparito'] })]).map((x) => x.id), ['a'])
})
test('chi fa cosa e a chi passa il testimone', () => {
  const g = perResponsabile([L('a', { chi: 'X' }), L('b', { chi: 'Y', dopo: ['a'] })])
  assert.deepEqual(g.find((x) => x.chi === 'X')?.passaA, ['Y'])
  assert.deepEqual(g.find((x) => x.chi === 'Y')?.passaA, [])
})
