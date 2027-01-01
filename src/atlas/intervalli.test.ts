import test from 'node:test'
import assert from 'node:assert/strict'
import { soddisfa, scegli } from './intervalli.ts'
test('intervalli npm più comuni', () => {
  assert.ok(soddisfa('^1.2.3', '1.9.0')); assert.ok(!soddisfa('^1.2.3', '2.0.0')); assert.ok(!soddisfa('^1.2.3', '1.2.2'))
  assert.ok(soddisfa('^0.2.3', '0.2.9')); assert.ok(!soddisfa('^0.2.3', '0.3.0')); assert.ok(soddisfa('^0.0.3', '0.0.3')); assert.ok(!soddisfa('^0.0.3', '0.0.4'))
  assert.ok(soddisfa('~1.2.3', '1.2.9')); assert.ok(!soddisfa('~1.2.3', '1.3.0'))
  assert.ok(soddisfa('>=18', '19.1.0')); assert.ok(!soddisfa('>=18', '17.9.9'))
  assert.ok(soddisfa('^18.0.0 || ^19.0.0', '19.2.0')); assert.ok(!soddisfa('^18.0.0 || ^19.0.0', '20.0.0'))
  assert.ok(soddisfa('1.x', '1.7.2')); assert.ok(soddisfa('*', '0.0.1')); assert.ok(soddisfa('>=1.0.0 <2.0.0', '1.5.0')); assert.ok(!soddisfa('>=1.0.0 <2.0.0', '2.0.0'))
  assert.ok(soddisfa('1.2.0 - 1.4.0', '1.3.0')); assert.ok(soddisfa('2', '2.9.9')); assert.ok(soddisfa('1.2', '1.2.8'))
})
test('scegli: la più alta, senza pre-release', () => {
  assert.equal(scegli('^1.0.0', ['1.0.0', '1.4.2', '1.5.0-beta.1', '2.0.0']), '1.4.2')
  assert.equal(scegli('^3.0.0', ['1.0.0']), null)
})
