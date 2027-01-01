import test, { before } from 'node:test'
import assert from 'node:assert/strict'
import { avviaMotore, costruisciStaffa, misure, aMesh, esportaStep, esportaStl, leggiParametri, validaStaffa, STAFFA_BASE, richiestaParametri, type Motore } from './cad.ts'
import { creaDocumento, aggiungiSorgente, haSorgenteEsatta, valutaConversione, impronta } from './documento.ts'

let m: Motore
before(async () => {
  m = await avviaMotore(async () => {
    const mod = await import('replicad-opencascadejs')
    return mod.default()
  })
})

const vol = (L: number, W: number, T: number, n: number, d: number) => L * W * T - n * Math.PI * (d / 2) ** 2 * T

test('Scenario C: staffa 80 mm, spessore 5, quattro fori M4 — misure vere dal motore', () => {
  const s = costruisciStaffa(m, STAFFA_BASE)
  const ms = misure(m, s)
  assert.ok(Math.abs(ms.ingombro[0] - 80) < 1e-6 && Math.abs(ms.ingombro[1] - 30) < 1e-6 && Math.abs(ms.ingombro[2] - 5) < 1e-6, `ingombro ${ms.ingombro}`)
  assert.equal(ms.fori, 4)
  assert.ok(Math.abs(ms.volume - vol(80, 30, 5, 4, 4.5)) < 0.5, `volume ${ms.volume}`)
})

test('modificare una quota rigenera il pezzo: 100 mm, 8 mm, foro 5,5', () => {
  const r = leggiParametri({ lunghezza: 100, spessore: 8, foroDiametro: 5.5 })
  assert.ok(r.ok)
  if (!r.ok) return
  const ms = misure(m, costruisciStaffa(m, r.parametri))
  assert.ok(Math.abs(ms.ingombro[0] - 100) < 1e-6 && Math.abs(ms.ingombro[2] - 8) < 1e-6)
  assert.equal(ms.fori, 4)
  assert.ok(Math.abs(ms.volume - vol(100, 30, 8, 4, 5.5)) < 0.8)
})

test('due fori invece di quattro', () => {
  const r = leggiParametri({ numeroFori: 2 }); assert.ok(r.ok); if (!r.ok) return
  assert.equal(misure(m, costruisciStaffa(m, r.parametri)).fori, 2)
})

test('STEP: file ISO-10303-21 valido, rileggibile dal motore con volume uguale', async () => {
  const s = costruisciStaffa(m, STAFFA_BASE)
  const step = await esportaStep(s)
  assert.match(step, /^ISO-10303-21;/)
  assert.match(step, /END-ISO-10303-21;/)
  assert.ok(step.length > 5000)
  // riletto: stesso solido
  const file = new Blob([step])
  const dentro = await m.R.importSTEP(file)
  assert.ok(Math.abs(m.R.measureVolume(dentro) - misure(m, s).volume) < 0.5)
})

test('STL binario: intestazione 80 byte + conteggio triangoli coerente; mesh per la tavola', async () => {
  const s = costruisciStaffa(m, STAFFA_BASE)
  const stl = await esportaStl(s)
  const n = new DataView(stl.buffer, stl.byteOffset).getUint32(80, true)
  assert.equal(stl.byteLength, 84 + n * 50)
  assert.ok(n > 100)
  const mesh = aMesh(s)
  assert.ok(mesh.vertici.length % 3 === 0 && mesh.indici.length % 3 === 0 && mesh.indici.length / 3 > 100)
  assert.ok(mesh.indici.every((i) => i < mesh.vertici.length / 3))
})

test('parametri non validi vengono rifiutati: chiave sconosciuta, tipo sbagliato, fuori limite, foro sul bordo', () => {
  assert.ok(!leggiParametri({ colore: 'rosso' }).ok)
  assert.ok(!leggiParametri({ lunghezza: '80' }).ok)
  assert.ok(!leggiParametri({ lunghezza: 1e9 }).ok)
  assert.ok(!leggiParametri({ lunghezza: Number.NaN }).ok)
  assert.ok(!leggiParametri([1, 2]).ok && !leggiParametri(null).ok)
  assert.ok(validaStaffa({ ...STAFFA_BASE, margine: 3 }).some((x) => /bordo/.test(x)))
  assert.ok(validaStaffa({ ...STAFFA_BASE, larghezza: 20 }).some((x) => /quattro fori/.test(x)))
  assert.throws(() => costruisciStaffa(m, { ...STAFFA_BASE, spessore: -1 }))
})

test('un oggetto con "codice" o "__proto__" non esegue nulla: solo chiavi note passano', () => {
  const r = leggiParametri(JSON.parse('{"__proto__":{"x":1},"eval":"process.exit(1)"}'))
  assert.ok(!r.ok)
  assert.ok(richiestaParametri('staffa 80 mm').includes('SOLO con un oggetto JSON'))
})

test('nel documento una staffa CAD è sorgente esatta: lo STEP è consentito; una mesh no', () => {
  let d = creaDocumento('Staffa', 'u', 1)
  const a = aggiungiSorgente(d, { formato: 'replicad', nome: 'staffa.json', origine: 'cad', impronta: impronta(JSON.stringify(STAFFA_BASE)), byte: 100, esatta: true })
  d = a.doc
  assert.ok(haSorgenteEsatta(d, 'x') || a.sorgente.esatta)
  assert.ok(valutaConversione('replicad', 'step', true).possibile)
  assert.ok(!valutaConversione('glb', 'step', false).possibile)
})
