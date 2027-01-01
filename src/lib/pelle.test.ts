import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const pelle = JSON.parse(readFileSync(new URL('../../public/monos/pelle.json', import.meta.url), 'utf8'))
const NUM = ['roughness', 'clearcoat', 'clearcoatRoughness', 'sheen', 'sheenRoughness', 'sheenMix', 'ior', 'env', 'emissive', 'halo']

test('pelle.json: ricetta satin liquid-glass completa e in scala', () => {
  for (const k of NUM) assert.equal(typeof pelle[k], 'number', k)
  for (const k of ['roughness', 'clearcoat', 'clearcoatRoughness', 'sheen', 'sheenRoughness', 'sheenMix', 'emissive', 'halo']) assert.ok(pelle[k] >= 0 && pelle[k] <= 1, k)
  assert.ok(pelle.ior >= 1 && pelle.ior <= 2.4)
  for (const k of ['strength', 'power', 'whiten']) assert.equal(typeof pelle.rim[k], 'number', `rim.${k}`)
  assert.ok(pelle.emissive <= 0.2, 'poca emissione: i colori restano pieni, non slavati')
})
test('Ufficio e 2D leggono la stessa ricetta', () => {
  const uf = readFileSync(new URL('../../ufficio/principale.js', import.meta.url), 'utf8')
  const d2 = readFileSync(new URL('../monos3d.ts', import.meta.url), 'utf8')
  assert.match(uf, /monos\/pelle\.json/); assert.match(d2, /monos\/pelle\.json/)
})
test('Gli occhi dell\'Ufficio e del 2D hanno lo stesso alone blu', () => {
  const a = readFileSync(new URL('../../ufficio/eyes/monos_eyes.js', import.meta.url), 'utf8')
  const b = readFileSync(new URL('./occhiMonos.ts', import.meta.url), 'utf8')
  for (const t of [a, b]) assert.match(t, /#39D6FF/)
})
test('Lo schermo dei MONOS 3D non mostra più un cubo: il modello lo proietta il tavolo', async () => {
  const { scenaDi } = await import('../dna/profili.ts')
  const sc = scenaDi('designer-3d')
  assert.equal(sc?.luogo, 'team'); assert.notEqual(sc?.schermo as string, 'modello3d'); assert.notEqual(sc?.schermo as string, 'stampa3d')
})
