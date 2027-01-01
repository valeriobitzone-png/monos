import { test } from 'node:test'
import assert from 'node:assert/strict'

test('token misurati: sommati e mostrati come misurati, non stima', async () => {
  const { aggiungi, riepilogo } = await import('./uso.ts')
  const u = aggiungi(aggiungi(undefined, { ok: true, ms: 1, carIn: 400, carOut: 40, tokIn: 100, tokOut: 10, tokCache: 60 }, 1), { ok: true, ms: 1, carIn: 400, carOut: 40, tokIn: 120, tokOut: 12 }, 2)
  assert.equal(u.tokIn, 220); assert.equal(u.tokCache, 60)
  assert.match(riepilogo(u).token, /^Misurati/)
  assert.match(riepilogo(aggiungi(undefined, { ok: true, ms: 1, carIn: 400, carOut: 40 }, 1)).token, /^Stima/)
})
