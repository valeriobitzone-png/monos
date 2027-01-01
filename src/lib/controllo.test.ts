import test from 'node:test'
import assert from 'node:assert/strict'
import { marcaControllo, leggiControllo, bozzaRestituzione, MARCA_CONTROLLO } from './controllo.ts'

test('prendere il controllo ricorda cosa faceva il MONOS', () => {
  const m = marcaControllo({ stato: 'lavora', compito: 'Sistema i test' })
  assert.equal(m, 'Tuo il controllo · prima: lavora · Sistema i test')
  assert.deepEqual(leggiControllo(m), { prima: 'lavora', compito: 'Sistema i test' })
})
test('senza stato precedente torna libero; il compito non si ripete e «ascolta» non si ricorda', () => {
  assert.deepEqual(leggiControllo(marcaControllo()), { prima: 'libero', compito: '' })
  assert.deepEqual(leggiControllo(marcaControllo({ stato: 'ascolta', compito: 'x' })), { prima: 'libero', compito: 'x' })
  const gia = marcaControllo({ stato: 'lavora', compito: marcaControllo({ stato: 'lavora', compito: 'a' }) })
  assert.equal(gia, 'Tuo il controllo · prima: lavora')
})
test('un compito normale non è un passaggio di controllo; il testo ha il limite del registro', () => {
  assert.equal(leggiControllo('Sistema i test'), null)
  assert.equal(leggiControllo(undefined), null)
  assert.ok(marcaControllo({ stato: 'lavora', compito: 'x'.repeat(500) }).length <= 200)
  assert.ok(marcaControllo().startsWith(MARCA_CONTROLLO))
})
test('lo stato scritto a mano e non valido non passa', () => {
  assert.deepEqual(leggiControllo('Tuo il controllo · prima: inventato · a'), { prima: 'libero', compito: 'prima: inventato · a' })
})
test('la bozza di restituzione dice cosa è cambiato e cosa riprendere', () => {
  assert.match(bozzaRestituzione('ho corretto il file', 'Sistema i test'), /ho corretto il file/)
  assert.match(bozzaRestituzione('', ''), /Ho finito il mio intervento/)
})
test('il lettore dell’Ufficio è lo stesso dell’app (una sola copia)', async () => {
  const L = await import('../../ufficio/logica.js')
  assert.equal(L.controlloDi, leggiControllo)
})
