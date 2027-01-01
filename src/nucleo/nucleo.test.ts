import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AddressInfo } from 'node:net'
import { Archivio, costruisciConversazioni, validaEvento, ordina, statoAgenti, type Evento } from './registro.ts'
import { creaSincronia, type Deposito } from './sync.ts'
import { creaNucleo } from '../../nucleo/server.ts'

const ev = (id: string, filo: string, ruolo: 'utente' | 'monos', testo: string, ts: number, disp = 'A'): Evento => ({ id, tipo: 'msg', filo, ruolo, testo, ts, disp })
const memoria = (): Deposito => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) } }

test('validaEvento scarta ciò che non è un evento', () => {
  assert.equal(validaEvento(null), null)
  assert.equal(validaEvento({ id: 'x', tipo: 'msg', filo: 'a|-', ruolo: 'altro', testo: 't', ts: 1, disp: 'A' }), null)
  assert.equal(validaEvento({ id: 'x', tipo: 'msg', filo: 'a|-', ruolo: 'utente', testo: '', ts: 1, disp: 'A' }), null)
  assert.equal(validaEvento({ id: 'x', tipo: 'msg', filo: 'a|-', ruolo: 'utente', testo: 't', ts: NaN, disp: 'A' }), null)
  assert.equal(validaEvento({ id: 'x', tipo: 'msg', filo: 'a|-', ruolo: 'utente', testo: 'x'.repeat(50_000), ts: 1, disp: 'A' }), null)
  assert.ok(validaEvento({ id: 'x', tipo: 'msg', filo: 'a|-', ruolo: 'utente', testo: 't', ts: 1, disp: 'A', extra: 1 }))
})

test('le conversazioni sono uguali comunque arrivino gli eventi (ordine e doppioni)', () => {
  const e = [ev('1', 'm|-', 'utente', 'ciao', 10), ev('2', 'm|-', 'monos', 'eccomi', 20), ev('3', 'm|-', 'utente', 'bene', 30), ev('4', 'n|-', 'utente', 'altro filo', 15)]
  const a = costruisciConversazioni(e)
  const b = costruisciConversazioni([...e].reverse())   // altro ordine di arrivo
  assert.deepEqual(a['m|-'].map((x) => x.testo), ['ciao', 'eccomi', 'bene'])
  assert.deepEqual(a, b)
})

test('a parità di tempo l’ordine è deciso dall’id, uguale ovunque', () => {
  const x = ev('b', 'm|-', 'utente', 'due', 5), y = ev('a', 'm|-', 'monos', 'uno', 5)
  assert.ok(ordina(y, x) < 0)
  assert.deepEqual(costruisciConversazioni([x, y])['m|-'].map((m) => m.testo), ['uno', 'due'])
})

test('la cancellazione toglie solo ciò che c’era prima', () => {
  const e = [ev('1', 'm|-', 'utente', 'vecchio', 10), { id: 'c', tipo: 'filo.cancella' as const, filo: 'm|-', ts: 20, disp: 'A' }, ev('2', 'm|-', 'utente', 'nuovo', 30), ev('3', 'n|-', 'utente', 'resta', 5)]
  const c = costruisciConversazioni(e)
  assert.deepEqual(c['m|-'].map((x) => x.testo), ['nuovo'])
  assert.equal(c['n|-'].length, 1)
  const tutti = costruisciConversazioni([ev('1', 'm|p1', 'utente', 'a', 1), ev('2', 'm|p2', 'utente', 'b', 2), ev('3', 'z|-', 'utente', 'c', 3), { id: 'd', tipo: 'filo.cancella' as const, filo: 'm|*', ts: 9, disp: 'A' }])
  assert.deepEqual(Object.keys(tutti), ['z|-'])
})

test('Archivio: numera, ignora gli id già noti, pagina', () => {
  const a = new Archivio()
  assert.equal(a.aggiungi([ev('1', 'm|-', 'utente', 'a', 1), ev('2', 'm|-', 'utente', 'b', 2), ev('1', 'm|-', 'utente', 'a', 1)]).length, 2)
  assert.equal(a.aggiungi([ev('2', 'm|-', 'utente', 'b', 2)]).length, 0)
  assert.equal(a.ultimo, 2)
  const p = a.dopo(0, 1)
  assert.equal(p.eventi.length, 1); assert.equal(p.ancora, true); assert.equal(p.ultimo, 1)
  assert.equal(a.dopo(1).eventi[0].id, '2')
})

