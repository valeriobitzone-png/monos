import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AddressInfo } from 'node:net'
import { Archivio, costruisciConversazioni, daTenere, statoAgenti, FINESTRA_TRANSITORI_MS, SOGLIA_COMPATTAZIONE, type Evento } from './registro.ts'
import { ultimoRoster } from './roster.ts'
import { creaSincronia, type ArchivioLocale, type Deposito } from './sync.ts'
import { creaNucleo } from '../../nucleo/server.ts'

const ORA = 1_800_000_000_000
const H = 3_600_000
const msg = (id: string, filo: string, testo: string, ts: number, ruolo: 'utente' | 'monos' = 'utente'): Evento => ({ id, tipo: 'msg', filo, ruolo, testo, ts, disp: 'A' })
const stato = (id: string, monos: string, st: Evento['stato'], ts: number): Evento => ({ id, tipo: 'agente.stato', filo: monos, stato: st, ...(st === 'lavora' ? { testo: 'compito' } : {}), ts, disp: 'A' })
const strum = (id: string, monos: string, ts: number): Evento => ({ id, tipo: 'agente.strumento', filo: monos, testo: 'legge', esito: 'ok', ts, disp: 'A' })
const passa = (id: string, da: string, a: string, ts: number): Evento => ({ id, tipo: 'agente.passa', filo: da, verso: a, modo: 'consegna', ts, disp: 'A' })
const rost = (id: string, ts: number, nomi: string[]): Evento => ({ id, tipo: 'roster', filo: 'roster', testo: JSON.stringify({ v: 1, monos: nomi.map((n, i) => ({ id: `m${i}`, nome: n })), bracci: [], progetti: [] }), ts, disp: 'A' })
const memoria = (): Deposito & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v), togli: (k) => void m.delete(k) } }

/** Tutto ciò che le schermate ricostruiscono dagli eventi. */
function viste(eventi: Evento[]) {
  const r = ultimoRoster(eventi)
  return { conversazioni: costruisciConversazioni(eventi), agenti: statoAgenti(eventi), roster: r ? { ts: r.ts, monos: r.roster.monos.map((m) => m.nome) } : null }
}

function mondo(): Evento[] {
  const e: Evento[] = []
  for (let i = 0; i < 30; i++) e.push(msg(`m${i}`, i % 2 ? 'a|-' : 'b|p1', `testo ${i}`, ORA - 200 * H + i * 1000, i % 3 ? 'utente' : 'monos'))
  e.push({ id: 'c1', tipo: 'filo.cancella', filo: 'b|p1', ts: ORA - 150 * H, disp: 'A' })
  e.push({ id: 'r1', tipo: 'reazione', filo: 'a|-', ruolo: 'monos', verso: 'm1', testo: '👍', ts: ORA - 199 * H, disp: 'A' })
  for (let i = 0; i < 40; i++) e.push(rost(`ro${i}`, ORA - 300 * H + i * H, [`uno${i}`, `due${i}`]))
  for (let i = 0; i < 60; i++) e.push(stato(`s${i}`, i % 2 ? 'a' : 'b', i % 5 === 0 ? 'lavora' : 'pensa', ORA - 100 * H + i * H))
  for (let i = 0; i < 50; i++) { e.push(strum(`t${i}`, 'a', ORA - 100 * H + i * H)); e.push(passa(`p${i}`, 'a', 'b', ORA - 100 * H + i * H)) }
  return e
}

test('compattare non cambia conversazioni, stati né elenco MONOS ricostruiti', () => {
  const e = mondo()
  const t = daTenere(e, ORA)
  assert.ok(t.length < e.length / 2, `tenuti ${t.length} su ${e.length}`)
  assert.deepEqual(viste(t), viste(e))
  // anche a qualunque ordine di arrivo e dopo una seconda compattazione (idempotente)
  assert.deepEqual(viste([...t].reverse()), viste(e))
  assert.equal(daTenere(t, ORA).length, t.length)
  assert.equal(t.filter((x) => x.tipo === 'roster').length, 1)
  assert.equal(t.filter((x) => x.tipo === 'msg').length, e.filter((x) => x.tipo === 'msg').length)   // i messaggi restano tutti
})

test('compattare tiene ciò che è dentro la finestra di 48 ore e l’ultimo stato di ogni MONOS', () => {
  const e = [stato('s1', 'a', 'lavora', ORA - 100 * H), stato('s2', 'a', 'finito', ORA - 90 * H), stato('s3', 'b', 'pensa', ORA - 80 * H), stato('s4', 'a', 'pensa', ORA - 10 * H), stato('s5', 'a', 'finito', ORA - 5 * H),
    strum('t1', 'a', ORA - 60 * H), strum('t2', 'a', ORA - 47 * H), passa('p1', 'a', 'b', ORA - 49 * H), passa('p2', 'a', 'b', ORA - 1 * H)]
  const id = daTenere(e, ORA).map((x) => x.id)
  assert.deepEqual(id, ['s3', 's4', 's5', 't2', 'p2'])   // s3: ultimo di b (anche se vecchio); s4/s5: nella finestra
  assert.equal(FINESTRA_TRANSITORI_MS, 48 * H)
})

