import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { ARGOMENTI, catalogoStrumenti } from './strumenti.ts'

test('ogni strumento ha un argomento valido, un nome e una frase', () => {
  const ids = new Set<string>()
  for (const s of catalogoStrumenti()) {
    assert.ok(ARGOMENTI.some((a) => a.id === s.argomento), s.id)
    assert.ok(s.nome && s.cosa, s.id)
    assert.ok(!ids.has(s.id), 'id doppio ' + s.id); ids.add(s.id)
  }
  assert.deepEqual(ARGOMENTI.map((a) => a.id), [0, 1, 2, 3, 4, 5, 6, 7])
})
test('i connettori dell’Hub ci sono tutti, con le loro operazioni', () => {
  const l = catalogoStrumenti()
  for (const id of ['blender', 'freecad', 'openscad', 'godot', 'meshy', 'ambro']) assert.ok(l.find((s) => s.id === id)?.operazioni?.length, id)
  assert.ok(l.find((s) => s.id === 'bambu-studio')?.operazioni?.length)
})
test('strumenti.json dell’Ufficio è aggiornato (node scripts/genera_strumenti.mjs)', () => {
  const j = JSON.parse(fs.readFileSync(new URL('../../public/ufficio/strumenti.json', import.meta.url), 'utf8'))
  assert.deepEqual(j.strumenti, JSON.parse(JSON.stringify(catalogoStrumenti())))
})
