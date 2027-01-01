import test from 'node:test'
import assert from 'node:assert/strict'
import { provaCollegamento } from './provaCollegamento.ts'
const c = { base: 'http://x:1', codice: 'k' }
const risp = (status: number) => (async () => ({ ok: status < 300, status }) as Response) as typeof fetch
test('ok', async () => assert.equal(await provaCollegamento(c, risp(200)), 'ok'))
test('codice sbagliato', async () => assert.equal(await provaCollegamento(c, risp(401)), 'codice'))
test('irraggiungibile', async () => assert.equal(await provaCollegamento(c, (async () => { throw new TypeError('x') }) as typeof fetch), 'rete'))
test('altro', async () => assert.equal(await provaCollegamento(c, risp(500)), 'altro'))
