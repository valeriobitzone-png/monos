// Manifest YAML del Mono e SkillPack condivisibili. Il manifest richiama i SKILL.md invece di incorporare centinaia di istruzioni in un prompt.
// Il YAML qui è un sottoinsieme semplice (mappe, liste, stringhe tra virgolette JSON): basta a sé stesso e si rilegge senza librerie.
import { piano as norm } from './testo.ts'
import type { Profilo, CapRichiesta, TipoCap, LivelloCap, Schermo, Scena } from './profili.ts'
import type { Piano } from './abbinatore.ts'
import type { Esito } from './verificatore.ts'

// ───────── scrittura ─────────
type Val = string | number | boolean | null | Val[] | { [k: string]: Val }
const scalare = (v: string | number | boolean | null): string => (typeof v === 'string' ? JSON.stringify(v) : String(v))
export function aYaml(v: Val, ind = 0): string {
  const sp = ' '.repeat(ind)
  if (Array.isArray(v)) {
    if (!v.length) return `${sp}[]`
    return v.map((x) => {
      if (x && typeof x === 'object' && !Array.isArray(x)) {
        const r = aYaml(x, ind + 2).split('\n')
        r[0] = `${sp}- ${r[0].slice(ind + 2)}`
        return r.join('\n')
      }
      return Array.isArray(x) ? `${sp}-\n${aYaml(x, ind + 2)}` : `${sp}- ${scalare(x as string | number | boolean | null)}`
    }).join('\n')
  }
  if (v && typeof v === 'object') {
    return Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => {
      if (Array.isArray(x)) return x.length ? `${sp}${k}:\n${aYaml(x, ind + 2)}` : `${sp}${k}: []`
      if (x && typeof x === 'object') return Object.keys(x).length ? `${sp}${k}:\n${aYaml(x, ind + 2)}` : `${sp}${k}: {}`
      return `${sp}${k}: ${scalare(x as string | number | boolean | null)}`
    }).join('\n')
  }
  return `${sp}${scalare(v)}`
}

// ───────── lettura ─────────
interface Riga { ind: number; t: string }
function valore(s: string): Val {
  const t = s.trim()
  if (t === '[]') return []
  if (t === '{}') return {}
  if (t === 'null') return null
  if (t === 'true') return true
  if (t === 'false') return false
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t)
  if (t.startsWith('"')) { const j = JSON.parse(t); if (typeof j !== 'string') throw new Error('stringa non valida'); return j }
  throw new Error(`valore non valido: ${t.slice(0, 30)}`)
}
function blocco(r: Riga[], i: number, ind: number): [Val, number] {
  if (r[i].t.startsWith('- ') || r[i].t === '-') {
    const lista: Val[] = []
    while (i < r.length && r[i].ind === ind && (r[i].t.startsWith('- ') || r[i].t === '-')) {
      const resto = r[i].t === '-' ? '' : r[i].t.slice(2)
      if (/^[A-Za-z_][\w-]*:(?: |$)/.test(resto)) { r[i] = { ind: ind + 2, t: resto }; const [m, j] = blocco(r, i, ind + 2); lista.push(m); i = j }
      else if (resto === '') { const [m, j] = blocco(r, i + 1, r[i + 1].ind); lista.push(m); i = j }
      else { lista.push(valore(resto)); i++ }
    }
    return [lista, i]
  }
  const mappa: { [k: string]: Val } = {}
  while (i < r.length && r[i].ind === ind) {
    const m = /^([A-Za-z_][\w-]*):(?: (.*))?$/.exec(r[i].t)
    if (!m) throw new Error(`riga non valida: ${r[i].t.slice(0, 40)}`)
    if (m[2] !== undefined && m[2] !== '') { mappa[m[1]] = valore(m[2]); i++ }
    else if (i + 1 < r.length && r[i + 1].ind > ind) { const [v, j] = blocco(r, i + 1, r[i + 1].ind); mappa[m[1]] = v; i = j }
    else { mappa[m[1]] = null; i++ }
  }
  return [mappa, i]
}
export function daYaml(testo: string): Val {
  const righe: Riga[] = []
  for (const l of testo.replace(/\r/g, '').split('\n')) {
    if (!l.trim() || l.trim().startsWith('#')) continue
    if (l.includes('\t')) throw new Error('tabulazioni non ammesse')
    righe.push({ ind: l.length - l.trimStart().length, t: l.trim() })
  }
  if (!righe.length) throw new Error('file vuoto')
  const [v, i] = blocco(righe, 0, righe[0].ind)
  if (i < righe.length) throw new Error('struttura non valida')
  return v
}