async function avvia(codice = 'segreto') {
  const dati = mkdtempSync(join(tmpdir(), 'nucleo-'))
  const { server, archivio } = creaNucleo({ dati, codice })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return { server, archivio, base, dati, codice, chiudi: () => new Promise<void>((r) => { server.closeAllConnections(); server.close(() => r()) }) }
}

test('due dispositivi convergono sulla stessa conversazione (app e telefono)', async () => {
  const n = await avvia()
  try {
    const mac = creaSincronia({ deposito: memoria(), dispositivo: 'mac', config: { base: n.base, codice: n.codice } })
    const tel = creaSincronia({ deposito: memoria(), dispositivo: 'telefono', config: { base: n.base, codice: n.codice } })
    mac.scrivi({ tipo: 'msg', filo: 'm1|-', ruolo: 'utente', testo: 'ciao dal Mac', ts: 100 })
    await mac.giro()
    await tel.giro()
    tel.scrivi({ tipo: 'msg', filo: 'm1|-', ruolo: 'monos', testo: 'risposta scritta dal telefono', ts: 200 })
    await tel.giro(); await mac.giro()
    const a = costruisciConversazioni(mac.tutti()), b = costruisciConversazioni(tel.tutti())
    assert.deepEqual(a, b)
    assert.deepEqual(a['m1|-'].map((x) => x.testo), ['ciao dal Mac', 'risposta scritta dal telefono'])
    assert.equal(mac.stato().collegato, true); assert.equal(mac.stato().inCoda, 0)
  } finally { await n.chiudi() }
})

test('offline si scrive lo stesso; al ritorno la coda parte una volta sola', async () => {
  const n = await avvia()
  try {
    const dep = memoria()
    const s = creaSincronia({ deposito: dep, dispositivo: 'tel', config: { base: 'http://127.0.0.1:1', codice: n.codice } })
    s.scrivi({ tipo: 'msg', filo: 'm1|-', ruolo: 'utente', testo: 'scritto senza rete', ts: 1 })
    await s.giro()
    assert.equal(s.stato().collegato, false); assert.equal(s.stato().inCoda, 1)
    assert.equal(costruisciConversazioni(s.tutti())['m1|-'].length, 1)    // visibile subito
    // riavvio dell'app: coda ed eventi tornano dal deposito
    const s2 = creaSincronia({ deposito: dep, dispositivo: 'tel', config: { base: n.base, codice: n.codice } })
    assert.equal(s2.stato().inCoda, 1)
    await s2.giro(); await s2.giro()
    assert.equal(s2.stato().inCoda, 0); assert.equal(n.archivio.ultimo, 1)
    // l'invio ripetuto dello stesso evento non duplica
    await fetch(`${n.base}/mono/v1/eventi`, { method: 'POST', headers: { Authorization: `Bearer ${n.codice}` }, body: JSON.stringify({ eventi: s2.tutti() }) })
    assert.equal(n.archivio.ultimo, 1)
  } finally { await n.chiudi() }
})

test('senza il codice giusto il nucleo non risponde e non salva nulla', async () => {
  const n = await avvia()
  try {
    const r = await fetch(`${n.base}/mono/v1/eventi`, { method: 'POST', headers: { Authorization: 'Bearer sbagliato' }, body: JSON.stringify({ eventi: [ev('1', 'm|-', 'utente', 'x', 1)] }) })
    assert.equal(r.status, 401)
    assert.equal((await fetch(`${n.base}/mono/v1/eventi`)).status, 401)
    const s = creaSincronia({ deposito: memoria(), dispositivo: 'x', config: { base: n.base, codice: 'sbagliato' } })
    s.scrivi({ tipo: 'msg', filo: 'm|-', ruolo: 'utente', testo: 'x', ts: 1 }); await s.giro()
    assert.match(s.stato().errore, /Codice/); assert.equal(n.archivio.ultimo, 0)
  } finally { await n.chiudi() }
})

