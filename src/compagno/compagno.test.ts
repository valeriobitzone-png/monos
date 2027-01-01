import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MotoreReazioni } from './reazioni.ts'
import { rappresenta, comeReazione, tipoStrumento } from './ponte.ts'
import { classifica, occupato } from './contesto.ts'
import { STATO_INIZIALE, ferma, riprendi, normalizza, puoAgire, urlSicuro, puntoValido, impostaModo } from './sicurezza.ts'
import { interpreta, esegui } from './macro.ts'
import { gestoAmbiente, estraiEmozione, livello } from './presenza.ts'
import type { Evento } from '../nucleo/registro.ts'

const ctx = { livello: 'normale' as const, occupato: false, utenteAttivo: false }
const ev = (categoria: any, ts: number, extra: any = {}) => ({ categoria, ts, ...extra })

test('reazioni: tocco sempre, approvazione chiede, strumento solo gesto', () => {
  const m = new MotoreReazioni()
  assert.equal(m.decidi(ev('utente.tocco', 1), { ...ctx, livello: 'quiet', occupato: true }).azione, 'reagire')
  assert.equal(m.decidi(ev('agente.approvazione', 1000, { testo: 'Serve ok', chiave: 'a' }), ctx).azione, 'chiedere')
  assert.equal(m.decidi(ev('agente.strumento', 2000, { chiave: 'a' }), ctx).azione, 'tacere') // 25 < 40
})
test('reazioni: cooldown e ripetizioni', () => {
  const m = new MotoreReazioni()
  assert.equal(m.decidi(ev('agente.fine', 0, { testo: 'Finito', chiave: 'a' }), ctx).azione, 'suggerire')
  const d = m.decidi(ev('agente.fine', 5000, { testo: 'Altro', chiave: 'a' }), ctx)
  assert.equal(d.azione, 'tacere'); assert.match(d.motivo, /Cooldown/)
  assert.equal(m.decidi(ev('agente.fine', 5000, { testo: 'Altro', chiave: 'b' }), ctx).azione, 'suggerire') // altro MONOS
})
test('reazioni: un testo coperto da un gesto non conta come già detto', () => {
  const m = new MotoreReazioni()
  assert.equal(m.decidi(ev('agente.fine', 0, { testo: 'Fatto', chiave: 'a' }), { ...ctx, utenteAttivo: true }).azione, 'reagire')
  assert.equal(m.decidi(ev('agente.fine', 20_000, { testo: 'Fatto', chiave: 'a' }), ctx).azione, 'suggerire')
  assert.equal(m.decidi(ev('agente.fine', 40_000, { testo: 'Fatto', chiave: 'a' }), ctx).azione, 'tacere') // detto 20 s fa
})
test('reazioni: quiet e occupato lasciano passare solo il critico, come gesto', () => {
  const m = new MotoreReazioni()
  assert.equal(m.decidi(ev('agente.fine', 0, { testo: 'x', chiave: 'a' }), { ...ctx, livello: 'quiet' }).azione, 'tacere')
  assert.equal(m.decidi(ev('agente.approvazione', 0, { testo: 'x', chiave: 'a' }), { ...ctx, livello: 'quiet' }).azione, 'reagire')
  assert.equal(m.decidi(ev('agente.errore', 0, { testo: 'x', chiave: 'b' }), { ...ctx, occupato: true }).azione, 'tacere') // 85 < 90
  assert.equal(m.decidi(ev('agente.approvazione', 0, { testo: 'x', chiave: 'c' }), { ...ctx, occupato: true }).azione, 'reagire')
})
test('reazioni: limite di frasi e utente che scrive', () => {
  const m = new MotoreReazioni()
  const out: string[] = []
  for (let i = 0; i < 5; i++) out.push(m.decidi(ev('agente.fine', i * 1000, { testo: `t${i}`, chiave: `m${i}` }), ctx).azione)
  assert.deepEqual(out, ['suggerire', 'suggerire', 'suggerire', 'reagire', 'reagire'])
  const m2 = new MotoreReazioni()
  assert.equal(m2.decidi(ev('agente.fine', 0, { testo: 'x', chiave: 'a' }), { ...ctx, utenteAttivo: true }).azione, 'reagire')
})

