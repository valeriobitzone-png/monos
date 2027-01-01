import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizza, importa } from '../monos.ts'

test('legge la lista salvata dal 3D (senza id)', () => {
  const l = normalizza([{ nome: 'Ruben', tuta: '#F5F5F5', secondo: '#141414', visiera: '#FF0000', occhi: 'felice', carattere: 'Calmo', collegamento: 'hermes' }])
  assert.equal(l.length, 1)
  assert.equal(l[0].occhi, 'felice')
  assert.ok(l[0].id.startsWith('n-ruben'))
})
test('la tuta diventa uno degli 11 preset dell\'Ufficio e la visiera non si sceglie', () => {
  const l = normalizza([{ nome: 'A', tuta: '#0A50F0', visiera: '#FF0000' }, { nome: 'B', tuta: '#FF9A3C' }, { nome: 'C', tuta: '#E01A2E' }])
  assert.equal(l[0].tuta, '#0B55F0')
  assert.equal(l[1].tuta, '#F58A14')
  assert.equal(l[2].tuta, '#E01A2E')
  assert.equal('visiera' in l[0], false)
})
test('scarta voci senza nome e colori storti', () => {
  const l = normalizza([{ nome: '' }, { nome: 'A', tuta: 'rosso' }, 5, null])
  assert.equal(l.length, 1)
  assert.equal(l[0].tuta, '#E6E3EE')
})
test('due MONOS con lo stesso nome hanno id diversi', () => {
  const l = normalizza([{ nome: 'Luna' }, { nome: 'Luna' }])
  assert.notEqual(l[0].id, l[1].id)
})
test('importa: JSON rotto e lista vuota sono errori', () => {
  assert.equal(importa('{').ok, false)
  assert.equal(importa('[]').ok, false)
  assert.equal(importa('[{"nome":"Ok"}]').ok, true)
})
