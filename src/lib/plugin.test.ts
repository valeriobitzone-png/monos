import test from 'node:test'
import assert from 'node:assert/strict'
import { daInventario, daRepo, unisci, REPO } from './plugin.ts'
import type { Inventario } from '../dna/scanner.ts'

test('daRepo tiene solo le cartelle con nomi validi e costruisce il link', () => {
  const r = daRepo('hermes', REPO.hermes[0], [{ type: 'dir', name: 'github', html_url: 'https://github.com/NousResearch/hermes-agent/tree/main/skills/github' }, { type: 'file', name: 'README.md' }, { type: 'dir', name: '.hidden' }, { type: 'dir', name: 'x y' }, null])
  assert.deepEqual(r.map((p) => p.nome), ['github'])
  assert.equal(r[0].origine, 'repo'); assert.equal(r[0].tipo, 'Skill')
  assert.ok(r[0].url?.startsWith('https://github.com/'))
  assert.deepEqual(daRepo('hermes', REPO.hermes[0], { message: 'rate limit' }), [])
})
test('daInventario salta le voci non verificate e le istruzioni', () => {
  const inv: Inventario = { framework: 'claude-code', rilevato: true, note: [], voci: [
    { tipo: 'plugin', nome: 'design', origine: 'plugin', verificata: true }, { tipo: 'tool', nome: 'Read', origine: 'nativo', verificata: false },
    { tipo: 'istruzioni', nome: 'CLAUDE.md personale', origine: 'utente', verificata: true }, { tipo: 'mcp', nome: 'gmail', origine: 'utente', verificata: true } ] }
  assert.deepEqual(daInventario('claude-code', inv).map((p) => `${p.tipo}:${p.nome}`), ['Plugin:design', 'MCP:gmail'])
})
test('unisci: una voce sul Mac e nel repo resta una sola, installate per prime', () => {
  const mac = daInventario('hermes', { framework: 'hermes', rilevato: true, note: [], voci: [{ tipo: 'skill', nome: 'github', origine: 'utente', verificata: true }] })
  const repo = daRepo('hermes', REPO.hermes[0], [{ type: 'dir', name: 'github' }, { type: 'dir', name: 'aaa' }])
  const u = unisci(mac, repo)
  assert.deepEqual(u.map((p) => `${p.nome}:${p.origine}`), ['github:mac+repo', 'aaa:repo'])
})
