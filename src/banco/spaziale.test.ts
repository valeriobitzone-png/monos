import test from 'node:test'
import assert from 'node:assert/strict'
import { MotoreSpaziale, SOGLIE } from './spaziale.ts'
import { creaDocumento, applica, parteDi, IDENTITA, type ParteDoc } from './documento.ts'

const P = (id: string, nome: string, genitore: string | null = null, extra: Partial<ParteDoc> = {}): ParteDoc => ({ id, nome, genitore, sorgente: null, trasf: { ...IDENTITA }, ...extra })
function motore() {
  let d = creaDocumento('T', 'u', 1)
  d = applica(d, { tipo: 'aggiungi-parte', parte: P('a', 'Base') })
  d = applica(d, { tipo: 'aggiungi-parte', parte: P('b', 'Staffa', null, { parametri: { spessore: 5 }, trasf: { pos: [100, 0, 0], rot: [0, 0, 0], scala: [1, 1, 1] } }) })
  return new MotoreSpaziale(d, 'u', () => 5)
}

test('selezione, isolamento ed esploso sono solo vista: nessuna versione nuova', () => {
  const m = motore(); const n = m.doc.versioni.length
  m.esegui({ tipo: 'SELECT', id: 'a' }); m.esegui({ tipo: 'SELECT', id: 'b', aggiungi: true })
  assert.deepEqual(m.vista.selezione, ['a', 'b'])
  m.esegui({ tipo: 'ISOLATE', id: 'b' }); assert.equal(m.vista.isolata, 'b')
  m.esegui({ tipo: 'EXPLODE', livello: 0.6 }); assert.equal(m.vista.esploso, 0.6)
  m.esegui({ tipo: 'EXPLODE', livello: 9 }); assert.equal(m.vista.esploso, 1)
  m.esegui({ tipo: 'REASSEMBLE' }); assert.equal(m.vista.esploso, 0)
  assert.equal(m.doc.versioni.length, n)
})

test('grab + move + release da mouse: UNA sola versione, annullabile', () => {
  const m = motore(); const n = m.doc.versioni.length
  assert.equal(m.esegui({ tipo: 'GRAB', id: 'a' }).effetto, 'anteprima')
  m.esegui({ tipo: 'MOVE', delta: [1, 0, 0] }); m.esegui({ tipo: 'MOVE', delta: [2, 0, 0] })
  assert.equal(m.doc.versioni.length, n)                  // ancora anteprima
  assert.deepEqual(parteDi(m.doc, 'a')!.trasf.pos, [0, 0, 0])
  assert.equal(m.esegui({ tipo: 'RELEASE' }).effetto, 'commit')
  assert.equal(m.doc.versioni.length, n + 1)
  assert.deepEqual(parteDi(m.doc, 'a')!.trasf.pos, [3, 0, 0])
  assert.equal(m.esegui({ tipo: 'UNDO' }).ok, true)
  assert.deepEqual(parteDi(m.doc, 'a')!.trasf.pos, [0, 0, 0])
  assert.equal(m.esegui({ tipo: 'REDO' }).ok, true)
  assert.deepEqual(parteDi(m.doc, 'a')!.trasf.pos, [3, 0, 0])
})

test('webcam: un tremolio sotto soglia NON modifica il documento', () => {
  const m = motore(); const n = m.doc.versioni.length
  m.esegui({ tipo: 'GRAB', id: 'a' }, 'webcam')
  for (let i = 0; i < 20; i++) m.esegui({ tipo: 'MOVE', delta: [(i % 2 ? 1 : -1) * 0.05, 0.03, 0] }, 'webcam')
  const e = m.esegui({ tipo: 'RELEASE' }, 'webcam')
  assert.equal(e.effetto, 'scartato')
  assert.equal(m.doc.versioni.length, n)
  assert.ok(SOGLIE.webcam.sposta > SOGLIE.mouse.sposta)
})

test('webcam: un movimento deciso si salva, e si annulla', () => {
  const m = motore()
  m.esegui({ tipo: 'GRAB', id: 'a' }, 'webcam'); m.esegui({ tipo: 'MOVE', delta: [10, 0, 0] }, 'webcam')
  assert.equal(m.esegui({ tipo: 'RELEASE' }, 'webcam').effetto, 'commit')
  m.esegui({ tipo: 'UNDO' }, 'webcam')
  assert.deepEqual(parteDi(m.doc, 'a')!.trasf.pos, [0, 0, 0])
})

