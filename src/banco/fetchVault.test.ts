import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fetchVault } from './fetchVault.ts'

test('fetchVault: chiede all\'app e non porta la chiave', async () => {
  let visto: { url: string; init: RequestInit } | null = null
  const finto = (async (url: string, init: RequestInit) => { visto = { url, init }; return new Response(JSON.stringify({ balance: 42 }), { status: 200 }) }) as unknown as typeof fetch
  const f = fetchVault({ base: 'http://127.0.0.1:7777/', codice: 'C' }, 'meshy', 'https://api.meshy.ai', finto)
  const r = await f('https://api.meshy.ai/openapi/v1/balance', { method: 'GET', headers: { Authorization: 'Bearer SEGRETO', 'Content-Type': 'application/json' } })
  assert.equal(r.ok, true); assert.deepEqual(await r.json(), { balance: 42 })
  assert.equal(visto!.url, 'http://127.0.0.1:7777/mono/v1/proxy')
  const corpo = JSON.parse(visto!.init.body as string)
  assert.equal(corpo.id, 'meshy'); assert.equal(corpo.percorso, '/openapi/v1/balance'); assert.equal(corpo.metodo, 'GET')
  assert.ok(!JSON.stringify(visto).includes('SEGRETO'))
  assert.equal(corpo.intestazioni['Content-Type'], 'application/json')
})

test('fetchVault: rifiuta indirizzi di altri servizi', async () => {
  const f = fetchVault({ base: 'http://x' }, 'meshy', 'https://api.meshy.ai', (async () => new Response('{}')) as unknown as typeof fetch)
  await assert.rejects(() => f('https://evil.example/openapi/v1/balance'))
  await assert.rejects(() => f('https://api.meshy.ai.evil.example/x'))
})

test('fetchVault: inoltra il corpo dei POST', async () => {
  let corpo: Record<string, unknown> = {}
  const finto = (async (_u: string, init: RequestInit) => { corpo = JSON.parse(init.body as string); return new Response('{}') }) as unknown as typeof fetch
  const f = fetchVault({ base: 'http://x' }, 'meshy', 'https://api.meshy.ai', finto)
  await f('https://api.meshy.ai/openapi/v2/text-to-3d', { method: 'POST', body: '{"mode":"preview"}' })
  assert.equal(corpo.corpo, '{"mode":"preview"}'); assert.equal(corpo.metodo, 'POST')
})