test('il nucleo ricorda dopo un riavvio e scarta gli eventi rovinati', async () => {
  const n = await avvia()
  const s = creaSincronia({ deposito: memoria(), dispositivo: 'a', config: { base: n.base, codice: n.codice } })
  s.scrivi({ tipo: 'msg', filo: 'm|-', ruolo: 'utente', testo: 'resta', ts: 1 }); await s.giro()
  await fetch(`${n.base}/mono/v1/eventi`, { method: 'POST', headers: { Authorization: `Bearer ${n.codice}` }, body: JSON.stringify({ eventi: [{ id: 'm', tipo: 'msg' }, 5, null] }) })
  assert.equal(n.archivio.ultimo, 1)
  await n.chiudi()
  const { archivio } = creaNucleo({ dati: n.dati, codice: 'x' })
  assert.equal(archivio.ultimo, 1)
})

test('se il custode viene azzerato, il dispositivo gli restituisce ciò che ha', async () => {
  const n = await avvia()
  const dep = memoria()
  try {
    const s = creaSincronia({ deposito: dep, dispositivo: 'mac', config: { base: n.base, codice: n.codice } })
    s.scrivi({ tipo: 'msg', filo: 'm|-', ruolo: 'utente', testo: 'uno', ts: 1 }); s.scrivi({ tipo: 'msg', filo: 'm|-', ruolo: 'monos', testo: 'due', ts: 2 })
    await s.giro(); await s.giro()
    assert.equal(n.archivio.ultimo, 2)
  } finally { await n.chiudi() }
  // nuovo custode vuoto, stesso dispositivo (cursore alto nel deposito)
  const n2 = await avvia()
  try {
    const s2 = creaSincronia({ deposito: dep, dispositivo: 'mac', config: { base: n2.base, codice: n2.codice } })
    await s2.giro(); await s2.giro(); await s2.giro()
    assert.equal(n2.archivio.ultimo, 2)
    const telefono = creaSincronia({ deposito: memoria(), dispositivo: 'tel', config: { base: n2.base, codice: n2.codice } })
    await telefono.giro()
    assert.deepEqual(costruisciConversazioni(telefono.tutti())['m|-'].map((x) => x.testo), ['uno', 'due'])
  } finally { await n2.chiudi() }
})

test('lo stato degli agenti è l’ultimo dichiarato, e non appare ciò che nessuno ha dichiarato', () => {
  const st = (id: string, filo: string, stato: 'libero' | 'lavora' | 'errore', ts: number, testo?: string): Evento => ({ id, tipo: 'agente.stato', filo, stato, ...(testo ? { testo } : {}), ts, disp: 'A' })
  const e = [st('1', 'a', 'lavora', 10, 'sta rispondendo'), st('2', 'a', 'libero', 20), st('3', 'b', 'lavora', 5, 'x'), ev('9', 'a|-', 'utente', 'ciao', 1)]
  const s = statoAgenti(e)
  assert.equal(s.a.stato, 'libero'); assert.equal(s.b.stato, 'lavora'); assert.equal(s.b.compito, 'x'); assert.equal(s.c, undefined)
  assert.deepEqual(Object.keys(costruisciConversazioni(e)), ['a|-'])   // gli stati non finiscono nelle chat né le cancellano
  assert.equal(validaEvento({ id: 'q', tipo: 'agente.stato', filo: 'a', stato: 'dorme', ts: 1, disp: 'A' }), null)
  assert.equal(validaEvento({ id: 'q', tipo: 'agente.stato', filo: 'a', stato: 'lavora', testo: 'x'.repeat(500), ts: 1, disp: 'A' })?.testo?.length, 200)
})

test('i nove stati sono validi; strumenti e passaggi tra MONOS si controllano', () => {
  for (const stato of ['libero', 'ascolta', 'pensa', 'lavora', 'revisione', 'bloccato', 'attende', 'finito', 'errore'])
    assert.ok(validaEvento({ id: 'q' + stato, tipo: 'agente.stato', filo: 'a', stato, ts: 1, disp: 'A' }), stato)
  const base = { ts: 1, disp: 'A' }
  assert.equal(validaEvento({ id: 's1', tipo: 'agente.strumento', filo: 'a', testo: 'browser', esito: 'errore', ...base })?.esito, 'errore')
  assert.equal(validaEvento({ id: 's2', tipo: 'agente.strumento', filo: 'a', testo: 'browser', esito: 'boh', ...base }), null)
  assert.equal(validaEvento({ id: 's3', tipo: 'agente.strumento', filo: 'a', testo: '  ', esito: 'ok', ...base }), null)
  const p = validaEvento({ id: 'p1', tipo: 'agente.passa', filo: 'a', verso: 'b', modo: 'consegna', testo: 'bozza v2', ...base })
  assert.deepEqual([p?.verso, p?.modo, p?.testo], ['b', 'consegna', 'bozza v2'])
  assert.equal(validaEvento({ id: 'p2', tipo: 'agente.passa', filo: 'a', verso: 'a', modo: 'aiuto', ...base }), null)   // non si passa a se stessi
  assert.equal(validaEvento({ id: 'p3', tipo: 'agente.passa', filo: 'a', verso: 'b', modo: 'regalo', ...base }), null)
  assert.equal(validaEvento({ id: 'p4', tipo: 'agente.passa', filo: 'a', modo: 'aiuto', ...base }), null)
  // strumenti e passaggi non toccano né le chat né lo stato
  const e = [p!, validaEvento({ id: 's1', tipo: 'agente.strumento', filo: 'a', testo: 'x', esito: 'ok', ...base })!]
  assert.deepEqual(statoAgenti(e), {}); assert.deepEqual(costruisciConversazioni(e), {})
})

