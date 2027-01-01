import test from 'node:test'
import assert from 'node:assert/strict'
import { disegna, livelli } from './diagramma.ts'
const d = { titolo: 'Ciclo', nodi: [{ id: 'a', etichetta: 'Ricerca' }, { id: 'b', etichetta: 'WHAT IF', accento: true }, { id: 'c', etichetta: 'Decisione' }], archi: [{ da: 'a', a: 'b' }, { da: 'b', a: 'c', etichetta: 'prova' }, { da: 'c', a: 'a' }, { da: 'x', a: 'a' }] }
test('livelli e cicli: non si blocca e rispetta l\'ordine', () => {
  const l = livelli(d); assert.ok(l.get('b')! >= l.get('a')!)
})
test('svg: niente ombre, un solo accento, archi verso nodi inesistenti scartati', () => {
  const s = disegna(d)
  assert.match(s, /^<svg/); assert.doesNotMatch(s, /filter|shadow/)
  assert.equal((s.match(/var\(--accento/g) ?? []).length, 1)
  assert.equal((s.match(/marker-end/g) ?? []).length, 3)
})
test('testo sempre escapato', () => {
  assert.doesNotMatch(disegna({ nodi: [{ id: 'a', etichetta: '<script>' }], archi: [] }), /<script>/)
})
