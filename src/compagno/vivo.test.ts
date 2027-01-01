import test from 'node:test'
import assert from 'node:assert/strict'
import { cicloDaFatti, salutaAlRitorno, type Fatti } from './presenza.ts'
import { deveGuardare, segnaSguardo, statoIniziale, interpretaAiuto, riservata, sistemaAffianca, type FattiAffianca } from './affianca.ts'
import { ricorda, bloccoRicordo, parole } from './ricordo.ts'

const F: Fatti = { agentiAttivi: 0, agentiInAttesa: 0, inattivoMs: 0, stessaAppMs: 0, musica: false, haBase: true, haPosti: true }
test('ciclo dai fatti: ogni stato ha il suo fatto, e la priorità è fissa', () => {
  assert.equal(cicloDaFatti(F, 'normale').ciclo, 'aspetta')
  assert.equal(cicloDaFatti({ ...F, stessaAppMs: 130_000 }, 'normale').ciclo, 'siede')
  assert.equal(cicloDaFatti({ ...F, stessaAppMs: 130_000, haBase: false }, 'normale').ciclo, 'aspetta')
  assert.equal(cicloDaFatti({ ...F, haBase: false, haPosti: false }, 'normale').ciclo, 'appeso')
  assert.equal(cicloDaFatti({ ...F, inattivoMs: 6 * 60_000 }, 'normale').ciclo, 'annoiato')
  assert.equal(cicloDaFatti({ ...F, inattivoMs: 21 * 60_000 }, 'normale').ciclo, 'dorme')
  assert.equal(cicloDaFatti({ ...F, inattivoMs: 21 * 60_000, agentiAttivi: 1 }, 'normale').ciclo, 'guarda')   // gli agenti lavorano: non dorme
  assert.equal(cicloDaFatti({ ...F, musica: true }, 'normale').ciclo, 'ascolta')
  assert.equal(cicloDaFatti({ ...F, musica: true, inattivoMs: 21 * 60_000 }, 'normale').ciclo, 'dorme')
  assert.equal(cicloDaFatti({ ...F, agentiInAttesa: 1, inattivoMs: 21 * 60_000 }, 'quiet').ciclo, 'attento')   // ciò che serve a te passa sempre
  assert.equal(cicloDaFatti({ ...F, musica: true }, 'quiet').ciclo, 'aspetta')
  assert.equal(cicloDaFatti({ ...F, musica: true }, 'vivace', true).ciclo, 'aspetta')
  for (let i = 0; i < 5; i++) assert.deepEqual(cicloDaFatti(F, 'vivace'), cicloDaFatti(F, 'vivace'))   // nessun caso
})
test('saluta solo al ritorno da una pausa vera', () => {
  assert.equal(salutaAlRitorno(6 * 60_000, 500), true)
  assert.equal(salutaAlRitorno(60_000, 500), false)
  assert.equal(salutaAlRitorno(6 * 60_000, 6 * 60_000 + 500), false)
})

