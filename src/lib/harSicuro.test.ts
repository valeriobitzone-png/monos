import test from 'node:test'
import assert from 'node:assert/strict'
import { ripulisciHar, riassuntoChiamate } from './harSicuro.ts'
const har = { log: { entries: [{
  request: { method: 'POST', url: 'https://api.esempio.it/oauth/token?code=ABC123SECRET&state=xyz', headers: [{ name: 'Authorization', value: 'Bearer eyJhbGciOi.eyJzdWIiOjF9.firma' }, { name: 'Accept', value: 'application/json' }],
    cookies: [{ name: 'sid', value: 'sessione-segreta-123' }], postData: { mimeType: 'application/json', text: '{"password":"hunter2hunter2","nome":"Valerio"}' } },
  response: { status: 200, headers: [{ name: 'Set-Cookie', value: 'sid=altrosegreto999' }], content: { mimeType: 'application/json', text: '{"access_token":"tok_live_9f8e7d6c5b4a"}' } },
}] } }
test('nessun segreto sopravvive e l\'originale non cambia', () => {
  const fuori = JSON.stringify(ripulisciHar(har))
  for (const s of ['ABC123SECRET', 'eyJhbGciOi', 'sessione-segreta-123', 'hunter2hunter2', 'altrosegreto999', 'tok_live_9f8e7d6c5b4a']) assert.ok(!fuori.includes(s), `trapela ${s}`)
  assert.ok(fuori.includes('application/json')); assert.ok(JSON.stringify(har).includes('hunter2hunter2'))
})
test('riassunto senza corpi', () => {
  const r = riassuntoChiamate(har); assert.equal(r[0].metodo, 'POST'); assert.equal(r[0].stato, 200); assert.ok(!r[0].url.includes('ABC123SECRET'))
})
