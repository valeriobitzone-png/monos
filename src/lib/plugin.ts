// Plugin e connettori: ciò che i MONOS possono usare, letto dai framework stessi.
//  · «Sul Mac»: l'app Monos legge in sola lettura le cartelle vere di Claude Code, Hermes e OpenClaw (solo nomi e descrizioni, mai chiavi).
//  · «Nel repo»: l'elenco delle cartelle pubbliche dei repository dei framework su GitHub (skill, plugin, MCP): è ciò che il framework offre, non ciò che è installato.
// Nessun elenco scritto a mano: se una fonte non risponde, la schermata lo dice e non inventa voci.
import type { Inventario, TipoVoce } from '../dna/scanner.ts'
export type Framework = 'hermes' | 'claude-code' | 'openclaw' | 'proprio'
export type TipoPlugin = 'MCP' | 'Skill' | 'Plugin' | 'Agente' | 'Hook' | 'Strumento'
export type Rischio = 'lettura' | 'scrittura' | 'sistema'
export type Origine = 'mac' | 'repo' | 'mac+repo' | 'proprio'

export interface Plugin {
  id: string
  nome: string
  framework: Framework
  tipo: TipoPlugin
  cosa: string
  rischio: Rischio
  origine: Origine
  /** Pagina sul repo del framework, se la voce viene da lì. */
  url?: string
}

export const FRAMEWORK: { id: Exclude<Framework, 'proprio'>; nome: string }[] = [
  { id: 'claude-code', nome: 'Claude Code' }, { id: 'hermes', nome: 'Hermes' }, { id: 'openclaw', nome: 'OpenClaw' },
]
export const nomeFramework = (f: Framework): string => f === 'proprio' ? 'Aggiunti da te' : FRAMEWORK.find((x) => x.id === f)?.nome ?? f

/** Dove ogni framework tiene le sue cose nel repo pubblico (cartelle verificate sulle pagine dei repository). */
export interface SorgenteRepo { repo: string; ramo?: string; percorso: string; tipo: TipoPlugin; etichetta: string }
export const REPO: Record<Exclude<Framework, 'proprio'>, SorgenteRepo[]> = {
  'claude-code': [
    { repo: 'anthropics/claude-code', percorso: 'plugins', tipo: 'Plugin', etichetta: 'plugins/ del repo di Claude Code' },
    { repo: 'anthropics/claude-plugins-official', percorso: 'plugins', tipo: 'Plugin', etichetta: 'plugins/ del marketplace ufficiale' },
  ],
  hermes: [
    { repo: 'NousResearch/hermes-agent', percorso: 'skills', tipo: 'Skill', etichetta: 'skills/ del repo di Hermes' },
    { repo: 'NousResearch/hermes-agent', percorso: 'optional-skills', tipo: 'Skill', etichetta: 'optional-skills/ del repo di Hermes' },
    { repo: 'NousResearch/hermes-agent', percorso: 'plugins', tipo: 'Plugin', etichetta: 'plugins/ del repo di Hermes' },
    { repo: 'NousResearch/hermes-agent', percorso: 'optional-mcps', tipo: 'MCP', etichetta: 'optional-mcps/ del repo di Hermes' },
  ],
  openclaw: [
    { repo: 'openclaw/openclaw', percorso: 'skills', tipo: 'Skill', etichetta: 'skills/ del repo di OpenClaw' },
    { repo: 'openclaw/openclaw', percorso: 'extensions', tipo: 'Plugin', etichetta: 'extensions/ del repo di OpenClaw' },
  ],
}

export const ETICHETTA_RISCHIO: Record<Rischio, string> = { lettura: 'Solo lettura', scrittura: 'Può scrivere', sistema: 'Tocca il Mac' }

const TIPO_DA_VOCE: Partial<Record<TipoVoce, TipoPlugin>> = { skill: 'Skill', plugin: 'Plugin', mcp: 'MCP', subagente: 'Agente', hook: 'Hook', tool: 'Strumento' }
const chiaveNome = (fw: Framework, nome: string): string => `${fw}|${nome.toLowerCase()}`
const idVoce = (fw: Framework, tipo: TipoPlugin, nome: string): string => `${fw}.${tipo.toLowerCase()}.${nome.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`

/** Voci trovate sul Mac → plugin. Le istruzioni personali e gli strumenti solo «dichiarati» dalla documentazione non sono plugin e restano fuori. */
export function daInventario(fw: Exclude<Framework, 'proprio'>, inv: Inventario): Plugin[] {
  const out: Plugin[] = []
  for (const v of inv.voci) {
    const tipo = TIPO_DA_VOCE[v.tipo]
    if (!tipo || !v.verificata) continue
    out.push({ id: idVoce(fw, tipo, v.nome), nome: v.nome, framework: fw, tipo, cosa: v.descrizione ?? `${tipo} installato in ${nomeFramework(fw)}.`, rischio: 'scrittura', origine: 'mac' })
  }
  return out
}

/** Risposta dell'API pubblica di GitHub (contenuto di una cartella) → plugin. Si tengono solo le cartelle, con il nome com'è nel repo. */
export function daRepo(fw: Exclude<Framework, 'proprio'>, s: SorgenteRepo, grezzo: unknown): Plugin[] {
  if (!Array.isArray(grezzo)) return []
  const out: Plugin[] = []
  for (const x of grezzo.slice(0, 400)) {
    if (!x || typeof x !== 'object') continue
    const o = x as Record<string, unknown>
    if (o.type !== 'dir' || typeof o.name !== 'string' || !/^[\w.@-]{1,80}$/.test(o.name) || o.name.startsWith('.')) continue
    const url = typeof o.html_url === 'string' && o.html_url.startsWith('https://github.com/') ? o.html_url : `https://github.com/${s.repo}/tree/${s.ramo ?? 'main'}/${s.percorso}/${o.name}`
    out.push({ id: idVoce(fw, s.tipo, o.name), nome: o.name, framework: fw, tipo: s.tipo, cosa: `Presente in ${s.etichetta}.`, rischio: 'scrittura', origine: 'repo', url })
  }
  return out
}

