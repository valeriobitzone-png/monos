import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compattaStoria, caratteriRisparmiati } from './compattaStoria.ts'

const lungo = 'parola '.repeat(200)
const m = (n: number) => Array.from({ length: n }, (_, i) => ({ ruolo: (i % 2 ? 'monos' : 'utente') as 'utente' | 'monos', testo: lungo + i }))

test('una conversazione breve non cambia', () => {
  const s = m(6)
  assert.equal(compattaStoria(s), s)
})
test('i messaggi recenti restano interi, i vecchi si accorciano', () => {
  const s = m(14), r = compattaStoria(s)
  assert.equal(r.length, 14)
  for (let i = 6; i < 14; i++) assert.equal(r[i].testo, s[i].testo)
  for (let i = 0; i < 6; i++) { assert.ok(r[i].testo.length < 400); assert.match(r[i].testo, /accorciato/) }
  assert.equal(r[13].testo, s[13].testo)
})
test('il codice vecchio si riduce a poche righe', () => {
  const codice = '```ts\n' + Array.from({ length: 40 }, (_, i) => `riga${i}`).join('\n') + '\n```'
  const s = [{ ruolo: 'monos' as const, testo: codice }, ...m(8)]
  const r = compattaStoria(s)
  assert.match(r[0].testo, /righe di codice omesse/)
  assert.ok(!r[0].testo.includes('riga30'))
})
test('un messaggio vecchio corto non si tocca e la lista originale resta com’era', () => {
  const s = [{ ruolo: 'utente' as const, testo: 'ciao' }, ...m(9)]
  const copia = JSON.stringify(s)
  const r = compattaStoria(s)
  assert.equal(r[0].testo, 'ciao')
  assert.equal(JSON.stringify(s), copia)
})
test('stima dei caratteri risparmiati', () => {
  const s = m(14)
  assert.ok(caratteriRisparmiati(s, compattaStoria(s)) > 3000)
  assert.equal(caratteriRisparmiati(s, s), 0)
})