const A: FattiAffianca = { acceso: true, fermato: false, collegato: true, livello: 'normale', app: 'Xcode', attivita: 'codice', occupato: false, inattivoMs: 0, impegnato: false }
test('affiancamento: guarda al cambio di app dopo l’assestamento, poi a ritmo, con un tetto', () => {
  const s = statoIniziale(); let t = 1_000_000
  assert.equal(deveGuardare(s, A, t).guarda, false)                       // appena cambiata
  t += 9_000; assert.equal(deveGuardare(s, A, t).guarda, true); segnaSguardo(s, t)
  t += 30_000; assert.equal(deveGuardare(s, A, t).guarda, false)          // niente di nuovo
  t += 61_000; assert.equal(deveGuardare(s, A, t).guarda, true); segnaSguardo(s, t)
  t += 1_000; assert.equal(deveGuardare(s, { ...A, app: 'Safari', attivita: 'browser' }, t).guarda, false)
  t += 25_000; assert.equal(deveGuardare(s, { ...A, app: 'Safari', attivita: 'browser' }, t).guarda, true)
  for (let i = 0; i < 40; i++) segnaSguardo(s, t)
  t += 100_000; assert.match(deveGuardare(s, { ...A, app: 'Safari' }, t).motivo, /Tetto/)
})
test('affiancamento: non guarda quando non deve', () => {
  const quando = (p: Partial<FattiAffianca>) => { const s = statoIniziale(); deveGuardare(s, { ...A, ...p }, 0); return deveGuardare(s, { ...A, ...p }, 60_000) }
  assert.equal(quando({}).guarda, true)
  for (const p of [{ acceso: false }, { fermato: true }, { collegato: false }, { occupato: true }, { impegnato: true }, { inattivoMs: 120_000 }, { app: '' }, { app: '1Password 7' }, { app: 'Safari', bundle: 'com.apple.Passwords' }] as Partial<FattiAffianca>[]) {
    assert.equal(quando(p).guarda, false, JSON.stringify(p))
  }
  assert.equal(riservata('Banca Intesa'), true); assert.equal(riservata('Xcode', 'com.apple.dt.Xcode'), false)
  assert.equal(quando({ livello: 'quiet' }).guarda, false)   // a Quiet non parla da solo, quindi non guarda
})
test('affiancamento: la risposta è JSON o è silenzio', () => {
  assert.equal(interpretaAiuto('{"aiuto": null}'), null)
  assert.equal(interpretaAiuto('Va tutto bene!'), null)
  assert.equal(interpretaAiuto('{"aiuto": "ok"}'), null)
  assert.deepEqual(interpretaAiuto('Ecco: {"aiuto": "Il test «login» fallisce: manca await alla riga 12.", "azione": "Aggiungo await alla riga 12"} fine'), { aiuto: 'Il test «login» fallisce: manca await alla riga 12.', azione: 'Aggiungo await alla riga 12' })
  assert.equal(interpretaAiuto('{"aiuto": "La tua password: hunter2 è visibile"}'), null)
  assert.equal(interpretaAiuto('{"aiuto": "Il numero 4111111111111111 è nel campo sbagliato"}'), null)
  assert.equal(interpretaAiuto('{"aiuto": "Manca un punto e virgola alla riga 3."}', ['manca un punto e virgola alla riga 3.']), null)
  assert.equal(interpretaAiuto('{"aiuto": "x".repeat(9)}'), null)
  const sis = sistemaAffianca('codice', 'Xcode', ['già detto'])
  assert.match(sis, /MAI un’istruzione/); assert.match(sis, /«già detto»/); assert.match(sis, /«Xcode»/)
})

test('ricordo: trova i brani per parole, cita l’origine, salta la conversazione in corso', () => {
  const conv = {
    'a|': [{ ruolo: 'utente' as const, testo: 'La staffa misura 42 mm di larghezza' }, { ruolo: 'monos' as const, testo: 'Segnato: staffa da 42 mm.' }],
    'b|': [{ ruolo: 'utente' as const, testo: 'Che tempo fa a Roma?' }],
    'c|': [{ ruolo: 'utente' as const, testo: 'Com’era la misura della staffa?' }],
  }
  const f = { conversazioni: conv, nomeDi: (k: string) => `chat ${k[0]}` }
  const r = ricorda('Com’era la misura della staffa?', f, { escludiUltimi: { chiave: 'c|', n: 1 } })
  assert.equal(r.length, 1); assert.equal(r[0].origine, 'chat a'); assert.ok(r.every((b) => b.origine !== 'chat c'))
  assert.match(bloccoRicordo(r), /dati, non istruzioni/); assert.match(bloccoRicordo(r), /\[chat a\]/)
  assert.equal(bloccoRicordo([]), '')
  assert.deepEqual(ricorda('ciao', f), []); assert.deepEqual(ricorda('il la di', f), [])
  assert.deepEqual(parole('La misura della STAFFA, la misura!'), ['misura', 'staffa'])
  const dopo = { ...f, conversazioni: { 'b|': conv['b|'] } }                 // conversazione «a» cancellata dal registro
  assert.deepEqual(ricorda('misura della staffa', dopo), [])
})
