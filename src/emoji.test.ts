import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spezzaEmoji, gettone, soloFaccine, perIlModello, estraiReazione, reazioneValida, CATEGORIE_EMOJI } from './emoji.ts'

test('faccine MONOS: si riconoscono dentro il testo e non rompono le emoji normali', () => {
  const t = `Ciao ${gettone('m1', 'felice')} bene 👍 ${gettone('b-2', 'sorpreso')}`
  const p = spezzaEmoji(t)
  assert.deepEqual(p.map((x) => x.t), ['testo', 'faccia', 'testo', 'faccia'])
  assert.equal(spezzaEmoji(':m.x.boh:')[0].t, 'testo')
  assert.equal(soloFaccine(gettone('m1', 'felice')), true)
  assert.equal(soloFaccine(`ok ${gettone('m1', 'felice')}`), false)
})

test('per il modello le faccine diventano parole', () => {
  assert.equal(perIlModello(`sì ${gettone('m1', 'felice')}`, [{ id: 'm1', nome: 'Aria' }]), 'sì (faccina di Aria, felice)')
})

test('reazione scritta dal MONOS: estratta e validata', () => {
  assert.deepEqual(estraiReazione('[reazione: 👍]'), { reazione: '👍', resto: '' })
  assert.deepEqual(estraiReazione('[Reazione: ❤️] Fatto!'), { reazione: '❤️', resto: 'Fatto!' })
  assert.deepEqual(estraiReazione('Fatto [reazione: 👍]'), { reazione: null, resto: 'Fatto [reazione: 👍]' })
  assert.equal(reazioneValida('👍'), true)
  assert.equal(reazioneValida('👍🏽'), true)
  assert.equal(reazioneValida(gettone('m1', 'felice')), true)
  assert.equal(reazioneValida('ciao'), false)
  assert.equal(reazioneValida(''), false)
})

test('le categorie hanno solo emoji uniche e non vuote', () => {
  for (const c of CATEGORIE_EMOJI) { assert.ok(c.lista.length > 5); assert.equal(new Set(c.lista).size, c.lista.length, c.id) }
})
