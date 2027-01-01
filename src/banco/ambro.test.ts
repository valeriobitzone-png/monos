import test from 'node:test'
import assert from 'node:assert/strict'
import { ClienteAmbro, validaRisposta } from './ambro.ts'
import { autorizza } from '../decisione/piano.ts'
import type { Fetch } from './gateway.ts'

const S = { evento: 'agente.finito', opzioni: [{ azione: 'REACT' as const }, { azione: 'RUN_TOOL' as const }] }
const rispondi = (corpo: unknown, ok = true, status = 200): Fetch => async () => ({ ok, status, json: async () => corpo })

test('senza indirizzo: non collegato, si astiene e lo dice', async () => {
  const c = new ClienteAmbro(null, rispondi({}))
  const s = await c.scegli(S)
  assert.ok(s.astenuto && /non è collegato/.test(s.motivo)); assert.equal(c.stato, 'non-collegato')
  assert.equal(new ClienteAmbro({ url: 'ftp://x' }, rispondi({})).stato, 'non-collegato')
})

test('risposta valida: la scelta passa, stato collegato, richiesta col token e il contratto', async () => {
  let vista: { url: string; auth?: string; body: unknown } | null = null
  const f: Fetch = async (url, init) => { vista = { url, auth: init?.headers?.Authorization, body: JSON.parse(init!.body!) }; return { ok: true, status: 200, json: async () => ({ indice: 0, confidenza: 0.8, motivo: 'ok' }) } }
  const c = new ClienteAmbro({ url: 'http://ambro.local:9000/', token: 'T' }, f)
  const s = await c.scegli(S)
  assert.equal(s.indice, 0); assert.equal(c.stato, 'collegato')
  assert.equal(vista!.url, 'http://ambro.local:9000/decisione/scegli'); assert.equal(vista!.auth, 'Bearer T')
})

test('risposte malformate o fuori intervallo: astensione, mai un\'azione inventata', () => {
  for (const j of [null, 'x', {}, { indice: 5, confidenza: 0.9 }, { indice: -1, confidenza: 0.9 }, { indice: 1.5, confidenza: 0.5 }, { indice: 0, confidenza: 2 }, { indice: 0, confidenza: Number.NaN }, { indice: '0', confidenza: 0.5 }])
    assert.ok(validaRisposta(j, 2).astenuto, JSON.stringify(j))
  assert.ok(validaRisposta({ indice: null, confidenza: 0.1 }, 2).astenuto)
})

test('errore HTTP, rete assente, tempo scaduto: astensione con stato errore, senza il token nel messaggio', async () => {
  const a = new ClienteAmbro({ url: 'http://a', token: 'SEGRETO' }, rispondi({}, false, 503)); assert.ok((await a.scegli(S)).astenuto); assert.equal(a.stato, 'errore')
  const b = new ClienteAmbro({ url: 'http://a', token: 'SEGRETO' }, async () => { throw new Error('ECONNREFUSED') }); const sb = await b.scegli(S)
  assert.ok(sb.astenuto && !sb.motivo.includes('SEGRETO'))
  const c = new ClienteAmbro({ url: 'http://a', timeoutMs: 20 }, () => new Promise(() => {})); assert.match((await c.scegli(S)).motivo, /tempo scaduto/)
})

test('AmBro può scegliere RUN_TOOL con confidenza 0,99: senza permesso locale l\'autorità nega', async () => {
  const c = new ClienteAmbro({ url: 'http://a' }, rispondi({ indice: 1, confidenza: 0.99 }))
  const s = await c.scegli(S)
  assert.equal(S.opzioni[s.indice!]!.azione, 'RUN_TOOL')
  assert.ok(!autorizza(S.opzioni[s.indice!]!, new Set()).consentita)
})
