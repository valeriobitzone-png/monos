// Controllo di gusto del Workspace (regole di mono-ui-gusto). ROTTO = non si consegna; GUSTO = da guardare.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'

const radice = process.argv[2] ?? 'src'
const file = []
;(function visita(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n)
    if (statSync(p).isDirectory()) visita(p)
    else if (['.ts', '.tsx', '.css'].includes(extname(p)) && !p.endsWith('.test.ts') && !p.includes('/ui/shadcn/') && !p.includes('/terze_parti/')) file.push(p) // shadcn/ui e terze_parti: codice e testi di terzi (MIT), hanno la loro scala
  }
})(radice)

const rotto = [], gusto = []
const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u
for (const f of file) {
  const t = readFileSync(f, 'utf8')
  const righe = t.split('\n')
  righe.forEach((r, i) => {
    const pos = `${f}:${i + 1}`
    if (emoji.test(r) && !/(^|\/)emoji(\.test)?\.ts$/.test(f)) rotto.push(`${pos} emoji al posto di un'icona`)
    if (/(indigo|violet|purple)-\d{2,3}/.test(r) || /gradient.*(indigo|violet|purple)/.test(r)) rotto.push(`${pos} sfumatura indaco/viola generica`)
    if (f.endsWith('.tsx') && /#[0-9a-fA-F]{3,8}\b/.test(r) && !/aria|href|&#/.test(r)) gusto.push(`${pos} esadecimale nel componente (usare un token)`)
    if (/focus:outline-none|outline-none/.test(r) && !/focus-visible/.test(r) && !f.endsWith('Foglio.tsx') && !f.endsWith('Emoji.tsx')) rotto.push(`${pos} outline tolto senza focus-visibile`)
  })
  if (f.endsWith('.css') && /@keyframes|animation:/.test(t) && !/prefers-reduced-motion/.test(t)) rotto.push(`${f} animazione senza alternativa per movimento ridotto`)
}
const tsx = file.filter((f) => f.endsWith('.tsx')).map((f) => readFileSync(f, 'utf8')).join('\n')
const corpi = new Set([...tsx.matchAll(/\btext-(nota|base|corpo|titolo|grande)\b/g)].map((m) => m[1]))
const raggi = new Set([...tsx.matchAll(/\brounded(?:-t)?-(s|m|pieno)\b/g)].map((m) => m[1]))
const grezzi = [...tsx.matchAll(/\b(?:text|rounded)-\[|\btext-(xs|sm|lg|xl|2xl|3xl)\b|\brounded-(sm|md|lg|xl|2xl|3xl|full)\b/g)]
if (grezzi.length) gusto.push(`${grezzi.length} classi fuori dalla scala chiusa (corpi/raggi)`)
console.log(`File letti: ${file.length} · corpi di testo: ${corpi.size} · raggi: ${raggi.size}`)
console.log(`ROTTO: ${rotto.length}`); rotto.forEach((x) => console.log('  - ' + x))
console.log(`GUSTO: ${gusto.length}`); gusto.forEach((x) => console.log('  - ' + x))
process.exit(rotto.length ? 1 : 0)
