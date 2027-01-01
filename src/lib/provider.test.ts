import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SERVIZI, servizio, puntoDi, avvisoChiave, soloChat, provaPunto, chatPunto, coppiaPkce, urlLoginOpenRouter, loginPossibile, scambiaCodice, type Punto, type Evento } from './provider.ts'
import { puntoPerMonos, etichettaCollegamento, type Ambiente } from './collega.ts'
import { normalizza as normMonos, type Monos } from '../monos.ts'

const sse = (righe: string[]) => new Response(new ReadableStream({ start(c) { const e = new TextEncoder(); for (const r of righe) c.enqueue(e.encode(r + '\n')); c.close() } }), { status: 200 })
function finto(risposta: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const chiamate: { url: string; init?: RequestInit }[] = []
  globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => { chiamate.push({ url: String(u), init }); return risposta(String(u), init) }) as typeof fetch
  return chiamate
}
const raccogli = async (g: AsyncGenerator<Evento>) => { const o: Evento[] = []; for await (const e of g) o.push(e); return o }
const P = (id: string, chiave = 'k'): Punto => { const r = puntoDi(servizio(id as never)!, chiave, 'https://x.example'); assert.ok(r.ok); return r.punto }

test('ci sono i servizi attesi e ognuno ha una pagina per creare la chiave (tranne «altro»)', () => {
  assert.deepEqual(SERVIZI.map((s) => s.id), ['anthropic', 'openai', 'gemini', 'openrouter', 'xai', 'deepseek', 'moonshot', 'qwen', 'mistral', 'groq', 'together', 'fireworks', 'cerebras', 'nvidia', 'huggingface', 'deepinfra', 'sambanova', 'cohere', 'vercel', 'altro'])
  for (const s of SERVIZI.filter((x) => x.id !== 'altro')) assert.match(s.paginaChiavi, /^https:\/\//)
})
test('puntoDi: senza chiave no; «altro» chiede un indirizzo valido', () => {
  assert.equal(puntoDi(servizio('openai')!, '  ').ok, false)
  assert.equal(puntoDi(servizio('altro')!, 'k', '').ok, false)
  assert.equal(puntoDi(servizio('altro')!, 'k', 'http://esempio.com').ok, false)
  assert.equal(puntoDi(servizio('altro')!, 'k', 'https://api.esempio.com/').ok, true)
})
test('avvisoChiave avvisa ma non blocca', () => {
  assert.match(avvisoChiave(servizio('anthropic')!, 'abc'), /sk-ant-/)
  assert.equal(avvisoChiave(servizio('anthropic')!, 'sk-ant-xyz'), '')
  assert.match(avvisoChiave(servizio('openai')!, 'sk- a'), /spazi/)
})
test('soloChat toglie embedding, voce e immagini', () => {
  assert.deepEqual(soloChat(['gpt-5', 'text-embedding-3', 'whisper-1', 'gpt-image-1', 'o4']), ['gpt-5', 'o4'])
  assert.deepEqual(soloChat(['whisper-1']), ['whisper-1'])
})
test('provaPunto: openai usa Bearer, anthropic usa x-api-key; legge i modelli', async () => {
  let c = finto(() => Response.json({ data: [{ id: 'gpt-5' }, { id: 'text-embedding-3' }] }))
  const a = await provaPunto(P('openai', 'sk-1'))
  assert.deepEqual(a, { ok: true, modelli: ['gpt-5'] })
  assert.equal(c[0].url, 'https://api.openai.com/v1/models')
  assert.equal((c[0].init?.headers as Record<string, string>).Authorization, 'Bearer sk-1')
  c = finto(() => Response.json({ data: [{ id: 'claude-x' }] }))
  const b = await provaPunto(P('anthropic', 'sk-ant-1'))
  assert.equal(b.ok, true)
  assert.match(c[0].url, /api\.anthropic\.com\/v1\/models/)
  const h = c[0].init?.headers as Record<string, string>
  assert.equal(h['x-api-key'], 'sk-ant-1'); assert.equal(h['anthropic-version'], '2023-06-01'); assert.equal(h.Authorization, undefined)
})
test('provaPunto: gemini non ha /v1 e toglie «models/»', async () => {
  const c = finto(() => Response.json({ data: [{ id: 'models/gemini-x' }] }))
  const r = await provaPunto(P('gemini', 'AIza1'))
  assert.deepEqual(r, { ok: true, modelli: ['gemini-x'] })
  assert.equal(c[0].url, 'https://generativelanguage.googleapis.com/v1beta/openai/models')
})
test('provaPunto: chiave rifiutata, credito, rete', async () => {
  finto(() => new Response('{}', { status: 401 })); let r = await provaPunto(P('openai'))
  assert.ok(!r.ok && /non accetta la credenziale/.test(r.motivo))
  finto(() => new Response('{}', { status: 429 })); r = await provaPunto(P('openai'))
  assert.ok(!r.ok && /credito/.test(r.motivo))
  finto(() => { throw new TypeError('x') }); r = await provaPunto(P('openai'))
  assert.ok(!r.ok && /raggiungere/.test(r.motivo))
})
test('chat openai: testo, ragionamento e strumenti (una volta sola) dal flusso', async () => {
  const c = finto(() => sse([
    'data: {"choices":[{"delta":{"reasoning_content":"penso"}}]}',
    'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"name":"leggi_file"}}]}}]}',
    'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"{}"}}]}}]}',
    'data: {"choices":[{"delta":{"content":"Ciao"}}]}',
    'riga non dati', 'data: non json', 'data: [DONE]', 'data: {"choices":[{"delta":{"content":"MAI"}}]}',
  ]))
  const e = await raccogli(chatPunto(P('openai'), { modello: 'gpt-5', storia: [{ ruolo: 'utente', testo: 'hey' }], sistema: 'Sii breve', immagine: 'data:image/png;base64,AAA' }))
  assert.deepEqual(e, [{ t: 'ragiona', v: 'penso' }, { t: 'strumento', nome: 'leggi_file' }, { t: 'testo', v: 'Ciao' }])
  const corpo = JSON.parse(String(c[0].init?.body))
  assert.equal(corpo.messages[0].role, 'system')
  assert.equal(corpo.messages[1].content[1].image_url.url, 'data:image/png;base64,AAA')
  assert.equal(c[0].url, 'https://api.openai.com/v1/chat/completions')
})
test('chat anthropic: messages, sistema a parte, immagine base64, testo/pensiero/strumento', async () => {
  const c = finto(() => sse([
    'event: content_block_delta', 'data: {"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":"vediamo"}}',
    'data: {"type":"content_block_start","content_block":{"type":"tool_use","name":"cerca"}}',
    'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Eccomi"}}',
    'data: {"type":"message_stop"}', 'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"MAI"}}',
  ]))
  const e = await raccogli(chatPunto(P('anthropic', 'sk-ant-1'), { modello: 'claude-x', storia: [{ ruolo: 'utente', testo: 'hey' }], sistema: 'Sii breve', immagine: 'data:image/jpeg;base64,BBB' }))
  assert.deepEqual(e, [{ t: 'ragiona', v: 'vediamo' }, { t: 'strumento', nome: 'cerca' }, { t: 'testo', v: 'Eccomi' }])
  const corpo = JSON.parse(String(c[0].init?.body))
  assert.equal(corpo.system, 'Sii breve'); assert.equal(corpo.max_tokens, 4096)
  assert.deepEqual(corpo.messages[0].content[0], { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'BBB' } })
  assert.equal(c[0].url, 'https://api.anthropic.com/v1/messages')
})
test('chat: errore del servizio con dettaglio, errore a metà flusso', async () => {
  finto(() => Response.json({ error: { message: 'modello inesistente' } }, { status: 404 }))
  await assert.rejects(raccogli(chatPunto(P('openai'), { modello: 'x', storia: [{ ruolo: 'utente', testo: 'a' }] })), /404.*modello inesistente/)
  finto(() => sse(['data: {"type":"error","error":{"message":"sovraccarico"}}']))
  await assert.rejects(raccogli(chatPunto(P('anthropic'), { modello: 'x', storia: [{ ruolo: 'utente', testo: 'a' }] })), /sovraccarico/)
})
test('PKCE: sfida = SHA-256 del verificatore in base64url; url di login e scambio del codice', async () => {
  const { verificatore, sfida } = await coppiaPkce()
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verificatore)))
  assert.equal(sfida, btoa(String.fromCharCode(...h)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''))
  const u = new URL(urlLoginOpenRouter('http://127.0.0.1:47821/', sfida, 'st'))
  assert.equal(u.origin + u.pathname, 'https://openrouter.ai/auth')
  assert.equal(u.searchParams.get('code_challenge_method'), 'S256'); assert.equal(u.searchParams.get('state'), 'st')
  const c = finto(() => Response.json({ key: 'sk-or-v1-abc' }))
  assert.deepEqual(await scambiaCodice('cod', verificatore), { ok: true, chiave: 'sk-or-v1-abc' })
  assert.equal(JSON.parse(String(c[0].init?.body)).code_verifier, verificatore)
  finto(() => new Response('{}', { status: 400 }))
  assert.equal((await scambiaCodice('cod', verificatore)).ok, false)
})
test('loginPossibile: solo https o localhost', () => {
  assert.equal(loginPossibile('https://x.ts.net'), true)
  assert.equal(loginPossibile('http://127.0.0.1:47821'), true)
  assert.equal(loginPossibile('http://100.64.0.2:47822'), false)
})

