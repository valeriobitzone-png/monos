import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spezza } from './testo.ts'

test('solo prosa resta prosa', () => assert.deepEqual(spezza('Ciao\nmondo'), [{ t: 'testo', v: 'Ciao\nmondo' }]))
test('un blocco di codice con la lingua', () => {
  assert.deepEqual(spezza('Ecco:\n```ts\nconst a = 1\n```\nFatto.'), [
    { t: 'testo', v: 'Ecco:' }, { t: 'codice', lingua: 'ts', v: 'const a = 1' }, { t: 'testo', v: 'Fatto.' },
  ])
})
test('un blocco non ancora chiuso (risposta in arrivo) è già codice', () => {
  assert.deepEqual(spezza('Prova\n```py\nprint(1'), [{ t: 'testo', v: 'Prova' }, { t: 'codice', lingua: 'py', v: 'print(1' }])
})
test('più blocchi e testo vuoto', () => {
  const p = spezza('```\na\n```\n\n```sh\nb\n```')
  assert.deepEqual(p.map((x) => x.t), ['codice', 'codice'])
  assert.deepEqual(spezza(''), [])
})
