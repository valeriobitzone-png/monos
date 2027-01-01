import test from 'node:test'
import assert from 'node:assert/strict'
import { RiconoscitoreMani, classifica, chiusura, aperturaPizzico, FiltroUnEuro, valida, type Mano, type Punto } from './mani.ts'
import { MotoreSpaziale } from './spaziale.ts'
import { creaDocumento, applica, parteDi, IDENTITA, type ParteDoc } from './documento.ts'

type Posa = 'aperta' | 'pinch' | 'pugno'
/** Mano sintetica nel formato MediaPipe: 21 punti, y verso il basso, s = dimensione del palmo (polso→nocca del medio). */
function mano(lato: 'Left' | 'Right', cx: number, cy: number, posa: Posa, s = 0.1, gapPizzico = 0.1): Mano {
  const P = (x: number, y: number): Punto => ({ x, y, z: 0 })
  const punti: Punto[] = Array.from({ length: 21 }, () => P(cx, cy))
  punti[0] = P(cx, cy + s)
  punti[5] = P(cx - 0.3 * s, cy + 0.05 * s); punti[9] = P(cx, cy); punti[13] = P(cx + 0.3 * s, cy + 0.05 * s); punti[17] = P(cx + 0.55 * s, cy + 0.15 * s)
  const xs = [cx - 0.3 * s, cx, cx + 0.3 * s, cx + 0.55 * s]
  const yPunta = posa === 'pugno' ? cy + 0.3 * s : cy - 1.2 * s
  ;[8, 12, 16, 20].forEach((i, k) => { punti[i] = P(xs[k]!, yPunta) })
  if (posa === 'pinch') punti[8] = P(cx - 0.3 * s, cy - 0.5 * s)
  punti[4] = posa === 'pinch' ? P(punti[8]!.x + gapPizzico * s, punti[8]!.y) : posa === 'pugno' ? P(cx - 0.1 * s, cy + 0.3 * s) : P(cx - 0.9 * s, cy + 0.3 * s)
  return { lato, punti }
}

const P = (id: string, nome: string, extra: Partial<ParteDoc> = {}): ParteDoc => ({ id, nome, genitore: null, sorgente: null, trasf: { ...IDENTITA }, ...extra })
function sistema() {
  let d = creaDocumento('G', 'u', 1)
  d = applica(d, { tipo: 'aggiungi-parte', parte: P('a', 'Base') })
  d = applica(d, { tipo: 'aggiungi-parte', parte: P('b', 'Staffa', { parametri: { spessore: 5 } }) })
  let t = 0
  const m = new MotoreSpaziale(d, 'u', () => t)
  // la parte "a" sta al centro dello schermo; il resto è vuoto
  const r = new RiconoscitoreMani({ trova: (x, y) => (Math.hypot(x - 0.5, y - 0.5) < 0.12 ? 'a' : null), contesto: () => ({ esploso: m.vista.esploso, inMano: !!m.anteprima }), ampiezza: 400 })
  const eseguite: string[] = []
  function frame(tMs: number, ...mani: Mano[]) {
    t = tMs
    const out = r.aggiorna({ t: tMs, mani })
    for (const x of out.azioni) { eseguite.push(x.azione.tipo); m.esegui(x.azione, x.strumento) }
    return out
  }
  /** Ripete lo stesso gesto per `n` fotogrammi a 30 fps a partire da `t0`. */
  function tieni(t0: number, n: number, fn: (i: number) => Mano[]) { for (let i = 0; i < n; i++) frame(t0 + i * 33, ...fn(i)); return t0 + n * 33 }
  return { m, r, frame, tieni, eseguite }
}

test('pose: aperta, pizzico, pugno; l\'isteresi evita lo sfarfallio', () => {
  assert.equal(classifica(mano('Right', 0.5, 0.5, 'aperta')), 'aperta')
  assert.equal(classifica(mano('Right', 0.5, 0.5, 'pinch')), 'pinch')
  assert.equal(classifica(mano('Right', 0.5, 0.5, 'pugno')), 'pugno')
  assert.ok(chiusura(mano('Right', 0.5, 0.5, 'aperta')) > 1.3 && chiusura(mano('Right', 0.5, 0.5, 'pugno')) < 0.7)
  // gap tra entra (0.3) ed esce (0.5): se era già pizzico resta pizzico, altrimenti no
  const mezzo = mano('Right', 0.5, 0.5, 'pinch', 0.1, 0.4)
  assert.ok(aperturaPizzico(mezzo) > 0.3 && aperturaPizzico(mezzo) < 0.5)
  assert.equal(classifica(mezzo, 'pinch'), 'pinch')
  assert.equal(classifica(mezzo, 'aperta'), 'aperta')
})

