import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attivi, normalizzaPermessi, supportate } from './permessiProgramma.ts'

test('di base nessun permesso', () => { assert.deepEqual(attivi(undefined, 'claude'), []); assert.equal(normalizzaPermessi({}), undefined) })
test('conta solo ciò che il programma sa far rispettare', () => {
  const p = normalizzaPermessi({ leggi: true, web: true, connettori: true })!
  assert.deepEqual(attivi(p, 'claude'), ['leggi', 'web', 'connettori'])
  assert.deepEqual(attivi(p, 'codex'), ['leggi'])
  assert.deepEqual(attivi(p, 'grok'), [])
})
test('cartella: solo percorsi assoluti senza ..', () => {
  assert.equal(normalizzaPermessi({ leggi: true, cartella: '/Users/x/prog' })?.cartella, '/Users/x/prog')
  assert.equal(normalizzaPermessi({ leggi: true, cartella: '../x' })?.cartella, undefined)
  assert.equal(normalizzaPermessi({ leggi: true, cartella: '/a/../etc' })?.cartella, undefined)
})
test('programmi supportati', () => { assert.ok(supportate('claude').includes('connettori')); assert.deepEqual(supportate('kimi'), []) })

test('«invii» conta solo se i connettori sono concessi e il programma è Claude Code', async () => {
  const { attivi } = await import('./permessiProgramma.ts')
  assert.deepEqual(attivi({ leggi: false, scrivi: false, comandi: false, web: false, connettori: false, invii: true }, 'claude'), [])
  assert.deepEqual(attivi({ leggi: false, scrivi: false, comandi: false, web: false, connettori: true, invii: true }, 'claude'), ['connettori', 'invii'])
  assert.deepEqual(attivi({ leggi: false, scrivi: false, comandi: false, web: false, connettori: true, invii: true }, 'codex'), [])
})
