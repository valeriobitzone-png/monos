import test from 'node:test'
import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { creaSincronia, type Deposito } from './sync.ts'
import { creaNucleo } from '../../nucleo/server.ts'
import type { Evento } from './registro.ts'

const memoria = (): Deposito => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) } }
const msg = (id: string, testo: string, ts = Date.now()): Evento => ({ id, tipo: 'msg', filo: 'a|-', ruolo: 'utente', testo, ts, disp: 'X' })
const stato = (id: string): Evento => ({ id, tipo: 'agente.stato', filo: 'a', stato: 'lavora', testo: 'x', ts: Date.now(), disp: 'X' })
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function avvia() {
  const { server, archivio } = creaNucleo({ codice: 'k' })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const h = { Authorization: 'Bearer k' }
  const post = (eventi: Evento[]) => fetch(`${base}/mono/v1/eventi`, { method: 'POST', headers: h, body: JSON.stringify({ eventi }) })
  return { base, h, post, archivio, chiudi: () => new Promise<void>((r) => { server.closeAllConnections(); server.close(() => r()) }) }
}

test('attesa lunga: la richiesta resta aperta finché arriva un evento, poi risponde subito', async () => {
  const n = await avvia()
  try {
    const t0 = Date.now()
    const attesa = fetch(`${n.base}/mono/v1/eventi?dopo=0&attendi=20`, { headers: n.h }).then((r) => r.json()) as Promise<{ eventi: Array<{ id: string }>; lunga: boolean; ultimo: number }>
    await pausa(150)
    await n.post([msg('1', 'ciao')])
    const j = await attesa
    assert.deepEqual(j.eventi.map((e) => e.id), ['1']); assert.equal(j.lunga, true); assert.equal(j.ultimo, 1)
    assert.ok(Date.now() - t0 < 1500, `risposto dopo ${Date.now() - t0} ms`)
  } finally { await n.chiudi() }
})

test('attesa lunga: se c’è già qualcosa risponde subito; senza `attendi` non aspetta mai; scade con risposta vuota', async () => {
  const n = await avvia()
  try {
    await n.post([msg('1', 'uno')])
    let t = Date.now()
    assert.equal(((await (await fetch(`${n.base}/mono/v1/eventi?dopo=0&attendi=20`, { headers: n.h })).json()) as { eventi: unknown[] }).eventi.length, 1)
    assert.ok(Date.now() - t < 500)
    t = Date.now()
    const vuoto = (await (await fetch(`${n.base}/mono/v1/eventi?dopo=1`, { headers: n.h })).json()) as { eventi: unknown[]; lunga: boolean }
    assert.equal(vuoto.eventi.length, 0); assert.ok(Date.now() - t < 500)
    // scadenza: 1 secondo
    t = Date.now()
    const scaduta = (await (await fetch(`${n.base}/mono/v1/eventi?dopo=1&attendi=1`, { headers: n.h })).json()) as { eventi: unknown[]; ultimo: number; totale: number }
    assert.equal(scaduta.eventi.length, 0); assert.equal(scaduta.totale, 1)
    assert.ok(Date.now() - t >= 900 && Date.now() - t < 2500, `scaduta dopo ${Date.now() - t} ms`)
    // un cursore più avanti del custode (azzerato) non aspetta: si deve accorgere subito del reset
    t = Date.now()
    const avanti = (await (await fetch(`${n.base}/mono/v1/eventi?dopo=50&attendi=20`, { headers: n.h })).json()) as { totale: number }
    assert.equal(avanti.totale, 1); assert.ok(Date.now() - t < 500)
  } finally { await n.chiudi() }
})

test('attesa lunga con tipi: gli eventi di altri tipi non svegliano', async () => {
  const n = await avvia()
  try {
    const t0 = Date.now()
    const attesa = fetch(`${n.base}/mono/v1/eventi?dopo=0&attendi=20&tipi=agente.stato`, { headers: n.h }).then((r) => r.json()) as Promise<{ eventi: Array<{ tipo: string }>; ultimo: number }>
    await pausa(100)
    await n.post([msg('1', 'non interessa')])
    await pausa(300)
    let finito = false; void attesa.then(() => { finito = true })
    await pausa(50)
    assert.equal(finito, false)                     // ancora in attesa dopo un messaggio
    await n.post([stato('2')])
    const j = await attesa
    assert.deepEqual(j.eventi.map((e) => e.tipo), ['agente.stato']); assert.equal(j.ultimo, 2)
    assert.ok(Date.now() - t0 < 2000)
  } finally { await n.chiudi() }
})

test('due dispositivi con il ciclo ad attesa lunga si vedono subito, senza aspettare il giro a tempo', async () => {
  const n = await avvia()
  const a = creaSincronia({ deposito: memoria(), dispositivo: 'mac', config: { base: n.base, codice: 'k' } })
  const b = creaSincronia({ deposito: memoria(), dispositivo: 'tel', config: { base: n.base, codice: 'k' } })
  try {
    a.avvia(5000); b.avvia(5000)                    // giro a tempo lunghissimo: se funziona è per l'attesa lunga
    await pausa(300)
    const t0 = Date.now()
    a.scrivi({ tipo: 'msg', filo: 'm|-', ruolo: 'utente', testo: 'dal Mac', ts: 1 })
    while (!b.tutti().some((e) => e.testo === 'dal Mac') && Date.now() - t0 < 3000) await pausa(20)
    assert.ok(b.tutti().some((e) => e.testo === 'dal Mac'), 'il telefono non l’ha ricevuto')
    assert.ok(Date.now() - t0 < 1000, `ricevuto dopo ${Date.now() - t0} ms`)
    // e anche al contrario, mentre l'attesa di `a` è aperta
    const t1 = Date.now()
    b.scrivi({ tipo: 'msg', filo: 'm|-', ruolo: 'monos', testo: 'dal telefono', ts: 2 })
    while (!a.tutti().some((e) => e.testo === 'dal telefono') && Date.now() - t1 < 3000) await pausa(20)
    assert.ok(Date.now() - t1 < 1000)
    assert.equal(a.stato().collegato, true); assert.equal(a.stato().inCoda, 0)
  } finally { a.ferma(); b.ferma(); await n.chiudi() }
})

test('con un custode senza attese lunghe (vecchio) si torna ai giri a tempo, senza martellare', async () => {
  let richieste = 0
  const vecchio = async (u: string) => { if (u.includes('dopo=')) { richieste++; return new Response(JSON.stringify({ eventi: [], ultimo: 0, ancora: false, totale: 0 })) } return new Response('{}') }
  const s = creaSincronia({ deposito: memoria(), dispositivo: 'x', config: { base: 'http://x', codice: 'k' }, fetch: vecchio })
  s.avvia(200)
  await pausa(700)
  s.ferma()
  assert.ok(richieste >= 2 && richieste <= 6, `richieste: ${richieste}`)   // ~ una ogni 200 ms, non un ciclo senza pause
  await pausa(300)
  const dopoFerma = richieste
  await pausa(400)
  assert.equal(richieste, dopoFerma)                                          // fermato davvero
})

test('ferma() interrompe un’attesa lunga in corso senza segnare un errore', async () => {
  const n = await avvia()
  const s = creaSincronia({ deposito: memoria(), dispositivo: 'x', config: { base: n.base, codice: 'k' } })
  try {
    s.avvia(5000)
    await pausa(300)
    assert.equal(s.stato().collegato, true)
    s.ferma()
    await pausa(100)
    assert.equal(s.stato().errore, ''); assert.equal(s.stato().collegato, true)
  } finally { s.ferma(); await n.chiudi() }
})
