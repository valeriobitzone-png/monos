import test from 'node:test'
import assert from 'node:assert/strict'
import { creaDocumento, applica, annulla, ripristina, puoAnnullare, puoRipristinare, statoCorrente, parteDi, aggiungiSorgente, registraConversione, valutaConversione, serializza, deserializza, verifica, impronta, haSorgenteEsatta, registraProva, figli, IDENTITA, ErroreDocumento, type ParteDoc } from './documento.ts'

const P = (id: string, nome: string, genitore: string | null = null, extra: Partial<ParteDoc> = {}): ParteDoc => ({ id, nome, genitore, sorgente: null, trasf: { ...IDENTITA }, ...extra })

function assieme() {
  let d = creaDocumento('Prova', 'valerio', 1000)
  d = applica(d, { tipo: 'aggiungi-parte', parte: P('r', 'Assieme') }, 'valerio', '', 1001)
  d = applica(d, { tipo: 'aggiungi-parte', parte: P('a', 'Base', 'r') }, 'valerio', '', 1002)
  d = applica(d, { tipo: 'aggiungi-parte', parte: P('b', 'Ruota', 'r', { parametri: { raggio: 10 } }) }, 'valerio', '', 1003)
  d = applica(d, { tipo: 'aggiungi-parte', parte: P('c', 'Dente', 'b') }, 'valerio', '', 1004)
  return d
}

test('ogni azione crea una versione; le parti conservano id e gerarchia', () => {
  const d = assieme()
  assert.equal(d.versioni.length, 5)
  assert.equal(d.corrente, 4)
  assert.deepEqual(statoCorrente(d).parti.map((p) => p.id), ['r', 'a', 'b', 'c'])
  assert.deepEqual(figli(statoCorrente(d), 'r').sort(), ['a', 'b', 'c'])
  assert.deepEqual(verifica(d), [])
})

test('rinominare e spostare NON cambia l\'identità della parte', () => {
  let d = assieme()
  d = applica(d, { tipo: 'rinomina', id: 'a', nome: 'Piastra' })
  d = applica(d, { tipo: 'trasforma', id: 'a', trasf: { pos: [5, 0, 0] }, posa: true })
  const a = parteDi(d, 'a')!
  assert.equal(a.id, 'a'); assert.equal(a.nome, 'Piastra'); assert.deepEqual(a.trasf.pos, [5, 0, 0])
  assert.equal(a.genitore, 'r')
})

test('annulla e ripristina; una nuova azione dopo annulla scarta il ramo vecchio', () => {
  let d = assieme()
  d = applica(d, { tipo: 'rinomina', id: 'a', nome: 'X' })
  assert.ok(puoAnnullare(d) && !puoRipristinare(d))
  d = annulla(d)
  assert.equal(parteDi(d, 'a')!.nome, 'Base')
  assert.ok(puoRipristinare(d))
  d = ripristina(d)
  assert.equal(parteDi(d, 'a')!.nome, 'X')
  d = annulla(d); d = annulla(d)
  d = applica(d, { tipo: 'rinomina', id: 'a', nome: 'Y' })
  assert.ok(!puoRipristinare(d))
  assert.equal(d.versioni.length, d.corrente + 1)
})

test('le versioni vecchie non cambiano quando se ne crea una nuova (nessuna mutazione condivisa)', () => {
  const d0 = assieme()
  const prima = serializza(d0)
  applica(d0, { tipo: 'rinomina', id: 'a', nome: 'Z' })
  assert.equal(serializza(d0), prima)
})

test('azioni non valide vengono rifiutate e non lasciano tracce', () => {
  const d = assieme()
  assert.throws(() => applica(d, { tipo: 'rinomina', id: 'zzz', nome: 'A' }), ErroreDocumento)
  assert.throws(() => applica(d, { tipo: 'rinomina', id: 'a', nome: '  ' }), ErroreDocumento)
  assert.throws(() => applica(d, { tipo: 'aggiungi-parte', parte: P('a', 'doppia') }), /già presente/)
  assert.throws(() => applica(d, { tipo: 'aggiungi-parte', parte: P('q', 'orfana', 'nessuno') }), /Genitore/)
  assert.throws(() => applica(d, { tipo: 'trasforma', id: 'a', trasf: { scala: [0, 1, 1] } }), /scala/)
  assert.throws(() => applica(d, { tipo: 'trasforma', id: 'a', trasf: { pos: [Number.NaN, 0, 0] } }), /non valida/)
  assert.throws(() => applica(d, { tipo: 'imposta-parametro', id: 'a', nome: 'raggio', valore: 3 }), /Parametro inesistente/)
  assert.throws(() => applica(d, { tipo: 'imposta-quota', id: 'a', nome: 'l', valore: -2 }), /positivo/)
  assert.equal(d.versioni.length, 5)
})

