// SBOM CycloneDX 1.5 dal package-lock.json (tutte le dipendenze, anche transitive) con licenza letta da node_modules.
// Uso: node scripts/sbom.mjs  → docs/sbom/sbom.cdx.json + docs/sbom/SBOM.md
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
const radice = JSON.parse(readFileSync('package.json', 'utf8'))
const diretti = new Set([...Object.keys(radice.dependencies ?? {}), ...Object.keys(radice.devDependencies ?? {})])
const comp = []
for (const [chiave, d] of Object.entries(lock.packages ?? {})) {
  if (!chiave) continue
  const nome = chiave.replace(/^.*node_modules\//, '')
  let lic = d.license
  const pj = `${chiave}/package.json`
  if (!lic && existsSync(pj)) { try { const j = JSON.parse(readFileSync(pj, 'utf8')); lic = typeof j.license === 'string' ? j.license : j.license?.type } catch { /* resta sconosciuta */ } }
  comp.push({
    type: 'library', 'bom-ref': `${nome}@${d.version}`, name: nome, version: d.version,
    purl: `pkg:npm/${nome.replace('@', '%40')}@${d.version}`,
    scope: d.dev ? 'excluded' : 'required',
    licenses: lic ? [{ license: /[ ()]/.test(lic) ? { name: lic } : { id: lic } }] : [],
    hashes: d.integrity ? [{ alg: 'SHA-512', content: Buffer.from(d.integrity.replace(/^sha512-/, ''), 'base64').toString('hex') }] : [],
    properties: [{ name: 'monos:diretta', value: String(diretti.has(nome)) }, ...(d.optional ? [{ name: 'monos:opzionale', value: 'true' }] : [])],
  })
}
const uniche = [...new Map(comp.map((c) => [c['bom-ref'], c])).values()].sort((a, b) => a.name.localeCompare(b.name))
const bom = { bomFormat: 'CycloneDX', specVersion: '1.5', version: 1, metadata: { timestamp: new Date().toISOString(), component: { type: 'application', name: radice.name, version: radice.version, licenses: [{ license: { id: radice.license } }] } }, components: uniche }
mkdirSync('docs/sbom', { recursive: true })
writeFileSync('docs/sbom/sbom.cdx.json', JSON.stringify(bom, null, 1))
const conta = {}
for (const c of uniche) { const l = c.licenses[0]?.license; const k = l?.id ?? l?.name ?? 'SCONOSCIUTA'; conta[k] = (conta[k] ?? 0) + 1 }
const nonPerm = Object.entries(conta).filter(([k]) => !/^(MIT|Apache-2\.0|ISC|0BSD|BSD-[23]-Clause)$/.test(k))
const md = [`# SBOM — ${radice.name} ${radice.version}`, '', `Formato CycloneDX 1.5 · ${uniche.length} componenti (${uniche.filter((c) => c.scope === 'required').length} di runtime, ${uniche.filter((c) => c.scope === 'excluded').length} solo sviluppo) · generato da package-lock.json`, '', '## Licenze', '', '| Licenza | Componenti |', '|---|---|', ...Object.entries(conta).sort((a, b) => b[1] - a[1]).map(([k, n]) => `| ${k} | ${n} |`), '', '## Fuori dalla policy permissiva (da guardare)', '', ...(nonPerm.length ? nonPerm.map(([k, n]) => `- ${k}: ${n}`) : ['Nessuna.']), '', ...(nonPerm.length ? ['Componenti:', '', ...uniche.filter((c) => nonPerm.some(([k]) => (c.licenses[0]?.license.id ?? c.licenses[0]?.license.name ?? 'SCONOSCIUTA') === k)).map((c) => `- ${c.name}@${c.version} (${c.scope === 'required' ? 'runtime' : 'sviluppo'}) — ${c.licenses[0]?.license.id ?? c.licenses[0]?.license.name ?? 'SCONOSCIUTA'}`)] : []), ''].join('\n')
writeFileSync('docs/sbom/SBOM.md', md)
console.log(`${uniche.length} componenti; fuori policy: ${nonPerm.map(([k, n]) => `${k}=${n}`).join(', ') || 'nessuno'}`)
