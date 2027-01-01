// Ottimizzazione per il gioco con glTF Transform + meshoptimizer (MIT): saldatura dei vertici, semplificazione (LOD) e pulizia. Gira anche in node, quindi si prova.
import { WebIO, type Document } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { weld, simplify, prune, dedup } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'

export interface EsitoOttimizza { byte: Uint8Array; trianglesPrima: number; trianglesDopo: number; byteDopo: number }

export function contaTriangoli(doc: Document): number {
  let n = 0
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) { const i = p.getIndices(); const pos = p.getAttribute('POSITION'); n += i ? i.getCount() / 3 : (pos ? pos.getCount() / 3 : 0) }
  return Math.round(n)
}

/** `rapporto` = quota di triangoli da tenere (1 = nessuna semplificazione). `errore` = deviazione massima ammessa relativa alla dimensione del modello. */
export async function ottimizzaGlb(glb: Uint8Array, rapporto = 1, errore = 0.01): Promise<EsitoOttimizza> {
  await MeshoptSimplifier.ready
  const io = new WebIO().registerExtensions(ALL_EXTENSIONS)
  const doc = await io.readBinary(glb)
  const prima = contaTriangoli(doc)
  const passi = [dedup(), weld()]
  if (rapporto < 1) passi.push(simplify({ simplifier: MeshoptSimplifier, ratio: Math.max(0.01, rapporto), error: errore }))
  passi.push(prune())
  await doc.transform(...passi)
  const byte = await io.writeBinary(doc)
  return { byte, trianglesPrima: prima, trianglesDopo: contaTriangoli(doc), byteDopo: byte.byteLength }
}
