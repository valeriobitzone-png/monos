import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TESTI } from './testi.ts'
import { TRADOTTE } from './lingua.ts'

const segnaposti = (s: string) => (s.match(/\{[nx]\}/g) ?? []).sort().join('')

test('ogni voce ha una traduzione non vuota per ognuna delle lingue', () => {
  const chiavi = Object.keys(TESTI)
  assert.ok(chiavi.length > 900, `poche voci: ${chiavi.length}`)
  for (const [it, tr] of Object.entries(TESTI)) {
    assert.equal(tr.length, TRADOTTE.length, `numero di lingue: «${it}»`)
    for (const t of tr) assert.ok(t.trim().length > 0, `vuota: «${it}»`)
  }
})

test('i segnaposto {n} e {x} sono gli stessi in tutte le lingue', () => {
  for (const [it, tr] of Object.entries(TESTI)) {
    const atteso = segnaposti(it)
    tr.forEach((t, i) => assert.equal(segnaposti(t), atteso, `segnaposto diversi in ${TRADOTTE[i]}: «${it}»`))
  }
})

test('nessuna chiave ha spazi doppi o di testa (la normalizzazione non la troverebbe)', () => {
  for (const it of Object.keys(TESTI)) assert.equal(it, it.replace(/\s+/g, ' ').trim() === it ? it : '', `chiave non normalizzata: «${it}»`)
})
