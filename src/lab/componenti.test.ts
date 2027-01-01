import test from 'node:test'
import assert from 'node:assert/strict'
import { COMPONENTI, FASI, NON_INCORPORABILI } from './connettori.ts'
import { richiestaMeshy, richiestaTripo, richiestaCodice } from './crea.ts'
import { alMinimo } from './stampa.ts'

test('ogni componente ha fase nota, id unico e un limite scritto', () => {
  const fasi = new Set(FASI.map((f) => f.id)), ids = new Set<string>()
  for (const c of COMPONENTI) {
    assert.ok(fasi.has(c.fase), c.id); assert.ok(!ids.has(c.id), `doppio ${c.id}`); ids.add(c.id)
    assert.ok(c.limite.length > 10, `${c.id}: manca il limite`)
  }
  for (const f of FASI) assert.ok(COMPONENTI.some((c) => c.fase === f.id), `fase vuota ${f.id}`)
})

test('i programmi GPL/AGPL non sono mai «integrati» nel codice', () => {
  for (const c of COMPONENTI) if (NON_INCORPORABILI.test(c.licenza)) assert.equal(c.stato, 'esterno', c.id)
})

test('niente è dichiarato «integrato» se dipende da una chiave, dalla stampante o dal visore', () => {
  for (const id of ['meshy', 'tripo', 'xr', 'stampante']) assert.notEqual(COMPONENTI.find((c) => c.id === id)!.stato, 'integrato', id)
})

test('le richieste ai servizi non contengono chiavi vere e rifiutano testi vuoti', () => {
  const m = richiestaMeshy('  una   staffa\nper mensola '), t = richiestaTripo('un vaso')
  assert.equal(m!.corpo.prompt, 'una staffa per mensola'); assert.match(m!.intestazioni.Authorization, /<LA_TUA_CHIAVE>/)
  assert.match(t!.intestazioni.Authorization, /<LA_TUA_CHIAVE>/)
  assert.equal(richiestaMeshy(' '), null); assert.equal(richiestaTripo('a'), null); assert.equal(richiestaCodice(''), null)
  assert.match(richiestaCodice('staffa', [120, 80, 40])!, /120 × 80 × 40 mm/)
})

test('alMinimo porta ogni asse a zero senza deformare', () => {
  const g = alMinimo({ pos: [-3, -3, -1, 3, -3, -1, 0, 5, 4], idx: [0, 1, 2] })
  assert.deepEqual(g.dim, [6, 8, 5]); assert.deepEqual(Array.from(g.pos.slice(0, 3)), [0, 0, 0]); assert.deepEqual(Array.from(g.pos.slice(6, 9)), [3, 8, 5])
})
