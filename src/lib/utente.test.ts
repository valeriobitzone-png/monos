import test from 'node:test'
import assert from 'node:assert/strict'
import { pulisciNome, inizialeNome, sistemaConNome } from './utente.ts'

test('utente: il nome si ripulisce e si limita', () => {
  assert.equal(pulisciNome('  Valerio   Falzone \n'), 'Valerio Falzone')
  assert.equal(pulisciNome('x'.repeat(80)).length, 40)
  assert.equal(pulisciNome(42), '')
})
test('utente: iniziale maiuscola o vuota', () => {
  assert.equal(inizialeNome('valerio'), 'V')
  assert.equal(inizialeNome('  '), '')
})
test('utente: il messaggio di sistema porta il nome solo se detto', () => {
  assert.equal(sistemaConNome(undefined, ''), undefined)
  assert.equal(sistemaConNome('Sei calmo.', ''), 'Sei calmo.')
  const s = sistemaConNome('Sei calmo.', 'Valerio')!
  assert.ok(s.startsWith('Sei calmo.') && s.includes('si chiama Valerio'))
  assert.ok(sistemaConNome(undefined, 'Ada')!.includes('Ada'))
})

import { identitaMonos, sistemaMonos } from './utente.ts'
test('identità del MONOS: nome, servizio, ruolo e regola «chi sei»', () => {
  const t = sistemaMonos({ nome: 'Ada', carattere: 'Curioso', istruzioni: 'Ti occupi di contabilità.' }, 'Valerio')
  assert.match(t, /«Ada»/); assert.match(t, /al servizio di Valerio/); assert.match(t, /Se ti chiedono chi sei/); assert.match(t, /Ti occupi di contabilità\./)
  assert.match(t, /non presentarti mai come il modello/)
  assert.match(identitaMonos({ nome: 'Bo' }, ''), /al servizio di chi ti usa/)
  assert.doesNotMatch(identitaMonos({ nome: 'Bo' }, ''), /nelle istruzioni qui sotto/)
})
