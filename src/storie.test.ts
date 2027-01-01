import { test } from 'node:test'
import assert from 'node:assert/strict'
import { storieDi, nonViste } from './storie.ts'
import type { Evento } from './nucleo/registro.ts'

const ADESSO = 1_800_000_000_000
const ev = (o: Partial<Evento> & { id: string; ts: number }): Evento => ({ tipo: 'agente.stato', filo: 'm1', disp: 'x', ...o }) as Evento
const nomi = (id: string) => ({ m2: 'Bruno' } as Record<string, string>)[id] ?? id

test('storie: solo cose finite, del MONOS, nelle ultime 24 ore', () => {
  const eventi: Evento[] = [
    ev({ id: 'a', ts: ADESSO - 1000, stato: 'finito', testo: 'Riepilogo pronto' }),
    ev({ id: 'b', ts: ADESSO - 2000, stato: 'lavora' }),                                     // sta lavorando: non è finito
    ev({ id: 'c', ts: ADESSO - 90_000_000, stato: 'finito' }),                               // vecchio
    ev({ id: 'd', ts: ADESSO - 5000, tipo: 'agente.strumento', testo: 'Terminale', esito: 'ok' }),
    ev({ id: 'e', ts: ADESSO - 4000, tipo: 'agente.strumento', testo: 'Terminale', esito: 'ok' }),   // doppione ravvicinato
    ev({ id: 'f', ts: ADESSO - 3000, tipo: 'agente.strumento', testo: 'Browser', esito: 'errore' }), // fallito
    ev({ id: 'g', ts: ADESSO - 6000, tipo: 'agente.passa', verso: 'm2', modo: 'consegna', testo: 'Bozza' }),
    ev({ id: 'h', ts: ADESSO - 7000, tipo: 'agente.passa', verso: 'm2', modo: 'aiuto' }),    // chiede aiuto: non è una cosa finita
    ev({ id: 'i', ts: ADESSO - 800, stato: 'finito', filo: 'm9' }),                          // di un altro
  ]
  const s = storieDi(eventi, [], { id: 'm1', nome: 'Aria' }, nomi, ADESSO)
  assert.deepEqual(s.map((x) => x.titolo), ['Ha consegnato a Bruno', 'Ha usato Terminale', 'Ha finito'])
})

test('storie: i lavori «fatto» del MONOS dai progetti', () => {
  const p = [{ id: 'p', nome: 'Sito', categoria: 'Software' as const, creato: 0, lavori: [
    { id: 'l', nome: 'Home', stato: 'fatto' as const, priorita: 'media' as const, chi: 'Aria', dopo: [], tipo: 'Canvas' as const, fattoIl: ADESSO - 1000 },
    { id: 'l2', nome: 'Altro', stato: 'fatto' as const, priorita: 'media' as const, chi: 'Bruno', dopo: [], tipo: 'Canvas' as const, fattoIl: ADESSO - 1000 }] }]
  const s = storieDi([], p, { id: 'm1', nome: 'Aria' }, nomi, ADESSO)
  assert.equal(s.length, 1)
  assert.equal(s[0].titolo, 'Ha completato «Home»')
  assert.equal(s[0].dettaglio, 'Sito')
})

test('anello: acceso solo se c’è qualcosa di non ancora visto', () => {
  const s = [{ id: 'a', ts: 100, titolo: 'x' }]
  assert.equal(nonViste(s, undefined), true)
  assert.equal(nonViste(s, 100), false)
  assert.equal(nonViste([], undefined), false)
})
