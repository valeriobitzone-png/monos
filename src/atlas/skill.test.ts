import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scegliSkill, designMd, SKILL } from './skill.ts'

test('mai più di 3 skill, anche con una richiesta che le tocca tutte', () => {
  const r = scegliSkill('un grafico accessibile con animazione, testo in italiano, libreria con licenza e una pagina bella')
  assert.ok(r.length <= 3 && r.length >= 1)
  assert.equal(new Set(r.map((x) => x.skill.id)).size, r.length)
})
test('un grafico dati attiva dati onesti e accessibilità', () => {
  const ids = scegliSkill('fammi un grafico a barre con i numeri').map((x) => x.skill.id)
  assert.ok(ids.includes('dati-onesti') && ids.includes('accessibilita'), ids.join())
})
test('un effetto luminoso attiva il movimento', () => assert.equal(scegliSkill('un bordo che si illumina')[0].skill.id, 'movimento'))
test('senza parole utili resta il gusto di base; max 1 rispettato', () => {
  assert.equal(scegliSkill('ciao')[0].skill.id, 'gusto-mono')
  assert.equal(scegliSkill('grafico dati animazione', 1).length, 1)
})
test('DESIGN.md contiene le regole delle skill scelte e ogni skill ha regole', () => {
  const md = designMd('grafico a barre')
  assert.match(md, /# DESIGN\.md/); assert.match(md, /Dati onesti/)
  assert.ok(SKILL.every((s) => s.regole.length >= 3 && s.quando.length >= 5))
})