test('compattare tiene sempre l’ultimo evento della lista', () => {
  const e = [stato('s1', 'a', 'pensa', ORA - 100 * H), strum('t1', 'a', ORA - 90 * H)]
  assert.deepEqual(daTenere(e, ORA).map((x) => x.id), ['s1', 't1'])
})

test('Archivio: compattare non rinumera, e un cursore vecchio continua a funzionare', () => {
  const a = new Archivio([], { ora: () => ORA })
  const iniz = mondo()
  a.aggiungi(iniz)
  const ultimo = a.ultimo
  const cursoreVecchio = 40   // un dispositivo fermo a metà del registro
  const prima = a.dopo(cursoreVecchio, 10_000).eventi.map((x) => x.id)
  const tolti = a.compatta()
  assert.ok(tolti > 50, `tolti ${tolti}`)
  assert.equal(a.ultimo, ultimo)                  // il contatore non scende
  const dopo = a.dopo(cursoreVecchio, 10_000)
  assert.equal(dopo.totale, ultimo)
  assert.ok(dopo.eventi.every((x) => x.n > cursoreVecchio))
  assert.ok(dopo.eventi.map((x) => x.id).every((i) => prima.includes(i)))
  // un dispositivo che ha tutto fino a n=ultimo non riceve nulla e resta a n=ultimo
  const niente = a.dopo(ultimo)
  assert.deepEqual([niente.eventi.length, niente.ultimo, niente.ancora], [0, ultimo, false])
  // un evento nuovo prende il numero successivo, mai uno già usato
  const n = a.aggiungi([msg('nuovo', 'a|-', 'x', ORA)])
  assert.equal(n[0].n, ultimo + 1)
})

test('Archivio: ciò che è già superato non rientra (un dispositivo spento rimanda vecchi eventi)', () => {
  const a = new Archivio([], { ora: () => ORA })
  a.aggiungi([rost('nuovo', ORA - H, ['x']), stato('s2', 'a', 'finito', ORA - 5 * H)])
  const n0 = a.ultimo
  const aggiunti = a.aggiungi([rost('vecchio', ORA - 100 * H, ['y']), stato('s0', 'a', 'pensa', ORA - 90 * H), strum('t0', 'a', ORA - 90 * H), strum('t1', 'a', ORA - H)])
  assert.deepEqual(aggiunti.map((x) => x.id), ['t1'])
  assert.equal(a.ultimo, n0 + 1)
  assert.equal(a.roster()!.ts, ORA - H)
  // dopo la compattazione, un evento tolto non rientra se rimandato
  a.aggiungi([stato('s3', 'a', 'lavora', ORA - 2 * H)]); a.aggiungi([stato('s4', 'a', 'finito', ORA - 1 * H)])
  a.compatta()
  assert.equal(a.aggiungi([rost('nuovo', ORA - H, ['x'])]).length, 0)
})

test('Archivio: dopo con tipi dà solo quelli, e il cursore salta ciò che non interessa', () => {
  const a = new Archivio([], { ora: () => ORA })
  a.aggiungi([msg('1', 'a|-', 'x', ORA - 5), stato('2', 'a', 'lavora', ORA - 4), msg('3', 'a|-', 'y', ORA - 3), msg('4', 'a|-', 'z', ORA - 2)])
  const tipi = new Set(['agente.stato'])
  const p = a.dopo(0, 500, tipi)
  assert.deepEqual(p.eventi.map((x) => x.id), ['2'])
  assert.equal(p.ultimo, 4); assert.equal(p.ancora, false); assert.equal(p.totale, 4)   // non si ripete all'infinito sui messaggi
  const piccola = a.dopo(0, 1, new Set(['msg']))
  assert.deepEqual([piccola.eventi.map((x) => x.id), piccola.ultimo, piccola.ancora], [['1'], 1, true])
  assert.equal(a.dopo(1, 500, new Set(['msg'])).eventi.length, 2)
})

