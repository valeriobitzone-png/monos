import test from 'node:test'
import assert from 'node:assert/strict'
import { Hub } from './hub.ts'

const U = { tipo: 'utente' as const, id: 'valerio' }
const M = { tipo: 'mono' as const, id: 'sam' }

test('all\'inizio nulla è rilevato: nessuna operazione, con istruzioni di installazione ma nessuna esecuzione', async () => {
  const h = new Hub(() => 1)
  const p = h.puo('blender', 'info', U)
  assert.ok(!p.ok && /non è stato trovato/.test(p.motivo!) && /brew install/.test(p.motivo!))
  let eseguita = false
  const r = await h.usa('blender', 'info', U, async () => { eseguita = true; return 1 })
  assert.ok(!r.ok); assert.equal(eseguita, false)
  assert.equal(h.registro.at(-1)!.esito, 'negato')
})

test('rilevato ≠ verificato: solo una prova reale porta a "verificato"', () => {
  const h = new Hub(() => 5)
  h.rileva('blender', { trovato: true, percorso: '/opt/homebrew/bin/blender', versione: 'Blender 5.2.2 LTS' })
  assert.equal(h.stato('blender').stato, 'rilevato')
  h.provaEseguita('blender', { ok: true })
  assert.equal(h.stato('blender').stato, 'verificato')
  assert.equal(h.stato('blender').versioneVerificata, 'Blender 5.2.2 LTS')
})

test('versione fissata: se Blender cambia versione torna "da riverificare"', () => {
  const h = new Hub(() => 1)
  h.rileva('blender', { trovato: true, versione: '5.2.2' }); h.provaEseguita('blender', { ok: true })
  h.rileva('blender', { trovato: true, versione: '5.3.0' })
  assert.equal(h.stato('blender').stato, 'da-riverificare')
  h.rileva('blender', { trovato: true, versione: '5.2.2' })
  assert.equal(h.stato('blender').stato, 'da-riverificare', 'non si auto-ripristina: serve una nuova prova')
})

test('permessi: lettura libera, scrittura e crediti solo con permesso esplicito, per chi', async () => {
  const h = new Hub(() => 1)
  h.rileva('blender', { trovato: true }); h.provaEseguita('blender', { ok: true })
  assert.ok(h.puo('blender', 'info', M).ok)
  assert.ok(!h.puo('blender', 'converti', M).ok)
  h.concedi('blender', 'converti', U)
  assert.ok(h.puo('blender', 'converti', U).ok)
  assert.ok(!h.puo('blender', 'converti', M).ok, 'il permesso dell\'utente non passa al Mono')
  h.concedi('blender', 'converti', { tipo: 'missione', id: 'm1' })
  assert.ok(h.puo('blender', 'converti', { tipo: 'missione', id: 'm1' }).ok)
  h.concedi('blender', 'info', M, false)
  assert.ok(!h.puo('blender', 'info', M).ok, 'un divieto esplicito vince sul default')
  const r = await h.usa('blender', 'converti', U, async () => 'fatto')
  assert.ok(r.ok && r.valore === 'fatto')
})

test('un servizio a crediti non parte senza permesso, anche se ha la chiave', () => {
  const h = new Hub(() => 1)
  h.rileva('meshy', { trovato: true }); h.provaEseguita('meshy', { ok: true })
  assert.ok(!h.puo('meshy', 'genera', M).ok)
})

test('operazioni fuori elenco rifiutate; errori dell\'operazione registrati; disattivazione', async () => {
  const h = new Hub(() => 1)
  h.rileva('blender', { trovato: true }); h.provaEseguita('blender', { ok: true })
  assert.ok(!h.puo('blender', 'rm -rf', U).ok)
  const r = await h.usa('blender', 'info', U, async () => { throw new Error('crollato') })
  assert.ok(!r.ok); assert.equal(h.registro.at(-1)!.esito, 'errore')
  h.disattiva('blender'); assert.ok(!h.puo('blender', 'info', U).ok)
  h.disattiva('blender', false); assert.ok(h.puo('blender', 'info', U).ok)
})

test('prova fallita → "errore" e blocco; le proposte di installazione sono solo testo, con avviso licenza', () => {
  const h = new Hub(() => 1)
  h.rileva('blender', { trovato: true }); h.provaEseguita('blender', { ok: false, errore: 'esce con 1' })
  assert.equal(h.stato('blender').stato, 'errore'); assert.ok(!h.puo('blender', 'info', U).ok)
  const p = h.proposteInstallazione()
  assert.ok(p.every((x) => typeof x.comando === 'string'))
  assert.ok(p.find((x) => x.id === 'openscad')!.attenzione)
  assert.ok(!p.some((x) => x.id === 'blender'), 'già rilevato: non si propone')
})
