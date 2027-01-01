import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { TESTI } from './testi.ts'
import { regoleCodice, regoleDiagramma, haCodice } from '../lib/metodiCodice.ts'
test('ogni cartella di terze parti ha LICENSE MIT e solo testo Markdown', () => {
  for (const d of readdirSync('terze_parti').filter((x) => statSync(join('terze_parti', x)).isDirectory())) {
    assert.match(readFileSync(join('terze_parti', d, 'LICENSE'), 'utf8'), /^\s*MIT License/i, d)
    for (const f of readdirSync(join('terze_parti', d))) assert.ok(f === 'LICENSE' || f.endsWith('.md'), `${d}/${f} non è testo`)
  }
  assert.ok(Object.keys(TESTI).length >= 10)
})
test('le regole si caricano e non portano l\'intestazione', async () => {
  assert.match(await regoleCodice(), /Ponytail, licenza MIT/); assert.doesNotMatch(await regoleCodice(), /^---/m)
  assert.match(await regoleDiagramma(), /Diagram Design, licenza MIT/)
  assert.equal(haCodice('ciao'), false); assert.equal(haCodice('x ```js a```'), true)
})