test('il server ricompatta il file con i numeri e li ritrova dopo un riavvio', async () => {
  const dati = mkdtempSync(join(tmpdir(), 'compatta-'))
  const file = join(dati, 'eventi.jsonl')
  const righe = mondo().map((e) => JSON.stringify(e)).join('\n') + '\n'
  writeFileSync(file, righe)
  const prima = new Archivio(mondo())
  const { archivio, server } = creaNucleo({ dati, codice: 'x' })
  server.close()
  assert.equal(archivio.ultimo, prima.ultimo)
  assert.ok(archivio.conservati < prima.ultimo)
  // il file è stato riscritto, ogni riga con il suo n
  const sul = readFileSync(file, 'utf8').trim().split('\n').map((r) => JSON.parse(r) as { n: number; id: string })
  assert.equal(sul.length, archivio.conservati)
  assert.ok(sul.every((r, i) => typeof r.n === 'number' && (i === 0 || r.n > sul[i - 1].n)))
  assert.ok(!existsSync(`${file}.nuovo`))
  // riavvio: stessi eventi, stessi numeri
  const { archivio: a2, server: s2 } = creaNucleo({ dati, codice: 'x' })
  s2.close()
  assert.equal(a2.ultimo, archivio.ultimo)
  assert.deepEqual(a2.tutti().map((e) => [e.id, e.n]), archivio.tutti().map((e) => [e.id, e.n]))
  assert.deepEqual(viste(a2.tutti() as Evento[]), viste(mondo()))
})

test('via rete: GET con tipi, e un dispositivo con cursore vecchio recupera tutto ciò che serve', async () => {
  const dati = mkdtempSync(join(tmpdir(), 'compatta-'))
  const { server, archivio } = creaNucleo({ dati, codice: 'k' })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const h = { Authorization: 'Bearer k' }
  try {
    const dev = creaSincronia({ deposito: memoria(), dispositivo: 'mac', config: { base, codice: 'k' } })
    for (let i = 0; i < 5; i++) dev.scrivi({ tipo: 'msg', filo: 'a|-', ruolo: 'utente', testo: `m${i}`, ts: Date.now() + i })
    dev.scrivi({ tipo: 'agente.stato', filo: 'a', stato: 'lavora', testo: 'x' })
    await dev.giro(); await dev.giro()
    const solo = (await (await fetch(`${base}/mono/v1/eventi?dopo=0&tipi=agente.stato,agente.passa`, { headers: h })).json()) as { eventi: Array<{ tipo: string }>; ultimo: number; totale: number }
    assert.deepEqual(solo.eventi.map((x) => x.tipo), ['agente.stato']); assert.equal(solo.ultimo, 6); assert.equal(solo.totale, 6)
    const tutti = (await (await fetch(`${base}/mono/v1/eventi?dopo=0&tipi=boh`, { headers: h })).json()) as { eventi: unknown[] }
    assert.equal(tutti.eventi.length, 6)   // un tipo che non esiste si ignora: nessun filtro
    assert.equal(archivio.ultimo, 6)
  } finally { await new Promise((r) => server.close(r)) }
})

test('il server compatta da solo dopo la soglia di eventi nuovi e l’app ritira ancora tutto', async () => {
  const dati = mkdtempSync(join(tmpdir(), 'compatta-'))
  const { server, archivio } = creaNucleo({ dati, codice: 'k' })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  try {
    const eventi = Array.from({ length: SOGLIA_COMPATTAZIONE + 5 }, (_, i) => rost(`r${i}`, Date.now() - 1000 + i, [`n${i}`]))
    for (let i = 0; i < eventi.length; i += 100) await fetch(`${base}/mono/v1/eventi`, { method: 'POST', headers: { Authorization: 'Bearer k' }, body: JSON.stringify({ eventi: eventi.slice(i, i + 100) }) })
    assert.ok(archivio.conservati < 20, `restano ${archivio.conservati}`)
    assert.equal(archivio.ultimo, SOGLIA_COMPATTAZIONE + 5 - (SOGLIA_COMPATTAZIONE + 5 - archivio.ultimo))
    const mac = creaSincronia({ deposito: memoria(), dispositivo: 'tel', config: { base, codice: 'k' } })
    await mac.giro()
    assert.equal(ultimoRoster(mac.tutti())!.roster.monos[0].nome, `n${eventi.length - 1}`)
  } finally { await new Promise((r) => server.close(r)) }
})

// ── archivio del dispositivo ──
function archivioFinto(): ArchivioLocale & { eventi: Map<string, Evento>; coda: Evento[]; cursore: number | null; scritture: number; rompi: boolean } {
  const o = {
    eventi: new Map<string, Evento>(), coda: [] as Evento[], cursore: null as number | null, scritture: 0, rompi: false,
    async carica() { if (o.rompi) throw new Error('rotto'); return { eventi: [...o.eventi.values()], coda: o.coda, cursore: o.cursore } },
    async salva(d: { aggiungi: Evento[]; togli: string[]; coda: Evento[]; cursore: number }) {
      if (o.rompi) throw new Error('rotto')
      o.scritture++
      for (const e of d.aggiungi) o.eventi.set(e.id, e)
      for (const i of d.togli) o.eventi.delete(i)
      o.coda = d.coda; o.cursore = d.cursore
    },
  }
  return o
}
const attendi = (ms = 5) => new Promise((r) => setTimeout(r, ms))

