// Atlas: costruisce il catalogo dagli audit e dalle fonti del mandato. Produce:
//   docs/atlas/catalogo/atlas.sqlite   (schema del mandato + FTS5)       src/atlas/catalogo.json  (lo legge l'app, anche offline)
//   docs/atlas/catalogo/license-report.md, THIRD_PARTY_NOTICES.md, SBOM.cdx.json, ATLAS_AUDIT_REPORT.md
// Gli stati dei singoli componenti vengono SOLO dagli audit su disco. Le fonti del mandato entrano come DISCOVERED o BLOCKED con il motivo scritto.
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { POLITICA_IN_VIGORE, LICENZE_AMMESSE } from '../src/atlas/licenza.ts'

const R = path.resolve(import.meta.dirname, '..')
const AUD = path.join(R, 'docs/atlas/audit'), CAT = path.join(R, 'docs/atlas/catalogo')
const mand = fs.readFileSync(path.join(R, 'docs/atlas/fonti/MANDATO_ATLAS_MIT_2026-11-10.md'), 'utf8')
const adesso = new Date().toISOString()

const sezione = (da, a) => { const i = mand.indexOf(da); const j = a ? mand.indexOf(a, i + 1) : mand.length; return mand.slice(i, j) }
const righe = (t) => t.split('\n').filter(l => /^\|/.test(l) && !/^\|[-| :]+\|$/.test(l)).map(l => l.split('|').slice(1, -1).map(c => c.trim()))
const slug = (u) => u.replace(/^https?:\/\/(www\.)?/, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase()

// ---- fonti (directory e registri) dalla sezione 3 ----
const fonti = righe(sezione('## 3. SCOPERTA', '## 4. IL CATALOGO')).slice(1).map(([nome, url, uso, stato]) => ({ id: 'fonte-' + slug(url), nome, origine: url, tipo: 'directory', uso, stato }))
// ---- repository del registro v0.2 (4A) e altre fonti (4B) ----
const v02 = righe(sezione('### 4A.', '### 4B.')).slice(1).map(([n, cat, url, prova]) => ({ id: 'repo-' + slug(url), nome: url.replace('https://github.com/', ''), categoria: cat, repo: url, prova, origine: 'registro MONOS ATLAS v0.2' }))
const altre = righe(sezione('### 4B.', '### 4C.')).slice(1).map(([n, dom, url, prova, esito]) => ({ id: 'repo-' + slug(url), nome: url.replace('https://github.com/', ''), categoria: dom, repo: url, prova, nota: esito.replace(/\*\*/g, ''), origine: 'ricerca del 10 nov 2026' }))
// ---- fonti respinte o condizionate (sezione 5): con la politica MIT e Apache-2.0 le Apache diventano candidate ----
function giudicaRespinta(evid, dec) {
  const t = evid + ' ' + dec
  if (/commons clause/i.test(t)) return { stato: 'BLOCKED', codice: 'REJECT_PAID_OR_RESTRICTED', motivo: 'MIT con Commons Clause: non è MIT puro.' }
  if (/commerciale|pagamento|Pro\b|Remix Icon License|GreenSock/i.test(t)) return { stato: 'BLOCKED', codice: 'REJECT_PAID_OR_RESTRICTED', motivo: `Licenza o contenuti non liberi: ${evid}.` }
  if (/CC0|\bISC\b|OFL|per set|per singolo asset|per-asset/i.test(t)) return { stato: 'BLOCKED', codice: 'REJECT_NON_MIT', motivo: `${evid}: fuori dalla politica (solo MIT e Apache-2.0).` }
  if (/unverified|non verificat|mixed|dipendenze non verificate|WebContainers/i.test(t)) return { stato: 'BLOCKED', codice: 'REJECT_UNVERIFIED_ASSET', motivo: `${evid}: parti non provate.` }
  if (/^Apache-2\.0$|transizione MIT verso Apache/i.test(evid) || /Apache-2\.0/.test(evid)) return { stato: 'DISCOVERED', codice: null, motivo: 'Apache-2.0: ammessa dalla politica di Valerio. Da auditare per singolo pacchetto, dichiarando cosa si prende.' }
  return { stato: 'BLOCKED', codice: 'REJECT_UNVERIFIED_ASSET', motivo: evid }
}
const respinte = righe(sezione('## 5. FONTI NON CONFORMI', '### Regola speciale')).slice(1).map(([nome, link, evid, dec]) => ({ id: 'ex-' + slug(link + nome), nome, repo: link, categoria: 'da-valutare', origine: 'sezione 5 del mandato', ...giudicaRespinta(evid, dec), licenza: evid, nota: dec }))

// ---- componenti auditati ----
const audit = fs.readdirSync(AUD).filter(n => n.endsWith('.json')).map(n => JSON.parse(fs.readFileSync(path.join(AUD, n), 'utf8')))
const comp = audit.map(a => ({
  id: a.id, nome: a.npm, npm: a.npm, versione: a.versione, descrizione: a.descrizione, categoria: a.categoria, usi: a.usi, stile: a.stile ?? [],
  stato: a.stato, motivo: a.motivoBlocco ?? (a.stato === 'APPROVED' ? 'Licenza, catena di dipendenze, asset, sicurezza e resa provati.' : 'Fermo allo stato raggiunto: manca la prova successiva.'),
  codice: a.nodi?.[0]?.esito?.codice ?? null, licenza: a.nodi?.[0]?.esito?.spdx ?? null, politica: a.politica ?? POLITICA_IN_VIGORE,
  repo: a.repo ? `https://github.com/${a.repo.proprietario}/${a.repo.nome}` : null, sha256: a.sha256, peso: a.nodi?.[0]?.byte ?? null,
  nodi: a.nodi?.length ?? 0, condizioni: a.condizioni ?? [], dichiarazioni: a.dichiarazioni ?? [], limitazioni: [...(a.limitazioni ?? []), ...(a.nonMisurato ?? [])],
  a11y: a.resa ? { axeViolazioni: a.resa.axe.length, axePassate: a.resa.axePassate, overflow320: a.resa.overflow320, annimaConMovimentoRidotto: a.resa.anima.ridotto[0] > 0 || a.resa.anima.ridotto[1] > 0.001 } : null,
  schermata: a.resa?.schermata ?? null, controlliAvvisi: a.sicurezza?.controlloAvvisi ?? null, auditatoIl: a.auditatoIl,
  prodotto: a.id.startsWith('prod-'),
})).filter(c => !c.prodotto || true)
const aggiunte = JSON.parse(fs.readFileSync(path.join(R, 'docs/atlas/fonti/aggiunte.json'), 'utf8')).map(x => ({ ...x, versione: null, npm: null, nodi: 0, condizioni: [], dichiarazioni: [], limitazioni: [], a11y: null, schermata: null, politica: POLITICA_IN_VIGORE }))
const daFonti = [
  ...v02.map(x => ({ id: x.id, nome: x.nome, descrizione: `Repository ${x.categoria} dal registro v0.2. Licenza di radice dichiarata MIT nel mandato; nessun componente ancora auditato.`, categoria: x.categoria, usi: '', stile: [], stato: 'DISCOVERED', motivo: 'Solo scoperto: la licenza del repository non vale per il singolo componente.', codice: null, licenza: 'MIT (radice, dal mandato)', repo: x.repo, versione: null, npm: null, nodi: 0, condizioni: [], dichiarazioni: [], limitazioni: ['Prova di radice presa dal mandato, non riletta.'], a11y: null, schermata: null, politica: POLITICA_IN_VIGORE, origine: x.origine })),
  ...altre.map(x => ({ id: x.id, nome: x.nome, descrizione: `Repository ${x.categoria}. ${x.nota}`, categoria: x.categoria, usi: '', stile: [], stato: /MIXED/.test(x.nota) ? 'BLOCKED' : 'DISCOVERED', motivo: /MIXED/.test(x.nota) ? 'Misto: codice MIT ma contenuti con altra licenza.' : 'Solo scoperto: licenza di radice dal mandato, nessun componente auditato.', codice: /MIXED/.test(x.nota) ? 'REJECT_MIXED_UNTIL_FILE_AUDIT' : null, licenza: x.nota.split(':')[0], repo: x.repo, versione: null, npm: null, nodi: 0, condizioni: [], dichiarazioni: [], limitazioni: ['Prova di radice presa dal mandato, non riletta.'], a11y: null, schermata: null, politica: POLITICA_IN_VIGORE, origine: x.origine })),
  ...respinte.map(x => ({ id: x.id, nome: x.nome, descrizione: `${x.nome}. ${x.nota}`, categoria: x.categoria, usi: '', stile: [], stato: x.stato, motivo: x.motivo, codice: x.codice, licenza: x.licenza, repo: x.repo, versione: null, npm: null, nodi: 0, condizioni: [], dichiarazioni: [], limitazioni: [], a11y: null, schermata: null, politica: POLITICA_IN_VIGORE, origine: x.origine })),
]
// un id degli audit ha la precedenza su un omonimo delle fonti
const visti = new Set([...comp.map(c => c.id), ...aggiunte.map(c => c.id)])
const tutti = [...comp, ...aggiunte, ...daFonti.filter(c => !visti.has(c.id))]

// ---- SQLite con lo schema del mandato ----
const dbf = path.join(CAT, 'atlas.sqlite'); fs.rmSync(dbf, { force: true })
const db = new DatabaseSync(dbf)
db.exec(`
CREATE TABLE registry_sources (id TEXT PRIMARY KEY, name TEXT NOT NULL, origin_url TEXT NOT NULL, registry_url TEXT, source_kind TEXT, last_seen TEXT, sync_status TEXT, provenance_json TEXT NOT NULL);
CREATE TABLE components (id TEXT PRIMARY KEY, registry_id TEXT REFERENCES registry_sources(id), name TEXT NOT NULL, description TEXT, category TEXT, use_cases TEXT, framework TEXT, license_spdx TEXT, audit_state TEXT NOT NULL, repo_url TEXT, source_path TEXT, git_commit TEXT, version TEXT, sha256 TEXT, dependency_sbom_path TEXT, asset_manifest_path TEXT, security_score REAL, a11y_score REAL, visual_score REAL, performance_score REAL, interoperability_score REAL, preview_url TEXT, screenshot_path TEXT, props_schema_json TEXT, limitations_json TEXT, audited_at TEXT, style_tags TEXT, conditions_json TEXT, block_reason TEXT, block_code TEXT);
CREATE TABLE widget_instances (id TEXT PRIMARY KEY, thread_id TEXT, message_id TEXT, surface TEXT, component_spec_json TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, user_intent_log_json TEXT NOT NULL, created_at TEXT, updated_at TEXT);
CREATE TABLE audit_events (id TEXT PRIMARY KEY, component_id TEXT, stage TEXT, result TEXT, evidence_url TEXT, evidence_hash TEXT, details_json TEXT, checked_at TEXT);
CREATE VIRTUAL TABLE components_fts USING fts5(id UNINDEXED, name, description, category, use_cases, tokenize='unicode61 remove_diacritics 2');`)
const insS = db.prepare('INSERT INTO registry_sources VALUES (?,?,?,?,?,?,?,?)')
for (const f of fonti) insS.run(f.id, f.nome, f.origine, null, f.tipo, adesso, 'DISCOVERED', JSON.stringify({ uso: f.uso, stato: f.stato, fonte: 'mandato del 10 nov 2026, sezione 3' }))
const insC = db.prepare('INSERT INTO components (id,registry_id,name,description,category,use_cases,framework,license_spdx,audit_state,repo_url,git_commit,version,sha256,dependency_sbom_path,screenshot_path,limitations_json,audited_at,style_tags,conditions_json,block_reason,block_code) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
const insF = db.prepare('INSERT INTO components_fts VALUES (?,?,?,?,?)')
const insA = db.prepare('INSERT INTO audit_events VALUES (?,?,?,?,?,?,?,?)')
let ev = 0
for (const c of tutti) {
  insC.run(c.id, null, c.nome, c.descrizione ?? '', c.categoria ?? '', c.usi ?? '', 'react', c.licenza ?? null, c.stato, c.repo ?? null, null, c.versione ?? null, c.sha256 ?? null, c.npm ? `docs/atlas/audit/${c.id}.json` : null, c.schermata ?? null, JSON.stringify(c.limitazioni ?? []), c.auditatoIl ?? null, (c.stile ?? []).join(' '), JSON.stringify(c.condizioni ?? []), c.stato === 'BLOCKED' ? c.motivo : null, c.codice ?? null)
  insF.run(c.id, c.nome, c.descrizione ?? '', c.categoria ?? '', `${c.usi ?? ''} ${(c.stile ?? []).join(' ')}`)
  insA.run(`ev-${++ev}`, c.id, c.stato, c.stato === 'BLOCKED' ? 'BLOCKED' : 'OK', c.repo ?? null, c.sha256 ?? null, JSON.stringify({ motivo: c.motivo }), c.auditatoIl ?? adesso)
}
db.close()

// ---- JSON per l'app ----
const conteggio = {}; for (const c of tutti) conteggio[c.stato] = (conteggio[c.stato] ?? 0) + 1
fs.writeFileSync(path.join(R, 'src/atlas/catalogo.json'), JSON.stringify({ generatoIl: adesso, politica: POLITICA_IN_VIGORE, ammesse: LICENZE_AMMESSE[POLITICA_IN_VIGORE], conteggio, fonti: fonti.map(({ id, nome, origine, uso }) => ({ id, nome, origine, uso })), componenti: tutti.map(({ nodi, ...c }) => ({ ...c, nodi })) }, null, 1))

// ---- report ----
const approvati = tutti.filter(c => c.stato === 'APPROVED')
const lic = ['# Rapporto licenze Atlas', '', `Generato il ${adesso}. Politica in vigore: **${LICENZE_AMMESSE[POLITICA_IN_VIGORE].join(' e ')}** (scelta di Valerio, 10 nov 2026; il mandato originale era «solo MIT»).`, '', 'Ogni riga viene da un audit su disco (`docs/atlas/audit/<id>.json`): pacchetto pinnato, SHA-256 del tarball, LICENSE letto, catena di dipendenze runtime, asset, schemi di sicurezza, avvisi npm, resa nel browser.', '', '| Componente | Versione | Stato | Licenza | Nodi catena | Motivo o condizioni |', '|---|---|---|---|---|---|']
for (const c of tutti.filter(c => c.npm)) lic.push(`| ${c.nome}${c.prodotto ? ' (nel prodotto)' : ''} | ${c.versione} | ${c.stato} | ${c.licenza ?? '?'} | ${c.nodi} | ${c.stato === 'BLOCKED' ? c.motivo : c.condizioni.join('; ') || '—'} |`.replace(/\n/g, ' '))
fs.writeFileSync(path.join(CAT, 'license-report.md'), lic.join('\n') + '\n')

const nodiApprovati = new Map()
for (const a of audit.filter(a => a.stato === 'APPROVED' && !a.id.startsWith('prod-'))) for (const n of a.nodi) nodiApprovati.set(`${n.nome}@${n.versione}`, { n, da: a.id })
const th = ['# Note di terze parti (componenti APPROVED)', '', `Generato il ${adesso}. Per ogni pacchetto: licenza, riga di copyright letta dal LICENSE, impronta SHA-256 del tarball. Le licenze Apache-2.0 vanno distribuite con il loro LICENSE e con il NOTICE, se esiste.`, '']
for (const [k, { n, da }] of [...nodiApprovati.entries()].sort()) th.push(`- **${k}** — ${n.esito.spdx}${n.esito.copyright ? ` — ${n.esito.copyright}` : ''} — sha256 ${n.sha256?.slice(0, 16) ?? '?'}… (via ${da})`)
th.push('', '## Codice di terzi incorporato dichiarato nei NOTICE', '')
for (const a of audit.filter(a => a.stato === 'APPROVED' && !a.id.startsWith('prod-'))) for (const d of a.dichiarazioni ?? []) if (d.testo) th.push(`### ${d.nome}@${d.versione} (${d.licenza})`, '', '```', d.testo.trim(), '```', '')
fs.writeFileSync(path.join(CAT, 'THIRD_PARTY_NOTICES.md'), th.join('\n') + '\n')

const sbom = { bomFormat: 'CycloneDX', specVersion: '1.5', version: 1, metadata: { timestamp: adesso, component: { type: 'application', name: 'monos-atlas-approvati' } }, components: [...nodiApprovati.entries()].map(([k, { n }]) => ({ type: 'library', name: n.nome, version: n.versione, purl: `pkg:npm/${n.nome.replace('@', '%40')}@${n.versione}`, licenses: [{ license: { id: n.esito.spdx } }], hashes: n.sha256 ? [{ alg: 'SHA-256', content: n.sha256 }] : [] })) }
fs.writeFileSync(path.join(CAT, 'SBOM.cdx.json'), JSON.stringify(sbom, null, 1))

const rep = ['# ATLAS_AUDIT_REPORT', '', `Generato il ${adesso}.`, '', '## Conteggio per stato (catalogo intero)', '', ...Object.entries(conteggio).sort().map(([s, n]) => `- ${s}: ${n}`), '', `Totale voci: ${tutti.length}. Di cui auditate su pacchetto reale: ${tutti.filter(c => c.npm).length}.`, '', '## Approvati (con prove su disco)', '', ...approvati.filter(c => !c.prodotto).map(c => `- **${c.nome}** ${c.versione} — ${c.licenza}${c.condizioni.length ? ' — condizioni: ' + c.condizioni.join(' | ') : ''}`), '', '## Componenti già nel prodotto, controllati alla versione installata', '', ...tutti.filter(c => c.prodotto).map(c => `- ${c.nome} ${c.versione}: ${c.stato}${c.stato === 'BLOCKED' ? ' — ' + c.motivo : ''}`), '', '## Bloccati dall\'audit su pacchetto reale', '', ...tutti.filter(c => c.npm && c.stato === 'BLOCKED' && !c.prodotto).map(c => `- **${c.nome}** ${c.versione ?? ''} — ${c.motivo}`)]
fs.writeFileSync(path.join(CAT, 'ATLAS_AUDIT_REPORT.md'), rep.join('\n') + '\n')
console.log('catalogo:', tutti.length, 'voci', conteggio, '| fonti', fonti.length)
