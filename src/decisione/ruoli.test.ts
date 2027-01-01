import { test } from 'node:test'
import assert from 'node:assert/strict'
import { valutaRuoli, RUOLI } from './ruoli.ts'

test('senza decisori configurati ogni ruolo resta sulle regole', async () => {
  const f = async () => { throw new Error('nessuno risponde') }
  const e = await valutaRuoli({}, f as never)
  for (const r of RUOLI) assert.equal(e.scelti[r].id, null)
  assert.ok(e.righe.length >= 1)
})
