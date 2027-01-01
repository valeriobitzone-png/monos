import test from 'node:test'
import assert from 'node:assert/strict'
import { cerca, type Fonti } from './ricerca.ts'

const f: Fonti = {
  monos: [{ id: 'm1', nome: 'Lucà' }],
  conversazioni: { 'm1|-': [{ ruolo: 'utente', testo: 'Preventivo del fornitore' }, { ruolo: 'monos', testo: 'Ok' }], 'm1|p1': [{ ruolo: 'monos', testo: 'altro' }] },
  progetti: [{ id: 'p1', nome: 'Casa', lavori: [{ nome: 'Rilievo' }] }],
  artefatti: [{ id: 'a1', nome: 'Nota', tipo: 'documento', contenuto: 'la lista della spesa' }, { id: 'a2', nome: 'foto', tipo: 'immagine', contenuto: 'data:spesa' }],
}
test('meno di due lettere: nessun risultato', () => { assert.equal(cerca('a', f).length, 0) })
test('senza accenti né maiuscole', () => { assert.equal(cerca('LUCA', f)[0].dove, 'monos') })
test('trova nelle chat e dà l’estratto', () => {
  const r = cerca('preventivo', f)
  assert.equal(r[0].dove, 'chat'); assert.match(r[0].dettaglio, /Preventivo/)
})
test('trova un lavoro dentro il progetto', () => {
  const r = cerca('rilievo', f)
  assert.equal(r[0].dove, 'progetto'); assert.equal(r[0].dettaglio, 'Rilievo')
})
test('nel testo di un documento sì, nelle immagini no', () => {
  const r = cerca('spesa', f)
  assert.deepEqual(r.map((x) => x.id), ['s-a1'])
})
test('il limite si rispetta', () => { assert.ok(cerca('o', f, 1).length <= 1) })
