// Memoria per progetto (ispirata a LEX, solo il principio): ogni voce ha una fonte e una data,
// i fatti restano separati da deduzioni, preferenze e suggerimenti, e nulla diventa «fatto»
// senza un'autorizzazione esplicita. Logica pura: chi la usa decide dove salvare.
export type TipoVoce = 'fatto' | 'deduzione' | 'preferenza' | 'suggerimento'
export const TIPI_VOCE: readonly TipoVoce[] = ['fatto', 'deduzione', 'preferenza', 'suggerimento']

export interface Fonte { tipo: 'utente' | 'file' | 'web' | 'monos'; rif: string }
export interface Voce { id: string; tipo: TipoVoce; testo: string; fonte: Fonte; ts: number; autorizzataDa?: string }
export interface Proposta { id: string; voce: Omit<Voce, 'id' | 'ts'>; ts: number; stato: 'attesa' | 'accettata' | 'rifiutata' }
export interface MemoriaProgetto { progetto: string; voci: Voce[]; proposte: Proposta[] }

export const nuovaMemoria = (progetto: string): MemoriaProgetto => ({ progetto, voci: [], proposte: [] })

const id = (p: string, n: number) => `${p}${n.toString(36)}`
const prossimo = (m: MemoriaProgetto) => m.voci.length + m.proposte.length + 1

function fonteValida(f: Fonte | undefined): f is Fonte { return !!f && !!f.rif.trim() && ['utente', 'file', 'web', 'monos'].includes(f.tipo) }

/** Aggiunge una voce. Senza fonte non entra nulla. Un «fatto» scritto da Monos non entra: diventa una proposta. */
export function aggiungi(m: MemoriaProgetto, voce: Omit<Voce, 'id' | 'ts'>, ts: number): { memoria: MemoriaProgetto; esito: 'voce' | 'proposta' | 'rifiutata' } {
  if (!voce.testo.trim() || !fonteValida(voce.fonte)) return { memoria: m, esito: 'rifiutata' }
  if (voce.tipo === 'fatto' && voce.fonte.tipo === 'monos' && !voce.autorizzataDa) {
    const p: Proposta = { id: id('p', prossimo(m)), voce, ts, stato: 'attesa' }
    return { memoria: { ...m, proposte: [...m.proposte, p] }, esito: 'proposta' }
  }
  return { memoria: { ...m, voci: [...m.voci, { ...voce, id: id('v', prossimo(m)), ts }] }, esito: 'voce' }
}

/** L'utente accetta o rifiuta una proposta: solo l'accettazione crea la voce, e la marca come autorizzata. */
export function decidi(m: MemoriaProgetto, propostaId: string, accetta: boolean, chi: string, ts: number): MemoriaProgetto {
  const p = m.proposte.find((x) => x.id === propostaId && x.stato === 'attesa')
  if (!p) return m
  const proposte = m.proposte.map((x) => (x.id === propostaId ? { ...x, stato: accetta ? 'accettata' as const : 'rifiutata' as const } : x))
  if (!accetta) return { ...m, proposte }
  return { ...m, proposte, voci: [...m.voci, { ...p.voce, id: id('v', prossimo(m)), ts, autorizzataDa: chi }] }
}

/** Una deduzione diventa fatto solo con un'autorizzazione; la voce originale resta come storia. */
export function promuovi(m: MemoriaProgetto, voceId: string, chi: string, ts: number): MemoriaProgetto {
  const v = m.voci.find((x) => x.id === voceId && x.tipo === 'deduzione')
  if (!v || !chi.trim()) return m
  return { ...m, voci: [...m.voci, { ...v, id: id('v', prossimo(m)), tipo: 'fatto', ts, autorizzataDa: chi }] }
}

export const perTipo = (m: MemoriaProgetto, t: TipoVoce): Voce[] => m.voci.filter((v) => v.tipo === t).sort((a, b) => b.ts - a.ts)

/** Testo per il prompt: i fatti vengono dichiarati, il resto è etichettato per quello che è. */
export function perPrompt(m: MemoriaProgetto, max = 20): string {
  const et: Record<TipoVoce, string> = { fatto: 'Fatto', deduzione: 'Deduzione (non verificata)', preferenza: 'Preferenza', suggerimento: 'Suggerimento' }
  const ord = [...m.voci].sort((a, b) => TIPI_VOCE.indexOf(a.tipo) - TIPI_VOCE.indexOf(b.tipo) || b.ts - a.ts).slice(0, max)
  if (!ord.length) return ''
  const d = (ts: number) => new Date(ts).toISOString().slice(0, 10)
  return `Memoria del progetto «${m.progetto}»:\n` + ord.map((v) => `- ${et[v.tipo]}: ${v.testo} [${v.fonte.tipo}: ${v.fonte.rif}, ${d(v.ts)}]`).join('\n')
}

export function leggi(testo: string | null | undefined, progetto: string): MemoriaProgetto {
  try {
    const x = JSON.parse(testo ?? '') as MemoriaProgetto
    if (x && x.progetto === progetto && Array.isArray(x.voci) && Array.isArray(x.proposte)) {
      return { progetto, voci: x.voci.filter((v) => TIPI_VOCE.includes(v.tipo) && fonteValida(v.fonte)), proposte: x.proposte }
    }
  } catch { /* vuota */ }
  return nuovaMemoria(progetto)
}