const M = (o: Partial<Monos>): Monos => ({ id: 'a', nome: 'A', tuta: '#E6E3EE', occhi: 'naturale', carattere: 'Curioso', collegamento: 'nessuno', ...o })
test('puntoPerMonos: hermes, locale, servizio con chiave, nessuno', () => {
  const h = { url: 'http://100.64.0.1:8642', chiave: 'hk' }
  let r = puntoPerMonos(M({ collegamento: 'harness', harness: 'hermes' }), h, '')
  assert.ok(r.ok && r.punto.base === 'http://100.64.0.1:8642' && r.punto.chiave === 'hk')
  r = puntoPerMonos(M({ collegamento: 'locale' }), h, '')
  assert.ok(r.ok && r.punto.base === 'http://localhost:11434' && r.punto.chiave === '')
  r = puntoPerMonos(M({ collegamento: 'api', servizio: 'openai' }), h, 'sk-1')
  assert.ok(r.ok && r.punto.chiave === 'sk-1' && r.punto.base === 'https://api.openai.com')
  assert.equal(puntoPerMonos(M({ collegamento: 'api', servizio: 'openai' }), h, '').ok, false)
  assert.equal(puntoPerMonos(M({ collegamento: 'api' }), h, 'k').ok, false)
  assert.equal(puntoPerMonos(M({}), h, '').ok, false)
})
test('etichettaCollegamento: pronto solo con chiave e modello', () => {
  assert.equal(etichettaCollegamento(M({ collegamento: 'api', servizio: 'gemini', modello: 'g' }), true).pronto, true)
  assert.equal(etichettaCollegamento(M({ collegamento: 'api', servizio: 'gemini', modello: 'g' }), false).pronto, false)
  assert.equal(etichettaCollegamento(M({ collegamento: 'api', servizio: 'gemini' }), true).pronto, false)
  assert.equal(etichettaCollegamento(M({}), true).testo, 'Non collegato')
})
test('normalizza MONOS: servizio e indirizzo validi si tengono, altrimenti spariscono', () => {
  const [a, b] = normMonos([{ nome: 'A', collegamento: 'api', servizio: 'gemini', urlApi: ' https://x.it ' }, { nome: 'B', servizio: 'boh', urlApi: '  ' }])
  assert.equal(a.servizio, 'gemini'); assert.equal(a.urlApi, 'https://x.it')
  assert.equal(b.servizio, undefined); assert.equal(b.urlApi, undefined)
})

