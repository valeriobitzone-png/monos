import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scegliCamera } from './webcam.ts'

test('scegliCamera: preferisce la EMEET anche con maiuscole diverse', () => {
  const d = [{ deviceId: 'a', label: 'FaceTime HD Camera' }, { deviceId: 'b', label: 'EMEET PIXY' }, { deviceId: 'c', label: 'EMEET STUDIO CAMERA' }]
  assert.equal(scegliCamera(d, /emeet/i)?.deviceId, 'b')
})
test('scegliCamera: senza EMEET resta quella di sistema', () => {
  assert.equal(scegliCamera([{ deviceId: 'a', label: 'FaceTime HD Camera' }], /emeet/i), null)
})
test('scegliCamera: ignora voci senza id (permesso non dato)', () => {
  assert.equal(scegliCamera([{ deviceId: '', label: 'EMEET PIXY' }], /emeet/i), null)
})