test('una parte parametrica non si muove "da CAD" senza dirlo: si usa la posa o il parametro', () => {
  const d = assieme()
  assert.throws(() => applica(d, { tipo: 'trasforma', id: 'b', trasf: { pos: [1, 0, 0] }, posa: false }), /parametri/)
  const ok = applica(d, { tipo: 'trasforma', id: 'b', trasf: { pos: [1, 0, 0] }, posa: true })
  assert.deepEqual(parteDi(ok, 'b')!.trasf.pos, [1, 0, 0])
  const ok2 = applica(d, { tipo: 'imposta-parametro', id: 'b', nome: 'raggio', valore: 12 })
  assert.equal(parteDi(ok2, 'b')!.parametri!.raggio, 12)
})

test('rimuovere una parte porta via i discendenti e i giunti che la toccano', () => {
  let d = assieme()
  d = applica(d, { tipo: 'giunto', giunto: { id: 'g1', tipo: 'rotoidale', a: 'a', b: 'c', asse: [0, 1, 0], limiti: [-90, 90] } })
  d = applica(d, { tipo: 'rimuovi-parte', id: 'b' })
  assert.deepEqual(statoCorrente(d).parti.map((p) => p.id), ['r', 'a'])
  assert.equal(statoCorrente(d).giunti.length, 0)
  assert.deepEqual(verifica(d), [])
})

test('giunto: due parti diverse e esistenti', () => {
  const d = assieme()
  assert.throws(() => applica(d, { tipo: 'giunto', giunto: { id: 'g', tipo: 'fisso', a: 'a', b: 'a' } }), /diverse/)
  assert.throws(() => applica(d, { tipo: 'giunto', giunto: { id: 'g', tipo: 'fisso', a: 'a', b: 'nope' } }), /inesistente/)
})

test('sorgenti: lo stesso contenuto non crea doppioni', () => {
  const d = creaDocumento('S')
  const imp = impronta('contenuto')
  const r1 = aggiungiSorgente(d, { formato: 'glb', nome: 'a.glb', origine: 'importato', impronta: imp, byte: 9, esatta: false })
  const r2 = aggiungiSorgente(r1.doc, { formato: 'glb', nome: 'copia.glb', origine: 'importato', impronta: imp, byte: 9, esatta: false })
  assert.equal(r2.doc.sorgenti.length, 1)
  assert.equal(r2.sorgente.id, r1.sorgente.id)
  assert.notEqual(impronta('a'), impronta('b'))
})

test('conversioni: da una mesh non si ottiene uno STEP preciso; da STEP a GLB si dichiara cosa si perde', () => {
  assert.equal(valutaConversione('glb', 'step', false).possibile, false)
  assert.equal(valutaConversione('stl', 'step', false).possibile, false)
  const s = valutaConversione('step', 'glb', true)
  assert.ok(s.possibile && s.perde.some((x) => /parametri/.test(x)) && s.perde.some((x) => /superfici esatte/.test(x)))
  assert.ok(valutaConversione('glb', 'stl', false).perde.some((x) => /materiali/.test(x)))
  assert.ok(valutaConversione('glb', 'obj', false).perde.some((x) => /animazioni/.test(x)))
  assert.equal(valutaConversione('step', 'replicad', true).possibile, false)
  assert.equal(valutaConversione('step', 'step', true).perde.length, 0)
})

test('registrare una conversione impossibile non cambia il documento; con sorgente esatta lo STEP si può riesportare', () => {
  let d = creaDocumento('C')
  const r = registraConversione(d, 'glb', 'step')
  assert.equal(r.esito.possibile, false); assert.equal(r.doc.conversioni.length, 0)
  d = aggiungiSorgente(d, { formato: 'replicad', nome: 'staffa', origine: 'codice', impronta: impronta('x'), byte: 1, esatta: true }).doc
  assert.ok(haSorgenteEsatta(d))
  const r2 = registraConversione(d, 'replicad', 'step')
  assert.equal(r2.esito.possibile, true)
})

test('prove: registrate sulla versione corrente', () => {
  let d = assieme()
  d = registraProva(d, { tipo: 'validazione', esito: 'ok', dettaglio: 'mesh chiusa' })
  assert.equal(d.prove[0]!.versione, d.corrente)
})

test('serializza/deserializza: stabile e verificato', () => {
  const d = assieme()
  const t = serializza(d)
  assert.equal(serializza(deserializza(t)), t)
  assert.throws(() => deserializza('{"id":"x","versioni":[],"corrente":0}'), /non valido/)
  assert.throws(() => deserializza(JSON.stringify({ ...d, corrente: 99 })), /non valido/)
})

test('verifica: scopre cicli e riferimenti rotti', () => {
  const d = assieme()
  const rotto = JSON.parse(serializza(d))
  rotto.versioni[rotto.corrente].stato.parti[1].genitore = 'c'   // a figlio di c, che discende da r→b→c: r→a→(c)… ciclo se r punta a c
  rotto.versioni[rotto.corrente].stato.parti[0].genitore = 'c'
  const p = verifica(deserializza(JSON.stringify(rotto)))
  assert.ok(p.some((x) => /ciclo/.test(x)))
})
