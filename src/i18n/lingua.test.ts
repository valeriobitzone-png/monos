import { test } from 'node:test'
import assert from 'node:assert/strict'
import { daSistema, risolvi, sceltaValida, LINGUE, TRADOTTE } from './lingua.ts'
import { normalizza, traduci, dizionarioDa } from './dizionario.ts'

test('lingua del sistema: la prima conosciuta, altrimenti inglese', () => {
  assert.equal(daSistema(['it-IT', 'en-US']), 'it')
  assert.equal(daSistema(['de-DE', 'fr-CA', 'en']), 'fr')
  assert.equal(daSistema(['zh-Hans-CN']), 'zh')
  assert.equal(daSistema(['hi-IN']), 'hi')
  assert.equal(daSistema(['es-MX']), 'es')
  assert.equal(daSistema(['de-DE', 'ja']), 'en')
  assert.equal(daSistema([]), 'en')
})
test('scelta: «sistema» segue il dispositivo, una lingua esplicita vince, un valore strano torna a «sistema»', () => {
  assert.equal(risolvi('sistema', ['es-ES']), 'es')
  assert.equal(risolvi('fr', ['es-ES']), 'fr')
  assert.equal(risolvi(undefined, ['hi']), 'hi')
  assert.equal(sceltaValida('klingon'), 'sistema')
  assert.equal(sceltaValida('zh'), 'zh')
})
test('le lingue tradotte sono cinque più l’italiano, e ognuna ha un locale', () => {
  assert.equal(TRADOTTE.length, 5)
  assert.deepEqual(LINGUE.map((l) => l.id).sort(), ['en', 'es', 'fr', 'hi', 'it', 'zh'])
  assert.ok(LINGUE.every((l) => /^[a-z]{2}-[A-Z]{2}$/.test(l.locale)))
})
test('normalizza: spazi ridotti e numeri come {n}', () => {
  assert.deepEqual(normalizza('  scade   tra 12 min '), { chiave: 'scade tra {n} min', numeri: ['12'] })
  assert.deepEqual(normalizza('1.234,5 mm'), { chiave: '{n} mm', numeri: ['1.234,5'] })
})
test('traduci: numeri rimessi, spazi di testa e coda conservati, pezzi separati da «·», sconosciuto invariato', () => {
  const d = dizionarioDa({ 'scade tra {n} min': ['expires in {n} min', 'x', 'x', 'x', 'x'], 'Chat': ['Chat', 'x', 'x', 'x', 'x'], '{n} file modificati': ['{n} files changed', 'x', 'x', 'x', 'x'] }, 'en')
  assert.equal(traduci('scade tra 40 min', d), 'expires in 40 min')
  assert.equal(traduci(' scade tra 7 min ', d), ' expires in 7 min ')
  assert.equal(traduci('2 file modificati · scade tra 12 min', d), '2 files changed · expires in 12 min')
  assert.equal(traduci('Frase che non c’è', d), 'Frase che non c’è')
  assert.equal(traduci('12', d), '12')
  const m = dizionarioDa({ 'Consenti {x}': ['Allow {x}', 'x', 'x', 'x', 'x'], 'Bolla di {x} · {n} nuovi': ['{x}’s bubble · {n} new', 'x', 'x', 'x', 'x'] }, 'en')
  assert.equal(traduci('Consenti acpx', m), 'Allow acpx')
  assert.equal(traduci('Consenti claude-md-management', m), 'Allow claude-md-management')
  assert.equal(traduci('Bolla di Aria · 3 nuovi', m), 'Aria’s bubble · 3 new')
})
