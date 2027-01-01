// Atlas: ultimo passo. Un componente che ha superato licenza, chiusura, asset e sicurezza (SECURITY_CHECKED) arriva ad APPROVED
// solo se la prova di resa reale (prove/atlas_resa.py) lo conferma. Nessun file di resa = resta dov'è. Mai approvazioni «a mano».
import fs from 'node:fs'
import path from 'node:path'
import { avanza, bloccaCon } from '../src/atlas/stati.ts'
import { giudicaResa, NON_MISURATO } from '../src/atlas/resa.ts'

const DIR = path.resolve(import.meta.dirname, '../docs/atlas/audit')
const leggi = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
let promossi = 0, fermi = 0, bloccati = 0
for (const f of fs.readdirSync(DIR).filter(n => n.endsWith('.json'))) {
  const file = path.join(DIR, f); const r = leggi(file)
  if (!['SECURITY_CHECKED', 'A11Y_VISUAL_CHECKED', 'APPROVED'].includes(r.stato)) continue
  const fr = path.join(DIR, 'resa', f)
  if (!fs.existsSync(fr)) { fermi++; console.log(`resta ${r.stato.padEnd(20)} ${r.id}: nessuna prova di resa`); continue }
  const resa = leggi(fr)
  const g = giudicaResa(resa)
  let c = { id: r.id, stato: 'SECURITY_CHECKED', commit: null, versione: r.versione }
  const condizioni = [...g.condizioni]
  // Varianti misurate di proposito (uso sbagliato): se mostrano un difetto, diventa una condizione d'uso.
  const nudo = path.join(DIR, 'resa', f.replace('.json', '-nudo.json'))
  if (fs.existsSync(nudo)) {
    const n = leggi(nudo)
    const gravi = n.axe.filter(v => ['serious', 'critical'].includes(v.impatto))
    if (gravi.length) condizioni.push(`senza un contenitore con ruolo e nome accessibile l'uso diretto fallisce axe (${gravi.map(v => v.regola).join(', ')}): va sempre avvolto`)
  }
  if (resa.nota) condizioni.push(resa.nota)
  if (r.sicurezza?.vulnerabilita?.length) condizioni.push(`avvisi di sicurezza non gravi: ${r.sicurezza.vulnerabilita.map(v => v.id).join(', ')}`)
  if (r.dichiarazioni?.length) condizioni.push('da dichiarare in THIRD_PARTY_NOTICES: ' + r.dichiarazioni.map(d => `${d.nome} (${d.licenza}${d.file ? ', ' + d.file : ''})`).join('; '))
  if (g.ok) {
    c = avanza(avanza(c, 'A11Y_VISUAL_CHECKED'), 'APPROVED'); promossi++
  } else { c = bloccaCon(c, `resa: ${g.bloccanti.join('; ')}`); bloccati++ }
  const nuovo = { ...r, stato: c.stato, motivoBlocco: c.motivoBlocco ?? null, prossimo: undefined, condizioni, avvisi: g.avvisi, nonMisurato: NON_MISURATO,
    resa: { eseguitoIl: resa.eseguitoIl, ambiente: resa.ambiente, colori: resa.colori, areaNonSfondo: resa.areaNonSfondo, overflow320: resa.overflow320, axe: resa.axe, axePassate: resa.axePassate, anima: { normale: [resa.animazioniCss, resa.cambioFotogrammi], ridotto: [resa.ridotto.animazioniCss, resa.ridotto.cambioFotogrammi] }, schermata: `docs/atlas/audit/schermate/${r.id}.png` } }
  fs.writeFileSync(file, JSON.stringify(nuovo, null, 2))
  console.log(`${c.stato.padEnd(22)} ${r.id.padEnd(26)} ${condizioni.length ? 'condizioni: ' + condizioni.length : ''} ${c.motivoBlocco ?? ''}`)
}
console.log(`\npromossi ${promossi}, bloccati dalla resa ${bloccati}, fermi ${fermi}`)
