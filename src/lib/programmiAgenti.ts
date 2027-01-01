// Elenco unico dei programmi per agenti sul Mac. Due fonti vere, nessuna ipotesi:
//  1. l'app Mac (`/mono/v1/programmi`): i programmi che MONOS sa lanciare, con «installato» e, se il programma lo dice, «collegato» (accesso fatto);
//  2. le sonde (`/mono/v1/sonde`): altri programmi per agenti che esistono sul Mac ma che MONOS ancora non sa avviare.
// Lo stato dice solo ciò che è stato verificato: «accesso non verificabile» non diventa mai «collegato».
import type { StatoProgramma } from './provider.ts'

export type StatoRiga = 'pronto' | 'da-accedere' | 'trovato' | 'non-avviabile' | 'non-trovato'
export interface RigaProgramma { id: string; nome: string; stato: StatoRiga; nota: string; pagina?: string; comando?: string }

/** Pagine ufficiali da cui installare i programmi che MONOS sa lanciare (non installa nulla da solo). */
export const PAGINE: Record<string, string> = {
  claude: 'https://docs.claude.com/en/docs/claude-code/overview', codex: 'https://github.com/openai/codex', gemini: 'https://github.com/google-gemini/gemini-cli',
  grok: 'https://x.ai', cursor: 'https://cursor.com/cli', qwen: 'https://github.com/QwenLM/qwen-code', opencode: 'https://opencode.ai',
  hermes: 'https://github.com/NousResearch/hermes-agent', kimi: 'https://github.com/MoonshotAI/kimi-cli',
}
/** Altri programmi per agenti: si cercano sul Mac e si mostrano se ci sono, ma MONOS non li lancia ancora. */
export const ALTRI: { id: string; nome: string; comandi: string[]; pagina: string }[] = [
  { id: 'aider', nome: 'Aider', comandi: ['aider'], pagina: 'https://aider.chat' },
  { id: 'goose', nome: 'Goose', comandi: ['goose'], pagina: 'https://github.com/block/goose' },
  { id: 'crush', nome: 'Crush', comandi: ['crush'], pagina: 'https://github.com/charmbracelet/crush' },
  { id: 'amp', nome: 'Amp', comandi: ['amp'], pagina: 'https://ampcode.com' },
  { id: 'droid', nome: 'Droid (Factory)', comandi: ['droid'], pagina: 'https://factory.ai' },
  { id: 'copilot', nome: 'GitHub Copilot CLI', comandi: ['copilot'], pagina: 'https://github.com/github/copilot-cli' },
  { id: 'openclaw', nome: 'OpenClaw', comandi: ['openclaw'], pagina: 'https://openclaw.ai' },
]

export interface PonteAgenti { base: string; codice?: string }
const rotta = (p: PonteAgenti, r: string) => `${p.base.replace(/\/+$/, '')}/mono/v1/${r}`
const intesta = (p: PonteAgenti): Record<string, string> => (p.codice ? { Authorization: `Bearer ${p.codice}` } : {})

export function righeDa(catalogo: StatoProgramma[], sonde: Record<string, boolean>): RigaProgramma[] {
  const righe: RigaProgramma[] = catalogo.map((c) => {
    const base = { id: c.id, nome: c.nome, comando: c.comando, pagina: PAGINE[c.id] }
    if (!c.installato) return { ...base, stato: 'non-trovato' as const, nota: 'Non trovato su questo Mac.' }
    if (c.collegato === true) return { ...base, stato: 'pronto' as const, nota: 'Trovato, accesso attivo. Lo scegli in un MONOS, sotto «Abbonamento».' }
    if (c.collegato === false) return { ...base, stato: 'da-accedere' as const, nota: `Trovato, ma l’accesso non è fatto: nel Terminale esegui «${c.comando} login».` }
    return { ...base, stato: 'trovato' as const, nota: 'Trovato. Questo programma non dice se l’accesso è fatto: lo si vede alla prima risposta.' }
  })
  for (const a of ALTRI) {
    const c = a.comandi.find((x) => sonde[x])
    righe.push(c ? { id: a.id, nome: a.nome, comando: c, stato: 'non-avviabile', nota: 'Trovato. MONOS non sa ancora lanciarlo.' } : { id: a.id, nome: a.nome, stato: 'non-trovato', nota: 'Non trovato su questo Mac.', pagina: a.pagina })
  }
  return righe
}

/** Cerca sul Mac. Lancia un errore se l'app non risponde (mai «non trovato» per un errore di rete). */
export async function cercaProgrammi(p: PonteAgenti, f: typeof fetch = fetch): Promise<RigaProgramma[]> {
  const comandi = ALTRI.flatMap((a) => a.comandi).join(',')
  const [r1, r2] = await Promise.all([f(rotta(p, 'programmi'), { headers: intesta(p) }), f(`${rotta(p, 'sonde')}?c=${encodeURIComponent(comandi)}`, { headers: intesta(p) })])
  if (!r1.ok) throw new Error(`programmi: ${r1.status}`)
  const j1 = (await r1.json()) as { programmi?: StatoProgramma[] }
  const j2 = r2.ok ? ((await r2.json()) as { comandi?: Record<string, boolean> }) : {}
  return righeDa(Array.isArray(j1.programmi) ? j1.programmi : [], j2.comandi ?? {})
}