const base = { id: 'e1', filo: 'ale', ts: 1 }
const roster = [{ id: 'ale', nome: 'Ale' }, { id: 'bea', nome: 'Bea' }]
test('ponte: stati veri diventano gesto e occhi', () => {
  const r = rappresenta({ ...base, tipo: 'agente.stato', stato: 'finito', testo: 'Report pronto' } as Evento, roster)!
  assert.equal(r.posa, 'esulta'); assert.equal(r.occhi, 'felice'); assert.equal(r.etichetta, 'Report pronto'); assert.equal(r.categoria, 'agente.fine')
  assert.equal(rappresenta({ ...base, tipo: 'agente.stato', stato: 'libero' } as Evento, roster), null)
  assert.equal(rappresenta({ ...base, tipo: 'msg' } as Evento, roster), null)
  const a = rappresenta({ ...base, tipo: 'agente.stato', stato: 'attende' } as Evento, roster)!
  assert.equal(comeReazione(a, 5).chiave, 'ale'); assert.equal(a.priorita, 95)
})
test('ponte: delega a un MONOS del roster usa la sua identità; senza roster nessun clone', () => {
  const a = rappresenta({ ...base, tipo: 'agente.passa', verso: 'bea', modo: 'delega' } as Evento, roster)!
  assert.equal(a.altroMonosId, 'bea'); assert.equal(a.senzaMonos, false); assert.equal(a.etichetta, 'Passa a Bea')
  const b = rappresenta({ ...base, tipo: 'agente.passa', verso: 'xxx', modo: 'consegna' } as Evento, roster)!
  assert.equal(b.altroMonosId, undefined); assert.equal(b.senzaMonos, true)
})
test('ponte: strumenti', () => {
  assert.equal(tipoStrumento('Read file'), 'legge'); assert.equal(tipoStrumento('Edit'), 'modifica'); assert.equal(tipoStrumento('Bash'), 'esegue')
  const e = rappresenta({ ...base, tipo: 'agente.strumento', testo: 'Bash', esito: 'errore' } as Evento, roster)!
  assert.equal(e.categoria, 'agente.errore'); assert.equal(rappresenta({ ...base, tipo: 'agente.strumento', testo: 'Bash', esito: 'ok' } as Evento, roster), null)
})

test('contesto: classificazione e occupato', () => {
  assert.equal(classifica({ app: 'Xcode' }), 'codice'); assert.equal(classifica({ app: 'zoom.us' }), 'riunione'); assert.equal(classifica({ app: 'Safari' }), 'browser')
  assert.equal(occupato({ app: 'Steam' }), true); assert.equal(occupato({ app: 'Notes' }), false)
  assert.equal(occupato({ app: 'Notes', schermoIntero: true }), true); assert.equal(occupato(null), false)
})

test('sicurezza: l’arresto resta finché non riprendi, anche dopo il riavvio', () => {
  let s = impostaModo(STATO_INIZIALE, 'azioni')
  assert.equal(puoAgire(s, { tipo: 'desktop_passo', origine: 'utente' }).ok, true)
  s = ferma(s, 100)
  const salvato = normalizza(JSON.parse(JSON.stringify(s)))
  assert.equal(salvato.fermato, true)
  assert.equal(puoAgire(salvato, { tipo: 'lettura', origine: 'utente' }).ok, false)
  assert.equal(riprendi(salvato).fermato, false)
  assert.equal(normalizza('rotto').fermato, false); assert.equal(normalizza(null).modo, 'lettura')
})
test('sicurezza: sola lettura blocca i passi; la politica resta', () => {
  assert.equal(puoAgire(STATO_INIZIALE, { tipo: 'desktop_passo', origine: 'utente' }).ok, false)
  assert.equal(puoAgire(STATO_INIZIALE, { tipo: 'lettura', origine: 'utente' }).ok, true)
  const s = impostaModo(STATO_INIZIALE, 'azioni')
  const c = puoAgire(s, { tipo: 'desktop_passo', origine: 'contenuto_esterno' }); assert.ok(c.ok && c.scheda)
  const e = puoAgire(s, { tipo: 'eliminazione', origine: 'utente' }); assert.ok(e.ok && e.scheda)
  const u = puoAgire(s, { tipo: 'desktop_passo', origine: 'utente' }); assert.ok(u.ok && !u.scheda)
})
test('sicurezza: url e coordinate', () => {
  assert.equal(urlSicuro('https://mono.it/a'), 'https://mono.it/a')
  for (const x of ['javascript:alert(1)', 'file:///etc/passwd', 'http://localhost:3000', 'https://user:pw@mono.it', 'http://192.168.1.1', 'http://intranet', 'data:text/html,x', 'non url']) assert.equal(urlSicuro(x), null, x)
  assert.equal(puntoValido({ x: 10, y: 10 }, { w: 100, h: 100 }), true)
  assert.equal(puntoValido({ x: 100, y: 10 }, { w: 100, h: 100 }), false); assert.equal(puntoValido({ x: NaN, y: 1 }, { w: 9, h: 9 }), false)
})