import { connessione } from './collega.ts'
test('connessione: hermes serve il Mac collegato; servizio serve chiave e modello', () => {
  const h = { url: 'http://100.64.0.1:8642', chiave: 'hk', collegato: true, modelli: ['mod-mac'] }
  let c = connessione(M({ collegamento: 'harness', harness: 'hermes' }), h, '')
  assert.ok(c.pronto && c.modello === 'mod-mac')
  c = connessione(M({ collegamento: 'harness', harness: 'hermes' }), { ...h, collegato: false }, '')
  assert.ok(!c.pronto && /Mac/.test(c.motivo))
  c = connessione(M({ collegamento: 'api', servizio: 'openai' }), h, 'sk-1')
  assert.ok(!c.pronto && /modello/.test(c.motivo))
  c = connessione(M({ collegamento: 'api', servizio: 'openai', modello: 'gpt-5' }), h, 'sk-1')
  assert.ok(c.pronto && c.modello === 'gpt-5' && c.punto.chiave === 'sk-1')
  assert.ok(!connessione(M({ collegamento: 'api', servizio: 'openai', modello: 'x' }), h, '').pronto)
  assert.ok(!connessione(M({}), h, '').pronto)
})

// ───────── Vault, ChatGPT con login, programmi sul Mac, harness ─────────
import { promptProgramma, elencoProgrammi, invia } from './provider.ts'
import { passoProgramma, abbonamento } from './abbonamenti.ts'

