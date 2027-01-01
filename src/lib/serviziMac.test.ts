import { test } from 'node:test'
import assert from 'node:assert/strict'
import { leggiServizi, azioneServizio } from './serviziMac.ts'

test('senza app Mac non si sa nulla', async () => assert.equal(await leggiServizi(null), null))
test('legge lo stato dall’app', async () => {
  const f = (async (u: string) => { assert.ok(u.endsWith('/mono/v1/servizi')); return { ok: true, json: async () => ({ hermes: { attivo: true } }) } }) as unknown as typeof fetch
  assert.deepEqual(await leggiServizi('http://x/', f), { hermes: { attivo: true } })
})
test('errore di rete: nessuna risposta inventata', async () => {
  const f = (async () => { throw new Error('x') }) as unknown as typeof fetch
  assert.equal(await leggiServizi('http://x', f), null)
  assert.equal(await azioneServizio('http://x', 'installa', 'laya-mlx', f), false)
})
