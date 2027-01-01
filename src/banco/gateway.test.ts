import test from 'node:test'
import assert from 'node:assert/strict'
import { Gateway, meshy, chiaveCache, validaUscita, ErroreGateway, type Fetch } from './gateway.ts'

interface Chiamata { url: string; method: string; auth: string; body: unknown }
/** Server Meshy finto: registra le chiamate e risponde come da API documentata. Non è il servizio vero. */
function finto(opz: { stati?: string[]; errore?: number; rete?: boolean; chiaveBuona?: string } = {}) {
  const chiamate: Chiamata[] = []
  let n = 0, poll = 0
  const f: Fetch = async (url, init) => {
    const auth = init?.headers?.Authorization ?? ''
    chiamate.push({ url, method: init?.method ?? 'GET', auth, body: init?.body ? JSON.parse(init.body) : null })
    if (opz.rete) throw new Error('ECONNRESET')
    const res = (status: number, corpo: unknown) => ({ ok: status < 400, status, json: async () => corpo })
    if (opz.chiaveBuona && auth !== `Bearer ${opz.chiaveBuona}`) return res(401, { message: 'Unauthorized' })
    if (opz.errore) return res(opz.errore, { message: 'boom' })
    if (url.endsWith('/v1/balance')) return res(200, { balance: 120 })
    if (init?.method === 'POST') return res(200, { result: `task-${++n}` })
    if (init?.method === 'DELETE') return res(200, {})
    if (url.includes('/v2/text-to-3d/')) {
      const s = (opz.stati ?? ['SUCCEEDED'])[Math.min(poll++, (opz.stati ?? ['SUCCEEDED']).length - 1)]
      return res(200, { status: s, progress: s === 'SUCCEEDED' ? 100 : 40, model_urls: s === 'SUCCEEDED' ? { glb: 'https://assets.example/m.glb' } : {}, task_error: s === 'FAILED' ? { message: 'bad prompt' } : undefined })
    }
    return res(404, { message: 'not found' })
  }
  return { f, chiamate }
}
const gw = (f: Fetch, chiave: string | null = 'msy_test') => new Gateway({ fetch: f, chiave: () => chiave, ora: () => 1, pausa: async () => {} })
const R = { tipo: 'testo' as const, contenuto: 'una staffa a L' }

test('senza conferma NON parte nessuna chiamata a pagamento; la stima dice "sconosciuto"', async () => {
  const { f, chiamate } = finto()
  const g = gw(f)
  const r = await g.genera('meshy', R, false)
  assert.equal(r.avviata, false)
  if (!r.avviata) assert.equal(r.stima.crediti, 'sconosciuto')
  assert.equal(chiamate.length, 0)
  assert.equal(g.audit.at(-1)!.esito, 'rifiutata')
})

test('con conferma: richiesta Meshy con Bearer, preview, formati; cache evita il doppio addebito', async () => {
  const { f, chiamate } = finto()
  const g = gw(f)
  const a = await g.genera('meshy', R, true)
  assert.ok(a.avviata && !a.daCache)
  assert.equal(chiamate.length, 1)
  assert.equal(chiamate[0]!.url, 'https://api.meshy.ai/openapi/v2/text-to-3d')
  assert.equal(chiamate[0]!.auth, 'Bearer msy_test')
  assert.deepEqual((chiamate[0]!.body as Record<string, unknown>).mode, 'preview')
  const b = await g.genera('meshy', R, true)
  assert.ok(b.avviata && b.daCache)
  assert.equal(chiamate.length, 1, 'nessuna seconda chiamata')
  assert.notEqual(chiaveCache('meshy', R), chiaveCache('meshy', { ...R, contenuto: 'altro' }))
})

test('raffina richiede l\'id dell\'anteprima; immagine usa image-to-3d', async () => {
  const { f, chiamate } = finto()
  const g = gw(f)
  await assert.rejects(() => g.genera('meshy', { tipo: 'testo', contenuto: 'metallo', fase: 'raffina' }, true), /anteprima/)
  await g.genera('meshy', { tipo: 'testo', contenuto: 'metallo', fase: 'raffina', daTask: 'task-1' }, true)
  assert.equal((chiamate.at(-1)!.body as Record<string, unknown>).mode, 'refine')
  await g.genera('meshy', { tipo: 'immagine', contenuto: 'https://x.example/a.png' }, true)
  assert.equal(chiamate.at(-1)!.url, 'https://api.meshy.ai/openapi/v1/image-to-3d')
})

test('attesa: in coda → in corso → riuscito; i file escono con i formati dichiarati', async () => {
  const { f } = finto({ stati: ['PENDING', 'IN_PROGRESS', 'SUCCEEDED'] })
  const g = gw(f)
  const t = await g.attendi('meshy', 'task-1')
  assert.equal(t.stato, 'riuscito')
  assert.equal(t.uscite.glb, 'https://assets.example/m.glb')
  const v = validaUscita(t)
  assert.ok(v.ok && v.avvisi.some((x) => /non è geometria CAD/.test(x)))
  assert.ok(!validaUscita(t, 'stl').ok, 'formato non prodotto')
})