const PONTE = { base: 'http://127.0.0.1:47821', codice: 'cod' }
const conVault = (ids: string[]): Ambiente => ({ ponte: PONTE, vaultHa: (id) => ids.includes(id) })
const senzaApp: Ambiente = { ponte: null, vaultHa: () => false }
const h0 = { url: 'http://x:1', chiave: '' }

test('con il Vault la chiave non passa dalla pagina: la chiamata va all\'app con solo l\'id della voce', async () => {
  const c = finto(() => new Response('{"data":[{"id":"gpt-x"}]}', { status: 200 }))
  const r = puntoPerMonos(M({ id: 'a', collegamento: 'api', servizio: 'openai' }), h0, 'sk-nel-browser', conVault(['a']))
  assert.ok(r.ok && r.punto.chiave === '' && r.punto.via?.tipo === 'vault' && r.punto.via.id === 'a')
  const e = await provaPunto(r.punto)
  assert.deepEqual(e, { ok: true, modelli: ['gpt-x'] })
  assert.equal(c[0].url, 'http://127.0.0.1:47821/mono/v1/proxy')
  const corpo = JSON.parse(String(c[0].init?.body))
  assert.deepEqual([corpo.id, corpo.metodo, corpo.percorso], ['a', 'GET', '/v1/models'])
  assert.ok(!JSON.stringify(c[0]).includes('sk-nel-browser'))
  assert.equal((c[0].init?.headers as Record<string, string>).Authorization, 'Bearer cod')
})
test('senza voce nel Vault si usa la chiave del browser; senza app e senza chiave non si parte', () => {
  const r = puntoPerMonos(M({ collegamento: 'api', servizio: 'openai' }), h0, 'sk-1', conVault([]))
  assert.ok(r.ok && r.punto.chiave === 'sk-1' && !r.punto.via)
  assert.equal(puntoPerMonos(M({ collegamento: 'api', servizio: 'openai' }), h0, '', conVault([])).ok, false)
})
test('anthropic dal Vault: versione dell\'API passata, chiave mai', async () => {
  const c = finto(() => new Response('{"data":[]}', { status: 200 }))
  const r = puntoPerMonos(M({ id: 'b', collegamento: 'api', servizio: 'anthropic' }), h0, '', conVault(['b']))
  assert.ok(r.ok)
  await invia(r.punto, '/v1/models?limit=1')
  const corpo = JSON.parse(String(c[0].init?.body))
  assert.equal(corpo.intestazioni['anthropic-version'], '2023-06-01')
  assert.ok(!('x-api-key' in corpo.intestazioni))
})
test('abbonamento ChatGPT: serve l\'app e l\'accesso; poi si parla in formato Responses', async () => {
  const m = M({ id: 'c', collegamento: 'abbonamento', abbonamento: 'chatgpt', modello: 'gpt-x' })
  assert.match((puntoPerMonos(m, h0, '', senzaApp) as { motivo: string }).motivo, /app Mono/)
  assert.match((puntoPerMonos(m, h0, '', conVault([])) as { motivo: string }).motivo, /Accedi con ChatGPT/)
  const r = puntoPerMonos(m, h0, '', conVault(['c']))
  assert.ok(r.ok && r.punto.formato === 'responses' && r.punto.via?.tipo === 'vault')
  const c = finto(() => sse([
    'event: response.output_text.delta', 'data: {"type":"response.output_text.delta","delta":"Cia"}',
    'data: {"type":"response.reasoning_summary_text.delta","delta":"penso"}',
    'data: {"type":"response.output_item.added","item":{"type":"function_call","name":"cerca"}}',
    'data: {"type":"response.output_text.delta","delta":"o"}',
    'data: {"type":"response.completed","response":{}}',
    'data: {"type":"response.output_text.delta","delta":"MAI"}',
  ]))
  const ev = await raccogli(chatPunto(r.punto, { modello: 'gpt-x', sistema: 'Sii breve', storia: [{ ruolo: 'utente', testo: 'ciao' }] }))
  assert.deepEqual(ev, [{ t: 'testo', v: 'Cia' }, { t: 'ragiona', v: 'penso' }, { t: 'strumento', nome: 'cerca' }, { t: 'testo', v: 'o' }])
  const corpo = JSON.parse(String(c[0].init?.body))
  assert.equal(corpo.percorso, '/v1/responses')
  const inner = JSON.parse(corpo.corpo)
  assert.equal(inner.instructions, 'Sii breve'); assert.equal(inner.store, false); assert.equal(inner.input[0].content[0].type, 'input_text')
})
test('Responses: un errore del servizio diventa un errore leggibile', async () => {
  const r = puntoPerMonos(M({ id: 'c', collegamento: 'abbonamento', abbonamento: 'chatgpt' }), h0, '', conVault(['c']))
  assert.ok(r.ok)
  finto(() => sse(['data: {"type":"response.failed","response":{"error":{"message":"limite raggiunto"}}}']))
  await assert.rejects(raccogli(chatPunto(r.punto, { modello: 'x', storia: [{ ruolo: 'utente', testo: 'a' }] })), /limite raggiunto/)
})
test('programma installato: la conversazione si appiattisce e la risposta arriva a pezzi', async () => {
  const m = M({ id: 'd', collegamento: 'abbonamento', abbonamento: 'claude' })
  const r = puntoPerMonos(m, h0, '', conVault([]))
  assert.ok(r.ok && r.punto.formato === 'programma' && r.punto.via?.id === 'claude')
  const c = finto(() => new Response(new ReadableStream({ start(k) { const e = new TextEncoder(); k.enqueue(e.encode('Ci')); k.enqueue(e.encode('ao')); k.close() } }), { status: 200 }))
  const ev = await raccogli(chatPunto(r.punto, { modello: '', sistema: 'Breve', storia: [{ ruolo: 'utente', testo: 'uno' }, { ruolo: 'monos', testo: 'due' }, { ruolo: 'utente', testo: 'tre' }] }))
  assert.equal(ev.map((e) => (e.t === 'testo' ? e.v : '')).join(''), 'Ciao')
  assert.equal(c[0].url, 'http://127.0.0.1:47821/mono/v1/programma')
  const corpo = JSON.parse(String(c[0].init?.body))
  assert.equal(corpo.id, 'claude'); assert.ok(!('modello' in corpo))
  assert.match(corpo.prompt, /Istruzioni: Breve[\s\S]*Utente: uno[\s\S]*Tu: due[\s\S]*Utente: tre$/)
  assert.equal(promptProgramma({ storia: [{ ruolo: 'utente', testo: 'solo' }] }), 'solo')
  const id = promptProgramma({ sistema: 'Sei «Ada», un MONOS al servizio di Valerio. Altro.', storia: [{ ruolo: 'utente', testo: 'chi sei?' }] })
  assert.match(id, /^Istruzioni: Sei «Ada»[\s\S]*chi sei\?\n\n\(Ricorda: Sei «Ada», un MONOS al servizio di Valerio\./)
})
test('programma: errore dell\'app o programma non collegato spiegano cosa fare', async () => {
  const r = puntoPerMonos(M({ collegamento: 'abbonamento', abbonamento: 'grok' }), h0, '', conVault([]))
  assert.ok(r.ok)
  finto(() => new Response('{"errore":"non collegato: nel Terminale esegui «grok login»"}', { status: 401 }))
  await assert.rejects(raccogli(chatPunto(r.punto, { modello: '', storia: [{ ruolo: 'utente', testo: 'a' }] })), /grok login/)
  finto(() => Response.json({ programmi: [{ id: 'grok', nome: 'Grok', comando: 'grok', installato: true, collegato: false }] }))
  const e = await provaPunto(r.punto)
  assert.ok(!e.ok && /grok login/.test(e.motivo))
  finto(() => Response.json({ programmi: [] }))
  const e2 = await provaPunto(r.punto)
  assert.ok(!e2.ok && /non è installato/.test(e2.motivo))
  finto(() => Response.json({ programmi: [{ id: 'grok', installato: true, collegato: true }] }))
  assert.equal((await provaPunto(r.punto)).ok, true)
  assert.equal((await elencoProgrammi({ ponte: 'http://x', id: '' } as never))?.length, 1)
})
test('passoProgramma: da installare, da collegare, pronto', () => {
  const a = abbonamento('claude')!
  assert.equal(passoProgramma(a, false, undefined).fase, 'senza-app')
  const i = passoProgramma(a, true, { installato: false }); assert.ok(i.fase === 'da-installare' && !!i.installa)
  const c = passoProgramma(a, true, { installato: true, collegato: false }); assert.ok(c.fase === 'da-collegare' && c.accedi === 'claude auth login')
  assert.deepEqual(passoProgramma(a, true, { installato: true, collegato: true }), { fase: 'pronto', verificato: true })
  assert.deepEqual(passoProgramma(a, true, { installato: true }), { fase: 'pronto', verificato: false })
})
test('connessione: un programma parte anche senza modello; harness con indirizzo, locale con preset', () => {
  const h = { url: 'http://x:1', chiave: '', collegato: true, modelli: [] }
  assert.ok(connessione(M({ collegamento: 'abbonamento', abbonamento: 'codex' }), h, '', conVault([])).pronto)
  assert.ok(!connessione(M({ collegamento: 'abbonamento', abbonamento: 'codex' }), h, '', senzaApp).pronto)
  const o = puntoPerMonos(M({ collegamento: 'harness', harness: 'openclaw' }), h0, 'tok', senzaApp)
  assert.ok(o.ok && o.punto.base === 'http://127.0.0.1:18789' && o.punto.chiave === 'tok')
  assert.equal(puntoPerMonos(M({ collegamento: 'harness', harness: 'altro' }), h0, '', senzaApp).ok, false)
  const l = puntoPerMonos(M({ collegamento: 'locale', locale: 'lmstudio' }), h0, '', senzaApp)
  assert.ok(l.ok && l.punto.base === 'http://localhost:1234')
  const v = puntoPerMonos(M({ id: 'k', collegamento: 'harness', harness: 'openclaw' }), h0, 'tok', conVault(['k']))
  assert.ok(v.ok && v.punto.chiave === '' && v.punto.via?.id === 'k')
})
test('normalizza MONOS: il vecchio «hermes» diventa harness Hermes; servizi nuovi e autonomia automatica restano', () => {
  const [a, b, c] = normMonos([{ nome: 'A', collegamento: 'hermes' }, { nome: 'B', collegamento: 'abbonamento', abbonamento: 'gemini', autonomia: 'automatico' }, { nome: 'C', collegamento: 'api', servizio: 'deepseek' }])
  assert.deepEqual([a.collegamento, a.harness], ['harness', 'hermes'])
  assert.deepEqual([b.abbonamento, b.autonomia], ['gemini', 'automatico'])
  assert.equal(c.servizio, 'deepseek')
})

test('i servizi aggiunti hanno indirizzi ben formati e un MONOS li ricorda dopo il salvataggio', async () => {
  const nuovi = ['mistral', 'groq', 'together', 'fireworks', 'cerebras', 'nvidia', 'huggingface', 'deepinfra', 'sambanova', 'cohere', 'vercel'] as const
  const { normalizza } = await import('../monos.ts')
  for (const id of nuovi) {
    const s = servizio(id)!
    assert.ok(s, id)
    const r = puntoDi(s, 'chiave-di-prova')
    assert.ok(r.ok, id)
    if (r.ok) assert.match(`${r.punto.base}${r.punto.prefisso}/chat/completions`, /^https:\/\/[a-z0-9.-]+(\/[A-Za-z0-9._-]+)*\/chat\/completions$/, id)
    const m = normalizza([{ id: 'x', nome: 'Prova', tuta: '#0B55F0', occhi: 'felice', carattere: 'Calmo', collegamento: 'api', servizio: id }])
    assert.equal(m[0].servizio, id, `${id} non sopravvive al salvataggio`)
  }
})

import { usoDa } from './provider.ts'
test('token veri: Anthropic somma cache e nuovi, poi aggiorna l’uscita', () => {
  assert.deepEqual(usoDa({ type: 'message_start', message: { usage: { input_tokens: 10, cache_read_input_tokens: 90, cache_creation_input_tokens: 5, output_tokens: 1 } } }), { t: 'uso', dentro: 105, fuori: 1, cache: 90 })
  assert.deepEqual(usoDa({ type: 'message_delta', usage: { output_tokens: 42 } }), { t: 'uso', fuori: 42 })
})
test('token veri: chat/completions e responses', () => {
  assert.deepEqual(usoDa({ choices: [], usage: { prompt_tokens: 200, completion_tokens: 30, prompt_tokens_details: { cached_tokens: 128 } } }), { t: 'uso', dentro: 200, fuori: 30, cache: 128 })
  assert.deepEqual(usoDa({ type: 'response.completed', response: { usage: { input_tokens: 50, output_tokens: 7 } } }), { t: 'uso', dentro: 50, fuori: 7 })
  assert.equal(usoDa({ choices: [{ delta: { content: 'x' } }] }), null)
})

import { pulisciUscitaProgramma } from './provider.ts'
test('uscita dei programmi: via colori e intestazione di OpenCode, la risposta resta', () => {
  assert.equal(pulisciUscitaProgramma('\x1b[0m\n> plan · iceman-free\n391\n'), '\x1b[0m\n> plan · iceman-free\n391\n'.replace(/\x1b\[0m/, '').replace(/^\s*> plan · iceman-free\n/, ''))
  assert.equal(pulisciUscitaProgramma('> build · modello-x\nciao'), 'ciao')
  assert.equal(pulisciUscitaProgramma('Risposta normale\ncon due righe'), 'Risposta normale\ncon due righe')
})
