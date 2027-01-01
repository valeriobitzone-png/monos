import test from 'node:test'
import assert from 'node:assert/strict'
import { costruisciInbox, daFare, type DatiInbox } from './inbox.ts'

const base: DatiInbox = { richieste: [], agenti: {}, conversazioni: {}, monos: [{ id: 'm1', nome: 'Luca' }],
  collegamento: { stato: 'collegato', messaggio: '' }, sincronia: { attiva: true, collegato: true, errore: '', inCoda: 0 } }

test('senza fatti, l’Inbox è vuota', () => { assert.equal(costruisciInbox(base).length, 0) })
test('un agente in errore è un blocco, col nome del MONOS', () => {
  const v = costruisciInbox({ ...base, agenti: { m1: { stato: 'errore', compito: 'nessuna risposta', ts: 5 } } })
  assert.equal(v[0].categoria, 'blocchi'); assert.match(v[0].titolo, /Luca/)
})
test('un agente che lavora o è libero non è un blocco', () => {
  assert.equal(costruisciInbox({ ...base, agenti: { m1: { stato: 'lavora', compito: '', ts: 1 } } }).length, 0)
})
test('conta come messaggio solo se l’ultima parola è del MONOS', () => {
  const a = costruisciInbox({ ...base, conversazioni: { 'm1|-': [{ ruolo: 'utente', testo: 'ciao' }, { ruolo: 'monos', testo: 'eccomi' }] } })
  assert.equal(a[0].categoria, 'messaggi')
  const b = costruisciInbox({ ...base, conversazioni: { 'm1|-': [{ ruolo: 'monos', testo: 'x' }, { ruolo: 'utente', testo: 'y' }] } })
  assert.equal(b.length, 0)
})
test('un agente dell’Ufficio non nel Workspace prende un nome leggibile', () => {
  const v = costruisciInbox({ ...base, agenti: { 'r1.nikla': { stato: 'errore', compito: '', ts: 1 } } })
  assert.match(v[0].titolo, /Nikla/i)
})
test('problemi di collegamento diventano avvisi; il numero sulla barra conta consensi e blocchi', () => {
  const v = costruisciInbox({ ...base, collegamento: { stato: 'errore', messaggio: 'giù' }, sincronia: { attiva: true, collegato: false, errore: 'x', inCoda: 2 },
    richieste: [{ id: 'r', cosa: 'c', chi: 'k', cambia: 'z', scade: 9 }] })
  assert.equal(v.filter((x) => x.categoria === 'avvisi').length, 3)
  assert.equal(daFare(v), 1)
})

test('un messaggio già visto non torna, ma uno nuovo sì', () => {
  const conv = { 'm1|-': [{ ruolo: 'monos' as const, testo: 'eccomi', id: 'a' }] }
  assert.equal(costruisciInbox({ ...base, conversazioni: conv, letti: { 'm1|-': { verso: 'a', ts: 5 } } }).length, 0)
  const piu = { 'm1|-': [...conv['m1|-'], { ruolo: 'monos' as const, testo: 'ancora', id: 'b' }] }
  assert.equal(costruisciInbox({ ...base, conversazioni: piu, letti: { 'm1|-': { verso: 'a', ts: 5 } } }).length, 1)
})
test('una novità vista non torna, una più recente sì', () => {
  const ag = { m1: { stato: 'attende' as const, compito: '', ts: 10 } }
  assert.equal(costruisciInbox({ ...base, agenti: ag, letti: { m1: { verso: '*', ts: 11 } } }).length, 0)
  assert.equal(costruisciInbox({ ...base, agenti: { m1: { ...ag.m1, ts: 20 } }, letti: { m1: { verso: '*', ts: 11 } } }).length, 1)
})
