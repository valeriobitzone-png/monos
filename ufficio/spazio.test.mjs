import test from 'node:test'
import assert from 'node:assert/strict'
import * as S from './spazio.js'

const quasi = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`)

test('si cammina nella direzione in cui si guarda', () => {
  const p = S.passoCamminata({ x: 0, z: 10 }, { avanti: 1, yaw: 0, dt: 1 }, {})
  quasi(p.x, 0); quasi(p.z, 10 - S.V_PASSO)                         // yaw 0 = verso -z
  const q = S.passoCamminata({ x: 0, z: 10 }, { avanti: 1, yaw: Math.PI / 2, dt: 1 }, {})
  quasi(q.x, -S.V_PASSO); quasi(q.z, 10)                              // girato a sinistra
  const l = S.passoCamminata({ x: 0, z: 10 }, { lato: 1, yaw: 0, dt: 1 }, {})
  quasi(l.x, S.V_PASSO)                                               // la destra è +x
})
test('in diagonale non si va più veloci; correre è più veloce', () => {
  const d = S.passoCamminata({ x: 0, z: 0 }, { avanti: 1, lato: 1, yaw: 0, dt: 1 }, {})
  quasi(Math.hypot(d.x, d.z), S.V_PASSO)
  const c = S.passoCamminata({ x: 0, z: 0 }, { avanti: 1, yaw: 0, dt: 1, corre: true }, {})
  quasi(Math.hypot(c.x, c.z), S.V_CORSA)
})
test('non si entra nel tavolo né in un MONOS: ci si scosta lungo il bordo', () => {
  const ost = S.ostacoliUfficio({ monos: [{ x: 0, z: 7 }] })
  let p = { x: 0, z: 9 }
  for (let i = 0; i < 300; i++) p = S.passoCamminata(p, { avanti: 1, yaw: 0, dt: 1 / 60 }, { ostacoli: ost })
  for (const o of ost) assert.ok(Math.hypot(p.x - o.x, p.z - o.z) >= o.r + S.RAGGIO_CORPO - 1e-6, 'dentro un ostacolo')
  let q = { x: 0, z: 8 }
  for (let i = 0; i < 600; i++) q = S.passoCamminata(q, { avanti: 1, yaw: 0, dt: 1 / 60, corre: true }, { ostacoli: S.ostacoliUfficio({}) })
  assert.ok(Math.hypot(q.x, q.z) >= 4.7 + S.RAGGIO_CORPO - 1e-6)
})
test('non si esce dalla cupola', () => {
  let p = { x: 0, z: 18 }
  for (let i = 0; i < 600; i++) p = S.passoCamminata(p, { avanti: -1, yaw: 0, dt: 1 / 60, corre: true }, { limite: 20 })
  assert.ok(Math.hypot(p.x, p.z) <= 20 - S.RAGGIO_CORPO + 1e-6)
})
test('lo sguardo non si ribalta', () => {
  let s = { yaw: 0, pitch: 0 }
  s = S.guarda(s, 0, -100000)
  assert.equal(s.pitch, S.PITCH_MAX)
  s = S.guarda(s, 0, 100000); assert.equal(s.pitch, -S.PITCH_MAX)
  s = S.guarda({ yaw: 0, pitch: 0 }, 100, 0); assert.ok(s.yaw < 0)
})
test('la levetta ruota a scatti: uno per spinta', () => {
  let a = S.scatto(0.9, false); assert.deepEqual(a, { passo: 1, attivo: true })
  a = S.scatto(0.95, true); assert.equal(a.passo, 0)
  a = S.scatto(0.1, true); assert.deepEqual(a, { passo: 0, attivo: false })
  assert.equal(S.scatto(-0.9, false).passo, -1)
})
test('il raggio incontra la cupola da dentro, con azimut ed elevazione', () => {
  const R = 20
  const p = S.sulla_cupola({ x: 0, y: 1.6, z: 0 }, { x: 0, y: 0, z: -1 }, R)
  quasi(p.az, 0); assert.ok(p.el > 0 && p.el < 10)
  const q = S.sulla_cupola({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, R)
  quasi(q.az, 90); quasi(q.el, 0)
  const su = S.sulla_cupola({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, R); quasi(su.el, 90)
  assert.equal(S.sulla_cupola({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }, R).el, -90)
})
const PAN = { main: { az: 0, w: 20, e0: 5, e1: 30 }, pw: { az: -26, w: 12, e0: 5, e1: 30 }, logo: { az: 0, w: 30, e0: 31, e1: 35 } }
test('si riconosce il pannello curvo sotto il punto; il logo non è un posto', () => {
  assert.equal(S.pannelloSu(2, 15, PAN), 'main')
  assert.equal(S.pannelloSu(-26, 10, PAN), 'pw')
  assert.equal(S.pannelloSu(60, 15, PAN), null)
  assert.equal(S.pannelloSu(0, 33, PAN), null)      // sul logo: non si aggancia
  assert.equal(S.pannelloSu(0, 80, PAN), null)
  assert.equal(S.pannelloSu(358, 15, { a: { az: -2, w: 4, e0: 0, e1: 20 } }), 'a')   // giro di 360°
})
test('i posti del tablet stanno nella fascia bassa del pannello e non si sovrappongono', () => {
  const Rp = 20.75, p = PAN.main
  const pos = [0, 1, 2].map((k) => S.postoDock(p, k, Rp))
  assert.ok(pos[0].az < pos[1].az && pos[1].az < pos[2].az)
  for (const q of pos) { assert.ok(q.el > p.e0 && q.el < (p.e0 + p.e1) / 2); quasi(Math.hypot(q.x, q.y, q.z), Rp - 0.5, 1e-6) }
  const passo = Math.abs(pos[1].az - pos[0].az) * Math.PI / 180 * Rp * Math.cos(pos[1].el * Math.PI / 180)
  assert.ok(passo > pos[0].larghezza, 'due tablet affiancati si toccherebbero')
  assert.equal(S.postoLibero([]), 0); assert.equal(S.postoLibero([0, 2]), 1); assert.equal(S.postoLibero([0, 1, 2]), -1)
})
