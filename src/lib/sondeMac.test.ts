import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rilevaSulMac } from './sondeMac.ts'

test('rileva solo ciò che l’app Mac dice di aver trovato', async () => {
  const f = (async (url: string) => {
    assert.ok(url.startsWith('http://x/mono/v1/sonde?c='))
    return { ok: true, status: 200, json: async () => ({ comandi: { claude: true }, cartelle: { '~/.hermes': true } }) }
  }) as unknown as typeof fetch
  const r = await rilevaSulMac('http://x/', f)
  assert.deepEqual(r.map((x) => x.id).sort(), ['claude-code', 'hermes'])
})
test('senza risposta dell’app non risulta nulla', async () => {
  const f = (async () => ({ ok: false, status: 500, json: async () => ({}) })) as unknown as typeof fetch
  assert.deepEqual(await rilevaSulMac('http://x', f), [])
})
