import test from 'node:test'
import assert from 'node:assert/strict'
import * as L from './logica.js'

const home = (a) => L.polare(a, L.R_CASA)

test('percorso: attorno al tavolo, mai attraverso', () => {
  const da = home(-50), a = home(50)
  const p = L.percorso(da, a)
  assert.ok(p.length > 3)
  let prec = da
  for (const q of p) { assert.ok(L.distSegmento({ x: 0, z: 0 }, prec, q) >= L.KEEP_TAVOLO - 0.01, 'il segmento tocca il tavolo'); prec = q }
  assert.deepEqual(p[p.length - 1], a)
  // meta in fuori dallo stesso lato: strada diretta
  assert.equal(L.percorso(home(10), L.polare(10, 9)).length, 1)
})
test('percorso: la meta si tiene entro il limite della pianta', () => {
  const p = L.percorso(home(0), L.polare(90, 40), { limite: 17 })
  assert.ok(Math.hypot(p[p.length - 1].x, p[p.length - 1].z) <= 17.001)
})
test('passo: arriva a destinazione senza entrare nel tavolo né negli altri', () => {
  let a = { ...home(-50), yaw: 0 }
  const altro = { ...home(50), r: L.RAGGIO_MONOS }
  const mete = L.percorso(a, L.polare(0, 15))
  let i = 0, t = 0, minAltro = 99, minTavolo = 99
  while (i < mete.length && t < 90) {
    const s = L.passo(a, mete[i], 1 / 30, { vicini: [altro] })
    a = { x: s.x, z: s.z, yaw: s.yaw }
    minTavolo = Math.min(minTavolo, Math.hypot(a.x, a.z)); minAltro = Math.min(minAltro, L.dist(a, altro))
    if (s.arrivato) i++
    t += 1 / 30
  }
  assert.equal(i, mete.length, 'non è arrivato')
  assert.ok(minTavolo >= L.KEEP_TAVOLO - 0.05, 'dentro il tavolo: ' + minTavolo)
  assert.ok(t < 30, 'troppo lento: ' + t)
})
test('passo: se un MONOS è sulla strada lo aggira, non ci passa sopra', () => {
  let a = { x: 8, z: -8, yaw: Math.PI }, ostacolo = { x: 8, z: -10.5, r: L.RAGGIO_MONOS }
  let min = 99
  for (let k = 0; k < 600; k++) {
    const s = L.passo(a, { x: 8, z: -14 }, 1 / 30, { vicini: [ostacolo] }); a = { x: s.x, z: s.z, yaw: s.yaw }
    min = Math.min(min, L.dist(a, ostacolo)); if (s.arrivato) break
  }
  assert.ok(min >= L.RAGGIO_MONOS * 2 - 0.02, 'sovrapposti: ' + min)
  assert.ok(L.dist(a, { x: 8, z: -14 }) < 0.2, 'non è arrivato oltre l’ostacolo')
})
test('passo: ci si gira prima di partire, non si scivola di lato', () => {
  const s = L.passo({ x: 8, z: 0, yaw: 0 }, { x: 8, z: -5 }, 1 / 30, {})
  assert.ok(L.dist({ x: s.x, z: s.z }, { x: 8, z: 0 }) < L.VELOCITA / 30 * 0.2)
  assert.ok(Math.abs(L.norma(s.yaw)) > 0)
})
test('stato attuale: scade, tranne «novità»; senza segnale si resta liberi', () => {
  const ora = 1_000_000
  assert.equal(L.statoAttuale(undefined, ora).stato, 'libero')
  assert.equal(L.statoAttuale({ stato: 'lavora', ts: ora - 10_000, compito: 'x' }, ora).stato, 'lavora')
  assert.equal(L.statoAttuale({ stato: 'lavora', ts: ora - 200_000 }, ora).stato, 'libero')
  assert.equal(L.statoAttuale({ stato: 'attende', ts: ora - 600_000, compito: 'firma' }, ora).stato, 'attende')
  assert.equal(L.statoAttuale({ stato: 'attende', ts: ora - 2_000_000 }, ora).stato, 'libero')
  assert.equal(L.statoAttuale({ stato: 'boh', ts: ora }, ora).stato, 'libero')
  for (const k of Object.keys(L.ETICHETTE)) assert.ok(k in L.ASPETTO, k)
})
test('ripiega: ultimo stato per ts; strumenti e passaggi nuovi una volta sola, i vecchi mai', () => {
  const ora = 1_000_000, stati = {}, visti = new Set()
  const ev = [
    { id: '1', tipo: 'agente.stato', filo: 'a', stato: 'lavora', ts: ora - 50, testo: 'x' },
    { id: '2', tipo: 'agente.stato', filo: 'a', stato: 'libero', ts: ora - 100 },       // più vecchio: non vince
    { id: '3', tipo: 'agente.strumento', filo: 'a', testo: 'browser', esito: 'errore', ts: ora - 1000 },
    { id: '4', tipo: 'agente.strumento', filo: 'a', testo: 'vecchio', esito: 'ok', ts: ora - 60_000 },
    { id: '5', tipo: 'agente.passa', filo: 'a', verso: 'b', modo: 'consegna', ts: ora - 500 },
  ]
  let n = L.ripiega(ev, stati, visti, ora)
  assert.equal(stati.a.stato, 'lavora'); assert.deepEqual(n.map((e) => e.id), ['3', '5'])
  n = L.ripiega(ev, stati, visti, ora); assert.deepEqual(n, [])
})
test('strumenti: la tessera dipende dal nome dichiarato', () => {
  assert.equal(L.tesseraStrumento('terminal'), 1); assert.equal(L.tesseraStrumento('browser'), 2)
  assert.equal(L.tesseraStrumento('legge file'), 3); assert.equal(L.tesseraStrumento('boh'), 0)
  assert.equal(L.tesseraStrumento('Bambu Studio'), 7); assert.equal(L.tesseraStrumento('meshy genera'), 5); assert.equal(L.tesseraStrumento('Blender converti'), 6); assert.equal(L.tesseraStrumento('Cognitive Core'), 4)
})
test('posti: davanti a un luogo, scostati fra loro e rivolti verso il luogo', () => {
  const luogo = L.polare(30, 16)
  const p = [0, 1, 2].map((k) => L.postoDavanti(luogo, k, 3))
  assert.ok(L.dist(p[0], p[1]) > 1 && L.dist(p[1], p[2]) > 1)
  const q = L.puntoIncontro(home(0), home(40))
  assert.ok(L.dist(q, home(0)) > 1 && Math.hypot(q.x, q.z) > L.KEEP_TAVOLO - 0.3)
})
test('decisore dei bracci: il più vicino e libero; aspetta se l’area non è libera o se sono tutti occupati', () => {
  const bracci = [{ id: 0, x: 10, z: 0, occupato: false }, { id: 1, x: -10, z: 0, occupato: false }]
  const rich = { tipo: 'sposta', da: { x: 9, z: 1 }, a: { x: 0, z: 6 } }
  assert.deepEqual(L.decidiBraccio(rich, bracci, []), { azione: 'esegui', braccio: 0, tipo: 'sposta' })
  assert.equal(L.decidiBraccio(rich, [{ ...bracci[0], occupato: true }, bracci[1]], []).braccio, 1)
  assert.equal(L.decidiBraccio(rich, bracci.map((b) => ({ ...b, occupato: true })), []).azione, 'attendi')
  const att = L.decidiBraccio(rich, bracci, [{ x: 9.2, z: 1.3 }])
  assert.equal(att.azione, 'attendi'); assert.ok(att.ritenta > 0)
})
test('decisore dei bracci: permessi e precedenza del braccio guidato', () => {
  const rich = { tipo: 'sposta', da: { x: 9, z: 1 }, a: { x: 0, z: 6 }, chi: 'm1' }
  const vicino = { id: 0, x: 10, z: 0, occupato: false }, lontano = { id: 1, x: -10, z: 0, occupato: false, guidatoDa: 'm1' }
  assert.equal(L.decidiBraccio(rich, [vicino, lontano], []).braccio, 1, 'il braccio di m1 ha la precedenza anche se più lontano')
  assert.equal(L.decidiBraccio({ ...rich, chi: 'm2' }, [vicino, lontano], []).braccio, 0, 'per un altro MONOS passa il braccio del motore')
  assert.equal(L.decidiBraccio({ ...rich, chi: 'm2' }, [{ ...vicino, occupato: true }, lontano], []).braccio, 1, 'se è l’unico libero lavora comunque')
  const vieta = L.decidiBraccio(rich, [{ ...vicino, puo: { sposta: false, presenta: true } }], [])
  assert.equal(vieta.azione, 'attendi'); assert.ok(vieta.definitivo)
  assert.equal(L.decidiBraccio({ tipo: 'presenta', a: { x: 0, z: 9 } }, [{ ...vicino, puo: { sposta: false, presenta: true } }], []).azione, 'esegui')
})
test('base di presa: a portata dal punto, fuori dal tavolo, rivolta al punto', () => {
  const b = L.baseDiPresa({ x: 0, z: 0 }, { x: 10, z: 0 })
  assert.ok(Math.hypot(b.x, b.z) >= L.KEEP_TAVOLO + 0.29)
  assert.ok(Math.abs(L.norma(b.yaw - L.angolo(b, { x: 0, z: 0 }))) < 1e-9)
})

