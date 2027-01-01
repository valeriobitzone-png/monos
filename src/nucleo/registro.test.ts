
import { validaEvento as _v, lettiPerFilo as _l } from './registro.ts'
import { test as _t } from 'node:test'
import _a from 'node:assert/strict'
_t('letto: si valida e vale l’ultimo per tempo', () => {
  _a.ok(_v({ id: 'x', tipo: 'letto', filo: 'm|-', verso: 'a', ts: 1, disp: 'd' }))
  _a.equal(_v({ id: 'x', tipo: 'letto', filo: 'm|-', ts: 1, disp: 'd' }), null)
  const e1 = _v({ id: 'e1', tipo: 'letto', filo: 'm|-', verso: 'a', ts: 1, disp: 'd' })!, e2 = _v({ id: 'e2', tipo: 'letto', filo: 'm|-', verso: 'b', ts: 2, disp: 'd' })!
  _a.deepEqual(_l([e2, e1]), { 'm|-': { verso: 'b', ts: 2 } })
})
