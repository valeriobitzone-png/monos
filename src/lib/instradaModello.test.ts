import { test } from 'node:test'
import assert from 'node:assert/strict'
import { livelloDi, difficolta, instrada } from './instradaModello.ts'

const r = (testo: string, extra: Partial<{ haImmagine: boolean; messaggiPrima: number }> = {}) => ({ testo, haImmagine: false, messaggiPrima: 0, ...extra })

test('livelli dedotti dal nome, sconosciuti = null', () => {
  assert.equal(livelloDi('claude-haiku-5-5'), 'leggero')
  assert.equal(livelloDi('claude-opus-5-5'), 'forte')
  assert.equal(livelloDi('claude-sonnet-5-5'), 'medio')
  assert.equal(livelloDi('modello-misterioso'), null)
})
test('difficoltà: saluto leggero, codice lungo forte', () => {
  assert.equal(difficolta(r('ciao, che ore sono a Roma?')), 'leggero')
  assert.equal(difficolta(r('analizza questo errore ```x``` ' + 'a'.repeat(1300))), 'forte')
})
test('sceglie solo tra i modelli disponibili', () => {
  const s = instrada(r('analizza questo bug e proponi un refactor'), 'sonnet-x', ['haiku-x'])
  assert.equal(s.modello, 'sonnet-x')
  const forte = instrada(r('analizza questo errore ```x``` ' + 'a'.repeat(1300)), 'sonnet-x', ['opus-x', 'haiku-x'])
  assert.equal(forte.modello, 'opus-x'); assert.equal(forte.instradato, true)
})
test('compito semplice va sul leggero, se c\'è', () => {
  assert.equal(instrada(r('ciao'), 'sonnet-x', ['haiku-x']).modello, 'haiku-x')
})
test('mai un modello più debole per un compito difficile', () => {
  const s = instrada(r('analizza questo errore ```x``` ' + 'a'.repeat(1300)), 'haiku-x', ['sonnet-x'])
  assert.equal(s.modello, 'sonnet-x')
  assert.equal(instrada(r('analizza questo errore ```x``` ' + 'a'.repeat(1300)), 'sonnet-x', ['haiku-x']).modello, 'sonnet-x')
})
test('immagine, un solo modello o nomi sconosciuti: resta il principale', () => {
  assert.equal(instrada(r('ciao', { haImmagine: true }), 'sonnet-x', ['haiku-x']).instradato, false)
  assert.equal(instrada(r('ciao'), 'sonnet-x', []).instradato, false)
  assert.equal(instrada(r('ciao'), 'sonnet-x', ['boh-1', 'boh-2']).instradato, false)
})

test('con i nomi brevi di Claude Code: domanda semplice → haiku, compito tecnico lungo → opus', () => {
  const dispo = ['haiku', 'sonnet', 'opus']
  assert.equal(instrada({ testo: 'ciao, che ore sono a Roma?', haImmagine: false, messaggiPrima: 1 }, 'sonnet', dispo).modello, 'haiku')
  assert.equal(instrada({ testo: 'analizza questa architettura '.repeat(60) + '```ts\ncode```', haImmagine: false, messaggiPrima: 3 }, 'sonnet', dispo).modello, 'opus')
})
