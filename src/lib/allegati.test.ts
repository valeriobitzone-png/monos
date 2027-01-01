import test from 'node:test'
import assert from 'node:assert/strict'
import { componi } from './allegati.ts'

test('i testi allegati vanno in coda al messaggio', () => {
  const r = componi('leggi', [{ nome: 'a.md', tipo: 'testo', contenuto: 'ciao' }])
  assert.match(r.testo, /^leggi\n\n\[a\.md\]\nciao$/)
  assert.equal(r.immagine, undefined)
})
test('un’immagine senza testo ha un messaggio suo, e viaggia a parte', () => {
  const r = componi('', [{ nome: 'f.png', tipo: 'immagine', contenuto: 'data:image/png;base64,AA' }])
  assert.equal(r.testo, 'Guarda questa immagine.')
  assert.equal(r.immagine, 'data:image/png;base64,AA')
})
test('più immagini: parte solo la prima, e lo si dice nel testo', () => {
  const r = componi('x', [{ nome: '1.png', tipo: 'immagine', contenuto: 'A' }, { nome: '2.png', tipo: 'immagine', contenuto: 'B' }])
  assert.equal(r.immagine, 'A')
  assert.match(r.testo, /1\.png/)
})
