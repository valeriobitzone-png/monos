import test from 'node:test'
import assert from 'node:assert/strict'
import { Document, WebIO } from '@gltf-transform/core'
import { ottimizzaGlb, contaTriangoli } from './ottimizza.ts'

/** Sfera UV con vertici duplicati (non saldata) come glb. */
async function sfera(sett = 32, fasce = 24): Promise<Uint8Array> {
  const doc = new Document(); const buf = doc.createBuffer()
  const pos: number[] = [], idx: number[] = []
  for (let f = 0; f <= fasce; f++) for (let s = 0; s <= sett; s++) {
    const th = (f / fasce) * Math.PI, ph = (s / sett) * 2 * Math.PI
    pos.push(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph))
  }
  for (let f = 0; f < fasce; f++) for (let s = 0; s < sett; s++) { const a = f * (sett + 1) + s, b = a + sett + 1; idx.push(a, b, a + 1, b, b + 1, a + 1) }
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(pos)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(idx)).setBuffer(buf))
  const mesh = doc.createMesh('Sfera').addPrimitive(prim)
  doc.createScene().addChild(doc.createNode('Sfera').setMesh(mesh))
  return new WebIO().writeBinary(doc)
}

test('glTF Transform: senza semplificazione i triangoli restano, con LOD calano davvero', async () => {
  const glb = await sfera()
  const pari = await ottimizzaGlb(glb, 1)
  assert.equal(pari.trianglesPrima, 32 * 24 * 2)
  assert.ok(pari.trianglesDopo <= pari.trianglesPrima)   // la saldatura può solo togliere triangoli degeneri ai poli
  const lod = await ottimizzaGlb(glb, 0.25)
  assert.ok(lod.trianglesDopo < lod.trianglesPrima * 0.5, `dopo ${lod.trianglesDopo}`)
  assert.ok(lod.trianglesDopo > 20)
  // il risultato è un glb valido e rileggibile
  const doc = await new WebIO().readBinary(lod.byte); assert.equal(contaTriangoli(doc), lod.trianglesDopo)
})
