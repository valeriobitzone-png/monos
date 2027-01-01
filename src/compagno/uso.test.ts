import { test } from 'node:test'
import assert from 'node:assert/strict'
import { interpretaRisposta, mappaPunto, eseguiCiclo, testoSegreto, delicata, type AzioneUso, type Dipendenze } from './uso.ts'
import { campoSensibile, clicDelicato, normalizzaProfilo, chiaviDisponibili, descriviPagina } from './browser.ts'
import { sistemaAiuto } from './aiuto.ts'

test('interpretaRisposta: insieme chiuso, per modo', () => {
  assert.deepEqual(interpretaRisposta('Ecco: ```json\n{"a":"clicca","x":10,"y":20,"motivo":"apre il menu"}\n```', 'schermo'), { a: 'clicca', x: 10, y: 20, motivo: 'apre il menu' })
  assert.equal(interpretaRisposta('{"a":"b_clicca","i":3}', 'schermo'), null)       // azione del browser in modo schermo
  assert.deepEqual(interpretaRisposta('{"a":"b_clicca","i":3}', 'browser'), { a: 'b_clicca', i: 3 })
  for (const x of ['', 'nulla', '{"a":"rm","x":1}', '{"a":"clicca","x":"1","y":2}', '{"a":"scrivi","testo":""}', '{"a":"tasto","tasto":"cmd+q"}', '{"a":"apri_url","url":"file:///etc/passwd"}', '{"a":"b_clicca","i":-1}', '{"a":"clicca","x":1']) assert.equal(interpretaRisposta(x, 'schermo'), null, x)
  assert.equal((interpretaRisposta('{"a":"attendi","ms":999999}', 'schermo') as { ms: number }).ms, 10000)
  assert.equal((interpretaRisposta('testo {"a":"scrivi","testo":"graffa } dentro"} altro', 'schermo') as { testo: string }).testo, 'graffa } dentro')
  assert.equal(interpretaRisposta('{"a":"fine"}', 'schermo')?.a, 'fine')
})
test('segreti e passi delicati', () => {
  assert.ok(testoSegreto('la mia password è x')); assert.ok(testoSegreto('4111 1111 1111 1111')); assert.ok(!testoSegreto('ciao 12'))
  assert.ok(delicata({ a: 'clicca', x: 1, y: 1, sensibile: true })); assert.ok(delicata({ a: 'clicca', x: 1, y: 1, motivo: 'Conferma e paga' })); assert.ok(!delicata({ a: 'clicca', x: 1, y: 1, motivo: 'apre il menu' }))
})
test('mappaPunto: dall’immagine allo schermo, fuori = null', () => {
  const sch = { x: 0, y: 0, w: 1920, h: 1080 }, img = { w: 1600, h: 900 }
  assert.deepEqual(mappaPunto({ x: 800, y: 450 }, img, sch), { x: 960, y: 540 })
  assert.deepEqual(mappaPunto({ x: 0, y: 0 }, img, { x: -1920, y: 100, w: 1920, h: 1080 }), { x: -1920, y: 100 })
  assert.equal(mappaPunto({ x: 1600, y: 10 }, img, sch), null); assert.equal(mappaPunto({ x: -1, y: 10 }, img, sch), null); assert.equal(mappaPunto({ x: NaN, y: 1 }, img, sch), null)
})

