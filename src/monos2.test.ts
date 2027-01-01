import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizza, testoMissioni } from './monos.ts'
import { aggiungi, riepilogo } from './lib/uso.ts'

const base = { id: 'm1', nome: 'Aria', tuta: '#0B55F0', occhi: 'felice', carattere: 'Calmo', collegamento: 'api', modello: 'a' }

test('ripiego, missioni e voce: normalizzati e limitati', () => {
  const [m] = normalizza([{ ...base, ripiego: 'b', missioni: [{ testo: ' Controlla le mail ' }, { testo: '' }, { id: 'x', testo: 'Riepilogo', attiva: false }, 5], voce: { parla: true, velocita: 9, nome: 'Alice' } }])
  assert.equal(m.ripiego, 'b')
  assert.deepEqual(m.missioni?.map((x) => [x.testo, x.attiva]), [['Controlla le mail', true], ['Riepilogo', false]])
  assert.equal(m.voce?.velocita, 1.6)
  assert.equal(m.voce?.nome, 'Alice')
  const [n] = normalizza([{ ...base, ripiego: 'a', voce: { parla: false } }])
  assert.equal(n.ripiego, undefined)   // il ripiego uguale al principale non serve
  assert.equal(n.voce, undefined)
  assert.equal(testoMissioni({ missioni: m.missioni }), 'Missioni che porti avanti:\n- Controlla le mail')
  assert.equal(testoMissioni({ missioni: undefined }), '')
})

test('monitor d’uso: solo ciò che si misura; token = stima, limiti = non disponibili', () => {
  assert.equal(riepilogo(undefined).token, '—')
  let u = aggiungi(undefined, { ok: true, ms: 2000, carIn: 400, carOut: 800 }, 1)
  u = aggiungi(u, { ok: false, ms: 500, carIn: 100, carOut: 0, errore: 'Chiave rifiutata' }, 2)
  u = aggiungi(u, { ok: true, ms: 1000, carIn: 0, carOut: 400, ripiego: true }, 3)
  const r = riepilogo(u)
  assert.equal(r.richieste, 3); assert.equal(r.errori, 1); assert.equal(r.ripieghi, 1)
  assert.equal(r.ultima, '1,0 s'); assert.equal(r.media, '1,5 s')
  assert.ok(r.token.startsWith('Stima'))
  assert.equal(r.limiti, 'Non disponibile')
  assert.equal(u.ultimoErrore, 'Chiave rifiutata')
})

test('passi di una missione: normalizzati, limitati, avanzamento vero e nel promemoria', async () => {
  const { avanzamento, MAX_PASSI } = await import('./monos.ts')
  const passi = Array.from({ length: 14 }, (_, i) => ({ testo: `p${i}`, fatto: i < 2 }))
  const [m] = normalizza([{ ...base, missioni: [{ testo: 'Preventivo', passi: [{ testo: ' Misure ', fatto: true }, { testo: '' }, { id: 'a', testo: 'Prezzi' }, 7] }, { testo: 'Lunga', passi }, { testo: 'Senza piano' }] }])
  assert.deepEqual(m.missioni![0].passi!.map((p) => [p.testo, p.fatto]), [['Misure', true], ['Prezzi', false]])
  assert.equal(m.missioni![1].passi!.length, MAX_PASSI)
  assert.equal(m.missioni![2].passi, undefined)
  assert.deepEqual(avanzamento(m.missioni![0]), { fatti: 1, totale: 2 })
  assert.equal(avanzamento(m.missioni![2]), null)   // senza piano nessuna percentuale
  assert.equal(testoMissioni({ missioni: [m.missioni![0]] }), 'Missioni che porti avanti:\n- Preventivo\n  [x] Misure\n  [ ] Prezzi')
})
