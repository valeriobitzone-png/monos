import test from 'node:test'
import assert from 'node:assert/strict'
import { interpretaComando, eseguiComando, modifica, annullaModifiche, trovaParte, STATO_INIZIALE as S0, seleziona, isola, nascondi, visibile, opacita, albero, impostaEsploso, impostaSezione, pianoSezione, unisci, misura, ipotizzaParti, bordiAperti, controlli, confronta, richiestaModifica, OPERAZIONI, discendenti, type Parte } from './tavolo.ts'

const B = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => ({ min: [x0, y0, z0] as [number, number, number], max: [x1, y1, z1] as [number, number, number] })
const P = (id: string, nome: string, genitore: string | null, scatola = B(0, 0, 0, 1, 1, 1), triangoli = 100): Parte => ({ id, nome, genitore, scatola, triangoli, materiali: 1 })
const parti = [P('r', 'Gruppo', null), P('a', 'Base', 'r'), P('b', 'Ruota', 'r'), P('c', 'Dente', 'b')]

test('selezione: singola, ripetuta, composta', () => {
  let s = seleziona(S0, 'a'); assert.deepEqual(s.selezione, ['a'])
  s = seleziona(s, 'a'); assert.deepEqual(s.selezione, [])
  s = seleziona(s, 'a'); s = seleziona(s, 'b', true); assert.deepEqual(s.selezione, ['a', 'b'])
  s = seleziona(s, 'a', true); assert.deepEqual(s.selezione, ['b'])
  assert.deepEqual(seleziona(s, null).selezione, [])
})
test('isolamento: parte, discendenti e ascendenti restano visibili', () => {
  const s = isola(S0, 'b')
  assert.ok(visibile(parti, s, 'b') && visibile(parti, s, 'c') && visibile(parti, s, 'r'))
  assert.ok(!visibile(parti, s, 'a'))
  assert.equal(isola(s, 'b').isolata, null)
  assert.deepEqual(discendenti(parti, 'r').sort(), ['a', 'b', 'c'])
  assert.ok(!visibile(parti, nascondi(S0, 'a'), 'a'))
})
test('opacità: senza selezione tutto pieno, con selezione sfuma il resto', () => {
  assert.equal(opacita(S0, 'a'), 1)
  const s = seleziona(S0, 'a'); assert.equal(opacita(s, 'a'), 1); assert.ok(opacita(s, 'b') < 0.5)
})
test('albero, esploso e sezione sono limitati', () => {
  const t = albero(parti); assert.equal(t.length, 1); assert.equal(t[0].figli.length, 2); assert.equal(t[0].figli[1].figli[0].livello, 2)
  assert.equal(impostaEsploso(S0, 5).esploso, 1); assert.equal(impostaEsploso(S0, -1).esploso, 0); assert.equal(impostaEsploso(S0, NaN).esploso, 0)
  const z = impostaSezione(S0, { attiva: true, asse: 'x', pos: 3 }).sezione; assert.equal(z.pos, 1)
  assert.equal(pianoSezione(B(0, 0, 0, 2, 4, 2), { attiva: true, asse: 'y', pos: 0.5 }), 3)
})
test('unisci e misura', () => {
  assert.deepEqual(unisci([B(0, 0, 0, 1, 1, 1), B(-1, 0, 0, 0, 3, 1)]), B(-1, 0, 0, 1, 3, 1))
  assert.equal(misura(0.05), '50 mm'); assert.equal(misura(2), '2 m'); assert.equal(misura(0.004), '4 mm')
})
test('mesh unica: le parti ipotizzate sono marcate', () => {
  const ip = ipotizzaParti(P('m', 'Mesh', null, B(0, 0, 0, 1, 4, 1), 400), 4)
  assert.equal(ip.length, 4); assert.ok(ip.every((p) => p.ipotizzata && p.nome.includes('ipotesi') && p.genitore === 'm'))
  assert.deepEqual(ip[1].scatola, B(0, 1, 0, 1, 2, 1))
})
test('bordi aperti: tetraedro chiuso = 0, triangolo singolo = 3', () => {
  const v = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]
  assert.equal(bordiAperti(v, [0, 2, 1, 0, 1, 3, 1, 2, 3, 0, 3, 2]), 0)
  assert.equal(bordiAperti([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3)
  // non indicizzata con vertici duplicati: due triangoli che formano un quadrato aperto → 4 bordi
  assert.equal(bordiAperti([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0]), 4)
})
test('controlli: gioco e stampa distinti, i non implementati lo dicono', () => {
  const m = { parti: 1, triangoli: 500_000, materiali: 2, scatola: B(0, 0, 0, 0.1, 0.1, 0.1), bordiAperti: 6 }
  const g = controlli('gioco', m), s = controlli('stampa', m)
  assert.equal(g.find((c) => c.id === 'tri')?.esito, 'attenzione'); assert.equal(g.find((c) => c.id === 'parti')?.esito, 'attenzione')
  assert.equal(s.find((c) => c.id === 'chiusa')?.esito, 'attenzione')
  assert.ok(g.some((c) => c.esito === 'non-eseguito') && s.some((c) => c.esito === 'non-eseguito'))
  assert.equal(controlli('stampa', { ...m, bordiAperti: undefined }).find((c) => c.id === 'chiusa')?.esito, 'non-eseguito')
})
test('confronto fra versioni', () => {
  const a = [P('1', 'Base', null), P('2', 'Ruota', null), P('3', 'Vite', null)]
  const b = [P('1', 'Base', null), P('2', 'Ruota', null, B(0, 0, 0, 2, 1, 1), 120), P('4', 'Cuscinetto', null)]
  const d = confronta(a, b)
  assert.deepEqual(d.aggiunte, ['Cuscinetto']); assert.deepEqual(d.rimosse, ['Vite']); assert.equal(d.uguali, 1)
  assert.equal(d.cambiate.length, 1); assert.match(d.cambiate[0].cosa, /dimensioni/); assert.match(d.cambiate[0].cosa, /triangoli 100 → 120/)
})
test('richiesta a un MONOS: solo ciò che il tavolo sa', () => {
  const t = richiestaModifica('Prova', parti, ['b'], 'Più piccola')
  assert.match(t, /Ruota/); assert.match(t, /Più piccola/); assert.match(richiestaModifica('Prova', parti, [], ''), /nessuna parte selezionata/)
})
test('operazioni: reali, non provate e non ancora, ben distinte', () => {
  assert.ok(OPERAZIONI.some((o) => o.esecuzione === 'reale') && OPERAZIONI.some((o) => o.esecuzione === 'non-ancora') && OPERAZIONI.some((o) => o.esecuzione === 'non-provato'))
  assert.ok(OPERAZIONI.filter((o) => ['motori', 'rifare'].includes(o.id)).every((o) => o.esecuzione === 'non-ancora'))
  assert.equal(OPERAZIONI.find((o) => o.id === 'mani')?.esecuzione, 'non-provato')   // WebXR scritto, mai provato su un Quest
})

test('modifiche: spostamento e scala limitati, ritorno al neutro le toglie', () => {
  let s = modifica(S0, 'a', { scala: 2 }); assert.equal(s.modifiche.a.scala, 2)
  s = modifica(s, 'a', { scala: 100 }); assert.equal(s.modifiche.a.scala, 20)
  s = modifica(s, 'a', { scala: 1, sposta: [0, 0, 0] }); assert.equal(s.modifiche.a, undefined)
  s = modifica(s, 'b', { sposta: [0.1, 0, 0] }); assert.deepEqual(annullaModifiche(s).modifiche, {})
})

test('comandi a parole: capisce o dice null', () => {
  const lista = [P('r', 'Gruppo', null), P('a', 'Base', 'r'), P('b', 'Ingranaggio A', 'r'), P('c', 'Ingranaggio B', 'r')]
  assert.deepEqual(interpretaComando('esplodi al 50 per cento', lista), { t: 'esploso', v: 0.5 })
  assert.deepEqual(interpretaComando('Ricomponi tutto', lista), { t: 'ricomponi' })
  assert.deepEqual(interpretaComando('isola ingranaggio b', lista), { t: 'isola', id: 'c', nome: 'Ingranaggio B' })
  assert.deepEqual(interpretaComando('seleziona la base', lista), { t: 'seleziona', id: 'a', nome: 'Base' })
  assert.deepEqual(interpretaComando('sezione asse z', lista), { t: 'sezione', attiva: true, asse: 'z', pos: undefined })
  assert.deepEqual(interpretaComando('togli la sezione', lista), { t: 'sezione', attiva: false })
  assert.deepEqual(interpretaComando('guarda dall\'alto', lista), { t: 'vista', v: 'alto' })
  assert.deepEqual(interpretaComando('ingrandisci ingranaggio a del 150%', lista), { t: 'scala', id: 'b', nome: 'Ingranaggio A', v: 1.5 })
  assert.deepEqual(interpretaComando('sposta la base di 20 mm', lista), { t: 'sposta', id: 'a', nome: 'Base', asse: 'x', v: 0.02 })
  const ab = interpretaComando('abbassa la base di 5 mm', lista); assert.ok(ab && ab.t === 'sposta' && ab.asse === 'y' && ab.v < 0)
  assert.equal(interpretaComando('fammi un caffè', lista), null)
  assert.equal(interpretaComando('', lista), null)
  assert.equal(trovaParte(lista, 'ingranaggio'), null)   // ambigua: due ingranaggi, il tavolo non sceglie a caso
})

test('eseguiComando: cambia lo stato, la vista passa alla scena', () => {
  const r = eseguiComando(S0, { t: 'esploso', v: 0.4 }); assert.equal(r.stato.esploso, 0.4)
  assert.equal(eseguiComando(S0, { t: 'vista', v: 'alto' }).vista, 'alto')
  const m = eseguiComando(S0, { t: 'scala', id: 'a', nome: 'Base', v: 2 }); assert.equal(m.stato.modifiche.a.scala, 2)
  const m2 = eseguiComando(m.stato, { t: 'scala', id: 'a', nome: 'Base', v: 2 }); assert.equal(m2.stato.modifiche.a.scala, 4)
  assert.deepEqual(eseguiComando(m2.stato, { t: 'ricomponi' }).stato.modifiche, {})
})

test('controlli: con le analisi diventano ok/da rivedere, senza restano «non eseguito»', () => {
  const m = { parti: 3, triangoli: 1000, materiali: 2, scatola: B(0, 0, 0, 0.1, 0.1, 0.1), bordiAperti: 0 }
  assert.equal(controlli('stampa', m).find((c) => c.id === 'spessore')?.esito, 'non-eseguito')
  const a = { ...m, analisi: { spessore: { min: 0.0005, p5: 0.001, validi: 40, campioni: 50 }, sbalzi: { percento: 12, triangoliSbalzo: 30 }, uv: { mesh: 2, conUv: 1, senzaUv: 1, fuoriRange: 0, degeneri: 0 }, lod: [{ rapporto: 0.5, prima: 1000, dopo: 480 }] } }
  const s = controlli('stampa', a), g = controlli('gioco', a)
  assert.equal(s.find((c) => c.id === 'spessore')?.esito, 'attenzione')   // 0,5 mm < 0,8 mm
  assert.equal(s.find((c) => c.id === 'sbalzi')?.esito, 'attenzione')
  assert.equal(g.find((c) => c.id === 'uv')?.esito, 'attenzione')         // una mesh senza UV
  assert.match(g.find((c) => c.id === 'lod')?.dettaglio ?? '', /480/)
})
