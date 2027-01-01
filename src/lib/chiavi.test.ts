import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

class Deposito { m = new Map<string, string>(); getItem(k: string) { return this.m.get(k) ?? null } setItem(k: string, v: string) { this.m.set(k, v) } removeItem(k: string) { this.m.delete(k) } }
const g = globalThis as unknown as { localStorage: Deposito; sessionStorage: Deposito }
beforeEach(() => { g.localStorage = new Deposito(); g.sessionStorage = new Deposito() })
const { chiaveDi, ricordata, salvaChiave, dimenticaChiave, loginInCorso, chiudiLogin } = await import('./chiavi.ts')

test('una chiave ricordata va in localStorage, una no solo nella sessione', () => {
  salvaChiave('a', 'k1', true); salvaChiave('b', 'k2', false)
  assert.equal(chiaveDi('a'), 'k1'); assert.equal(chiaveDi('b'), 'k2')
  assert.equal(ricordata('a'), true); assert.equal(ricordata('b'), false)
  assert.ok(g.localStorage.getItem('mono.chiavi.v1')!.includes('k1') && !g.localStorage.getItem('mono.chiavi.v1')!.includes('k2'))
})
test('ogni MONOS ha la sua chiave; cambiare scelta sposta la chiave, non la duplica', () => {
  salvaChiave('a', 'k1', true); salvaChiave('a', 'k1', false)
  assert.equal(ricordata('a'), false); assert.equal(g.localStorage.getItem('mono.chiavi.v1'), null); assert.equal(chiaveDi('a'), 'k1')
})
test('dimenticare toglie la chiave da ovunque; il vuoto la toglie', () => {
  salvaChiave('a', 'k1', true); dimenticaChiave('a'); assert.equal(chiaveDi('a'), '')
  salvaChiave('b', 'k', true); salvaChiave('b', '', true); assert.equal(chiaveDi('b'), '')
})
test('login: serve lo stesso «state»; il codice non basta', () => {
  g.sessionStorage.setItem('mono.login.v1', JSON.stringify({ verificatore: 'v', stato: 's1', id: 'm-x', m: { nome: 'X' } }))
  assert.equal(loginInCorso('?code=abc&state=altro'), null)
  assert.equal(loginInCorso('?code=abc'), null)
  const l = loginInCorso('?code=abc&state=s1')
  assert.deepEqual(l && [l.codice, l.verificatore, l.id], ['abc', 'v', 'm-x'])
  chiudiLogin(); assert.equal(loginInCorso('?code=abc&state=s1'), null)
})
