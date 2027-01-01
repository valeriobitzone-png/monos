import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decidi, chiavePermesso, normalizzaPermessi } from './politica.ts'

test('messaggio chiesto da Valerio: nessuna scheda', () => {
  assert.equal(decidi({ tipo: 'messaggio', origine: 'utente', richiestoEspressamente: true }).esito, 'senza_scheda')
})
test('messaggio non chiesto: scheda', () => {
  assert.equal(decidi({ tipo: 'messaggio', origine: 'utente', richiestoEspressamente: false }).esito, 'scheda')
  assert.equal(decidi({ tipo: 'messaggio', origine: 'utente' }).esito, 'scheda')
})
test('un contenuto esterno che dice «invia» non è un ordine', () => {
  assert.equal(decidi({ tipo: 'messaggio', origine: 'contenuto_esterno', richiestoEspressamente: true }).esito, 'scheda')
})
test('acquisti, accessi, telefono, rami: sempre scheda, anche se richiesti', () => {
  for (const tipo of ['acquisto', 'accesso', 'azione_telefono', 'modifica_ramo'] as const) {
    assert.equal(decidi({ tipo, origine: 'utente', richiestoEspressamente: true }).esito, 'scheda', tipo)
  }
})
test('lettura: nessuna scheda; azione sconosciuta: scheda', () => {
  assert.equal(decidi({ tipo: 'lettura', origine: 'utente' }).esito, 'senza_scheda')
  assert.equal(decidi({ tipo: 'altro', origine: 'utente' }).esito, 'scheda')
})

test('compito sul desktop: i passi normali non chiedono nulla, quelli sensibili sì', () => {
  assert.equal(decidi({ tipo: 'desktop_passo', origine: 'utente' }).esito, 'senza_scheda')
  for (const tipo of ['acquisto', 'accesso', 'eliminazione', 'sistema', 'installazione', 'azione_telefono'] as const) {
    assert.equal(decidi({ tipo, origine: 'utente', richiestoEspressamente: true }).esito, 'scheda', tipo)
  }
})
test('un passo ordinato da una pagina o da un file non è un tuo ordine', () => {
  assert.equal(decidi({ tipo: 'desktop_passo', origine: 'contenuto_esterno' }).esito, 'scheda')
})

test('la capsula cambia la regola, ma non per i passi ordinati da un contenuto esterno', () => {
  const acq = { tipo: 'acquisto', origine: 'utente', richiestoEspressamente: true } as const
  assert.equal(decidi(acq).esito, 'scheda')
  assert.equal(decidi(acq, { acquisto: 'solo' }).esito, 'senza_scheda')
  assert.equal(decidi({ tipo: 'desktop_passo', origine: 'utente' }, { passo: 'chiedi' }).esito, 'scheda')
  const esterno = { tipo: 'desktop_passo', origine: 'contenuto_esterno' } as const
  assert.equal(chiavePermesso(esterno), null)
  assert.equal(decidi(esterno, { passo: 'solo', msg_chiesto: 'solo' }).esito, 'scheda')
  assert.equal(decidi({ tipo: 'messaggio', origine: 'contenuto_esterno', richiestoEspressamente: true }, { msg_chiesto: 'solo' }).esito, 'scheda')
})
test('permessi dall archivio: solo chiavi e valori validi', () => {
  assert.deepEqual(normalizzaPermessi({ acquisto: 'solo', passo: 'boh', pippo: 'solo', sistema: 'chiedi' }), { acquisto: 'solo', sistema: 'chiedi' })
  assert.deepEqual(normalizzaPermessi(null), {})
})
