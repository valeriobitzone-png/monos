import test from 'node:test'
import assert from 'node:assert/strict'
import { Router, scheda, suggerisci, type Adattatore, type Evento } from './harnessRouter.ts'
let t = 0
const finto = (id: string, ev: (ferma: AbortSignal) => AsyncIterable<Evento>, disp = true): Adattatore => ({ id, nome: id, capacita: ['sessioni'], disponibile: async () => disp, esegui: (_c, _s, f) => ev(f) })
const buono = (costo: number) => finto('buono', async function* () { yield { tipo: 'passo', testo: 'ok', ts: 1 }; yield { tipo: 'fine', ts: 2, costoEuro: costo } })
const c = (n: string, maxMs = 500) => ({ id: n, chiave: n, testo: 'x', maxMs })
test('scoperta: solo chi risponde davvero', async () => {
  const r = new Router([buono(1), finto('spento', async function* () {}, false)])
  assert.deepEqual((await r.scopri()).map((x) => x.id), ['buono'])
})
test('idempotenza: stessa chiave non riesegue', async () => {
  let n = 0
  const a = finto('a', async function* () { n++; yield { tipo: 'fine', ts: 1 } })
  const r = new Router([a]); await r.esegui('a', c('k')); const due = await r.esegui('a', c('k'))
  assert.equal(n, 1); assert.equal(due.ripetuto, true)
})
test('timeout ferma il lavoro e non conta come fatto', async () => {
  const lento = finto('lento', async function* (f) { await new Promise((ok) => f.addEventListener('abort', () => ok(null))); yield { tipo: 'fine', ts: 1 } })
  const r = new Router([lento]); const e = await r.esegui('lento', c('t', 20)); assert.equal(e.errore, 'timeout'); assert.equal(e.ok, false)
})
test('limite di costo rifiuta', async () => {
  const r = new Router([buono(5)]); const e = await r.esegui('buono', { ...c('s'), maxCostoEuro: 1 }); assert.equal(e.errore, 'rifiutato')
})
test('senza fine = fallito; non disponibile = errore strutturato', async () => {
  const r = new Router([finto('muto', async function* () {}), finto('spento', async function* () {}, false)])
  assert.equal((await r.esegui('muto', c('m'))).errore, 'fallito'); assert.equal((await r.esegui('spento', c('n'))).errore, 'non_disponibile')
})
test('scheda e suggerimento solo con prove vere', async () => {
  const r = new Router([buono(2), finto('rotto', async function* () { yield { tipo: 'errore', errore: 'fallito', testo: 'no', ts: 1 } })])
  for (const n of ['1', '2', '3']) { await r.esegui('buono', c(n)); await r.esegui('rotto', c('r' + n)) }
  const s = scheda(r.esiti); assert.equal(s.find((x) => x.harness === 'buono')!.affidabilita, 1); assert.equal(s.find((x) => x.harness === 'rotto')!.affidabilita, 0)
  assert.equal(suggerisci(r.esiti), 'buono'); assert.equal(suggerisci(r.esiti.slice(0, 2)), null); void t
})
