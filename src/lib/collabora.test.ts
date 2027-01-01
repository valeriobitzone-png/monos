import test from 'node:test'
import assert from 'node:assert/strict'
import { collabora, testoPerSecondo, sistemaCollab } from './collabora.ts'
import { leggiStato } from '../stato.ts'
import type { Monos } from '../monos.ts'

const M = (id: string, nome: string): Monos => ({ id, nome, tuta: '#E6E3EE', occhi: 'naturale', carattere: 'Curioso', collegamento: 'nessuno' })

test('collabora: il secondo riceve il lavoro del primo e le due risposte finiscono nelle chat giuste', async () => {
  const A = M('a', 'Ada'), B = M('b', 'Bruno'), visti: string[] = []
  const r = await collabora({ da: A, a: B, compito: 'controlla il modello', chiama: async (m, storia) => { visti.push(`${m.id}:${storia.at(-1)?.testo?.slice(0, 20)}`); return m.id === 'a' ? 'bozza di Ada' : 'parere di Bruno' } })
  assert.equal(r.ok, true); assert.equal(r.lavoro, 'bozza di Ada'); assert.equal(r.revisione, 'parere di Bruno')
  assert.equal(visti.length, 2)
  assert.ok(visti[0].startsWith('a:Collabora con Bruno'))
  assert.ok(visti[1].startsWith('b:Ada ti passa'))
  const c = leggiStato().conversazioni
  assert.ok((c['a|-'] ?? []).some((x) => x.ruolo === 'monos' && x.testo.includes('Parere di Bruno')))
  assert.ok((c['b|-'] ?? []).some((x) => x.ruolo === 'monos' && x.testo === 'parere di Bruno'))
})
test('collabora: senza compito o con lo stesso MONOS non parte nulla', async () => {
  const A = M('a', 'Ada')
  let chiamate = 0
  const chiama = async () => { chiamate++; return 'x' }
  assert.equal((await collabora({ da: A, a: M('b', 'B'), compito: '   ', chiama })).ok, false)
  assert.equal((await collabora({ da: A, a: A, compito: 'x', chiama })).ok, false)
  assert.equal(chiamate, 0)
})
test('collabora: se il secondo fallisce l\'errore è detto e il lavoro del primo resta', async () => {
  const r = await collabora({ da: M('a', 'Ada'), a: M('c', 'Carlo'), compito: 'prova', chiama: async (m) => { if (m.id === 'c') throw new Error('Carlo non risponde'); return 'ok di Ada' } })
  assert.equal(r.ok, false); assert.equal(r.errore, 'Carlo non risponde'); assert.equal(r.lavoro, 'ok di Ada')
})
test('collabora: testi di passaggio', () => {
  assert.ok(testoPerSecondo('Ada', 'x', 'y').includes('Ada ti passa'))
  assert.ok(sistemaCollab(M('a', 'Ada'), 'Bruno', 'Valerio').includes('collaborando con Bruno'))
})
