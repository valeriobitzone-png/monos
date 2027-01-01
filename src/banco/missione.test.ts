import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hub } from './hub.ts'
import { Missioni, schedaAgente, type Archivio, type Compito, type Esecutori } from './missione.ts'

const mono = { id: 'm1', nome: 'Stampa', ruolo: 'Ingegnere di stampa 3D' }
const compito: Compito = { connettore: 'blender', operazione: 'info', ingresso: { nome: 'staffa.glb', impronta: 'abc' } }
const archivio = (): Archivio & { testo: string | null } => ({ testo: null, leggi() { return this.testo }, scrivi(t) { this.testo = t } })
const hubPronto = () => { const h = new Hub(() => 1); h.rileva('blender', { trovato: true, versione: '5' }); return h }

test('scheda agente: elenca solo ciò che l\'hub consente a quel Mono', () => {
  const h = hubPronto()
  assert.deepEqual(schedaAgente(h, mono).capacita, [{ connettore: 'blender', operazione: 'info' }])
  h.concedi('blender', 'converti', { tipo: 'mono', id: 'm1' })
  assert.equal(schedaAgente(h, mono).capacita.length, 2)
})

test('missione: esecuzione autorizzata con prova del risultato', async () => {
  const h = hubPronto(); let n = 0
  const M = new Missioni(h, { esegui: async () => { n++; return { impronta: 'h1', sintesi: '2428 triangoli' } } }, archivio())
  const m = M.crea(schedaAgente(h, mono), compito)
  await M.avvia(m.id)
  assert.equal(m.stato, 'completata'); assert.equal(m.risultato?.sintesi, '2428 triangoli'); assert.equal(n, 1)
  assert.ok(h.registro.some((v) => v.connettore === 'blender' && v.esito === 'ok' && v.chi.tipo === 'mono'))
  await M.avvia(m.id); assert.equal(n, 1, 'una missione completata non si rifà')
})

test('missione: senza permesso non esegue nulla', async () => {
  const h = hubPronto(); let n = 0
  const M = new Missioni(h, { esegui: async () => { n++; return { impronta: 'x', sintesi: 'x' } } }, archivio())
  const m = M.crea(schedaAgente(h, mono), { ...compito, operazione: 'converti' })
  await M.avvia(m.id)
  assert.equal(m.stato, 'rifiutata'); assert.equal(n, 0)
})

test('missione: la stessa richiesta è la stessa missione (niente doppioni)', () => {
  const h = hubPronto(); const M = new Missioni(h, { esegui: async () => ({ impronta: '', sintesi: '' }) }, archivio())
  const a = M.crea(schedaAgente(h, mono), compito), b = M.crea(schedaAgente(h, mono), { ...compito })
  assert.equal(a, b); assert.equal(M.elenco().length, 1)
})

test('ripresa: se l\'effetto c\'è già, si riconcilia senza rifare', async () => {
  const h = hubPronto(); const arc = archivio(); let n = 0
  const fermo: Esecutori = { esegui: () => new Promise(() => { n++ /* l'azione parte e il programma si interrompe */ }) }
  const M1 = new Missioni(h, fermo, arc)
  const m = M1.crea(schedaAgente(h, mono), compito); void M1.avvia(m.id)
  await new Promise((r) => setTimeout(r, 5)); assert.equal(n, 1)
  // riavvio: nuovo oggetto, stesso archivio
  const M2 = new Missioni(hubPronto(), { esegui: async () => { n++; return { impronta: 'z', sintesi: 'rifatto' } }, riconcilia: async () => ({ impronta: 'h1', sintesi: 'già fatto' }) }, arc)
  await M2.riprendi()
  const r = M2.trova(m.id)!
  assert.equal(r.stato, 'completata'); assert.equal(r.risultato?.sintesi, 'già fatto'); assert.equal(n, 1)
  assert.ok(r.prove.some((p) => p.tipo === 'ripresa') && r.prove.some((p) => p.tipo === 'riconciliata'))
})

test('ripresa: senza modo di sapere e non ripetibile, resta da verificare', async () => {
  const h = hubPronto(); const arc = archivio(); let n = 0
  const M1 = new Missioni(h, { esegui: () => new Promise(() => { n++ }) }, arc)
  const m = M1.crea(schedaAgente(h, mono), compito); void M1.avvia(m.id); await new Promise((r) => setTimeout(r, 5))
  const M2 = new Missioni(hubPronto(), { esegui: async () => { n++; return { impronta: 'z', sintesi: 'rifatto' } } }, arc)
  await M2.riprendi()
  assert.equal(M2.trova(m.id)!.stato, 'da-verificare'); assert.equal(n, 1)
})

test('ripresa: se è ripetibile e non c\'è traccia, si rifà una volta sola', async () => {
  const h = hubPronto(); const arc = archivio(); let n = 0
  const M1 = new Missioni(h, { esegui: () => new Promise(() => { n++ }) }, arc)
  const m = M1.crea(schedaAgente(h, mono), compito); void M1.avvia(m.id); await new Promise((r) => setTimeout(r, 5))
  const M2 = new Missioni(hubPronto(), { ripetibile: true, riconcilia: async () => null, esegui: async () => { n++; return { impronta: 'z', sintesi: 'rifatto' } } }, arc)
  await M2.riprendi(); await M2.riprendi()
  const r = M2.trova(m.id)!
  assert.equal(r.stato, 'completata'); assert.equal(n, 2); assert.equal(r.tentativi, 2)
})
