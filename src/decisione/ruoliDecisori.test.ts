import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sceglieDecisore } from './ruoliDecisori.ts'
import type { InfoAdattatore } from './adattatori/comune.ts'

const info: InfoAdattatore[] = [
  { id: 'laya-mlx', nome: 'Laya-MLX', licenza: 'Apache-2.0', esecuzione: 'locale', massimoOpzioni: 64 },
  { id: 'jev', nome: 'Jev', licenza: 'x', esecuzione: 'nuvola', massimoOpzioni: 64 },
  { id: 'thx-02', nome: 'THX-02', licenza: 'x', esecuzione: 'locale', massimoOpzioni: 255 },
]
const mis = (acc: number, p95: number, rob = 0.95) => ({ casi: 20, accuratezza: acc, astensioni: 0, robustezzaOrdine: rob, p50ms: p95 / 2, p95ms: p95 })
const righe = [
  { nome: 'Laya-MLX', stato: 'ok', misura: mis(0.8, 200) },
  { nome: 'Jev', stato: 'ok', misura: mis(0.95, 900) },
  { nome: 'THX-02', stato: 'ok', misura: mis(0.75, 3000) },
]

test('bracci: solo locali e veloci', () => assert.equal(sceglieDecisore('bracci', righe, info, true).id, 'laya-mlx'))
test('cognitive core: il migliore misurato, ma il cloud solo con consenso', () => {
  assert.equal(sceglieDecisore('cognitive-core', righe, info, false).id, 'laya-mlx')
  assert.equal(sceglieDecisore('cognitive-core', righe, info, true).id, 'jev')
})
test('visione: solo chi accetta immagini', () => assert.equal(sceglieDecisore('visione', righe, info).id, 'thx-02'))
test('nessuno supera le prove: decisore a regole', () => {
  const s = sceglieDecisore('bracci', [{ nome: 'Laya-MLX', stato: 'ok', misura: mis(0.5, 200) }], info)
  assert.equal(s.id, null)
})
test('chi non è stato misurato non viene scelto', () => assert.equal(sceglieDecisore('bracci', [{ nome: 'Laya-MLX', stato: 'non-collegato', misura: null }], info).id, null))
