import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nomeDaId, agentiUfficio } from './ufficio.ts'

test('il nome si ricava dall’id', () => {
  assert.equal(nomeDaId('r1.nikla'), 'Nikla')
  assert.equal(nomeDaId('sara'), 'Sara')
  assert.equal(nomeDaId('c2.machia'), 'Machia')
  assert.equal(nomeDaId('x1.big-boss'), 'Big boss')
})
test('gli agenti dell’Ufficio sono gli id che non sono MONOS', () => {
  const conv = { 'm-1|-': [{ ruolo: 'utente' as const, testo: 'a' }], 'r1.nikla|-': [{ ruolo: 'utente' as const, testo: 'ciao' }], 'sara|p1': [{ ruolo: 'utente' as const, testo: 'x' }] }
  const ag = { 'r2.leo': { stato: 'lavora' as const, compito: 'x', ts: 1, disp: 'u' }, 'm-1': { stato: 'libero' as const, compito: '', ts: 1, disp: 'u' } }
  assert.deepEqual(agentiUfficio(['m-1'], conv, ag).map((a) => a.id), ['r2.leo', 'r1.nikla'])
})
