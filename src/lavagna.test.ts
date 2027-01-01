import test from 'node:test'
import assert from 'node:assert/strict'
import { righeLavagna } from './lavagna.ts'

const m = (nome: string, missioni: unknown) => ({ nome, missioni })
test('senza passi o senza missioni attive la lavagna è vuota (niente esempi)', () => {
  assert.deepEqual(righeLavagna(null), [])
  assert.deepEqual(righeLavagna([m('A', undefined), m('B', [{ id: 'm1', testo: 'x', attiva: true }]), m('C', [{ id: 'm2', testo: 'y', attiva: false, passi: [{ id: 'p', testo: 'z', fatto: false }] }])]), [])
})
test('mostra i passi veri con avanzamento; le missioni finite vanno in fondo; massimo 3', () => {
  const p = (t: string, f: boolean) => ({ id: t, testo: t, fatto: f })
  const r = righeLavagna([
    m('Ada', [{ id: '1', testo: 'Chiusa', attiva: true, passi: [p('a', true)] }, { id: '2', testo: 'Aperta', attiva: true, passi: [p('b', true), p('c', false)] }]),
    m('Bo', [{ id: '3', testo: 'Terza', attiva: true, passi: [p('d', false)] }, { id: '4', testo: 'Quarta', attiva: true, passi: [p('e', false)] }]),
  ])
  assert.equal(r.length, 3)
  assert.deepEqual(r.map((x) => x.missione), ['Aperta', 'Terza', 'Quarta'])
  assert.equal(r[0].fatti, 1); assert.equal(r[0].totale, 2); assert.equal(r[0].monos, 'Ada')
})
test('scarta dati malformati senza rompersi', () => {
  assert.deepEqual(righeLavagna([null, 3, { nome: '  ', missioni: [] }, m('X', [null, { attiva: true, testo: 5, passi: [{}] }])]), [])
})