test('vetrina: id e scheda del progetto (il doppione dello schermo nella capsula)', () => {
  const v = L.vetrina([{ id: 'pr-1', nome: 'Staffa', categoria: 'Hardware', lavori: [{ id: 'a', nome: 'Disegno', tipo: '3D', stato: 'fatto', fattoIl: 1 }, { id: 'b', nome: 'Stampa', tipo: 'Documento', stato: 'fatto', fattoIl: 2 }] }, { id: 'pr-2', nome: 'Aperto', categoria: 'Software', lavori: [{ id: 'c', nome: 'x', stato: 'in_corso' }] }])
  assert.equal(v.length, 1); assert.equal(v[0].id, 'pr-1'); assert.equal(v[0].scheda.totale, 2); assert.deepEqual(v[0].scheda.lavori.map((w) => w.titolo), ['Disegno', 'Stampa'])
})

test('ripiega: un «finito» recente arriva una sola volta tra gli eventi nuovi (serve al filmato della storia)', () => {
  const stati = {}, visti = new Set(), ora = 1_000_000
  const ev = [{ id: 'e1', tipo: 'agente.stato', filo: 'a', stato: 'finito', ts: ora - 1000 }, { id: 'e0', tipo: 'agente.stato', filo: 'a', stato: 'finito', ts: ora - 99_000_000 }]
  assert.deepEqual(L.ripiega(ev, stati, visti, ora).map((e) => e.id), ['e1'])
  assert.deepEqual(L.ripiega(ev, stati, visti, ora), [])
})
