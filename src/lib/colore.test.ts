import { test } from 'node:test'
import assert from 'node:assert/strict'
import { testoSu, contrasto } from './colore.ts'
import { PRESET } from '../monos.ts'

test('la bolla col colore del MONOS resta leggibile per ogni preset (AA ≥ 4,5)', () => {
  for (const p of PRESET) assert.ok(contrasto(p.hex, testoSu(p.hex)) >= 4.5, `${p.nome} ${contrasto(p.hex, testoSu(p.hex)).toFixed(2)}`)
})
test('chiaro → testo scuro, scuro → testo chiaro', () => {
  assert.equal(testoSu('#FFC61A'), '#10131f')
  assert.equal(testoSu('#0B55F0'), '#ffffff')
})
