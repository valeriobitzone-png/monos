import test from 'node:test'
import assert from 'node:assert/strict'
import { aggiungi, decidi, promuovi, nuovaMemoria, perPrompt, leggi, perTipo } from './memoriaProgetto.ts'

const u = { tipo: 'utente' as const, rif: 'chat' }
test('senza fonte non entra', () => {
  const r = aggiungi(nuovaMemoria('p'), { tipo: 'fatto', testo: 'x', fonte: { tipo: 'utente', rif: ' ' } }, 1)
  assert.equal(r.esito, 'rifiutata'); assert.equal(r.memoria.voci.length, 0)
})
test('un fatto di Monos diventa proposta, non voce', () => {
  const r = aggiungi(nuovaMemoria('p'), { tipo: 'fatto', testo: 'budget 5k', fonte: { tipo: 'monos', rif: 'deduzione' } }, 1)
  assert.equal(r.esito, 'proposta'); assert.equal(r.memoria.voci.length, 0)
  const ok = decidi(r.memoria, r.memoria.proposte[0].id, true, 'Valerio', 2)
  assert.equal(ok.voci[0].autorizzataDa, 'Valerio'); assert.equal(ok.proposte[0].stato, 'accettata')
  const no = decidi(r.memoria, r.memoria.proposte[0].id, false, 'Valerio', 2)
  assert.equal(no.voci.length, 0)
})
test('promuovere richiede una deduzione e un nome', () => {
  let m = aggiungi(nuovaMemoria('p'), { tipo: 'deduzione', testo: 'usa Vite', fonte: { tipo: 'file', rif: 'package.json' } }, 1).memoria
  assert.equal(promuovi(m, m.voci[0].id, '', 2).voci.length, 1)
  m = promuovi(m, m.voci[0].id, 'Valerio', 2)
  assert.equal(perTipo(m, 'fatto').length, 1); assert.equal(perTipo(m, 'deduzione').length, 1)
})
test('il prompt etichetta le deduzioni e cita fonte e data', () => {
  let m = aggiungi(nuovaMemoria('MONO'), { tipo: 'preferenza', testo: 'risposte brevi', fonte: u }, Date.UTC(2026, 10, 10)).memoria
  m = aggiungi(m, { tipo: 'deduzione', testo: 'lavora di notte', fonte: { tipo: 'monos', rif: 'chat' } }, Date.UTC(2026, 10, 10)).memoria
  const t = perPrompt(m)
  assert.match(t, /Deduzione \(non verificata\): lavora di notte \[monos: chat, 2026-11-10\]/)
  assert.ok(t.indexOf('Deduzione') < t.indexOf('Preferenza'))
})
test('leggi scarta voci senza fonte e progetti diversi', () => {
  const m = aggiungi(nuovaMemoria('a'), { tipo: 'fatto', testo: 'x', fonte: u }, 1).memoria
  assert.equal(leggi(JSON.stringify(m), 'a').voci.length, 1)
  assert.equal(leggi(JSON.stringify(m), 'b').voci.length, 0)
  assert.equal(leggi('rotto', 'a').voci.length, 0)
})