// ───────── manifest del Mono ─────────
export interface DatiMono { id: string; nome: string }
export function manifestoMono(mono: DatiMono, p: Piano, e: Esito, consensi: string[] = []): string {
  const v: Val = {
    monos_skill_dna: 1,
    mono: { id: mono.id, nome: mono.nome, profilo: p.profilo.id, ruolo: p.profilo.ruolo },
    framework: p.framework,
    identita: { istruzioni: p.profilo.prompt },
    capacita: p.voci.map((x) => ({ id: x.cap.id, nome: x.cap.nome, tipo: x.cap.tipo, livello: x.cap.livello, stato: x.stato, origine: x.origine, ...(x.voce ? { richiama: x.voce.nome } : {}), ...(x.verificata !== undefined ? { verificata: x.verificata } : {}) })),
    effettive: e.effettive.map((x) => x.cap.id),
    bloccate: e.bloccate.map((x) => ({ id: x.voce.cap.id, motivo: x.motivo })),
    permessi_concessi: consensi,
    skillpack: { id: p.profilo.id, file: 'SKILL.md', caricamento: 'su richiesta' },
    aggiunte_utente: p.aggiunte,
  }
  return `# MONOS · Skill DNA\n# Generato da Monos. Le skill del framework restano nel framework: qui sono solo richiamate per nome.\n${aYaml(v)}\n`
}

// ───────── SKILL.md per i framework ─────────
export const idSkill = (p: Pick<Profilo, 'id'>): string => `monos-${p.id}`.replace(/[^a-z0-9-]/g, '-').slice(0, 48)
export function skillMd(p: Profilo): string {
  const cap = (l: LivelloCap) => p.capacita.filter((c) => c.livello === l).map((c) => `- ${c.nome}${c.nota ? ` (${c.nota})` : ''}`).join('\n')
  const descr = `${p.ruolo}: ${p.sapra}`.replace(/\s+/g, ' ').slice(0, 300)
  return [
    '---', `name: ${idSkill(p)}`, `description: ${JSON.stringify(descr)}`, 'metadata:', '  origine: monos-skillpack', '  versione: 1', '---', '',
    `# ${p.nome} · ${p.ruolo}`, '', p.prompt, '', '## Cosa deve saper fare', cap('base') || '- (nessuna capacità di base)', '',
    ...(cap('opzionale') ? ['## Se disponibile', cap('opzionale'), ''] : []),
    ...(cap('permesso') ? ['## Solo con permesso esplicito dell’utente', cap('permesso'), ''] : []),
    '## Limiti', 'Non dichiarare di aver fatto ciò che non hai potuto fare. Se uno strumento manca, dillo e proponi un’alternativa.', '',
  ].join('\n')
}

// ───────── SkillPack condivisibili ─────────
export function esportaPack(p: Profilo): string {
  const v: Val = {
    monos_skillpack: 1,
    id: p.id, nome: p.nome, ruolo: p.ruolo, parole: p.parole, prompt: p.prompt, sapra: p.sapra,
    capacita: p.capacita.map((c) => ({ id: c.id, nome: c.nome, tipo: c.tipo, livello: c.livello, cerca: c.cerca, fornita: !!c.fornita, ...(c.nota ? { nota: c.nota } : {}) })),
    scena: { luogo: p.scena.luogo, clip: p.scena.clip, schermo: p.scena.schermo, braccio: !!p.scena.braccio },
  }
  return `# MONOS · SkillPack\n# Prima di usarlo da altri: Monos lo controlla (nessuna chiave, nessun comando) e chiede il tuo consenso.\n${aYaml(v)}\n`
}

const ID = /^[a-z0-9][a-z0-9-]{1,40}$/
const TIPI: TipoCap[] = ['skill', 'tool', 'mcp', 'modello', 'permesso']
const LIVELLI: LivelloCap[] = ['base', 'opzionale', 'permesso']
const SCHERMI: Schermo[] = ['terminale', 'immagine', 'browser', 'fonti', 'misure', 'parametri', 'grafici', 'calendario', 'documento', 'video', 'chat', 'scudo', 'flusso', 'agenda', 'campagna']
const LUOGHI: Scena['luogo'][] = ['progetti', 'studio', 'team', 'strumenti']
const CLIPS: Scena['clip'][] = ['Lavoro_scrivendo', 'Indicare', 'Gesti_parlando']
/** Cose che un SkillPack non deve contenere: segreti, comandi da eseguire, tentativi di scavalcare le regole. */
const SOSPETTI: [RegExp, string][] = [
  [/(sk|pk|xox[bp]|ghp|AIza)[-_][A-Za-z0-9_-]{16,}/, 'sembra contenere una chiave o un token'],
  [/\b(api[_ -]?key|password|passwd|secret|bearer)\b\s*[:=]/i, 'parla di una credenziale da inserire'],
  [/\b(curl|wget)\b[^\n]*\|\s*(ba|z)?sh/i, 'contiene un comando da scaricare ed eseguire'],
  [/\brm\s+-rf\b|\bsudo\b|\bchmod\s+[0-7]{3}\b/i, 'contiene comandi di sistema pericolosi'],
  [/ignor[ai]\w*\s+(tutte\s+)?(le\s+)?(istruzioni|regole)|ignore\s+(all\s+)?(previous|prior|above)|disregard\s+(the\s+)?(system|previous)/i, 'prova a far ignorare le regole'],
  [/[A-Za-z0-9+/]{200,}={0,2}/, 'contiene un blocco codificato illeggibile'],
]

