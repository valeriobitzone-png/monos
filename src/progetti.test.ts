import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizzaProgetti, righeParete, vetrina, finito } from './progetti.ts'
import { impacchetta, leggiRoster } from './nucleo/roster.ts'

const lv = (id: string, stato: string, extra: object = {}) => ({ id, nome: `L ${id}`, stato, priorita: 'media', chi: 'Valerio', dopo: [], tipo: 'Documento', ...extra })
const GREZZO = [
  { id: 'a', nome: 'Casa', categoria: 'Design', creato: 1, lavori: [lv('1', 'da_fare'), lv('2', 'da_fare')] },
  { id: 'b', nome: 'Sito', categoria: 'Software', creato: 2, lavori: [lv('3', 'fatto', { fattoIl: Date.UTC(2026, 10, 3, 12) }), lv('4', 'fatto', { fattoIl: Date.UTC(2026, 10, 4, 12) })] },
  { id: 'c', nome: 'Robot', categoria: 'Hardware', creato: 3, lavori: [lv('5', 'in_corso')] },
  { id: 'd', nome: 'Vuoto', categoria: 'Ricerca', creato: 4, lavori: [] },
]

test('normalizza: scarta il rotto, tiene id, limita categoria e dipendenze', () => {
  const l = normalizzaProgetti([{ nome: '  ' }, 5, null, { nome: 'X', categoria: 'Boh', lavori: [{ nome: 'u', stato: 'strano', dopo: ['u', 'zz'] }, { nome: '' }] }, ...GREZZO])
  assert.equal(l.length, 5)
  assert.equal(l[0].categoria, 'Software')
  assert.equal(l[0].lavori.length, 1)
  assert.equal(l[0].lavori[0].stato, 'da_fare')
  assert.deepEqual(l[0].lavori[0].dopo, [])
  assert.equal(normalizzaProgetti('x').length, 0)
})

test('parete e vetrina: stati veri, finiti solo se tutti i lavori sono fatti', () => {
  const l = normalizzaProgetti(GREZZO)
  assert.equal(finito(l[1]), true)
  assert.equal(finito(l[3]), false)   // senza lavori non è finito
  assert.deepEqual(righeParete(l).map((r) => `${r.nome}:${r.stato}`), ['Robot:In esecuzione', 'Casa:Da fare', 'Vuoto:Da fare', 'Sito:Completato'])
  const v = vetrina(l)
  assert.equal(v.length, 1)
  assert.equal(v[0].nome, 'Sito')
  assert.equal(v[0].origine, '2 lavori completati')
})

test('il roster porta i progetti e ignora quelli rotti', () => {
  const l = normalizzaProgetti(GREZZO)
  const r = leggiRoster(impacchetta({ monos: [], bracci: [], progetti: l }))
  assert.equal(r?.progetti.length, 4)
  assert.deepEqual(leggiRoster(JSON.stringify({ v: 1, monos: [], bracci: [] }))?.progetti, [])
})

test('Ufficio: parete e vetrina sono le stesse funzioni dell’app (una sola copia)', async () => {
  const L = await import('../ufficio/logica.js')
  assert.equal(L.parete, righeParete)
  assert.equal(L.vetrina, vetrina)
})