/** Unisce le due fonti: una voce che c'è sia sul Mac sia nel repo resta una sola, con tutte e due le informazioni. */
export function unisci(mac: Plugin[], repo: Plugin[]): Plugin[] {
  const per = new Map<string, Plugin>()
  for (const p of mac) per.set(chiaveNome(p.framework, p.nome), p)
  for (const p of repo) {
    const k = chiaveNome(p.framework, p.nome), g = per.get(k)
    if (g) per.set(k, { ...g, origine: 'mac+repo', url: p.url })
    else per.set(k, p)
  }
  const peso = (p: Plugin) => (p.origine === 'repo' ? 1 : 0)
  return [...per.values()].sort((a, b) => peso(a) - peso(b) || a.nome.localeCompare(b.nome, 'it'))
}

export interface EsitoFonte { fonte: string; ok: boolean; voci: number; nota?: string }

const CH_REPO = 'mono.plugin.repo.v1'
const DURATA = 12 * 3600_000
interface CacheRepo { ts: number; dati: Record<string, Plugin[]> }
function leggiCache(): CacheRepo | null {
  try { const c = JSON.parse(localStorage.getItem(CH_REPO) ?? 'null') as CacheRepo | null; return c && typeof c.ts === 'number' && c.dati ? c : null } catch { return null }
}

/** Legge dal repo pubblico le cartelle di un framework (e le ricorda per 12 ore: l'API di GitHub senza accesso concede poche richieste l'ora). */
export async function leggiRepo(fw: Exclude<Framework, 'proprio'>, segnale?: AbortSignal): Promise<{ voci: Plugin[]; esiti: EsitoFonte[] }> {
  const cache = leggiCache()
  const voci: Plugin[] = [], esiti: EsitoFonte[] = []
  const nuovo: Record<string, Plugin[]> = { ...(cache?.dati ?? {}) }
  let aggiornato = false
  for (const s of REPO[fw]) {
    const k = `${s.repo}/${s.percorso}`
    if (cache && Date.now() - cache.ts < DURATA && cache.dati[k]) { voci.push(...cache.dati[k]); esiti.push({ fonte: s.etichetta, ok: true, voci: cache.dati[k].length }); continue }
    try {
      const r = await fetch(`https://api.github.com/repos/${s.repo}/contents/${s.percorso}${s.ramo ? `?ref=${s.ramo}` : ''}`, { headers: { Accept: 'application/vnd.github+json' }, signal: segnale })
      if (!r.ok) throw new Error(r.status === 403 ? 'limite di richieste di GitHub raggiunto' : r.status === 404 ? 'cartella non trovata nel repo' : `GitHub ha risposto ${r.status}`)
      const p = daRepo(fw, s, await r.json())
      nuovo[k] = p; aggiornato = true
      voci.push(...p); esiti.push({ fonte: s.etichetta, ok: true, voci: p.length })
    } catch (e) {
      const vecchio = cache?.dati[k]
      if (vecchio) { voci.push(...vecchio); esiti.push({ fonte: s.etichetta, ok: true, voci: vecchio.length, nota: 'dalla copia di prima: GitHub non ha risposto' }) }
      else esiti.push({ fonte: s.etichetta, ok: false, voci: 0, nota: e instanceof Error ? e.message : 'non raggiungibile' })
    }
  }
  if (aggiornato) { try { localStorage.setItem(CH_REPO, JSON.stringify({ ts: Date.now(), dati: nuovo })) } catch { /* archivio non disponibile */ } }
  return { voci, esiti }
}

export interface StatoPlugin { abilitati: string[]; propri: Plugin[] }
const CHIAVE = 'mono.plugin.v1'

export function caricaPlugin(): StatoPlugin {
  try {
    const g = JSON.parse(localStorage.getItem(CHIAVE) ?? 'null') as Partial<StatoPlugin> | null
    const abilitati = Array.isArray(g?.abilitati) ? g.abilitati.filter((x): x is string => typeof x === 'string') : []
    const propri = Array.isArray(g?.propri) ? g.propri.filter((p): p is Plugin => !!p && typeof p.id === 'string' && typeof p.nome === 'string').map((p) => ({ ...p, framework: 'proprio' as const, tipo: 'MCP' as const, rischio: p.rischio ?? 'scrittura', origine: 'proprio' as const })) : []
    return { abilitati, propri }
  } catch { return { abilitati: [], propri: [] } }
}
export function salvaPlugin(s: StatoPlugin): void { try { localStorage.setItem(CHIAVE, JSON.stringify(s)) } catch { /* archivio non disponibile */ } }

/** Un connettore MCP personalizzato: solo nome e indirizzo (https) o comando; nessuna chiave qui, vanno nel Vault. */
export function nuovoProprio(nome: string, indirizzo: string): Plugin | null {
  const n = nome.trim().slice(0, 40), i = indirizzo.trim().slice(0, 200)
  if (!n || !i) return null
  return { id: `p-${Date.now().toString(36)}`, nome: n, framework: 'proprio', tipo: 'MCP', cosa: i, rischio: 'scrittura', origine: 'proprio' }
}
