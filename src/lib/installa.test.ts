import { test } from 'node:test'
import assert from 'node:assert/strict'
import { staiSuAndroid } from './installa.ts'

test('Android si riconosce dallo user agent; iPhone e Mac no', () => {
  assert.equal(staiSuAndroid('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'), true)
  assert.equal(staiSuAndroid('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1'), false)
  assert.equal(staiSuAndroid('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Safari/605.1.15'), false)
})
