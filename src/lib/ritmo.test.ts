import test from 'node:test'
import assert from 'node:assert/strict'
import { RilevatoreRitmo } from './ritmo.ts'

// segnale sintetico: 60 fotogrammi al secondo, 32 bande; i colpi alzano le bande basse per 3 fotogrammi
function frame(colpo: boolean, base = 12): number[] { return Array.from({ length: 32 }, (_, i) => (i < 4 ? base + (colpo ? 140 : 0) : base / 2)) }
function corri(durata: number, intervalloColpi: number | null, rumore = 0) {
  const r = new RilevatoreRitmo(); let colpi = 0, ultimo = r.alimenta(frame(false), 0), prossimo = 0.5
  for (let i = 1; i < durata * 60; i++) {
    const t = i / 60
    const attivo = intervalloColpi !== null && t >= prossimo && t < prossimo + 0.05
    if (intervalloColpi !== null && t >= prossimo + 0.05) prossimo += intervalloColpi
    ultimo = r.alimenta(frame(attivo, 12 + (rumore ? ((i * 7919) % 11) * rumore : 0)), t)
    if (ultimo.battito) colpi++
  }
  return { colpi, ultimo }
}

test('120 al minuto: trova i colpi e stima il tempo entro ±2', () => {
  const { colpi, ultimo } = corri(12, 0.5)
  assert.ok(colpi >= 20 && colpi <= 25, `colpi ${colpi}`)
  assert.ok(ultimo.bpm !== null && Math.abs(ultimo.bpm - 120) <= 2, `bpm ${ultimo.bpm}`)
})
test('138 al minuto (il motivo di MONOS) e 90 al minuto', () => {
  assert.ok(Math.abs((corri(12, 60 / 138).ultimo.bpm ?? 0) - 138) <= 3)
  assert.ok(Math.abs((corri(12, 60 / 90).ultimo.bpm ?? 0) - 90) <= 3)
})
test('silenzio o rumore continuo: nessun colpo e nessun tempo inventato', () => {
  assert.deepEqual([corri(6, null).colpi, corri(6, null).ultimo.bpm], [0, null])
  const r = corri(6, null, 2); assert.equal(r.colpi, 0); assert.equal(r.ultimo.bpm, null)
})
test('colpi irregolari: i colpi si vedono ma il tempo resta null', () => {
  const r = new RilevatoreRitmo(); const t0 = [0.5, 0.9, 1.7, 2.0, 3.1, 3.4, 4.6, 5.0]; let c = 0, u = r.alimenta(frame(false), 0)
  for (let i = 1; i < 7 * 60; i++) { const t = i / 60; u = r.alimenta(frame(t0.some((x) => t >= x && t < x + 0.05)), t); if (u.battito) c++ }
  assert.ok(c >= 6, `colpi ${c}`); assert.equal(u.bpm, null)
})
test('la spinta sale al colpo e scende; dopo una pausa lunga la storia si azzera', () => {
  const r = new RilevatoreRitmo(); for (let i = 0; i < 30; i++) r.alimenta(frame(false), i / 60)
  const a = r.alimenta(frame(true), 0.5); assert.ok(a.battito && a.p > 0.95)
  const b = r.alimenta(frame(false), 0.5 + 0.5); assert.ok(b.p < 0.1)
  for (let i = 0; i < 5; i++) r.alimenta(frame(false), 10 + i / 60)
  assert.equal(r.alimenta(frame(false), 10.2).bpm, null)
})
