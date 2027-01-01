// Le descrizioni di plugin e skill arrivano dai framework in inglese. Qui si riconoscono e, a richiesta, le traduce il modello di un
// MONOS già collegato nella lingua scelta; il risultato resta in una cache sul dispositivo. Senza modello restano com'erano, con «(originale)».
import type { LinguaId } from './lingua.ts'

const NOMI: Record<LinguaId, string> = { it: 'italiano', en: 'English', zh: '简体中文', hi: 'हिन्दी', es: 'español', fr: 'français' }
const PAROLE_EN = /\b(the|and|for|with|to|of|a|an|is|are|your|you|use|using|create|build|manage|run|runs|helps?|tool|tools|skill|skills|plugin|code|data|files?|when|that|from|into|this|can|will)\b/gi
const PAROLE_IT = /\b(il|lo|la|le|gli|di|del|della|dei|delle|per|con|che|una|uno|un|nel|nella|sul|sulla|è|sono|ti|tuo|tua|usa|crea|chiede|serve)\b/gi

/** Testo in inglese: lettere latine, parole inglesi più delle italiane. Nomi e sigle brevi non contano. */
export function sembraInglese(t: string): boolean {
  const s = t.trim()
  if (s.length < 12 || !/^[\x20-\x7E’‘“”–—…]+$/.test(s)) return false
  const en = s.match(PAROLE_EN)?.length ?? 0, it = s.match(PAROLE_IT)?.length ?? 0
  return en >= 2 && en > it
}

export const nomeLingua = (id: LinguaId): string => NOMI[id]

export type Chiedi = (sistema: string, utente: string, segnale?: AbortSignal) => Promise<string>
const LOTTO = 10

/** Le traduzioni si leggono come un elenco JSON di stringhe, nello stesso ordine. Qualunque altra risposta si scarta. */
export function leggiElenco(risposta: string, attesi: number): string[] | null {
  const a = risposta.indexOf('['), b = risposta.lastIndexOf(']')
  if (a < 0 || b <= a) return null
  try {
    const x: unknown = JSON.parse(risposta.slice(a, b + 1))
    if (!Array.isArray(x) || x.length !== attesi || !x.every((v) => typeof v === 'string' && v.trim().length > 0)) return null
    return (x as string[]).map((v) => v.trim().slice(0, 400))
  } catch { return null }
}

export const chiaveCache = (lingua: LinguaId, testo: string): string => `${lingua}|${testo}`

/** Traduce i testi non ancora in cache, a lotti. Ritorna quanti ne ha tradotti; un lotto che fallisce lascia gli originali. */
export async function traduciDescrizioni(testi: string[], lingua: LinguaId, cache: Map<string, string>, chiedi: Chiedi, segnale?: AbortSignal): Promise<number> {
  const da = [...new Set(testi.filter((t) => sembraInglese(t) && !cache.has(chiaveCache(lingua, t))))]
  let fatti = 0
  const sistema = `Traduci in ${NOMI[lingua]} descrizioni brevi di plugin e skill. Rispondi SOLO con un elenco JSON di stringhe, nello stesso ordine e della stessa lunghezza dell'elenco ricevuto. Non tradurre nomi di prodotti, comandi, percorsi di file, sigle e testo fra apici inversi. Niente commenti.`
  for (let i = 0; i < da.length; i += LOTTO) {
    if (segnale?.aborted) break
    const lotto = da.slice(i, i + LOTTO)
    try {
      const r = leggiElenco(await chiedi(sistema, JSON.stringify(lotto), segnale), lotto.length)
      if (!r) continue
      lotto.forEach((t, k) => { cache.set(chiaveCache(lingua, t), r[k]!); fatti++ })
    } catch { if (segnale?.aborted) break }
  }
  return fatti
}

const CHIAVE = 'mono.descrizioni-tradotte'
export function caricaCache(): Map<string, string> {
  try { const x: unknown = JSON.parse(localStorage.getItem(CHIAVE) ?? '[]'); return new Map(Array.isArray(x) ? (x as [string, string][]).filter((e) => Array.isArray(e) && typeof e[0] === 'string' && typeof e[1] === 'string') : []) } catch { return new Map() }
}
export function salvaCache(c: Map<string, string>): void {
  try { localStorage.setItem(CHIAVE, JSON.stringify([...c].slice(-400))) } catch { /* spazio finito o archivio bloccato: si ritraduce */ }
}
