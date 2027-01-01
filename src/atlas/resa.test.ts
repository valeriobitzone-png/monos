import test from 'node:test'
import assert from 'node:assert/strict'
import { giudicaResa, type Resa } from './resa.ts'
const BUONA: Resa = { erroriConsole: [], colori: 20, areaNonSfondo: 0.2, overflow320: false, axe: [], animazioniCss: 0, cambioFotogrammi: 0, ridotto: { animazioniCss: 0, cambioFotogrammi: 0 } }
test('resa buona passa', () => { assert.deepEqual(giudicaResa(BUONA), { ok: true, bloccanti: [], avvisi: [], condizioni: [] }) })
test('errori, resa vuota, overflow a 320 px e axe grave bloccano', () => {
  assert.equal(giudicaResa({ ...BUONA, erroriConsole: ['x'] }).ok, false)
  assert.equal(giudicaResa({ ...BUONA, colori: 1 }).ok, false)
  assert.equal(giudicaResa({ ...BUONA, areaNonSfondo: 0 }).ok, false)
  assert.equal(giudicaResa({ ...BUONA, overflow320: true }).ok, false)
  assert.equal(giudicaResa({ ...BUONA, axe: [{ regola: 'button-name', impatto: 'critical' }] }).ok, false)
})
test('axe lieve è solo un avviso', () => {
  const g = giudicaResa({ ...BUONA, axe: [{ regola: 'color-contrast', impatto: 'moderate' }] })
  assert.equal(g.ok, true); assert.equal(g.avvisi.length, 1)
})
test('anima anche con movimento ridotto: passa ma con condizione; se si ferma, nessuna condizione', () => {
  const anima: Resa = { ...BUONA, animazioniCss: 2, cambioFotogrammi: 0.05 }
  assert.equal(giudicaResa({ ...anima, ridotto: { animazioniCss: 2, cambioFotogrammi: 0.05 } }).condizioni.length, 1)
  assert.equal(giudicaResa({ ...anima, ridotto: { animazioniCss: 0, cambioFotogrammi: 0 } }).condizioni.length, 0)
})
