import test from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from 'fflate'
import { caricaManifold, ingombro, pianificaTagli, entraNelPiatto, scomponi, disponi, esporta3mf, OPZIONI, PIATTI, type Geo } from './stampa.ts'

/** Scatola chiusa min..max (mm), 12 triangoli. */
function scatola(min: number[], max: number[]): Geo {
  const [a, b, c] = min, [x, y, z] = max
  const pos = [a, b, c, x, b, c, x, y, c, a, y, c, a, b, z, x, b, z, x, y, z, a, y, z]
  const idx = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 1, 2, 6, 1, 6, 5, 3, 0, 4, 3, 4, 7]
  return { pos, idx }
}

test('Il piatto è quello vero dell’X2D', () => {
  assert.deepEqual([PIATTI[0].x, PIATTI[0].y, PIATTI[0].z], [256, 256, 260])
  assert.deepEqual([PIATTI[1].x, PIATTI[1].y, PIATTI[1].z], [235.5, 256, 256])
})
test('pianificaTagli: un oggetto piccolo non si taglia, uno lungo si divide in parti uguali', () => {
  assert.equal(pianificaTagli([0, 0, 0], [100, 100, 100]).length, 0)
  const t = pianificaTagli([0, 0, 0], [600, 100, 100])   // 600 mm, utile 248 → 3 parti → 2 tagli
  assert.equal(t.length, 2); assert.deepEqual(t.map((p) => p.asse), ['x', 'x']); assert.ok(Math.abs(t[0].pos - 200) < 1e-9 && Math.abs(t[1].pos - 400) < 1e-9)
  assert.equal(pianificaTagli([0, 0, 0], [300, 300, 300]).length, 3)   // 300 > 248 utili: una sezione per asse
})
test('entraNelPiatto prova le rotazioni', () => {
  assert.equal(entraNelPiatto([250, 10, 10]), true)
  assert.equal(entraNelPiatto([250, 250, 255]), false)   // 255 > 260-8
  assert.equal(entraNelPiatto([100, 100, 400]), false)
})

test('scomponi: una barra da 600 mm diventa 3 parti chiuse che entrano nel piatto, con spine e sedi', async () => {
  const g = scatola([0, 0, 0], [600, 80, 60])
  const t = pianificaTagli([0, 0, 0], [600, 80, 60])
  const r = await scomponi(g, t, { ...OPZIONI, connettore: 'spina', numero: 2 })
  assert.equal(r.parti.length, 3)
  assert.equal(r.connettori, 4)   // 2 tagli × 2 spine
  for (const p of r.parti) { assert.ok(p.dim[0] <= 248 + 1e-6 && p.dim[1] <= 248 && p.dim[2] <= 252, p.nome + ' dim ' + p.dim); assert.ok(Math.abs(Math.min(...Array.from({ length: p.geo.pos.length / 3 }, (_, i) => p.geo.pos[i * 3 + 2]))) < 1e-5, 'poggia a z=0') }
  assert.equal(r.avvisi.length, 0, r.avvisi.join('|'))
  // volume: spine e sedi si compensano a meno del gioco: totale vicino all'originale
  const tot = r.parti.reduce((s, p) => s + p.volumeMm3, 0), orig = 600 * 80 * 60
  assert.ok(Math.abs(tot - orig) / orig < 0.01, `volume ${tot} vs ${orig}`)
  // ogni parte è un solido chiuso: manifold la rilegge senza errore
  const w = await caricaManifold()
  for (const p of r.parti) { const m = new w.Manifold(new w.Mesh({ numProp: 3, vertProperties: p.geo.pos, triVerts: p.geo.idx })); assert.ok(!m.isEmpty() && m.status() === 'NoError'); m.delete() }
})

test('scomponi: con il tassello nascono sedi su entrambi i lati e i tasselli separati', async () => {
  const g = scatola([0, 0, 0], [400, 60, 60])
  const r = await scomponi(g, [{ asse: 'x', pos: 200 }], { ...OPZIONI, connettore: 'tassello', numero: 2 })
  assert.equal(r.parti.length, 2); assert.equal(r.tasselli.length, 2); assert.equal(r.connettori, 2)
  const tot = r.parti.reduce((s, p) => s + p.volumeMm3, 0), orig = 400 * 60 * 60
  assert.ok(tot < orig, 'le sedi tolgono volume')
})

test('scomponi: senza connettori le parti sommano esattamente il volume', async () => {
  const g = scatola([0, 0, 0], [300, 50, 50])
  const r = await scomponi(g, [{ asse: 'x', pos: 150 }], { ...OPZIONI, connettore: 'nessuno' })
  assert.equal(r.parti.length, 2); assert.equal(r.connettori, 0)
  assert.ok(Math.abs(r.parti[0].volumeMm3 + r.parti[1].volumeMm3 - 300 * 50 * 50) < 1)
})

test('scomponi: una mesh aperta è rifiutata con un messaggio chiaro', async () => {
  const g: Geo = { pos: [0, 0, 0, 10, 0, 0, 0, 10, 0], idx: [0, 1, 2] }
  await assert.rejects(() => scomponi(g, [{ asse: 'x', pos: 5 }]), /non è un solido chiuso|non è chiusa/)
})

test('scomponi: se il pezzo è troppo piccolo per il connettore lo dice', async () => {
  const g = scatola([0, 0, 0], [20, 4, 4])
  const r = await scomponi(g, [{ asse: 'x', pos: 10 }], { ...OPZIONI, connettore: 'spina', diametro: 6 })
  assert.ok(r.avvisi.some((a) => /troppo piccola/.test(a)))
})

test('disponi: sul piatto a scaffali, e null se non ci stanno', () => {
  const p = disponi([[100, 100, 10], [100, 100, 10], [100, 100, 10]])
  assert.ok(p && p.every((x) => x !== null))
  for (const x of p!) assert.ok(x![0] + 100 <= OPZIONI.piatto.x && x![1] + 100 <= OPZIONI.piatto.y)
  assert.equal(disponi([[240, 240, 10], [240, 240, 10]]), null)
})

test('esporta3mf: pacchetto 3MF valido con un oggetto per parte, in millimetri', async () => {
  const r = await scomponi(scatola([0, 0, 0], [300, 50, 50]), [{ asse: 'x', pos: 150 }], { ...OPZIONI, connettore: 'nessuno' })
  const { dati, unPiatto } = esporta3mf(r.parti)
  assert.ok(unPiatto)
  const z = unzipSync(dati)
  assert.deepEqual(Object.keys(z).sort(), ['3D/3dmodel.model', '[Content_Types].xml', '_rels/.rels'])
  const xml = strFromU8(z['3D/3dmodel.model'])
  assert.match(xml, /unit="millimeter"/); assert.equal((xml.match(/<object /g) ?? []).length, 2); assert.equal((xml.match(/<item /g) ?? []).length, 2)
  const v = (xml.match(/<vertex /g) ?? []).length, t = (xml.match(/<triangle /g) ?? []).length
  assert.ok(v >= 16 && t >= 20)
  const im = ingombro(r.parti[0].geo.pos); assert.ok(im.dim[0] > 0)
})