test('webcam: nessun parametro CAD cambia senza conferma esplicita', () => {
  const m = motore()
  const no = m.esegui({ tipo: 'EDIT_PARAMETER', id: 'b', nome: 'spessore', valore: 9 }, 'webcam')
  assert.equal(no.ok, false)
  assert.equal(parteDi(m.doc, 'b')!.parametri!.spessore, 5)
  const si = m.esegui({ tipo: 'EDIT_PARAMETER', id: 'b', nome: 'spessore', valore: 9, conferma: true }, 'webcam')
  assert.equal(si.effetto, 'commit')
  assert.equal(parteDi(m.doc, 'b')!.parametri!.spessore, 9)
  assert.equal(m.esegui({ tipo: 'EDIT_PARAMETER', id: 'b', nome: 'spessore', valore: 7 }, 'mouse').ok, true)   // da mouse basta il comando
})

test('rilascio annullato e UNDO durante la presa scartano l\'anteprima senza toccare il documento', () => {
  const m = motore(); const n = m.doc.versioni.length
  m.esegui({ tipo: 'GRAB', id: 'a' }); m.esegui({ tipo: 'MOVE', delta: [50, 0, 0] })
  assert.equal(m.esegui({ tipo: 'RELEASE', annulla: true }).effetto, 'annullato')
  m.esegui({ tipo: 'GRAB', id: 'a' }); m.esegui({ tipo: 'MOVE', delta: [50, 0, 0] })
  assert.equal(m.esegui({ tipo: 'UNDO' }).effetto, 'annullato')
  assert.equal(m.anteprima, null)
  assert.equal(m.doc.versioni.length, n)
})

test('azioni non valide: errori chiari, stato intatto', () => {
  const m = motore()
  assert.equal(m.esegui({ tipo: 'GRAB', id: 'zzz' }).ok, false)
  assert.equal(m.esegui({ tipo: 'MOVE', delta: [1, 0, 0] }).ok, false)
  assert.equal(m.esegui({ tipo: 'RELEASE' }).ok, false)
  m.esegui({ tipo: 'GRAB', id: 'a' })
  assert.equal(m.esegui({ tipo: 'GRAB', id: 'b' }).ok, false)
  assert.equal(m.esegui({ tipo: 'MOVE', delta: [Number.NaN, 0, 0] }).ok, false)
  assert.equal(m.esegui({ tipo: 'SCALE', fattore: -1 }).ok, false)
  assert.equal(m.esegui({ tipo: 'EDIT_PARAMETER', id: 'b', nome: 'spessore', valore: 1 }).ok, false)   // parte in mano
  assert.equal(m.esegui({ tipo: 'UNDO' }).effetto, 'annullato')
  assert.equal(m.esegui({ tipo: 'UNDO' }).ok, true)    // annulla l'aggiunta di 'b'
  assert.equal(m.esegui({ tipo: 'UNDO' }).ok, true)    // annulla l'aggiunta di 'a'
  assert.equal(m.esegui({ tipo: 'UNDO' }).ok, false)   // niente da annullare oltre la creazione
})

test('misura: distanza tra due parti, aggiornata dopo uno spostamento e ripulita dopo un annulla', () => {
  const m = motore()
  m.esegui({ tipo: 'MEASURE', a: 'a', b: 'b' })
  assert.equal(m.vista.misura!.distanza, 100)
  m.esegui({ tipo: 'GRAB', id: 'a' }); m.esegui({ tipo: 'MOVE', delta: [30, 0, 0] }); m.esegui({ tipo: 'RELEASE' })
  m.esegui({ tipo: 'MEASURE', a: 'a', b: 'b' })
  assert.equal(m.vista.misura!.distanza, 70)
  m.esegui({ tipo: 'UNDO' })
  m.esegui({ tipo: 'UNDO' })   // torna prima della creazione della parte 'b'
  m.esegui({ tipo: 'UNDO' })
  assert.equal(m.vista.misura, null)
})

test('il registro dice cosa è successo, con lo strumento', () => {
  const m = motore()
  m.esegui({ tipo: 'SELECT', id: 'a' }, 'touch')
  const r = m.registro.at(-1)!
  assert.equal(r.strumento, 'touch'); assert.equal(r.azione, 'SELECT'); assert.equal(r.effetto, 'vista')
})
