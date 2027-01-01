// Porta nel Workspace SOLO testo MIT di terzi (skill in Markdown), con LICENSE, commit e hash. Nessuno script, hook o eseguibile.
// Uso: node scripts/terze_parti.mjs <cartella dei cloni>   (es. /tmp/rif)  → terze_parti/ + src/terze_parti/testi.ts
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execSync } from 'node:child_process'
import { join, dirname } from 'node:path'
const base = process.argv[2] ?? '/tmp/rif'
const PIANO = [
  { id: 'ponytail', repo: 'https://github.com/DietrichGebert/ponytail', file: ['skills/ponytail/SKILL.md', 'skills/ponytail-review/SKILL.md', 'skills/ponytail-audit/SKILL.md'] },
  { id: 'diagram-design', repo: 'https://github.com/cathrynlavery/diagram-design', file: ['skills/diagram-design/SKILL.md', 'skills/diagram-design/references/style-guide.md', 'skills/diagram-design/references/layout-budget.md', 'skills/diagram-design/references/type-flowchart.md', 'skills/diagram-design/references/type-architecture.md', 'skills/diagram-design/references/type-loop.md'] },
  { id: 'superpowers', repo: 'https://github.com/obra/superpowers', file: ['skills/writing-plans/SKILL.md', 'skills/test-driven-development/SKILL.md', 'skills/verification-before-completion/SKILL.md', 'skills/systematic-debugging/SKILL.md', 'skills/brainstorming/SKILL.md'] },
]
rmSync('terze_parti', { recursive: true, force: true })
const man = ['# Terze parti MIT: solo testo', '', 'Verificato il 11 nov 2026 leggendo il file LICENSE di ciascun repository. Nessuno script, hook o eseguibile.', '']
const testi = {}
for (const p of PIANO) {
  const d = join(base, p.id)
  const lic = readFileSync(join(d, 'LICENSE'), 'utf8')
  if (!/^\s*MIT License/i.test(lic)) throw new Error(`${p.id}: LICENSE non MIT, non si porta nulla`)
  const commit = execSync('git rev-parse HEAD', { cwd: d }).toString().trim()
  const copyright = lic.split('\n').find((l) => /^Copyright/.test(l)) ?? ''
  mkdirSync(join('terze_parti', p.id), { recursive: true })
  copyFileSync(join(d, 'LICENSE'), join('terze_parti', p.id, 'LICENSE'))
  man.push(`## ${p.id}`, `- repository: ${p.repo}`, `- commit: ${commit}`, `- ${copyright}`, '- file:')
  for (const f of p.file) {
    const src = join(d, f); if (!existsSync(src)) throw new Error(`manca ${p.id}/${f}`)
    const testo = readFileSync(src, 'utf8')
    const out = join('terze_parti', p.id, f.replace(/\//g, '__'))
    writeFileSync(out, testo)
    testi[`${p.id}/${f}`] = testo
    man.push(`  - ${f} — sha256 ${createHash('sha256').update(testo).digest('hex').slice(0, 16)}`)
  }
  man.push('')
}
writeFileSync('terze_parti/MANIFEST.md', man.join('\n'))
mkdirSync('src/terze_parti', { recursive: true })
writeFileSync('src/terze_parti/testi.ts', `// Generato da scripts/terze_parti.mjs. Testi MIT di terzi: vedi terze_parti/MANIFEST.md.\nexport const TESTI: Record<string, string> = ${JSON.stringify(testi, null, 1)}\n`)
console.log(Object.keys(testi).length, 'file,', PIANO.length, 'repository')
