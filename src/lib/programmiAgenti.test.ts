import { test } from 'node:test'
import assert from 'node:assert/strict'
import { righeDa, cercaProgrammi } from './programmiAgenti.ts'

const cat = [
  { id: 'claude', nome: 'Claude Code', comando: 'claude', installato: true, collegato: true },
  { id: 'grok', nome: 'Grok', comando: 'grok', installato: true, collegato: false },
  { id: 'gemini', nome: 'Gemini CLI', comando: 'gemini', installato: true },
  { id: 'kimi', nome: 'Kimi Code', comando: 'kimi', installato: false },
]
test('lo stato dice solo ciò che è verificato', () => {
  const r = righeDa(cat, { aider: true })
  const s = (id: string) => r.find((x) => x.id === id)!.stato
  assert.equal(s('claude'), 'pronto'); assert.equal(s('grok'), 'da-accedere'); assert.equal(s('gemini'), 'trovato'); assert.equal(s('kimi'), 'non-trovato')
  assert.equal(s('aider'), 'non-avviabile'); assert.equal(s('goose'), 'non-trovato')
})
test('senza risposta dell’app non si dice «non trovato»: errore', async () => {
  const giu = (async () => new Response('', { status: 401 })) as unknown as typeof fetch
  await assert.rejects(cercaProgrammi({ base: 'http://mac' }, giu))
})
test('le richieste portano il codice', async () => {
  const visti: (string | undefined)[] = []
  const f = (async (u: string, o?: RequestInit) => { visti.push((o?.headers as Record<string, string>)?.Authorization); return new Response(JSON.stringify(u.includes('sonde') ? { comandi: {} } : { programmi: cat }), { status: 200 }) }) as unknown as typeof fetch
  const r = await cercaProgrammi({ base: 'http://mac/', codice: 'abc' }, f)
  assert.deepEqual(visti, ['Bearer abc', 'Bearer abc']); assert.ok(r.length >= 10)
})
