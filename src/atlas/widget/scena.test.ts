import test from 'node:test'
import assert from 'node:assert/strict'
import { appiattisci, MAX_RIGHE_SCENA } from './scena.ts'
import { validaWidget } from './schema.ts'

const doc = (radice: unknown) => { const e = validaWidget({ schema: 'monos.inline-ui.v1', id: 'w-uno', titolo: 'Prova', fonte: 'demo', radice }); assert.ok(e.ok, JSON.stringify(e)); return (e as { ok: true; valore: import('./schema.ts').Widget }).valore }
test('barre, tabella e controlli diventano righe; il dominio fissato resta', () => {
  const s = appiattisci(doc({ componente: 'Carta', props: { titolo: 'Vendite' }, figli: [
    { componente: 'GraficoBarre', props: { dati: [{ etichetta: 'A', valore: 3 }, { etichetta: 'B', valore: 9 }], max: 20, unita: 'k' } },
    { componente: 'Tabella', props: { colonne: ['Nome', 'N'], righe: [['x', 1]] } },
    { componente: 'Cursore', id: 'c1', props: { etichetta: 'Soglia', valore: 40, min: 0, max: 100 } }] }), 3)
  assert.equal(s.rev, 3); assert.equal(s.demo, true)
  assert.deepEqual(s.righe.map((r) => r.k), ['testo', 'barre', 'tabella', 'controllo'])
  assert.equal((s.righe[1] as { max: number }).max, 20)
  assert.equal((s.righe[3] as { t: string }).t, 'Soglia: 40')
})
test('senza max il dominio è il massimo dei dati; troppe righe vengono tagliate e dichiarate', () => {
  const figli = Array.from({ length: 16 }, (_, i) => ({ componente: 'Testo', props: { testo: 'r' + i } }))
  const s = appiattisci(doc({ componente: 'Pila', figli }))
  assert.equal(s.righe.length, MAX_RIGHE_SCENA); assert.equal(s.omessi, 4)
  assert.equal((appiattisci(doc({ componente: 'GraficoBarre', props: { dati: [{ etichetta: 'a', valore: 7 }] } })).righe[0] as { max: number }).max, 7)
})
