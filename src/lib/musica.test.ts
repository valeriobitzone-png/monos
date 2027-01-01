import test from 'node:test'
import assert from 'node:assert/strict'
import { frequenza, melodia, basso, arpeggio, BATTITI, GIRO, livello, durataGiroSecondi } from './musica.ts'

test('musica: La4 = 440 Hz e le ottave raddoppiano', () => {
  assert.ok(Math.abs(frequenza('A4') - 440) < 1e-9)
  assert.ok(Math.abs(frequenza('A5') - 880) < 1e-9)
  assert.ok(Math.abs(frequenza('C4') - 261.6256) < 0.01)
  assert.throws(() => frequenza('H4'))
})
test('musica: ogni battuta della melodia somma quattro battiti e il giro ne ha sedici', () => {
  assert.equal(GIRO.length, 16)
  assert.equal(BATTITI, 64)
  const m = melodia()
  const fine = m[m.length - 1]; assert.equal(fine[1] + fine[2], BATTITI)
  for (let i = 1; i < m.length; i++) assert.ok(Math.abs(m[i][1] - (m[i - 1][1] + m[i - 1][2])) < 1e-9, `buco alla nota ${i}`)
})
test('musica: basso e arpeggio restano dentro il giro; il giro dura circa 28 secondi', () => {
  for (const n of [...basso(), ...arpeggio()]) assert.ok(n[1] >= 0 && n[1] < BATTITI)
  assert.equal(basso().length, 64)
  assert.equal(arpeggio().length, 128)
  assert.ok(Math.abs(durataGiroSecondi() - 27.83) < 0.01)
})
test('musica: il volume resta un sottofondo', () => {
  assert.equal(livello(0), 0)
  assert.ok(livello(1) <= 0.11 + 1e-9)
  assert.ok(livello(0.5) < livello(1))
})
test('musica: ogni nota della melodia sta nella tonalità di Sol maggiore (F# sì, F naturale no)', () => {
  for (const [n] of melodia()) assert.ok(/^(G|A|B|C|D|E|F#)\d$/.test(n), `fuori tonalità: ${n}`)
})
