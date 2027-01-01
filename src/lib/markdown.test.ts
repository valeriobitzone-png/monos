import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blocchi, inline, èSemplice } from './markdown.ts'

test('inline: grassetto, corsivo, codice, link https, niente HTML', () => {
  const r = inline('a **b** *c* `d` [e](https://x.it) <b>f</b> snake_case_ok')
  assert.deepEqual(r.map((x) => x.t), ['testo', 'forte', 'testo', 'enfasi', 'testo', 'codice', 'testo', 'link', 'testo'])
  assert.equal((r.find((x) => x.t === 'link') as { href: string }).href, 'https://x.it')
  assert.equal((r[8] as { v: string }).v.includes('<b>f</b>'), true)   // l'HTML resta testo
  assert.equal(inline('[x](javascript:alert(1))').every((x) => x.t === 'testo'), true)   // solo http(s)
  assert.equal(inline('a_b_c').length, 1)
})

test('blocchi: titoli, elenchi, citazioni, righe, tabelle', () => {
  const b = blocchi('# Titolo\n\nUn paragrafo\ncon due righe.\n\n- uno\n- due\n\n1. a\n2. b\n\n> citato\n\n---\n\n| A | B |\n|---|---|\n| 1 | 2 |')
  assert.deepEqual(b.map((x) => x.t), ['titolo', 'p', 'elenco', 'elenco', 'citazione', 'riga', 'tabella'])
  assert.equal((b[2] as { ordinato: boolean }).ordinato, false)
  assert.equal((b[3] as { ordinato: boolean }).ordinato, true)
  const t = b[6] as { testa: unknown[]; corpo: unknown[][] }
  assert.equal(t.testa.length, 2); assert.equal(t.corpo.length, 1)
})

test('streaming: un blocco a metà non rompe nulla e il testo semplice resta semplice', () => {
  assert.equal(èSemplice(blocchi('Ciao, tutto bene?')), true)
  assert.equal(èSemplice(blocchi('Ciao **bold')), true)       // grassetto non chiuso: ancora testo
  assert.doesNotThrow(() => blocchi('| A | B |\n|--'))
  assert.doesNotThrow(() => blocchi('> '))
  assert.equal(èSemplice(blocchi('- uno')), false)
})
