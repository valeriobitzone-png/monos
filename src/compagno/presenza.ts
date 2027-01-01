// Presenza ambientale: quanto il compagno si fa vivo da solo. Tre livelli. Vive SOLO di dati veri (agenti, finestre, ore), non inventa chiacchiere.
import type { Livello } from './reazioni.ts'
export const LIVELLI: { id: Livello; nome: string; nota: string }[] = [
  { id: 'quiet', nome: 'Quiet', nota: 'Solo ciò che serve a te, come gesto. Mai parole da solo.' },
  { id: 'normale', nome: 'Normale', nota: 'Gesti per ciò che accade; poche parole, se rilevanti.' },
  { id: 'vivace', nome: 'Vivace', nota: 'Più gesti e commenti brevi sull’attività vera.' },
]
export function livello(x: unknown): Livello { return x === 'quiet' || x === 'vivace' ? x : 'normale' }

export interface FotoPresenza { agentiAttivi: number; agentiInAttesa: number; finestreAperte: number; inattivoMs: number; ora: number }
export type Gesto = 'riposa' | 'guarda_finestre' | 'segue_lavoro' | 'saluta_attesa' | 'sonnecchia'
/** Cosa fa quando nessuno gli chiede nulla: deriva dai dati, e a Quiet resta fermo. */
export function gestoAmbiente(f: FotoPresenza, l: Livello): Gesto {
  if (f.agentiInAttesa > 0) return 'saluta_attesa'
  if (l === 'quiet') return 'riposa'
  if (f.agentiAttivi > 0) return 'segue_lavoro'
  if (f.inattivoMs > 20 * 60_000 || f.ora >= 0 && f.ora < 6) return 'sonnecchia'
  if (l === 'vivace' && f.finestreAperte > 0) return 'guarda_finestre'
  return 'riposa'
}
export const ETICHETTA_GESTO: Record<Gesto, string> = {
  riposa: 'Riposa', guarda_finestre: 'Guarda le finestre', segue_lavoro: 'Segue il lavoro degli agenti', saluta_attesa: 'Ti avvisa: serve una decisione', sonnecchia: 'Sonnecchia',
}

/** Tag emotivi nel testo di un messaggio: [felice], [curioso]... → occhi + testo pulito. Solo tag noti. */
import { OCCHI, type Occhi } from '../monos.ts'
export function estraiEmozione(testo: string): { testo: string; occhi?: Occhi } {
  let occhi: Occhi | undefined
  const pulito = testo.replace(/\[([a-zàèéìòù]+)\]/gi, (tutto, t: string) => {
    const k = t.toLowerCase() as Occhi
    if ((OCCHI as readonly string[]).includes(k)) { occhi ??= k; return '' }
    return tutto
  }).replace(/\s{2,}/g, ' ').trim()
  return { testo: pulito, occhi }
}

// ── Cosa fa il compagno quando nessuno gli chiede nulla: SOLO da fatti misurati (decisione di Valerio, 10 nov 2026). Nessun caso. ──
export type CicloVita = 'aspetta' | 'guarda' | 'annoiato' | 'attento' | 'siede' | 'dorme' | 'appeso' | 'ascolta'
export interface Fatti {
  agentiAttivi: number
  agentiInAttesa: number
  /** Da quanto non tocchi tastiera né mouse (lo misura il Mac). Sconosciuto = 0: non si finge inattività. */
  inattivoMs: number
  /** Da quanto l'app in primo piano è la stessa. */
  stessaAppMs: number
  /** Sta suonando musica (audio in uscita da un'app di musica, microfono non in uso). */
  musica: boolean
  /** C'è un bordo vero sotto di lui. */
  haBase: boolean
  /** Esiste almeno un bordo di finestra su cui stare. */
  haPosti: boolean
}
export const SOGLIA_NOIA_MS = 5 * 60_000
export const SOGLIA_SONNO_MS = 20 * 60_000
export const SOGLIA_SIEDE_MS = 2 * 60_000
export interface SceltaVita { ciclo: CicloVita; motivo: string }
/** Una sola risposta per ogni insieme di fatti. L'ordine è la priorità. */
export function cicloDaFatti(f: Fatti, l: Livello, mini = false): SceltaVita {
  if (f.agentiInAttesa > 0) return { ciclo: 'attento', motivo: 'Un agente aspetta una tua decisione' }
  if (l === 'quiet' || mini) return { ciclo: 'aspetta', motivo: 'Presenza al minimo' }
  if (f.inattivoMs >= SOGLIA_SONNO_MS && f.agentiAttivi === 0) return { ciclo: 'dorme', motivo: 'Nessun tasto né mouse da 20 minuti' }
  if (f.musica) return { ciclo: 'ascolta', motivo: 'Sta suonando musica' }
  if (f.agentiAttivi > 0) return { ciclo: 'guarda', motivo: 'Gli agenti stanno lavorando' }
  if (f.inattivoMs >= SOGLIA_NOIA_MS) return { ciclo: 'annoiato', motivo: 'Nessun tasto né mouse da 5 minuti' }
  if (!f.haBase && !f.haPosti) return { ciclo: 'appeso', motivo: 'Nessun bordo libero su cui stare' }
  if (f.haBase && f.stessaAppMs >= SOGLIA_SIEDE_MS) return { ciclo: 'siede', motivo: 'Lavori nella stessa app da un po’' }
  return { ciclo: 'aspetta', motivo: 'Niente da segnalare' }
}
/** Saluta quando torni dopo una pausa vera (almeno 5 minuti senza toccare nulla). */
export const salutaAlRitorno = (inattivoPrimaMs: number, inattivoOraMs: number): boolean => inattivoPrimaMs >= SOGLIA_NOIA_MS && inattivoOraMs < 5_000
