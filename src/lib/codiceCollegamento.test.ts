import test from 'node:test'
import assert from 'node:assert/strict'
import { creaCodiceCollegamento, leggiCodiceCollegamento } from './codiceCollegamento.ts'
test('andata e ritorno', () => { const c = { base: 'http://100.64.1.2:47822', codice: 'abC-123' }; assert.deepEqual(leggiCodiceCollegamento(creaCodiceCollegamento(c)), c) })
test('vecchio indirizzo con ?codice', () => assert.deepEqual(leggiCodiceCollegamento('http://100.64.1.2:47822/?codice=xyz'), { base: 'http://100.64.1.2:47822', codice: 'xyz' }))
test('spazi e a capo non rompono il codice', () => { const k = creaCodiceCollegamento({ base: 'http://a:1', codice: 'q' }); assert.ok(leggiCodiceCollegamento(`  ${k.slice(0, 9)}\n${k.slice(9)} `)) })
test('testo qualsiasi: nulla', () => { assert.equal(leggiCodiceCollegamento('ciao'), null); assert.equal(leggiCodiceCollegamento('MONOS:@@@'), null); assert.equal(leggiCodiceCollegamento('http://x/'), null) })