function finto(risposte: string[], extra: Partial<Dipendenze> = {}) {
  const fatte: AzioneUso[] = [], passi: string[] = []; let k = 0
  const d: Dipendenze = {
    modo: 'schermo', compito: 'prova', chiaviProfilo: [], osserva: async () => ({ descrizione: 'x', img: { w: 100, h: 100 }, schermo: { x: 0, y: 0, w: 100, h: 100 } }),
    chiedi: async () => risposte[k++] ?? '{"a":"fine","esito":"ok"}', esegui: async (a) => { fatte.push(a); return { ok: true } },
    conferma: async () => true, deveFermarsi: () => false, inGioco: () => false, passo: (s) => passi.push(s), ...extra,
  }
  return { d, fatte, passi }
}
test('ciclo: esegue, finisce, rispetta massimo e arresto', async () => {
  let f = finto(['{"a":"clicca","x":5,"y":5}', '{"a":"scrivi","testo":"ciao"}', '{"a":"fine","esito":"Fatto"}'])
  assert.deepEqual(await eseguiCiclo(f.d), { esito: 'fine', passi: 2, messaggio: 'Fatto' }); assert.equal(f.fatte.length, 2)
  f = finto(Array(20).fill('{"a":"scorri","direzione":"giu"}'), { massimo: 3 })
  assert.equal((await eseguiCiclo(f.d)).esito, 'max'); assert.equal(f.fatte.length, 3)
  let n = 0; f = finto(Array(20).fill('{"a":"attendi","ms":0}'), { deveFermarsi: () => ++n > 3 })
  assert.equal((await eseguiCiclo(f.d)).esito, 'interrotto')
})
test('ciclo: risposta non valida, segreti, giochi, passi delicati', async () => {
  assert.equal((await eseguiCiclo(finto(['boh', 'boh']).d)).esito, 'errore')
  const s = finto(['{"a":"scrivi","testo":"password123"}']); assert.equal((await eseguiCiclo(s.d)).esito, 'rifiutato'); assert.equal(s.fatte.length, 0)
  const g = finto(['{"a":"clicca","x":1,"y":1}'], { inGioco: () => true }); const rg = await eseguiCiclo(g.d); assert.equal(rg.esito, 'rifiutato'); assert.match(rg.messaggio, /gioco/); assert.equal(g.fatte.length, 0)
  const ok = finto(['{"a":"attendi","ms":0}', '{"a":"fine","esito":"ok"}'], { inGioco: () => true }); assert.equal((await eseguiCiclo(ok.d)).esito, 'fine')   // attendere non è giocare
  let chiesto = 0; const del = finto(['{"a":"clicca","x":1,"y":1,"sensibile":true,"motivo":"Paga"}'], { conferma: async () => { chiesto++; return false } })
  assert.equal((await eseguiCiclo(del.d)).esito, 'rifiutato'); assert.equal(chiesto, 1); assert.equal(del.fatte.length, 0)
  const si = finto(['{"a":"clicca","x":1,"y":1,"sensibile":true}', '{"a":"fine","esito":"ok"}'], { conferma: async () => true }); await eseguiCiclo(si.d); assert.equal(si.fatte.length, 1)
  const er = finto(['{"a":"clicca","x":1,"y":1}'], { esegui: async () => ({ ok: false, errore: 'Serve il permesso' }) }); const re = await eseguiCiclo(er.d); assert.equal(re.esito, 'errore'); assert.equal(re.messaggio, 'Serve il permesso')
})
test('ciclo browser: compila con chiavi, niente valori al modello', async () => {
  let visto = ''
  const f = finto(['{"a":"b_compila","i":2,"chiave":"email"}', '{"a":"fine","esito":"ok"}'], { modo: 'browser', chiaviProfilo: ['email'], chiedi: (async (s: string, q: string) => { visto += s + q; return visto.includes('Già fatto') ? '{"a":"fine","esito":"ok"}' : '{"a":"b_compila","i":2,"chiave":"email"}' }) as Dipendenze['chiedi'] })
  const r = await eseguiCiclo(f.d); assert.equal(r.esito, 'fine'); assert.equal(f.fatte[0].a, 'b_compila'); assert.ok(visto.includes('email')); assert.ok(!visto.includes('@'))
})

test('browser: campi sensibili, clic delicati, profilo chiuso', () => {
  assert.ok(campoSensibile({ tipo: 'password' })); assert.ok(campoSensibile({ autocomplete: 'cc-number' })); assert.ok(campoSensibile({ etichetta: 'Numero carta' })); assert.ok(campoSensibile({ nome: 'iban' }))
  assert.ok(!campoSensibile({ tipo: 'email', etichetta: 'Email', autocomplete: 'email' }))
  assert.ok(clicDelicato({ etichetta: 'Conferma ordine' })); assert.ok(clicDelicato({ invia: true, etichetta: 'Vai' })); assert.ok(!clicDelicato({ etichetta: 'Mostra altro' }))
  const p = normalizzaProfilo({ nome: ' Valerio ', email: 'a@b.it', cap: '00100', password: 'x', telefono: '4111 1111 1111 1111', altro: 'no' })
  assert.deepEqual(p, { nome: 'Valerio', email: 'a@b.it', cap: '00100' }); assert.deepEqual(chiaviDisponibili(p), ['nome', 'email', 'cap'])
  const t = descriviPagina({ url: 'https://x.it', titolo: 'X', testo: 'ciao', elementi: [{ i: 0, tag: 'input', tipo: 'password', etichetta: 'Password', valore: 'segreto', sensibile: true }, { i: 1, tag: 'input', tipo: 'text', etichetta: 'Nome', valore: 'Val' }] })
  assert.ok(!t.includes('segreto')); assert.ok(t.includes('SENSIBILE')); assert.ok(t.includes('«Val»'))
})
test('aiuto: coach nei giochi senza trucchi', () => {
  assert.match(sistemaAiuto('gioco'), /coach/); assert.match(sistemaAiuto('gioco'), /cheat/); assert.doesNotMatch(sistemaAiuto('altro'), /coach/)
})