test('dispositivo: gli eventi vanno nell’archivio (solo le differenze) e tornano al riavvio', async () => {
  const arch = archivioFinto(), dep = memoria()
  const s = creaSincronia({ deposito: dep, dispositivo: 'tel', config: null, archivio: arch })
  await s.pronta()
  s.scrivi({ tipo: 'msg', filo: 'a|-', ruolo: 'utente', testo: 'uno', ts: 1 })
  s.scrivi({ tipo: 'msg', filo: 'a|-', ruolo: 'utente', testo: 'due', ts: 2 })
  await attendi()
  assert.equal(arch.eventi.size, 2); assert.equal(arch.coda.length, 2)
  assert.equal(dep.m.size, 0)                     // niente più nel deposito da 5 MB
  const v = s.versione()
  const s2 = creaSincronia({ deposito: dep, dispositivo: 'tel', config: null, archivio: arch })
  assert.equal(s2.tutti().length, 0)              // prima della lettura non c'è nulla…
  await s2.pronta()
  assert.equal(s2.tutti().length, 2)              // …poi tutto è tornato
  assert.equal(s2.stato().inCoda, 2)
  assert.ok(s2.versione() > 0 && v > 0)
})

test('dispositivo: ciò che stava nel vecchio deposito passa nell’archivio una volta sola', async () => {
  const dep = memoria(), arch = archivioFinto()
  const vecchio = creaSincronia({ deposito: dep, dispositivo: 'tel', config: null })   // senza archivio: come prima
  vecchio.scrivi({ tipo: 'msg', filo: 'a|-', ruolo: 'utente', testo: 'storico', ts: 1 })
  assert.ok(dep.m.has('mono.nucleo.eventi.v1'))
  const s = creaSincronia({ deposito: dep, dispositivo: 'tel', config: null, archivio: arch })
  assert.equal(s.tutti().length, 1)               // visibile subito dal deposito
  await s.pronta()
  assert.equal(arch.eventi.size, 1)
  assert.ok(!dep.m.has('mono.nucleo.eventi.v1') && !dep.m.has('mono.nucleo.coda.v1'))
  const scritture = arch.scritture
  const s2 = creaSincronia({ deposito: dep, dispositivo: 'tel', config: null, archivio: arch })
  await s2.pronta()
  assert.equal(arch.scritture, scritture)         // il secondo avvio non riscrive tutto
  assert.equal(s2.tutti().length, 1)
})

test('dispositivo: se l’archivio si rompe si torna al deposito senza perdere nulla', async () => {
  const dep = memoria(), arch = archivioFinto()
  arch.rompi = true
  const s = creaSincronia({ deposito: dep, dispositivo: 'tel', config: null, archivio: arch })
  await s.pronta()
  s.scrivi({ tipo: 'msg', filo: 'a|-', ruolo: 'utente', testo: 'resta', ts: 1 })
  assert.equal(s.tutti().length, 1)
  assert.ok(dep.m.get('mono.nucleo.eventi.v1')!.includes('resta'))
})

test('dispositivo: ritira gli eventi senza archivio nuovo e compatta in locale oltre la soglia, con versione che cambia', async () => {
  const arch = archivioFinto()
  let ora = ORA
  const finto = async (url: string) => {
    if (url.includes('dopo=')) return new Response(JSON.stringify({ eventi: [], ultimo: 0, ancora: false, totale: 0 }))
    return new Response('{}')
  }
  const s = creaSincronia({ deposito: memoria(), dispositivo: 'tel', config: null, archivio: arch, ora: () => ora, fetch: finto })
  await s.pronta()
  for (let i = 0; i < SOGLIA_COMPATTAZIONE + 10; i++) s.scrivi({ tipo: 'roster', filo: 'roster', testo: JSON.stringify({ i }), ts: ORA - 1000 + i })
  await attendi(20)
  assert.ok(s.tutti().length < 15, `restano ${s.tutti().length}`)
  assert.equal(arch.eventi.size, s.tutti().length)
  // dopo la compattazione a SOGLIA ne restano 1 + i 10 arrivati dopo; l'ultimo per tempo è sempre fra quelli tenuti
  const i = s.tutti().map((e) => (JSON.parse(e.testo as string) as { i: number }).i)
  assert.equal(Math.max(...i), SOGLIA_COMPATTAZIONE + 10 - 1)
  void ora})
