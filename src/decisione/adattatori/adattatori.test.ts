import test from 'node:test'
import assert from 'node:assert/strict'
import type { Fetch } from '../../banco/gateway.ts'
import type { Caso, Situazione } from '../piano.ts'
import { etichette, probabilitaValide, sceltaDaProbabilita } from './comune.ts'
import { creaAdattatori, decidi, confronta } from './registro.ts'
import { INFO, Clm, Thx02 } from './modelli.ts'

const sit = (evento: string, ...azioni: Situazione['opzioni'][number]['azione'][]): Situazione => ({ evento, opzioni: azioni.map((azione) => ({ azione })) })
/** Risposta nel formato VERO del server di Laya-MLX (catturata sul Mac mini il 9 nov 2026). */
const rispostaLaya = { model: 'laya-rl-agent', answers: { decisione: { type: 'choice', choice: 'WAIT', probabilities: { REACT: 0.1102, LOOK: 0.0679, WAIT: 0.8219 }, confidence: 0.4657, answer_confidence: 0.8219 } }, usage: { input_tokens: 74 } }
const finto = (json: unknown, ok = true, status = 200) => { const chiamate: { url: string; corpo: Record<string, unknown>; auth?: string }[] = []
  const f: Fetch = async (url, init) => { chiamate.push({ url, corpo: JSON.parse(init?.body ?? '{}'), auth: init?.headers?.Authorization }); return { ok, status, json: async () => json } }
  return { f, chiamate } }