test('mano malformata o con numeri non finiti: ignorata, nessuna azione', () => {
  const brutta: Mano = { lato: 'Right', punti: [{ x: 0, y: 0, z: 0 }] }
  const nan = mano('Left', 0.5, 0.5, 'aperta'); nan.punti[3]!.x = Number.NaN
  assert.ok(!valida(brutta) && !valida(nan))
  const s = sistema()
  assert.deepEqual(s.frame(0, brutta, nan).azioni, [])
})

test('filtro One-Euro: il tremolio si smorza, il movimento deciso passa', () => {
  const f = new FiltroUnEuro()
  let massimo = 0
  for (let i = 0; i < 60; i++) { const v = 0.5 + (i % 2 ? 0.004 : -0.004); const o = f.filtra(v, i * 33); if (i > 10) massimo = Math.max(massimo, Math.abs(o - 0.5)) }
  assert.ok(massimo < 0.0025, `tremolio residuo ${massimo}`)
  const g = new FiltroUnEuro(); let u = 0
  for (let i = 0; i < 15; i++) u = g.filtra(0.2 + i * 0.04, i * 33)
  assert.ok(u > 0.2 + 14 * 0.04 - 0.1, 'segue il movimento veloce')
})

test('Scenario D: pizzico → presa → movimento → rilascio → annulla', () => {
  const s = sistema()
  let t = s.tieni(0, 6, () => [mano('Right', 0.5, 0.5, 'aperta')])
  t = s.tieni(t, 16, () => [mano('Right', 0.5, 0.5, 'pinch')])               // 500 ms di pizzico sulla parte "a"
  assert.ok(s.eseguite.includes('SELECT') && s.eseguite.includes('GRAB'))
  assert.deepEqual(s.m.vista.selezione, ['a'])
  assert.ok(s.m.anteprima)
  t = s.tieni(t, 15, (i) => [mano('Right', 0.5 + (i + 1) * 0.01, 0.5, 'pinch')])   // sposta a destra di 0.15 schermi
  t = s.tieni(t, 6, () => [mano('Right', 0.65, 0.5, 'aperta')])               // rilascia
  assert.equal(s.m.anteprima, null)
  const pos = parteDi(s.m.doc, 'a')!.trasf.pos
  assert.ok(pos[0] > 20 && pos[0] < 80, `spostata a destra: ${pos[0]}`)
  assert.equal(s.m.doc.versioni.length, 4)                                    // crea + 2 parti + UNA posa
  s.m.esegui({ tipo: 'UNDO' }, 'webcam')
  assert.deepEqual(parteDi(s.m.doc, 'a')!.trasf.pos, [0, 0, 0])
})

test('un pizzico breve seleziona soltanto: niente presa, niente modifiche', () => {
  const s = sistema()
  let t = s.tieni(0, 6, () => [mano('Right', 0.5, 0.5, 'aperta')])
  t = s.tieni(t, 6, () => [mano('Right', 0.5, 0.5, 'pinch')])                 // 200 ms
  t = s.tieni(t, 6, () => [mano('Right', 0.5, 0.5, 'aperta')])
  assert.ok(s.eseguite.includes('SELECT'))
  assert.ok(!s.eseguite.includes('GRAB') && !s.eseguite.includes('RELEASE'))
  assert.equal(s.m.doc.versioni.length, 3)
})

test('pizzico nel vuoto: nessuna selezione, nessuna presa', () => {
  const s = sistema()
  let t = s.tieni(0, 6, () => [mano('Right', 0.1, 0.1, 'aperta')])
  t = s.tieni(t, 20, () => [mano('Right', 0.1, 0.1, 'pinch')])
  assert.deepEqual(s.eseguite, [])
})

test('tremolio durante la presa: nessun salvataggio involontario nel documento', () => {
  const s = sistema()
  let t = s.tieni(0, 6, () => [mano('Right', 0.5, 0.5, 'aperta')])
  t = s.tieni(t, 16, () => [mano('Right', 0.5, 0.5, 'pinch')])
  t = s.tieni(t, 30, (i) => [mano('Right', 0.5 + (i % 2 ? 0.002 : -0.002), 0.5 + (i % 3 ? 0.001 : -0.001), 'pinch')])
  t = s.tieni(t, 6, () => [mano('Right', 0.5, 0.5, 'aperta')])
  assert.equal(s.m.doc.versioni.length, 3, 'nessuna versione nuova')
  assert.equal(s.m.registro.at(-1)!.effetto, 'scartato')
})

