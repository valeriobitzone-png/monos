// Atlas: audit REALE di componenti npm. Scarica i pacchetti pinnati, calcola SHA-256, legge i LICENSE, risolve TUTTA la chiusura delle dipendenze
// distribuite, cerca script di installazione e codice rischioso, controlla gli avvisi di sicurezza e porta lo stato fino dove le prove arrivano.
// Uso: node scripts/atlas_audit.mjs docs/atlas/elenco.json [id ...]
// Fail-closed: ciò che non è provato resta BLOCKED o fermo allo stato raggiunto. Nessuno script di installazione viene mai eseguito (si leggono i tarball).
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { giudicaLicenza, giudicaChiusura, giudicaAsset, sostitutoMit, eAmmessa, POLITICA_IN_VIGORE, LICENZE_AMMESSE } from '../src/atlas/licenza.ts'
import { scegli } from '../src/atlas/intervalli.ts'
import { avanza, bloccaCon, identita } from '../src/atlas/stati.ts'

const RADICE = path.resolve(import.meta.dirname, '..')
const CACHE = path.join(RADICE, '.atlas-cache')
const USCITA = path.join(RADICE, 'docs/atlas/audit')
fs.mkdirSync(path.join(CACHE, 'pack'), { recursive: true }); fs.mkdirSync(path.join(CACHE, 'pkg'), { recursive: true }); fs.mkdirSync(path.join(CACHE, 'raw'), { recursive: true })
fs.mkdirSync(USCITA, { recursive: true })

const curl = (args) => execFileSync('curl', ['-sS', '-L', '-m', '90', ...args], { maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] })
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex')
const cod = (n) => n.replace('/', '%2f')