test('attesa con tetto: non gira all\'infinito', async () => {
  const { f, chiamate } = finto({ stati: ['IN_PROGRESS'] })
  const t = await gw(f).attendi('meshy', 'task-1', { controlli: 4 })
  assert.equal(t.stato, 'in-corso')
  assert.equal(chiamate.length, 4)
})

test('task fallito: errore del servizio riportato, validazione negata', async () => {
  const { f } = finto({ stati: ['FAILED'] })
  const t = await gw(f).stato('meshy', 'task-1')
  assert.equal(t.stato, 'fallito'); assert.equal(t.errore, 'bad prompt')
  assert.ok(!validaUscita(t).ok)
})

test('errori: senza chiave, chiave rifiutata, crediti, limite, rete (riprovabile o no)', async () => {
  await assert.rejects(() => gw(finto().f, null).genera('meshy', R, true), (e: ErroreGateway) => e.dettaglio.codice === 'senza-chiave')
  await assert.rejects(() => gw(finto({ chiaveBuona: 'altra' }).f).genera('meshy', R, true), (e: ErroreGateway) => e.dettaglio.codice === 'chiave-rifiutata' && !e.dettaglio.riprovabile)
  await assert.rejects(() => gw(finto({ errore: 402 }).f).genera('meshy', R, true), (e: ErroreGateway) => e.dettaglio.codice === 'crediti-esauriti')
  await assert.rejects(() => gw(finto({ errore: 429 }).f).genera('meshy', R, true), (e: ErroreGateway) => e.dettaglio.codice === 'limite-richieste' && e.dettaglio.riprovabile)
  await assert.rejects(() => gw(finto({ rete: true }).f).genera('meshy', R, true), (e: ErroreGateway) => e.dettaglio.codice === 'rete' && e.dettaglio.riprovabile)
})

test('dopo un errore di rete NON si registra in cache: il nuovo tentativo parte davvero', async () => {
  const g1 = gw(finto({ rete: true }).f)
  await assert.rejects(() => g1.genera('meshy', R, true))
  assert.equal(g1.audit.at(-1)!.esito, 'errore')
})

test('verifica chiave e saldo; elenco onesto: i non verificati non fingono', async () => {
  const g = gw(finto().f)
  assert.deepEqual(await g.verifica('meshy'), { valida: true, saldo: 120 })
  const e = g.elenco()
  assert.equal(e.find((x) => x.id === 'meshy')!.stato, 'chiave-presente')
  assert.ok(e.filter((x) => x.id !== 'meshy').every((x) => x.stato === 'non-verificato'))
  assert.equal(gw(finto().f, null).elenco()[0]!.stato, 'senza-chiave')
})

test('annulla chiama DELETE; la chiave non compare mai nell\'audit', async () => {
  const { f, chiamate } = finto()
  const g = gw(f)
  await g.annulla('meshy', 'task-9')
  assert.equal(chiamate.at(-1)!.method, 'DELETE')
  assert.ok(!JSON.stringify(g.audit).includes('msy_test'))
})

test('input vuoto e fornitore sconosciuto sono rifiutati', async () => {
  const g = gw(finto().f)
  await assert.rejects(() => g.genera('meshy', { tipo: 'testo', contenuto: '  ' }, true), /vuoto/)
  await assert.rejects(() => g.genera('boh', R, true), /sconosciuto/)
  assert.equal(meshy.capacita().gratuito, false)
})

test('ripresa dopo riavvio: un task già avviato non riparte e non spende altri crediti', async () => {
  const chiamate: string[] = []
  const f: Fetch = async (url, init) => { chiamate.push(`${init?.method ?? 'GET'} ${url}`); return { ok: true, status: 200, json: async () => ({ result: 'task-9' }) } }
  const g1 = new Gateway({ fetch: f, chiave: () => 'K' })
  const r1 = await g1.genera('meshy', { tipo: 'testo', contenuto: 'una staffa', formati: ['glb'] }, true)
  assert.ok(r1.avviata && !r1.daCache)
  const salvato = JSON.parse(JSON.stringify(g1.esporta()))
  assert.ok(!JSON.stringify(salvato).includes('una staffa') && !JSON.stringify(salvato).includes('"K"'))
  const g2 = new Gateway({ fetch: f, chiave: () => 'K' })   // riavvio: oggetto nuovo
  assert.equal(g2.importa(salvato), 1)
  const r2 = await g2.genera('meshy', { tipo: 'testo', contenuto: 'una staffa', formati: ['glb'] }, true)
  assert.ok(r2.avviata && r2.daCache && r2.task === 'task-9')
  assert.equal(chiamate.filter((c) => c.startsWith('POST')).length, 1)
  assert.equal(g2.importa('rotto'), 0); assert.equal(g2.importa({ x: { task: 5 } }), 0)
})
