import test from 'node:test'
import assert from 'node:assert/strict'
import { conCapsula, costruisciCapsula } from './capsulaSessione.ts'

const chat = (n: number) => Array.from({ length: n }, (_, i) => i % 2 === 0
  ? { ruolo: 'utente' as const, testo: `Domanda numero ${i}: sistema src/lib/file${i}.ts per favore? ` + 'x'.repeat(400) }
  : { ruolo: 'assistente' as const, testo: `Ho sistemato il file ${i}.\nFatto: aggiunto il controllo.\n\`\`\`ts\nconst a=1\n\`\`\`\nVedi https://example.com/${i} ` + 'y'.repeat(400) })

test('storia corta: invariata', () => { const s = chat(8); assert.equal(conCapsula(s), s) })
test('storia lunga: molto più corta e con gli ultimi messaggi interi', () => {
  const s = chat(30), r = conCapsula(s)
  const car = (l: { testo: string }[]) => l.reduce((n, x) => n + x.testo.length, 0)
  assert.ok(car(r) < car(s) * 0.4)
  assert.equal(r[r.length - 1].testo, s[s.length - 1].testo)
  assert.match(r[0].testo, /Riassunto automatico/)
})
test('i ruoli restano alternati e il confine è stabile per più turni', () => {
  const a = conCapsula(chat(30)), b = conCapsula(chat(31)), c = conCapsula(chat(32))
  for (let i = 1; i < a.length; i++) assert.notEqual(a[i].ruolo, a[i - 1].ruolo)
  assert.equal(a[0].testo.split('\n')[1], c[0].testo.split('\n')[1] ?? a[0].testo.split('\n')[1])
  assert.ok(b.length > 0)
})
test('la capsula contiene solo ciò che c’era: file, url, esiti', () => {
  const c = costruisciCapsula(chat(10))
  assert.ok(c.file?.includes('src/lib/file0.ts'))
  assert.ok(c.url?.some((u) => u.includes('example.com')))
  assert.ok(c.turni.some((t) => t.e?.[0].startsWith('Fatto')))
  assert.ok(JSON.stringify(c).length <= 1600)
})
test('turni omessi per spazio sono contati, non nascosti', () => {
  const c = costruisciCapsula(chat(60), 700)
  assert.ok((c.persi ?? 0) > 0)
  assert.ok(JSON.stringify(c).length <= 700 || c.turni.length === 2)
})

test('i fatti detti all’inizio sopravvivono anche in una chat lunga', () => {
  const s = [
    { ruolo: 'utente' as const, testo: 'Il file da non toccare è src/lib/sicuro.ts. Poi ' + 'x'.repeat(300) },
    { ruolo: 'assistente' as const, testo: 'Ho deciso così: il limite è 42 richieste al minuto.\n' + 'y'.repeat(300) },
    ...chat(40),
  ]
  const testo = conCapsula(s).map((m) => m.testo).join('\n')
  assert.ok(testo.includes('src/lib/sicuro.ts'))
  assert.ok(testo.includes('il limite è 42 richieste al minuto'))
})