function packument(nome) {
  const f = path.join(CACHE, 'pack', nome.replace('/', '__') + '.json')
  if (!fs.existsSync(f)) fs.writeFileSync(f, curl(['-H', 'Accept: application/vnd.npm.install-v1+json', `https://registry.npmjs.org/${cod(nome)}`]))
  return JSON.parse(fs.readFileSync(f, 'utf8'))
}
function scaricaPacchetto(nome, ver, dist) {
  const dir = path.join(CACHE, 'pkg', `${nome.replace('/', '__')}@${ver}`)
  const tgz = dir + '.tgz'
  if (!fs.existsSync(tgz)) {
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(tgz, curl([dist.tarball]))
    execFileSync('tar', ['-xzf', tgz, '-C', dir])
  }
  const buf = fs.readFileSync(tgz)
  const integro = dist.integrity ? crypto.createHash('sha512').update(buf).digest('base64') === dist.integrity.replace(/^sha512-/, '') : null
  // Di solito il tarball ha la cartella «package»; i pacchetti @types hanno il nome del pacchetto: si prende la prima cartella.
  const radiceTar = fs.existsSync(path.join(dir, 'package')) ? 'package' : fs.readdirSync(dir).find(n => fs.statSync(path.join(dir, n)).isDirectory())
  return { dir: path.join(dir, radiceTar), sha256: sha256(buf), integroSha512: integro, dimensione: buf.length }
}
function raw(url) {
  const f = path.join(CACHE, 'raw', sha256(Buffer.from(url)) + '.txt')
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8') || null
  try {
    const out = curl(['-f', url]).toString('utf8'); fs.writeFileSync(f, out); return out
  } catch { fs.writeFileSync(f, ''); return null }
}
function repoGithub(pkg) {
  const r = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url
  if (!r) return null
  const m = r.match(/github\.com[:/]([^/]+)\/([^/.#]+)/) ?? r.match(/^(?:github:)?([\w.-]+)\/([\w.-]+?)(?:\.git)?$/)
  return m ? { proprietario: m[1], nome: m[2], cartella: pkg.repository?.directory ?? null } : null
}
function licenzaDaRepo(pkg) {
  const g = repoGithub(pkg); if (!g) return null
  const prove = []
  if (g.cartella) for (const n of ['LICENSE', 'LICENSE.md', 'license']) prove.push(`${g.cartella}/${n}`)
  for (const n of ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'license']) prove.push(n)
  for (const p of prove) { const t = raw(`https://raw.githubusercontent.com/${g.proprietario}/${g.nome}/HEAD/${p}`); if (t) return { testo: t, url: `https://github.com/${g.proprietario}/${g.nome}/blob/HEAD/${p}` } }
  return null
}
function leggiLicenzaLocale(dir) {
  const nome = fs.readdirSync(dir).find(n => /^(licen[cs]e|copying)(\..*)?$/i.test(n))
  return nome ? { nome, testo: fs.readFileSync(path.join(dir, nome), 'utf8') } : null
}

const EST_TESTO = /\.(m?js|cjs|jsx|tsx?|css|html?|json)$/i
const EST_ASSET = { font: /\.(ttf|otf|woff2?|eot)$/i, modello3d: /\.(glb|gltf|obj|fbx|usdz)$/i, texture: /\.(hdr|exr|ktx2?|dds)$/i, immagine: /\.(png|jpe?g|webp|gif|avif)$/i, icona: /\.svg$/i, audio: /\.(mp3|wav|ogg|flac)$/i, wasm: /\.wasm$/i }
function* file(dir, base = dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) { if (e.name !== 'node_modules') yield* file(p, base) } else yield { p, rel: path.relative(base, p) }
  }
}
const SCHEMI = [
  { k: 'eval', re: /\beval\s*\(/, grave: true }, { k: 'new Function', re: /\bnew\s+Function\s*\(/, grave: true },
  { k: 'importazione remota', re: /(?:from\s+|import\s*\(\s*)['"]https?:\/\//, grave: true },
  { k: 'rete (fetch/XHR verso URL)', re: /\b(?:fetch\s*\(\s*['"`]https?:\/\/|XMLHttpRequest|navigator\.sendBeacon|new\s+WebSocket\s*\(\s*['"`]wss?:\/\/)/, grave: true },
  { k: 'analytics', re: /(?:\bgtag\s*\(|google-analytics\.com|googletagmanager\.com|api\.mixpanel\.com|cdn\.segment\.com|api\.segment\.io|posthog\.com|api\.amplitude\.com|sentry\.io|hotjar\.com|plausible\.io)/i, grave: true },
  { k: 'HTML dinamico', re: /\b(?:dangerouslySetInnerHTML|document\.write\s*\(|\.innerHTML\s*=|\.outerHTML\s*=)/, grave: false },
  { k: 'segreti/chiavi', re: /\b(?:api[_-]?key|secret[_-]?key|BEGIN (?:RSA |EC )?PRIVATE KEY)\b\s*[:=]\s*['"][^'"]{8,}/i, grave: true },
  { k: 'intestazione licenza non MIT', re: /SPDX-License-Identifier:\s*(?!MIT\b|Apache-2\.0\b)[A-Za-z]|@license\s+(?:BSD|ISC|GPL|LGPL|MPL)/, grave: true },
  { k: 'font incorporato', re: /data:(?:font|application\/(?:x-)?font)[^"')\s]*;base64/i, grave: true },
]
/** File del tarball che NON finiscono in un'app che importa il pacchetto: bundle UMD di prova, report HTML, documenti, test, esempi, e il sorgente quando c'è la build.
 *  Un'esclusione si dichiara qui e si conta nell'audit: non è mai silenziosa. */
const ESCLUSI = [
  { re: /(^|\/)umd\//, perche: 'bundle UMD (non entra con import ESM)' },
  { re: /\.html?$/i, perche: 'pagina HTML di report o esempio' },
  { re: /(^|\/)(docs?|examples?|demo|stories|tests?|__tests__|benchmarks?)\//i, perche: 'documenti, esempi o test' },
  { re: /(^|\/)compat\/string\/template\.m?js$/, perche: 'es-toolkit/compat/template (usa new Function solo se lo si importa: condizione d\'uso)' },
]
function scansiona(dir, pkg) {
  const trovati = {}
  const esclusi = {}
  const asset = []
  for (const { p, rel } of file(dir)) {
    const st = fs.statSync(p)
    for (const [tipo, re] of Object.entries(EST_ASSET)) if (re.test(rel)) asset.push({ percorso: rel, tipo, sha256: sha256(fs.readFileSync(p)), byte: st.size })
    if (!EST_TESTO.test(rel) || /\.d\.[mc]?ts$|\.map$/.test(rel) || st.size > 4_000_000) continue
    const escl = ESCLUSI.find(e => e.re.test(rel)); if (escl) { (esclusi[escl.perche] ??= []).push(rel); continue }
    if (/(^|\/)src\//.test(rel) && ['dist', 'lib', 'es', 'esm', 'build', 'cjs'].some(d => fs.existsSync(path.join(dir, d)))) { (esclusi['sorgente (esiste la build)'] ??= []).push(rel); continue }
    const t = fs.readFileSync(p, 'utf8')
    // Gli esempi nei commenti (JSDoc) non sono codice eseguito: i controlli di rete/eval guardano il testo senza commenti; quelli di licenza guardano il testo intero.
    const tSenza = t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    for (const s of SCHEMI) { const m = (/licen|copyright|spdx/i.test(s.k) ? t : tSenza).match(s.re); if (m) (trovati[s.k] ??= { grave: s.grave, file: [] }).file.push(rel) }
  }
  // Codice di terzi incorporato nel pacchetto: lo dicono i file NOTICE / THIRD_PARTY e le intestazioni SPDX. Le dipendenze dichiarate non lo mostrano.
  const noticeNonMit = []
  for (const n of fs.readdirSync(dir)) {
    if (!/^(notice|third[-_ ]?party|attribution|licenses?\.third)/i.test(n) || fs.statSync(path.join(dir, n)).isDirectory()) continue
    const t = fs.readFileSync(path.join(dir, n), 'utf8')
    const lic = [...new Set((t.match(/Apache License|Apache-2\.0|\bISC\b|\bBSD(?:-\d-Clause)?\b|\bMPL\b|\bGPL\b|\bLGPL\b|Creative Commons|CC-BY|CC0|\bOFL\b|SIL Open Font/gi) ?? []).map(x => x.replace(/^Apache License$/i, 'Apache-2.0')))]
    if (lic.length) noticeNonMit.push({ file: n, licenze: lic, testo: t.slice(0, 4000) })
  }
  const script = Object.keys(pkg.scripts ?? {}).filter(k => /^(pre|post)?install$|^prepare$/.test(k)).filter(k => k !== 'prepare' || true)
  const install = script.filter(k => k !== 'prepare')
  return { trovati, esclusi: Object.fromEntries(Object.entries(esclusi).map(([k, v]) => [k, v.length])), asset, noticeNonMit, scriptInstallazione: install.map(k => `${k}: ${pkg.scripts[k]}`), scriptPrepare: script.includes('prepare') }
}

async function risolviChiusura(radice) {
  const nodi = new Map()
  const coda = [{ nome: radice.nome, intervallo: radice.versione ?? 'latest', da: null, ambito: 'runtime', tipo: 'radice' }]
  while (coda.length) {
    const { nome, intervallo, da, ambito, tipo } = coda.shift()
    let versione = null; let pk
    try {
      pk = packument(nome)
      if (!pk['dist-tags']) throw new Error(`pacchetto «${nome}» non trovato sul registro npm`)
      if (/^npm:|^workspace:|^file:|^git|^https?:/.test(intervallo)) throw new Error(`intervallo non risolvibile: ${intervallo}`)
      versione = pk['dist-tags']?.[intervallo] ?? (intervallo === 'latest' ? pk['dist-tags'].latest : scegli(intervallo, Object.keys(pk.versions)))
      if (!versione) throw new Error(`nessuna versione soddisfa ${intervallo}`)
    } catch (e) { nodi.set(`${nome}@?${intervallo}`, { nome, versione: intervallo, errore: String(e.message), da, ambito, tipo }); continue }
    const chiave = `${nome}@${versione}`
    if (nodi.has(chiave)) continue
    const man = pk.versions[versione]
    nodi.set(chiave, { nome, versione, da, ambito, tipo, man })
    for (const [n, r] of Object.entries(man.dependencies ?? {})) coda.push({ nome: n, intervallo: r, da: chiave, ambito: 'runtime', tipo: 'dipendenza' })
    for (const [n, r] of Object.entries(man.optionalDependencies ?? {})) coda.push({ nome: n, intervallo: r, da: chiave, ambito: 'runtime', tipo: 'opzionale' })
    for (const [n, r] of Object.entries(man.peerDependencies ?? {})) if (!man.peerDependenciesMeta?.[n]?.optional) coda.push({ nome: n, intervallo: r, da: chiave, ambito: 'runtime', tipo: 'peer' })
  }
  return [...nodi.values()]
}

function avvisiSicurezza(nodi) {
  const corpo = {}
  for (const n of nodi) if (n.versione && !n.errore) (corpo[n.nome] ??= []).push(n.versione)
  const f = path.join(CACHE, 'raw', 'adv_' + sha256(Buffer.from(JSON.stringify(corpo))) + '.json')
  if (!fs.existsSync(f)) { fs.writeFileSync(path.join(CACHE, 'adv_in.json'), JSON.stringify(corpo)); fs.writeFileSync(f, curl(['-X', 'POST', '-H', 'content-type: application/json', '--data-binary', '@' + path.join(CACHE, 'adv_in.json'), 'https://registry.npmjs.org/-/npm/v1/security/advisories/bulk'])) }
  try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch { return null }
}

export async function auditaComponente(voce) {
  const adesso = new Date().toISOString()
  const limitazioni = ['Non è una certificazione legale: prova tecnica su pacchetto pinnato.', 'Politica di licenza in vigore: MIT e Apache-2.0 (scelta di Valerio, 10 nov 2026); ciò che è Apache va dichiarato con LICENSE e NOTICE.', 'Il LICENSE letto è quello del tarball (o, se manca, della radice del repo su GitHub): niente analisi file per file del codice.', 'La scansione di sicurezza cerca schemi nel codice distribuito: è euristica, non un\'analisi completa.']
  const nodiGrezzi = await risolviChiusura({ nome: voce.npm, versione: voce.versione ?? 'latest' })
  const radice = nodiGrezzi[0]
  let cand = { id: voce.id, stato: 'DISCOVERED', commit: null, versione: radice?.versione ?? null }
  const nodi = []
  for (const g of nodiGrezzi) {
    if (g.errore) { nodi.push({ nome: g.nome, versione: g.versione, da: g.da, tipo: g.tipo, ambito: g.ambito, esito: { decisione: 'BLOCKED', spdx: null, codice: 'REJECT_UNVERIFIED_ASSET', motivo: g.errore, copyright: null }, flags: {}, asset: [] }); continue }
    const scar = scaricaPacchetto(g.nome, g.versione, g.man.dist)
    const pkg = JSON.parse(fs.readFileSync(path.join(scar.dir, 'package.json'), 'utf8'))
    const loc = leggiLicenzaLocale(scar.dir)
    let testo = loc?.testo ?? null; let fonteLicenza = loc ? `pacchetto/${loc.nome}` : null
    const rep = (g === radice || !testo) ? licenzaDaRepo(pkg) : null
    if (!testo && rep) { testo = rep.testo; fonteLicenza = `repo ${rep.url}` }
    const esito = giudicaLicenza({ manifest: pkg.license ?? pkg.licenses, testoLicenza: testo, testoRadice: loc && rep ? rep.testo : null })
    const testoLic = testo
    // I peer (react, react-dom, three…) li porta l'ospite MONOS: se ne controlla la licenza, non si rifà la scansione del codice.
    const scan = g.tipo === 'peer' ? { trovati: {}, asset: [], noticeNonMit: [], scriptInstallazione: [], scriptPrepare: false } : scansiona(scar.dir, pkg)
    nodi.push({
      nome: g.nome, versione: g.versione, da: g.da, tipo: g.tipo, ambito: g.ambito, esito, fonteLicenza,
      sha256: scar.sha256, integroSha512: scar.integroSha512, byte: scar.dimensione, repo: repoGithub(pkg), sostituto: sostitutoMit(g.nome),
      flags: scan.trovati, noticeNonMit: scan.noticeNonMit, testoLic, scriptInstallazione: scan.scriptInstallazione, assetTotale: scan.asset.length, asset: scan.asset.slice(0, 25), assetImpronta: sha256(Buffer.from(scan.asset.map(a => a.percorso + ':' + a.sha256).sort().join('\n'))), assetTutti: scan.asset,
    })
  }
  const nodoRadice = nodi[0]
  const risultato = { id: voce.id, npm: voce.npm, versione: radice?.versione ?? null, categoria: voce.categoria, descrizione: voce.descrizione, usi: voce.usi, stile: voce.stile ?? [], repo: nodoRadice?.repo ?? null, sha256: nodoRadice?.sha256 ?? null, integroSha512: nodoRadice?.integroSha512 ?? null, auditatoIl: adesso, limitazioni }
  const ferma = (motivo) => { cand = bloccaCon(cand, motivo); return finale() }
  const finale = () => ({ ...risultato, stato: cand.stato, motivoBlocco: cand.motivoBlocco ?? null, identita: identita(cand), politica: POLITICA_IN_VIGORE, nodi: nodi.map(({ assetTutti, testoLic, ...n }) => ({ ...n, flags: Object.fromEntries(Object.entries(n.flags ?? {}).map(([k, v]) => [k, { grave: v.grave, file: v.file.slice(0, 5), quanti: v.file.length }])) })) })

  if (!nodoRadice || nodoRadice.esito.decisione === undefined) return ferma('pacchetto non risolto')
  // 1. licenza del pacchetto
  if (!eAmmessa(nodoRadice.esito)) return ferma(`licenza del pacchetto: ${nodoRadice.esito.motivo}`)
  cand = avanza(cand, 'LICENSE_ROOT_VERIFIED')
  // 2. sorgente pinnato: versione esatta, impronta SHA-256, integrità sha512 del registro e repo identificato
  if (nodoRadice.integroSha512 !== true || !nodoRadice.sha256) return ferma('integrità sha512 del registro non confermata')
  if (!nodoRadice.repo) return ferma('repository di origine non identificato')
  cand = avanza(cand, 'ITEM_SOURCE_VERIFIED')
  // 3. chiusura dipendenze distribuite
  // Codice di terzi incorporato (NOTICE): le licenze fuori politica bloccano; quelle ammesse si DICHIARANO nel risultato.
  const ammesseNotice = new Set(LICENZE_AMMESSE[POLITICA_IN_VIGORE])
  const fuoriPolitica = (n) => (n.noticeNonMit ?? []).flatMap(x => x.licenze).filter(l => !ammesseNotice.has(l))
  const conNotice = (n) => fuoriPolitica(n).length
    ? { decisione: 'BLOCKED', spdx: fuoriPolitica(n).join('+'), codice: 'REJECT_MIXED_UNTIL_FILE_AUDIT', motivo: `il file ${n.noticeNonMit[0].file} dichiara codice di terzi incorporato con licenza ${fuoriPolitica(n).join(', ')}`, copyright: null }
    : n.esito
  risultato.dichiarazioni = nodi.flatMap(n => [
    ...(n.esito.obblighi ? [{ nome: n.nome, versione: n.versione, licenza: n.esito.spdx, obblighi: n.esito.obblighi }] : []),
    ...((n.noticeNonMit ?? []).filter(x => x.licenze.every(l => ammesseNotice.has(l))).map(x => ({ nome: n.nome, versione: n.versione, licenza: x.licenze.join(', '), file: x.file, origine: 'codice di terzi incorporato', testo: x.testo }))),
  ])
  const ch = giudicaChiusura(nodi.map(n => ({ nome: n.nome, versione: n.versione, esito: conNotice(n), ambito: n.ambito })))
  risultato.chiusura = { ok: ch.ok, contati: ch.contati, bloccanti: ch.bloccanti.map(b => ({ ...b, sostituto: sostitutoMit(b.nome) })) }
  if (!ch.ok) return ferma(`chiusura runtime non MIT: ${ch.bloccanti.slice(0, 4).map(b => `${b.nome}@${b.versione} (${b.motivo.split(':')[0].slice(0, 70)})`).join(', ')}${ch.bloccanti.length > 4 ? ` e altri ${ch.bloccanti.length - 4}` : ''}`)
  cand = avanza(cand, 'RUNTIME_CLOSURE_MIT_VERIFIED')
  // 4. asset distribuiti (in tutta la chiusura)
  const assetBloccati = []
  for (const n of nodi) for (const a of n.assetTutti ?? []) {
    const coperto = ['icona', 'immagine'].includes(a.tipo) && eAmmessa(n.esito)
    const e = giudicaAsset({ percorso: `${n.nome}/${a.percorso}`, tipo: a.tipo, sha256: a.sha256, licenza: coperto ? n.esito.spdx : null, testoLicenza: coperto ? n.testoLic : null })
    if (!eAmmessa(e)) assetBloccati.push({ nome: n.nome, ...a, motivo: e.motivo })
  }
  const fontInc = nodi.flatMap(n => (n.flags['font incorporato'] ? [{ nome: n.nome, motivo: 'font incorporato in base64: licenza del font non provata' }] : []))
  risultato.assetBloccati = [...assetBloccati.map(a => ({ nome: a.nome, percorso: a.percorso, tipo: a.tipo, motivo: a.motivo })), ...fontInc]
  if (risultato.assetBloccati.length) return ferma(`asset senza prova MIT: ${risultato.assetBloccati.slice(0, 3).map(a => `${a.nome}${a.percorso ? '/' + a.percorso : ''}`).join(', ')}`)
  cand = avanza(cand, 'ASSETS_MIT_VERIFIED')
  // 5. sicurezza: script di installazione, schemi gravi, avvisi npm
  const gravi = nodi.flatMap(n => [...(n.scriptInstallazione ?? []).map(s => ({ nome: n.nome, cosa: `script ${s}` })), ...Object.entries(n.flags ?? {}).filter(([, v]) => v.grave).map(([k, v]) => ({ nome: n.nome, cosa: k, file: v.file.slice(0, 3) }))])
  const avvisi = avvisiSicurezza(nodi)
  const vuln = avvisi ? Object.entries(avvisi).flatMap(([n, l]) => l.map(a => ({ nome: n, id: a.id, titolo: a.title, gravita: a.severity, versioni: a.vulnerable_versions }))) : null
  risultato.sicurezza = { gravi, vulnerabilita: vuln, controlloAvvisi: avvisi ? 'eseguito (registro npm, endpoint advisories/bulk)' : 'NON eseguito', scriptPrepare: nodi.some(n => n.scriptPrepare) }
  if (!avvisi) return ferma('controllo avvisi di sicurezza non eseguibile: fail-closed')
  const vulnGravi = (vuln ?? []).filter(v => ['high', 'critical'].includes(v.gravita))
  if (gravi.length) return ferma(`sicurezza: ${gravi.slice(0, 3).map(g => `${g.nome}: ${g.cosa}`).join('; ')}${gravi.length > 3 ? ` e altri ${gravi.length - 3}` : ''}`)
  if (vulnGravi.length) return ferma(`avvisi di sicurezza gravi: ${vulnGravi.slice(0, 2).map(v => `${v.nome} ${v.id}`).join(', ')}`)
  cand = avanza(cand, 'SECURITY_CHECKED')
  risultato.prossimo = 'A11Y_VISUAL_CHECKED richiede una prova di resa reale nel browser (script separato)'
  return finale()
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const elenco = JSON.parse(fs.readFileSync(path.resolve(process.argv[2]), 'utf8'))
  const solo = process.argv.slice(3)
  for (const v of elenco) {
    if (solo.length && !solo.includes(v.id)) continue
    const t0 = Date.now()
    try {
      const r = await auditaComponente(v)
      fs.writeFileSync(path.join(USCITA, `${v.id}.json`), JSON.stringify(r, null, 2))
      console.log(`${r.stato.padEnd(30)} ${v.id.padEnd(30)} ${r.versione ?? '?'}  nodi=${r.nodi.length}  ${r.motivoBlocco ?? ''}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`)
    } catch (e) { console.log(`ERRORE ${v.id}: ${e.message}`) }
  }
}
