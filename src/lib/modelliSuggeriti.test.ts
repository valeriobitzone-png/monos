import { test } from 'node:test'
import assert from 'node:assert/strict'
import { suggeriti } from './modelliSuggeriti.ts'

test('dall\'elenco vero: uno per livello, il più recente', () => {
  const s = suggeriti(['claude-opus-4-1', 'claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'boh'])
  assert.deepEqual(s.map((x) => x.nome), ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'])
})
test('esclude il modello principale dal ripiego', () => {
  assert.ok(!suggeriti(['gpt-5.5', 'gpt-5.4-mini'], undefined, 'gpt-5.5').some((x) => x.nome === 'gpt-5.5'))
})
test('senza elenco: alias di Claude Code, niente per gli altri programmi', () => {
  assert.deepEqual(suggeriti([], 'claude').map((x) => x.nome), ['opus', 'sonnet', 'haiku'])
  assert.deepEqual(suggeriti([], 'codex'), [])
})
