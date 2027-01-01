import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validaWidget, leggiWidget, LIMITI, SCHEMA, type Widget } from './schema.ts'
import { nuovo, modifica, annulla, ripeti, eseguiAzione, impronta, serializza, ripristina } from './stato.ts'
import { interpreta } from './comandi.ts'

const base = (): Widget => ({
  schema: SCHEMA, id: 'prova-barre', titolo: 'Prova', fonte: 'demo',
  radice: { componente: 'Carta', id: 'carta', props: { titolo: 'Richieste per ruolo' }, figli: [
    { componente: 'GraficoBarre', id: 'barre', props: { unita: 'richieste', dati: [{ etichetta: 'Ricerca', valore: 40 }, { etichetta: 'Ricerca web', valore: 10 }, { etichetta: 'Scrittura', valore: 25 }] } },
    { componente: 'Cursore', id: 'soglia', props: { etichetta: 'Soglia', valore: 30, min: 0, max: 100, passo: 5 } },
  ] },
})

test('un widget valido passa', () => assert.equal(validaWidget(base()).ok, true))
test('componente fuori lista è rifiutato', () => {
  const w = base(); w.radice.figli![0].componente = 'Iframe'
  const r = validaWidget(w); assert.equal(r.ok, false)
})
test('proprietà non ammessa, markup e URL sono rifiutati', () => {
  for (const props of [{ href: 'x' }, { testo: '<img src=x onerror=1>' }, { testo: 'vai su https://esempio.it' }, { testo: 'javascript:alert(1)' }]) {
    const w: Widget = { ...base(), radice: { componente: 'Testo', props } }
    assert.equal(validaWidget(w).ok, false, JSON.stringify(props))
  }
})
test('campi extra, id duplicati, fonte mancante, schema sbagliato', () => {
  assert.equal(validaWidget({ ...base(), extra: 1 }).ok, false)
  const w = base(); w.radice.figli![1].id = 'barre'; assert.equal(validaWidget(w).ok, false)
  assert.equal(validaWidget({ ...base(), fonte: undefined }).ok, false)
  assert.equal(validaWidget({ ...base(), schema: 'altro' }).ok, false)
})
test('limiti di profondità e di nodi', () => {
  let n: Widget['radice'] = { componente: 'Testo', props: { testo: 'x' } }
  for (let i = 0; i < LIMITI.profondita + 1; i++) n = { componente: 'Pila', figli: [n] }
  assert.equal(validaWidget({ ...base(), radice: n }).ok, false)
  const molti = { componente: 'Pila', figli: Array.from({ length: 24 }, () => ({ componente: 'Pila', figli: Array.from({ length: 24 }, () => ({ componente: 'Testo', props: { testo: 'x' } })) })) }
  assert.equal(validaWidget({ ...base(), radice: molti }).ok, false)
})
test('prototipi: __proto__ come componente o proprietà non passa', () => {
  assert.equal(validaWidget({ ...base(), radice: { componente: '__proto__' } }).ok, false)
  assert.equal(validaWidget({ ...base(), radice: { componente: 'Testo', props: JSON.parse('{"__proto__":{"x":1}}') } }).ok, false)
})
test('leggiWidget: JSON rotto e troppo grande', () => {
  assert.equal(leggiWidget('{').ok, false)
  assert.equal(leggiWidget(' '.repeat(LIMITI.json + 1)).ok, false)
})