test('macro: frasi chiuse, sensibili rifiutate', async () => {
  const p = interpreta('apri Safari e vai su mono.it, aspetta 2 secondi, scorri giù')
  assert.deepEqual(p.passi.map((x) => x.tipo), ['apri_app', 'apri_url', 'attendi', 'scorri'])
  assert.equal(p.passi[1].tipo === 'apri_url' && p.passi[1].url, 'https://mono.it/')
  const r = interpreta('apri Notes e scrivi "ciao" e paga la bolletta e installa qualcosa e vai su localhost:3000 e fai una magia')
  assert.deepEqual(r.passi.map((x) => x.tipo), ['apri_app', 'scrivi'])
  assert.equal(r.rifiutati.length, 4)
  assert.equal(interpreta('apri Photoshop').passi.length, 0)
  assert.equal((interpreta('aspetta 99 secondi').passi[0] as { ms: number }).ms, 30000) // tetto 30 s
})
test('macro: esecuzione interrompibile', async () => {
  const p = interpreta('apri Safari, apri Finder, apri Notes')
  let n = 0; const visti: string[] = []
  const r = await esegui(p, async (x) => { visti.push(x.tipo) }, () => ++n > 1)
  assert.deepEqual(r, { fatti: 1, interrotto: true }); assert.equal(visti.length, 1)
})

test('presenza: gesti da dati veri; quiet resta fermo; tag emotivi', () => {
  const f = { agentiAttivi: 0, agentiInAttesa: 0, finestreAperte: 3, inattivoMs: 0, ora: 14 }
  assert.equal(gestoAmbiente(f, 'quiet'), 'riposa'); assert.equal(gestoAmbiente(f, 'vivace'), 'guarda_finestre'); assert.equal(gestoAmbiente(f, 'normale'), 'riposa')
  assert.equal(gestoAmbiente({ ...f, agentiAttivi: 2 }, 'normale'), 'segue_lavoro')
  assert.equal(gestoAmbiente({ ...f, agentiInAttesa: 1 }, 'quiet'), 'saluta_attesa')
  assert.equal(gestoAmbiente({ ...f, inattivoMs: 30 * 60_000 }, 'normale'), 'sonnecchia')
  assert.equal(livello('boh'), 'normale')
  const t = estraiEmozione('Fatto [felice] davvero [boh]'); assert.equal(t.occhi, 'felice'); assert.equal(t.testo, 'Fatto davvero [boh]')
})

import { frase, volumeDb, PERIODO_S, SCALA } from '../lib/colonna.ts'
test('colonna: deterministica, nella scala, volume limitato', () => {
  assert.deepEqual(frase(7, 1), frase(7, 1)); assert.notDeepEqual(frase(7, 1), frase(8, 1))
  assert.equal(frase(1, 0).length, 2); assert.equal(frase(1, 2).length, 4)
  for (const n of frase(99, 2)) assert.ok((SCALA as readonly string[]).includes(n))
  assert.equal(volumeDb(0), -Infinity); assert.ok(volumeDb(1) <= -12 && volumeDb(0.1) >= -40)
  assert.ok(PERIODO_S[2] < PERIODO_S[0])
})
