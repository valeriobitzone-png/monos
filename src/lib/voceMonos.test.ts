import { test } from 'node:test'
import assert from 'node:assert/strict'
import { corpoRichiesta, vocePronta, VOCE_MODELLO } from './voceMonos.ts'

test('il corpo ha solo ciò che serve, con voce e velocità nei limiti', () => {
  const c = corpoRichiesta({ testo: 'a'.repeat(3000), voce: 'sconosciuta', velocita: 9 })
  assert.equal((c.input as string).length, 1500); assert.equal(c.voice, 'serena'); assert.equal(c.speed, 1.6); assert.equal(c.model, VOCE_MODELLO)
})
test('vocePronta: true se risponde, false se no o se fallisce', async () => {
  assert.equal(await vocePronta((async () => new Response('{}', { status: 200 })) as typeof fetch), true)
  assert.equal(await vocePronta((async () => new Response('', { status: 500 })) as typeof fetch), false)
  assert.equal(await vocePronta((async () => { throw new Error('rete') }) as typeof fetch), false)
})

test('voceAvviata: senza pacchetto e senza server non risulta pronta; con server pronta', async () => {
  const { voceAvviata, dimenticaAvvio } = await import('./voceMonos.ts')
  dimenticaAvvio()
  const no = (async () => { throw new Error('giù') }) as unknown as typeof fetch
  assert.deepEqual(await voceAvviata(null, no, 10, 1), { presente: false, pronta: false })
  dimenticaAvvio()
  const si = (async (u: string) => ({ ok: true, json: async () => ({ presente: true, pronta: true }), url: u })) as unknown as typeof fetch
  assert.deepEqual(await voceAvviata({ base: 'http://x' }, si, 10, 1), { presente: true, pronta: true })
  dimenticaAvvio()
})

test('con il Mac collegato la prontezza e il parlato passano dal Mac, con il codice', async () => {
  const visti: { u: string; a?: string }[] = []
  const f = (async (u: string, o?: RequestInit) => { visti.push({ u, a: (o?.headers as Record<string, string> | undefined)?.Authorization }); return new Response(JSON.stringify({ pronta: true }), { status: 200 }) }) as unknown as typeof fetch
  assert.equal(await vocePronta(f, 500, { base: 'http://mac:47821/', codice: 'abc' }), true)
  assert.deepEqual(visti[0], { u: 'http://mac:47821/mono/v1/voce', a: 'Bearer abc' })
  const g = (async () => new Response(JSON.stringify({ pronta: false }), { status: 200 })) as unknown as typeof fetch
  assert.equal(await vocePronta(g, 500, { base: 'http://mac' }), false)
})
