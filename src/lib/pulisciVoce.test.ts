import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pulisciPerVoce } from './pulisciVoce.ts'
test('toglie codice, tabelle, URL e simboli; tiene il testo', () => {
  const t = '## Titolo\n- **uno** e `due`\n```js\nconsole.log(1)\n```\n| a | b |\n|---|---|\nVedi https://x.it/p ora.'
  assert.equal(pulisciPerVoce(t), 'Titolo\nuno e due\nVedi ora.')
})
test('testo semplice invariato', () => assert.equal(pulisciPerVoce('Ciao, come stai?'), 'Ciao, come stai?'))
