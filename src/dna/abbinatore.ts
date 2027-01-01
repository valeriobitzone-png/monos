// CapabilityMatcher · combina il profilo con ciò che il framework ha già (senza duplicare) e dice, per ogni capacità, da dove viene.
// Origini tracciabili: ereditata dal framework · fornita da MONOS (solo istruzioni) · aggiunta dall'utente · richiesta ma mancante · da verificare.
import { piano } from './testo.ts'
import type { CapRichiesta, Profilo } from './profili.ts'
import { canaleDi, nomeFramework, type FrameworkId, type Inventario, type VoceInventario } from './scanner.ts'

export type StatoCap = 'ereditata' | 'fornita' | 'utente' | 'mancante' | 'da_verificare'
export interface CapAbbinata {
  cap: CapRichiesta
  stato: StatoCap
  /** Chi la porta: il framework, il SkillPack di MONOS o l'utente. */
  origine: 'framework' | 'monos' | 'utente' | 'nessuna'
  /** La voce del framework che la copre (se ereditata). */
  voce?: VoceInventario
  /** Trovata nell'installazione (true) o solo dichiarata dalla documentazione (false). */
  verificata?: boolean
  /** Perché non è attiva o cosa manca, in una riga. */
  nota?: string
}
export interface Piano {
  profilo: Profilo
  framework: FrameworkId
  voci: CapAbbinata[]
  /** Capacità aggiunte dall'utente (nome libero). */
  aggiunte: string[]
}

const contiene = (voce: VoceInventario, parola: string): boolean => {
  const t = ` ${piano(`${voce.nome} ${voce.descrizione ?? ''}`)} `, w = piano(parola)
  return !!w && t.includes(w.length <= 4 ? ` ${w} ` : w)
}
export const trovaVoce = (cap: CapRichiesta, inv: Inventario): VoceInventario | undefined =>
  // prima le voci trovate nell'installazione, poi quelle dichiarate
  [...inv.voci].sort((a, b) => Number(b.verificata) - Number(a.verificata)).find((v) => cap.cerca.some((k) => contiene(v, k)))

export function abbina(profilo: Profilo, inv: Inventario, aggiunte: string[] = []): Piano {
  const fw = inv.framework
  const voci: CapAbbinata[] = profilo.capacita.map((cap) => {
    // i permessi dedicati non si deducono mai da ciò che c'è: restano da concedere
    if (cap.livello === 'permesso') {
      const v = trovaVoce(cap, inv)
      return { cap, stato: v ? 'ereditata' : 'mancante', origine: v ? 'framework' : 'nessuna', voce: v, verificata: v?.verificata, nota: cap.nota }
    }
    const v = trovaVoce(cap, inv)
    // la voce vera del framework vince: la copia del SkillPack non si aggiunge (niente duplicati)
    // una voce solo dichiarata dalla documentazione non basta a rinunciare alla procedura del pack
    if (v && (v.verificata || !cap.fornita)) return { cap, stato: 'ereditata', origine: 'framework', voce: v, verificata: v.verificata, nota: v.verificata ? undefined : `Dichiarata dalla documentazione di ${nomeFramework(fw)}, non ancora trovata in questa installazione.` }
    if (cap.fornita) return { cap, stato: 'fornita', origine: 'monos', nota: 'È una procedura: MONOS la dà come istruzione, non è uno strumento.' }
    if (cap.tipo === 'modello') return { cap, stato: 'da_verificare', origine: 'nessuna', nota: cap.nota ?? 'Dipende dal modello: si vede con una prova.' }
    if (!inv.rilevato && fw !== 'modello') return { cap, stato: 'da_verificare', origine: 'nessuna', nota: 'Da verificare: serve l’app Monos sul Mac per guardare cosa ha il framework.' }
    return { cap, stato: 'mancante', origine: 'nessuna', nota: fw === 'modello' ? 'Un modello diretto non ha strumenti propri: serve un framework con strumenti.' : 'Non trovata nel framework: si può aggiungere o collegare, con il tuo consenso.' }
  })
  return { profilo, framework: fw, voci, aggiunte: aggiunte.map((a) => a.trim()).filter(Boolean).slice(0, 12) }
}

// ───────── Quale ambiente è il migliore per questo profilo ─────────
export interface Fattori { disponibilita: number; qualita: number | null; costo: number; latenza: number; affidabilita: number; privacy: number }
export interface Consiglio { framework: FrameworkId; punteggio: number; fattori: Fattori; motivo: string }
/** Stime fisse per tipo di canale (0..1, più alto = meglio). Sono stime del progetto, non misure: l'interfaccia le chiama così. */
const STIME: Record<'harness' | 'programma' | 'diretto', Omit<Fattori, 'disponibilita' | 'qualita'>> = {
  harness: { costo: 0.7, latenza: 0.6, affidabilita: 0.6, privacy: 0.6 },
  programma: { costo: 0.8, latenza: 0.5, affidabilita: 0.7, privacy: 0.4 },
  diretto: { costo: 0.6, latenza: 0.8, affidabilita: 0.8, privacy: 0.5 },
}
const PESI = { disponibilita: 0.35, qualita: 0.3, costo: 0.1, latenza: 0.1, affidabilita: 0.1, privacy: 0.05 }

/** `qualita` viene dalle prove eseguite (0..1) e vale solo se esiste: senza misure non entra nel punteggio (la reputazione del modello non basta). */
export function consiglia(piani: { piano: Piano; qualita: number | null }[]): Consiglio[] {
  return piani.map(({ piano: p, qualita }) => {
    const base = p.voci.filter((v) => v.cap.livello === 'base')
    const ok = base.filter((v) => v.stato === 'ereditata' || v.stato === 'fornita').length
    const disponibilita = base.length ? ok / base.length : 1
    const s = STIME[canaleDi(p.framework)]
    const fattori: Fattori = { disponibilita, qualita, ...s }
    const pesi = { ...PESI }
    let tot = 0, somma = 0
    for (const k of Object.keys(pesi) as (keyof Fattori)[]) {
      const v = fattori[k]
      if (v === null) continue
      tot += pesi[k]; somma += pesi[k] * v
    }
    const punteggio = tot ? +(somma / tot).toFixed(2) : 0
    const motivo = `${ok}/${base.length} capacità di base${qualita === null ? ', qualità non ancora misurata' : `, prove ${Math.round(qualita * 100)}%`}`
    return { framework: p.framework, punteggio, fattori, motivo }
  }).sort((a, b) => b.punteggio - a.punteggio)
}