test('modifica, annulla, ripeti con revisioni e ricevute', () => {
  let s = nuovo(base())
  s = modifica(s, [{ nodo: 'soglia', prop: 'valore', valore: 50 }], 'clic', 'soglia 50')
  assert.equal(s.rev, 1)
  s = annulla(s); assert.equal(s.doc.radice.figli![1].props!.valore, 30)
  s = ripeti(s); assert.equal(s.doc.radice.figli![1].props!.valore, 50)
  assert.ok(s.ricevute.every((r) => r.esito === 'applicata'))
})
test('una patch non valida non cambia nulla e lascia una ricevuta', () => {
  const s0 = nuovo(base())
  const s = modifica(s0, [{ nodo: 'soglia', prop: 'valore', valore: 'tanto' }], 'testo', 'x')
  assert.equal(s.rev, 0); assert.deepEqual(s.doc, s0.doc)
  assert.equal(s.ricevute.at(-1)!.esito, 'rifiutata')
  const s2 = modifica(s0, [{ nodo: 'non-esiste', prop: 'valore', valore: 1 }], 'api', 'x')
  assert.equal(s2.ricevute.at(-1)!.esito, 'rifiutata')
})
test('le azioni sono idempotenti', () => {
  let s = nuovo(base())
  const a = { id: 'a1', tipo: 'delta', nodo: 'soglia', prop: 'valore', passo: 5 } as const
  s = eseguiAzione(s, a, 'clic'); s = eseguiAzione(s, a, 'clic')
  assert.equal(s.doc.radice.figli![1].props!.valore, 35)
  assert.equal(s.ricevute.at(-1)!.esito, 'ripetuta')
})
test('una patch diretta con un numero valido passa (i limiti del cursore li applicano i comandi)', () => {
  const s = modifica(nuovo(base()), [{ nodo: 'soglia', prop: 'valore', valore: 500 }], 'clic', 'x')
  assert.equal(s.rev, 1)
})

test('comandi: allunga con percentuale, il nome più lungo vince', () => {
  const w = base()
  const c = interpreta(w, 'Allunga la barra Ricerca web del 50%')
  assert.equal(c.t, 'patch')
  if (c.t === 'patch') assert.deepEqual((c.patch.find((x) => x.prop === 'dati')!.valore as { valore: number }[])[1].valore, 15)
  const c2 = interpreta(w, 'allunga la barra ricerca di 10')
  if (c2.t === 'patch') assert.equal((c2.patch.find((x) => x.prop === 'dati')!.valore as { valore: number }[])[0].valore, 50)
  else assert.fail('attesa una patch')
})
test('comandi: accorcia, imposta, cursore limitato, annulla', () => {
  const w = base()
  const c = interpreta(w, 'accorcia la barra scrittura di 10')
  if (c.t === 'patch') assert.equal((c.patch.find((x) => x.prop === 'dati')!.valore as { valore: number }[])[2].valore, 15); else assert.fail()
  const i = interpreta(w, 'imposta soglia a 250')
  if (i.t === 'patch') assert.equal(i.patch[0].valore, 100); else assert.fail()
  assert.equal(interpreta(w, 'annulla').t, 'annulla')
  assert.equal(interpreta(w, 'ripeti').t, 'ripeti')
})
test('comandi: ambiguo o incomprensibile → nessuna patch e un motivo', () => {
  const w = base()
  const a = interpreta(w, 'allunga la barra di 10')
  assert.equal(a.t, 'no')
  const b = interpreta(w, 'fammi un caffè')
  assert.equal(b.t, 'no')
})
test('comando applicato allo stato e ricaricato dopo il salvataggio', () => {
  const json = JSON.stringify(base())
  const base0 = impronta(json)
  let s = nuovo(base())
  const c = interpreta(s.doc, 'allunga la barra ricerca di 10')
  if (c.t !== 'patch') return assert.fail()
  s = modifica(s, c.patch, 'testo', c.descrizione)
  const r = ripristina(serializza(s, base0), base0)
  assert.ok(r); assert.equal(r!.rev, 1); assert.equal((r!.doc.radice.figli![0].props!.dati as { valore: number }[])[0].valore, 50)
  assert.equal(r!.doc.radice.figli![0].props!.max, 50) // dominio fissato com'era: 40·1,25 → 50
  assert.equal(ripristina(serializza(s, base0), 'altra'), null)
  assert.equal(ripristina('{non json', base0), null)
})

test('dominio fissato prima di cambiare: le altre barre non cambiano scala', () => {
  const w = base()
  const c = interpreta(w, 'allunga la barra ricerca di 20%') // 40 → 48, dominio 50 resta
  if (c.t !== 'patch') return assert.fail()
  assert.deepEqual(c.patch[0], { nodo: 'barre', prop: 'max', valore: 50 })
  const s = modifica(nuovo(w), c.patch, 'testo', c.descrizione)
  assert.equal(s.rev, 1) // una sola revisione per un solo comando, anche con due patch
  const d = interpreta(s.doc, 'allunga la barra ricerca di 50%') // 48 → 72 supera 50: il dominio si allarga
  if (d.t !== 'patch') return assert.fail()
  assert.ok((d.patch[0].valore as number) > 72)
})