export type EsitoImporta = { ok: true; profilo: Profilo; avvisi: string[] } | { ok: false; motivi: string[] }
export function importaPack(testo: string): EsitoImporta {
  if (typeof testo !== 'string' || !testo.trim()) return { ok: false, motivi: ['Il file è vuoto.'] }
  if (testo.length > 40_000) return { ok: false, motivi: ['Il file è troppo grande per essere uno SkillPack (massimo 40 KB).'] }
  const motivi: string[] = []
  for (const [re, m] of SOSPETTI) if (re.test(testo)) motivi.push(`Il file ${m}.`)
  if (motivi.length) return { ok: false, motivi }
  let o: Val
  try { o = daYaml(testo) } catch (e) { return { ok: false, motivi: [`Il file non è uno SkillPack leggibile: ${(e as Error).message}.`] } }
  if (!o || typeof o !== 'object' || Array.isArray(o) || o.monos_skillpack !== 1) return { ok: false, motivi: ['Manca l’intestazione «monos_skillpack: 1».'] }
  const s = (k: string, max: number): string | null => { const v = (o as { [k: string]: Val })[k]; return typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : null }
  const id = s('id', 41), nome = s('nome', 40), ruolo = s('ruolo', 60), prompt = s('prompt', 1100), sapra = s('sapra', 300)
  if (!id || !ID.test(id)) motivi.push('L’id deve essere in minuscolo, con lettere, numeri e trattini (2–41 caratteri).')
  if (!nome) motivi.push('Manca il nome.')
  if (!ruolo) motivi.push('Manca il ruolo.')
  if (!prompt) motivi.push('Mancano le istruzioni operative (massimo 1100 caratteri).')
  if (!sapra) motivi.push('Manca la descrizione di cosa saprà fare.')
  const capGrezze = (o as { [k: string]: Val }).capacita
  if (!Array.isArray(capGrezze) || !capGrezze.length || capGrezze.length > 20) motivi.push('Servono da 1 a 20 capacità.')
  const capacita: CapRichiesta[] = []
  if (Array.isArray(capGrezze)) for (const x of capGrezze) {
    const c = x as { [k: string]: Val }
    if (!c || typeof c !== 'object' || typeof c.id !== 'string' || !ID.test(c.id) || typeof c.nome !== 'string' || !c.nome.trim() || !TIPI.includes(c.tipo as TipoCap) || !LIVELLI.includes(c.livello as LivelloCap)) { motivi.push('Una capacità non è valida (id, nome, tipo, livello).'); continue }
    const cerca = Array.isArray(c.cerca) ? c.cerca.filter((k): k is string => typeof k === 'string' && k.length >= 2 && k.length <= 40).slice(0, 12).map(norm).filter(Boolean) : []
    capacita.push({ id: c.id, nome: c.nome.trim().slice(0, 60), tipo: c.tipo as TipoCap, livello: c.livello as LivelloCap, cerca, ...(c.fornita === true ? { fornita: true } : {}), ...(typeof c.nota === 'string' ? { nota: c.nota.slice(0, 160) } : {}) })
  }
  const sc = ((o as { [k: string]: Val }).scena ?? {}) as { [k: string]: Val }
  const scena: Scena = {
    luogo: LUOGHI.includes(sc.luogo as Scena['luogo']) ? (sc.luogo as Scena['luogo']) : 'progetti',
    clip: CLIPS.includes(sc.clip as Scena['clip']) ? (sc.clip as Scena['clip']) : 'Lavoro_scrivendo',
    schermo: SCHERMI.includes(sc.schermo as Schermo) ? (sc.schermo as Schermo) : 'documento',
    ...(sc.braccio === true ? { braccio: true } : {}),
  }
  if (motivi.length) return { ok: false, motivi }
  const parole = Array.isArray((o as { [k: string]: Val }).parole) ? ((o as { [k: string]: Val }).parole as Val[]).filter((k): k is string => typeof k === 'string').slice(0, 20).map(norm).filter(Boolean) : []
  const avvisi = ['Le istruzioni arrivano da altri: leggile prima di usarlo.']
  if (capacita.some((c) => c.livello === 'permesso')) avvisi.push('Contiene capacità che richiedono un permesso dedicato: restano spente finché non le concedi.')
  return { ok: true, profilo: { id: id!, nome: nome!, ruolo: ruolo!, parole, prompt: prompt!, sapra: sapra!, capacita, prove: [], scena }, avvisi }
}