test('la mano esce dall\'inquadratura durante la presa: l\'anteprima viene scartata, niente commit', () => {
  const s = sistema()
  let t = s.tieni(0, 6, () => [mano('Right', 0.5, 0.5, 'aperta')])
  t = s.tieni(t, 16, () => [mano('Right', 0.5, 0.5, 'pinch')])
  t = s.tieni(t, 10, (i) => [mano('Right', 0.5 + (i + 1) * 0.02, 0.5, 'pinch')])
  assert.ok(s.m.anteprima)
  s.frame(t)                                                                  // nessuna mano
  assert.equal(s.m.anteprima, null)
  assert.equal(s.m.doc.versioni.length, 3)
  assert.equal(s.m.registro.at(-1)!.effetto, 'annullato')
})

test('due mani che pizzicano una parte in mano: scala e rotazione sull\'anteprima', () => {
  const s = sistema()
  let t = s.tieni(0, 6, () => [mano('Right', 0.5, 0.5, 'aperta')])
  t = s.tieni(t, 16, () => [mano('Right', 0.5, 0.5, 'pinch')])
  assert.ok(s.m.anteprima)
  t = s.tieni(t, 6, () => [mano('Right', 0.6, 0.5, 'pinch'), mano('Left', 0.4, 0.5, 'pinch')])
  t = s.tieni(t, 10, (i) => [mano('Right', 0.6 + (i + 1) * 0.01, 0.5, 'pinch'), mano('Left', 0.4 - (i + 1) * 0.01, 0.5, 'pinch')])   // si allontanano
  assert.ok(s.m.anteprima!.scala > 1.3, `scala ${s.m.anteprima!.scala}`)
  assert.ok(s.eseguite.includes('SCALE'))
})

test('esplodi: due pugni che si aprono allontanandosi; ricomponi: mani aperte che si chiudono avvicinandosi', () => {
  const s = sistema()
  let t = s.tieni(0, 8, () => [mano('Left', 0.4, 0.5, 'pugno'), mano('Right', 0.6, 0.5, 'pugno')])
  t = s.tieni(t, 8, () => [mano('Left', 0.2, 0.5, 'aperta'), mano('Right', 0.8, 0.5, 'aperta')])
  assert.equal(s.m.vista.esploso, 1)
  assert.equal(s.m.doc.versioni.length, 3, 'esplodere è solo vista')
  t += 1500
  t = s.tieni(t, 8, () => [mano('Left', 0.2, 0.5, 'aperta'), mano('Right', 0.8, 0.5, 'aperta')])
  t = s.tieni(t, 8, () => [mano('Left', 0.45, 0.5, 'pugno'), mano('Right', 0.55, 0.5, 'pugno')])
  assert.equal(s.m.vista.esploso, 0)
})

test('due pugni fermi non fanno esplodere nulla', () => {
  const s = sistema()
  s.tieni(0, 60, () => [mano('Left', 0.4, 0.5, 'pugno'), mano('Right', 0.6, 0.5, 'pugno')])
  assert.ok(!s.eseguite.includes('EXPLODE'))
})

test('scorrimento rapido della mano aperta: annulla; lento: niente', () => {
  const s = sistema()
  s.m.esegui({ tipo: 'GRAB', id: 'a' }); s.m.esegui({ tipo: 'MOVE', delta: [30, 0, 0] }); s.m.esegui({ tipo: 'RELEASE' }, 'mouse')
  assert.equal(s.m.doc.versioni.length, 4)
  // lento: 0.3 di schermo in 1.5 s
  let t = s.tieni(2000, 45, (i) => [mano('Right', 0.8 - i * 0.0067, 0.5, 'aperta')])
  assert.ok(!s.eseguite.includes('UNDO'))
  t += 2000
  // veloce: 0.4 di schermo in 270 ms
  t = s.tieni(t, 3, () => [mano('Right', 0.8, 0.5, 'aperta')])
  t = s.tieni(t, 8, (i) => [mano('Right', 0.8 - (i + 1) * 0.05, 0.5, 'aperta')])
  assert.ok(s.eseguite.includes('UNDO'))
  assert.deepEqual(parteDi(s.m.doc, 'a')!.trasf.pos, [0, 0, 0])
})
