import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizzaUrl, validaComponente, pulisciDominio, dominioDaHar } from './har.ts'
test('url senza schema', () => { assert.equal(normalizzaUrl(' jobs.example.com/x '), 'https://jobs.example.com/x'); assert.equal(normalizzaUrl('http://a.it'), 'http://a.it') })
test('componente di percorso: niente traversal', () => {
  validaComponente('run-1_ok')
  for (const x of ['', '../etc', 'a/b', 'a'.repeat(65), 'a\n']) assert.throws(() => validaComponente(x))
})
test('dominio per nome di cartella', () => { assert.equal(pulisciDominio('www.api.github.com'), 'api_github'); assert.equal(pulisciDominio('Esempio.it'), 'esempio_it') })
test('dominio dal primo ingresso HAR', () => {
  assert.equal(dominioDaHar({ log: { entries: [{ request: { url: 'https://api.esempio.it:8443/x' } }] } }), 'api.esempio.it:8443'); assert.equal(dominioDaHar({}), null)
})