test('roster: l’ultimo elenco per tempo vale per tutti, anche via rete (desktop → telefono → Ufficio)', async () => {
  const { impacchetta, leggiRoster, ultimoRoster } = await import('./roster.ts')
  const m = (id: string, nome: string) => ({ id, nome, tuta: '#0B55F0', carattere: 'Calmo', occhi: 'felice' })
  const b = { id: 'b1', nome: 'Gru', tuta: '#E01A2E', decisore: 'guidato' as const, guidatoDa: 'm1', puo: { sposta: true, presenta: false } }
  // validazione: un solo filo «roster», testo non vuoto
  assert.equal(validaEvento({ id: 'r0', tipo: 'roster', filo: 'altro', testo: '{}', ts: 1, disp: 'A' }), null)
  assert.equal(validaEvento({ id: 'r0', tipo: 'roster', filo: 'roster', testo: '', ts: 1, disp: 'A' }), null)
  const vecchio = validaEvento({ id: 'r1', tipo: 'roster', filo: 'roster', testo: impacchetta({ monos: [m('m1', 'Aria')] as never, bracci: [] }), ts: 10, disp: 'mac' })!
  const nuovo = validaEvento({ id: 'r2', tipo: 'roster', filo: 'roster', testo: impacchetta({ monos: [m('m1', 'Aria'), m('m2', 'Bruno')] as never, bracci: [b] }), ts: 20, disp: 'tel' })!
  assert.equal(ultimoRoster([nuovo, vecchio])!.ts, 20)             // l'ordine di arrivo non conta
  assert.equal(ultimoRoster([vecchio, nuovo])!.roster.monos.length, 2)
  const r = ultimoRoster([vecchio, nuovo])!.roster
  assert.deepEqual([r.bracci[0].decisore, r.bracci[0].guidatoDa, r.bracci[0].puo.presenta], ['guidato', 'm1', false])
  assert.equal(leggiRoster('non json'), null)
  // rete: due dispositivi, il custode serve l'ultimo a /mono/v1/roster
  const n = await avvia()
  try {
    const mac = creaSincronia({ deposito: memoria(), dispositivo: 'mac', config: { base: n.base, codice: n.codice } })
    const tel = creaSincronia({ deposito: memoria(), dispositivo: 'tel', config: { base: n.base, codice: n.codice } })
    mac.scrivi({ tipo: 'roster', filo: 'roster', testo: impacchetta({ monos: [m('m1', 'Aria')] as never, bracci: [] }), ts: 100 })
    await mac.giro(); await tel.giro()
    tel.scrivi({ tipo: 'roster', filo: 'roster', testo: impacchetta({ monos: [m('m1', 'Aria'), m('m2', 'Bruno')] as never, bracci: [b] }), ts: 200 })
    await tel.giro(); await mac.giro()
    const letto = await (await fetch(`${n.base}/mono/v1/roster`, { headers: { Authorization: `Bearer ${n.codice}` } })).json() as { ts: number; testo: string }
    assert.equal(letto.ts, 200)
    assert.deepEqual(leggiRoster(letto.testo)!.monos.map((x) => x.nome), ['Aria', 'Bruno'])
    assert.deepEqual(ultimoRoster(mac.tutti())!.roster.bracci.map((x) => x.nome), ['Gru'])   // anche il desktop lo ha ricevuto
  } finally { await n.chiudi() }
})
