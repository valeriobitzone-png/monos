import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizza } from './hermes.ts'

test('http su rete locale e Tailscale è accettato', () => {
  for (const u of ['http://localhost:8642', 'http://192.168.1.20:8642', 'http://100.101.2.3:8642', 'http://mac.tail1234.ts.net:8642', 'http://mac.local:8642']) {
    assert.equal(normalizza(u).ok, true, u)
  }
})
test('http su Internet è rifiutato, https accettato', () => {
  assert.equal(normalizza('http://esempio.com').ok, false)
  assert.equal(normalizza('https://esempio.com/').ok, true)
})
test('indirizzo vuoto o storto è rifiutato', () => {
  assert.equal(normalizza('').ok, false)
  assert.equal(normalizza('ciao').ok, false)
  assert.equal(normalizza('ftp://x').ok, false)
})
test('lo slash finale viene tolto', () => {
  const r = normalizza('https://mac.ts.net/')
  assert.ok(r.ok && r.base === 'https://mac.ts.net')
})