test('adattatori: etichette uniche e probabilità valide', () => {
  assert.deepEqual(etichette([{ azione: 'MOVE', bersaglio: 'tavolo' }, { azione: 'MOVE', bersaglio: 'tavolo' }, { azione: 'WAIT' }]), ['MOVE tavolo', 'MOVE tavolo #2', 'WAIT'])
  assert.equal(probabilitaValide([0.5, 0.5])?.length, 2)
  assert.equal(probabilitaValide([0.9, 0.9]), null)
  assert.equal(probabilitaValide([NaN, 1]), null)
  assert.equal(probabilitaValide([-0.1, 1.1]), null)
})
test('adattatori: pareggio e sotto soglia → astensione; senza soglia non si astiene per confidenza', () => {
  assert.equal(sceltaDaProbabilita([0.5, 0.5], undefined, 'x').astenuto, true)
  assert.equal(sceltaDaProbabilita([0.4, 0.35, 0.25], 0.5, 'x').astenuto, true)
  const s = sceltaDaProbabilita([0.4, 0.35, 0.25], undefined, 'x'); assert.equal(s.indice, 0); assert.equal(s.astenuto, false)
})
test('Laya-MLX: legge la risposta vera del suo server e manda il corpo tipizzato', async () => {
  const { f, chiamate } = finto(rispostaLaya)
  const a = creaAdattatori({}, f)['laya-mlx']
  assert.equal(a.stato, 'configurato')   // indirizzo predefinito locale, ma non ancora provato
  const r = await a.scegli(sit('agente.finito', 'REACT', 'LOOK', 'WAIT'))
  assert.equal(r.indice, 2); assert.equal(r.astenuto, false); assert.ok(Math.abs(r.confidenza - 0.8219) < 1e-9)
  assert.equal(a.stato, 'pronto')
  assert.equal(chiamate[0]!.url, 'http://127.0.0.1:8767/v1/systemone')
  const q = (chiamate[0]!.corpo.questions as Record<string, { type: string; criteria: Record<string, string> }>).decisione!
  assert.equal(q.type, 'choice'); assert.deepEqual(Object.keys(q.criteria), ['REACT', 'LOOK', 'WAIT'])
  assert.equal(String(chiamate[0]!.corpo.state).includes('agente.finito'), true)
})
test('adattatori: risposta malformata, errore HTTP, servizio giù o troppe opzioni → astensione, mai un\'azione inventata', async () => {
  const a1 = creaAdattatori({}, finto({ answers: { decisione: { probabilities: { REACT: 0.5 } } } }).f)['laya-mlx']
  assert.equal((await a1.scegli(sit('agente.finito', 'REACT', 'WAIT'))).astenuto, true); assert.equal(a1.stato, 'errore')
  const a2 = creaAdattatori({}, finto({}, false, 500).f)['laya-mlx']
  const r2 = await a2.scegli(sit('agente.finito', 'REACT', 'WAIT')); assert.equal(r2.astenuto, true); assert.match(a2.ultimoErrore ?? '', /500/)
  const giu: Fetch = async () => { throw new Error('ECONNREFUSED') }
  const a3 = creaAdattatori({}, giu)['rizzo-flow']; assert.equal((await a3.scegli(sit('agente.finito', 'REACT', 'WAIT'))).astenuto, true); assert.equal(a3.stato, 'errore')
  const tante = sit('agente.finito', ...Array.from({ length: 27 }, () => 'MOVE' as const))
  const { f, chiamate } = finto(rispostaLaya)
  assert.equal((await creaAdattatori({}, f)['rizzo-flow'].scegli(tante)).astenuto, true); assert.equal(chiamate.length, 0)   // Rizzo: massimo 26, non si tronca
  assert.equal((await creaAdattatori({}, f)['laya-mlx'].scegli(sit('agente.finito', 'WAIT'))).astenuto, true)   // una sola opzione: niente da scegliere
})
test('soglia di astensione: confidenza sotto soglia → si astiene ma restano le probabilità grezze', async () => {
  const a = creaAdattatori({ 'laya-mlx': { sogliaAstensione: 0.9 } }, finto(rispostaLaya).f)['laya-mlx']
  const r = await a.scegli(sit('agente.finito', 'REACT', 'LOOK', 'WAIT'))
  assert.equal(r.astenuto, true); assert.equal(r.probabilita?.length, 3)
})
test('Jev (nuvola): senza consenso scritto non parte nessuna richiesta; con consenso il token va solo nell\'intestazione', async () => {
  const { f, chiamate } = finto(rispostaLaya)
  const senza = creaAdattatori({ jev: { url: 'https://example.invalid', token: 'SEGRETO' } }, f).jev
  const r = await senza.scegli(sit('agente.finito', 'REACT', 'LOOK', 'WAIT'))
  assert.equal(r.astenuto, true); assert.equal(chiamate.length, 0); assert.match(r.motivo, /consenso/)
  const con = creaAdattatori({ jev: { url: 'https://example.invalid', token: 'SEGRETO', consensoNuvola: true } }, f).jev
  await con.scegli(sit('agente.finito', 'REACT', 'LOOK', 'WAIT'))
  assert.equal(chiamate[0]!.auth, 'Bearer SEGRETO'); assert.equal(JSON.stringify(chiamate[0]!.corpo).includes('SEGRETO'), false)
  assert.equal(creaAdattatori({}, f).jev.stato, 'non-collegato')   // nessun indirizzo predefinito per il servizio esterno
})
test('THX-02: fino a 4 immagini data URI, pensiero opzionale; immagini sbagliate → niente richiesta', async () => {
  const { f, chiamate } = finto(rispostaLaya)
  const t = new Thx02({ url: 'http://127.0.0.1:9999', pensa: 'auto' }, f)
  const png = 'data:image/png;base64,AAAA'
  const r = await t.scegli({ ...sit('agente.finito', 'REACT', 'LOOK', 'WAIT'), immagini: [png, png] })
  assert.equal(r.astenuto, false); assert.deepEqual(chiamate[0]!.corpo.images, [png, png]); assert.equal(chiamate[0]!.corpo.think, 'auto')
  assert.equal((await t.scegli({ ...sit('agente.finito', 'REACT', 'LOOK'), immagini: [png, png, png, png, png] })).astenuto, true)
  assert.equal((await t.scegli({ ...sit('agente.finito', 'REACT', 'LOOK'), immagini: ['https://sito/immagine.png'] })).astenuto, true)
  assert.equal(chiamate.length, 1)
})
test('CLM: classifica per candidato → probabilità nell\'ordine delle opzioni', async () => {
  const { f, chiamate } = finto({ ranked: [{ rank: 1, candidate: 'LOOK', prob: 0.7 }, { rank: 2, candidate: 'REACT', prob: 0.2 }, { rank: 3, candidate: 'WAIT', prob: 0.1 }] })
  const c = new Clm({ url: 'http://127.0.0.1:8700/' }, f)
  const r = await c.scegli(sit('agente.finito', 'REACT', 'LOOK', 'WAIT'))
  assert.equal(r.indice, 1); assert.equal(chiamate[0]!.url, 'http://127.0.0.1:8700/v1/rank'); assert.deepEqual(chiamate[0]!.corpo.answers, ['REACT', 'LOOK', 'WAIT'])
  const incompleto = new Clm({ url: 'http://127.0.0.1:8700' }, finto({ ranked: [{ candidate: 'LOOK', prob: 1 }] }).f)
  assert.equal((await incompleto.scegli(sit('agente.finito', 'REACT', 'LOOK'))).astenuto, true)
  assert.equal(new Clm(null, f).stato, 'non-collegato')
})
test('autorità: un adattatore sicurissimo non ottiene il permesso per un clic', async () => {
  const sicuro = finto({ answers: { decisione: { choice: 'CLICK', probabilities: { CLICK: 0.99, WAIT: 0.01 }, confidence: 0.99 } } })
  const a = creaAdattatori({}, sicuro.f)['laya-mlx']
  const s = sit('utente.tocca', 'CLICK', 'WAIT')
  const senza = await decidi(a, s, new Set())
  assert.equal(senza.opzione?.azione, 'CLICK'); assert.equal(senza.esito?.consentita, false)
  assert.equal((await decidi(a, s, new Set(['CLICK']))).esito?.consentita, true)
})
test('confronto: S0 per primo, non configurati segnalati, chi si astiene sempre non finisce in classifica', async () => {
  const casi: Caso[] = [{ s: sit('agente.finito', 'REACT', 'LOOK', 'WAIT'), attesa: 'REACT' }, { s: sit('agente.attende', 'WAIT', 'ASK_USER'), attesa: 'ASK_USER' }]
  const { f } = finto(rispostaLaya)
  const ad = creaAdattatori({}, f)
  const righe = await confronta([ad['laya-mlx'], ad.jev, ad.clm], casi)
  assert.equal(righe[0]!.nome, 'regole (S0)'); assert.equal(righe[0]!.misura?.accuratezza, 1)
  assert.equal(righe.find((r) => r.nome === INFO.jev.nome)?.misura, null)
  assert.equal(righe.find((r) => r.nome === 'CLM-8B')?.nota, 'non configurato')
  assert.ok(righe.find((r) => r.nome === 'Laya-MLX')?.misura || righe.find((r) => r.nome === 'Laya-MLX')?.nota)
})
