import test from 'node:test'
import assert from 'node:assert/strict'
import { creaArtefatto, salvaTesto, ripristina, tipoDaNome, normalizzaArtefatti, richiestaPer, MAX_VERSIONI } from './studio.ts'

test('il tipo si capisce dal nome e dal tipo di file', () => {
  assert.equal(tipoDaNome('a.ts'), 'codice')
  assert.equal(tipoDaNome('foto.PNG'), 'immagine')
  assert.equal(tipoDaNome('x', 'image/webp'), 'immagine')
  assert.equal(tipoDaNome('note.md'), 'documento')
})
test('ogni modifica tiene una versione, al massimo dieci', () => {
  let a = creaArtefatto('Nota', 'documento', 'v0', 1)
  for (let i = 1; i <= 14; i++) a = salvaTesto(a, `v${i}`, i + 1)
  assert.equal(a.versioni.length, MAX_VERSIONI)
  assert.equal(a.versioni[0].testo, 'v13')
  assert.equal(a.contenuto, 'v14')
})
test('salvare lo stesso testo non crea versioni', () => {
  const a = creaArtefatto('N', 'documento', 'x', 1)
  assert.equal(salvaTesto(a, 'x', 2), a)
})
test('si torna a una versione precedente senza perdere l’attuale', () => {
  let a = creaArtefatto('N', 'documento', 'uno', 1)
  a = salvaTesto(a, 'due', 2)
  a = ripristina(a, 1, 3)
  assert.equal(a.contenuto, 'uno')
  assert.ok(a.versioni.some((v) => v.testo === 'due'))
})
test('dati rotti nell’archivio vengono scartati', () => {
  const v = normalizzaArtefatti([null, { id: 1 }, { id: 'a', nome: 'n', tipo: 'altro', contenuto: '' }, { id: 'b', nome: 'ok', tipo: 'codice', contenuto: 'c' }])
  assert.deepEqual(v.map((x) => x.id), ['b'])
})
test('la richiesta al MONOS contiene il testo, ma non incolla le immagini', () => {
  assert.match(richiestaPer(creaArtefatto('n', 'documento', 'ciao')), /ciao/)
  assert.doesNotMatch(richiestaPer(creaArtefatto('i', 'immagine', 'data:image/png;base64,AAAA')), /AAAA/)
})
test('il primo testo scritto su un documento vuoto non crea una versione', () => {
  const a = salvaTesto(creaArtefatto('N', 'documento', '', 1), 'inizio', 2)
  assert.equal(a.versioni.length, 0)
})
