// Rilevamento dei framework di agenti già presenti sul computer dell'utente, per agganciarli al Harness Router di Monos.
// La verifica vera (esiste il programma? esiste la sua cartella di configurazione?) la fa il lato nativo tramite le «sonde»
// passate qui: questo modulo non tocca il disco e non avvia nulla da solo. Nessun nome è dato per presente a priori.
import type { Adattatore, Capacita, Compito, Evento } from './harnessRouter.ts'

export interface Sonde { comandoEsiste(nome: string): Promise<boolean>; cartellaEsiste(percorso: string): Promise<boolean> }
export interface FrameworkNoto { id: string; nome: string; comandi: string[]; cartelle: string[]; capacita: Capacita[]; pagina: string }

/** Punti di riconoscimento (programma e cartella di configurazione). Le capacità sono quelle dichiarate, da confermare con una prova reale. */
export const FRAMEWORK_NOTI: FrameworkNoto[] = [
  { id: 'claude-code', nome: 'Claude Code', comandi: ['claude'], cartelle: ['~/.claude'], capacita: ['sessioni', 'streaming', 'file', 'annulla', 'plugin', 'memoria'], pagina: 'https://docs.claude.com/en/docs/claude-code/overview' },
  { id: 'codex', nome: 'Codex CLI', comandi: ['codex'], cartelle: ['~/.codex'], capacita: ['sessioni', 'streaming', 'file', 'annulla'], pagina: 'https://github.com/openai/codex' },
  { id: 'opencode', nome: 'OpenCode', comandi: ['opencode'], cartelle: ['~/.config/opencode'], capacita: ['sessioni', 'streaming', 'file', 'annulla', 'plugin'], pagina: 'https://opencode.ai' },
  { id: 'hermes', nome: 'Hermes Agent', comandi: ['hermes'], cartelle: ['~/.hermes'], capacita: ['sessioni', 'streaming', 'file', 'memoria'], pagina: 'https://github.com/NousResearch/hermes-agent' },
  { id: 'harness', nome: 'harness (twaldin)', comandi: ['harness'], cartelle: [], capacita: ['sessioni', 'streaming', 'annulla'], pagina: 'https://github.com/twaldin/harness' },
  { id: 'openclaw', nome: 'OpenClaw', comandi: ['openclaw'], cartelle: ['~/.openclaw'], capacita: ['sessioni', 'streaming', 'file'], pagina: 'https://openclaw.ai' },
]

export interface Rilevato { id: string; nome: string; comando: string | null; cartella: string | null; capacita: Capacita[] }

/** Cerca tutti i framework noti. Un framework conta come presente se esiste il programma o la sua cartella. */
export async function rilevaFramework(s: Sonde, noti: FrameworkNoto[] = FRAMEWORK_NOTI): Promise<Rilevato[]> {
  const r = await Promise.all(noti.map(async (f) => {
    const cmd = (await Promise.all(f.comandi.map(async (c) => ((await s.comandoEsiste(c).catch(() => false)) ? c : null)))).find((x) => x) ?? null
    const dir = (await Promise.all(f.cartelle.map(async (c) => ((await s.cartellaEsiste(c).catch(() => false)) ? c : null)))).find((x) => x) ?? null
    return cmd || dir ? { id: f.id, nome: f.nome, comando: cmd, cartella: dir, capacita: f.capacita } : null
  }))
  return r.filter((x): x is Rilevato => !!x)
}

/** Esegue un compito su un programma (lo implementa il lato nativo): restituisce gli eventi man mano che arrivano. */
export type Avvia = (comando: string, c: Compito, sessione: string | null, ferma: AbortSignal) => AsyncIterable<Evento>

/** Trasforma un framework rilevato in adattatore del router. Disponibile solo se ha un programma da avviare e se il lato nativo sa avviarlo. */
export function adattatoreDa(f: Rilevato, avvia: Avvia | null): Adattatore {
  return {
    id: f.id, nome: f.nome, capacita: f.capacita,
    disponibile: async () => !!f.comando && !!avvia,
    async *esegui(c, sessione, ferma) {
      if (!f.comando || !avvia) { yield { tipo: 'errore', errore: 'non_disponibile', testo: `${f.nome} non ha un programma avviabile`, ts: Date.now() }; return }
      yield* avvia(f.comando, c, sessione, ferma)
    },
  }
}

export const adattatoriDaRilevamento = (r: Rilevato[], avvia: Avvia | null): Adattatore[] => r.map((f) => adattatoreDa(f, avvia))
