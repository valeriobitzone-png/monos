import test from 'node:test'
import assert from 'node:assert/strict'
import { decisoreRegole, autorizza, misura, type Caso, type Decisore, type Situazione } from './piano.ts'

const sit = (evento: string, ...azioni: Situazione['opzioni'][number]['azione'][]): Situazione => ({ evento, opzioni: azioni.map((azione) => ({ azione })) })

test('decisione: S0 sceglie per evento e si astiene se non sa', () => {
  assert.equal(decisoreRegole.scegli(sit('agente.attende', 'WAIT', 'ASK_USER')).indice, 1)
  assert.equal(decisoreRegole.scegli(sit('agente.lavora', 'LOOK', 'MOVE')).indice, 1)
  const ignoto = decisoreRegole.scegli(sit('evento.mai.visto', 'MOVE'))
  assert.equal(ignoto.astenuto, true); assert.equal(ignoto.indice, null)
  assert.equal(decisoreRegole.scegli(sit('agente.finito', 'CLICK')).astenuto, true)   // niente di previsto: non inventa
})
test('decisione: utente concentrato, non interrompe (tranne chi lo aspetta)', () => {
  assert.equal(decisoreRegole.scegli({ ...sit('agente.finito', 'REACT', 'WAIT'), utenteConcentrato: true }).indice, 1)
  assert.equal(decisoreRegole.scegli({ ...sit('agente.finito', 'REACT'), utenteConcentrato: true }).astenuto, true)
  assert.equal(decisoreRegole.scegli({ ...sit('agente.attende', 'ASK_USER', 'WAIT'), utenteConcentrato: true }).indice, 0)
})
test('autorità: il decisore propone, non concede; il permesso non si deduce dalla confidenza', () => {
  const sicuro: Decisore = { nome: 'sicuro', scegli: () => ({ indice: 0, confidenza: 0.99, astenuto: false, motivo: 'sono certo' }) }
  const s = sit('agente.lavora', 'RUN_TOOL')
  assert.equal(sicuro.scegli(s) instanceof Promise, false)
  assert.equal(autorizza(s.opzioni[0], new Set()).consentita, false)
  assert.equal(autorizza(s.opzioni[0], new Set(['RUN_TOOL'])).consentita, true)
  assert.equal(autorizza({ azione: 'CLICK' }, new Set(['RUN_TOOL'])).consentita, false)
  assert.equal(autorizza({ azione: 'WAIT' }, new Set()).consentita, true)
})
test('banco di prova: misura accuratezza, astensioni, ordine e latenza', async () => {
  const casi: Caso[] = [
    { s: sit('agente.attende', 'WAIT', 'ASK_USER', 'REACT'), attesa: 'ASK_USER' },
    { s: sit('agente.lavora', 'LOOK', 'MOVE'), attesa: 'MOVE' },
    { s: sit('evento.strano', 'MOVE'), attesa: null },
    { s: sit('agente.finito', 'REACT', 'WAIT'), attesa: 'WAIT' },   // di proposito sbagliato: S0 sceglie REACT
  ]
  let t = 0
  const m = await misura(decisoreRegole, casi, () => (t += 2))
  assert.equal(m.casi, 4)
  assert.equal(m.accuratezza, 0.75)
  assert.equal(m.astensioni, 0.25)
  assert.equal(m.robustezzaOrdine, 1)
  assert.ok(m.p50ms > 0 && m.p95ms >= m.p50ms)
  const instabile: Decisore = { nome: 'prima', scegli: (s) => ({ indice: 0, confidenza: 0.5, astenuto: false, motivo: 'sempre la prima' }) }
  const r = await misura(instabile, [{ s: sit('x', 'MOVE', 'LOOK', 'WAIT', 'REACT', 'ASK_USER'), attesa: 'MOVE' }])
  assert.ok(r.robustezzaOrdine <= 1)
})
