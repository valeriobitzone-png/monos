import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rilevaFramework, adattatoriDaRilevamento } from './rilevaFramework.ts'
import { Router } from './harnessRouter.ts'

const sonde = (cmd: string[], dir: string[]) => ({ comandoEsiste: async (n: string) => cmd.includes(n), cartellaEsiste: async (p: string) => dir.includes(p) })

test('trova solo ciò che esiste (programma o cartella)', async () => {
  const r = await rilevaFramework(sonde(['opencode'], ['~/.hermes']))
  assert.deepEqual(r.map((x) => x.id).sort(), ['hermes', 'opencode'])
  assert.equal(r.find((x) => x.id === 'hermes')?.comando, null)
})
test('nulla di installato: elenco vuoto', async () => assert.deepEqual(await rilevaFramework(sonde([], [])), []))
test('una sonda che fallisce non rompe il rilevamento', async () => {
  const r = await rilevaFramework({ comandoEsiste: async () => { throw new Error('x') }, cartellaEsiste: async (p) => p === '~/.codex' })
  assert.deepEqual(r.map((x) => x.id), ['codex'])
})
test('senza avviatore nativo nessuno è disponibile; con avviatore lo è chi ha il programma', async () => {
  const r = await rilevaFramework(sonde(['claude'], ['~/.hermes']))
  assert.deepEqual(await new Router(adattatoriDaRilevamento(r, null)).scopri(), [])
  const avvia = async function* () { yield { tipo: 'fine' as const, ts: 1 } }
  const ok = await new Router(adattatoriDaRilevamento(r, avvia)).scopri()
  assert.deepEqual(ok.map((x) => x.id), ['claude-code'])
})
