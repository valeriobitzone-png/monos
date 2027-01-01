import test from 'node:test'
import assert from 'node:assert/strict'
import { confronta, richiamo, sottostringa, tutteLeParole, alcuneParole } from './bancoRicerca.ts'
const brani = [
  { id: 'a', testo: 'Il preventivo per la cucina è stato approvato ieri' },
  { id: 'b', testo: 'Riunione sul budget del progetto Roma' },
  { id: 'c', testo: 'Ordine dei marmi per il bagno' },
]
const casi = [
  { domanda: 'preventivo cucina', atteso: 'a' },
  { domanda: 'budget progetto', atteso: 'b' },
  { domanda: 'marmi bagno ordine', atteso: 'c' },
  { domanda: 'cucina approvato preventivo', atteso: 'a' },
]
test('richiamo misurato davvero', () => {
  assert.equal(richiamo(sottostringa, casi, brani), 0)
  assert.equal(richiamo(tutteLeParole, casi, brani), 1)
})
test('il ciclo tiene solo la strategia che migliora e scarta le altre', () => {
  const r = confronta({ nome: 'sottostringa', s: sottostringa }, [{ nome: 'tutte le parole', s: tutteLeParole }, { nome: 'alcune parole', s: alcuneParole }], casi, brani)
  assert.equal(r.scelta, 'tutte le parole')
  assert.deepEqual(r.stato.prove.map((p) => p.esito), ['tenuta', 'ripristinata'])
  assert.equal(r.stato.base, 1)
})
