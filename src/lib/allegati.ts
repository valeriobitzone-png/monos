import { parlaMonos, taceMonos } from './voceMonos.ts'
import { pulisciPerVoce } from './pulisciVoce.ts'
import { ponteMac } from './vault.ts'
// Allegati della chat: i testi si portano dentro il messaggio, le immagini si passano al modello (se le vede).
import { tipoDaNome, MAX_BYTE } from './studio.ts'
import { locale, lingua } from '../i18n/lingua.ts'

export interface Allegato { nome: string; tipo: 'testo' | 'immagine'; contenuto: string }

export function leggiAllegato(f: File): Promise<Allegato | string> {
  return new Promise((ok) => {
    if (f.size > MAX_BYTE) { ok(`«${f.name}» è troppo grande (massimo 1,5 MB).`); return }
    const img = tipoDaNome(f.name, f.type) === 'immagine'
    const r = new FileReader()
    r.onerror = () => ok(`Non riesco a leggere «${f.name}».`)
    r.onload = () => ok({ nome: f.name, tipo: img ? 'immagine' : 'testo', contenuto: String(r.result ?? '') })
    if (img) r.readAsDataURL(f); else r.readAsText(f)
  })
}

/** Il messaggio con i file di testo in coda; l'immagine (una sola, la prima) va a parte. */
export function componi(testo: string, allegati: Allegato[]): { testo: string; immagine?: string } {
  const testi = allegati.filter((a) => a.tipo === 'testo')
  const immagini = allegati.filter((a) => a.tipo === 'immagine')
  let t = testo.trim()
  for (const a of testi) t += `${t ? '\n\n' : ''}[${a.nome}]\n${a.contenuto.slice(0, 20_000)}`
  if (!t && immagini.length) t = 'Guarda questa immagine.'
  else if (immagini.length) t += `\n\n(immagine allegata: ${immagini[0].nome}${immagini.length > 1 ? `; le altre ${immagini.length - 1} non sono state inviate` : ''})`
  return { testo: t, immagine: immagini[0]?.contenuto }
}

interface Riconoscimento {
  lang: string; interimResults: boolean; continuous: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void; stop(): void
}
/** Il ponte nativo dell'app Android (VoceNativa.kt): nel WebView non esistono né il riconoscimento vocale né una voce affidabile. */
interface PonteNativo { disponibile(): string; parla(t: string, l: string, v: number): void; taci(): void; ascolta(l: string): void; ferma(): void }
const nativa = (): PonteNativo | null => (typeof window === 'undefined' ? null : ((window as unknown as { MonosVoce?: PonteNativo }).MonosVoce ?? null))
const nativaHa = (k: 'stt' | 'tts'): boolean => { try { return JSON.parse(nativa()?.disponibile() ?? '{}')[k] === true } catch { return false } }
export function haDettatura(): boolean {
  if (nativaHa('stt')) return true
  const w = window as unknown as Record<string, unknown>
  return typeof window !== 'undefined' && !!(w.SpeechRecognition || w.webkitSpeechRecognition)
}
export function nuovaDettatura(): Riconoscimento | null {
  const n = nativa()
  if (n && nativaHa('stt')) {
    const r: Riconoscimento = {
      lang: locale(), interimResults: true, continuous: false, onresult: null, onerror: null, onend: null,
      start() {
        const w = window as unknown as { __monosVoce?: (j: string) => void }
        w.__monosVoce = (j) => {
          const e = JSON.parse(j) as { tipo: string; testo?: string; codice?: string }
          if (e.tipo === 'parziale' || e.tipo === 'finale') r.onresult?.({ results: [Object.assign([{ transcript: e.testo ?? '' }], { isFinal: e.tipo === 'finale' })] })
          else if (e.tipo === 'errore') r.onerror?.({ error: e.codice ?? 'errore' })
          else if (e.tipo === 'fine') { delete w.__monosVoce; r.onend?.() }
        }
        n.ascolta(r.lang)
      },
      stop() { n.ferma() },
    }
    return r
  }
  const w = window as unknown as Record<string, new () => Riconoscimento>
  const C = w.SpeechRecognition || w.webkitSpeechRecognition
  if (!C) return null
  const r = new C(); r.lang = locale(); r.interimResults = true; r.continuous = false
  return r
}
export const haVoce = () => typeof window !== 'undefined' && (nativaHa('tts') || 'speechSynthesis' in window)
/** Le voci italiane del dispositivo (la lista può riempirsi dopo il primo caricamento). */
export function vociItaliane(): { nome: string; lingua: string }[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return []
  return speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lingua())).map((v) => ({ nome: v.name, lingua: v.lang }))
}
export function parla(testoGrezzo: string, voce?: { nome?: string; velocita?: number; motore?: 'dispositivo' | 'monos'; vocale?: string }) {
  const testo = pulisciPerVoce(testoGrezzo)
  if (!testo) return
  if (voce?.motore === 'monos') { void parlaMonos({ testo, voce: voce.vocale ?? 'serena', velocita: voce.velocita ?? 1 }, fetch, ponteMac() ?? null).then((ok) => { if (!ok) parlaDispositivo(testo, voce) }); return }
  parlaDispositivo(testo, voce)
}
function parlaDispositivo(testo: string, voce?: { nome?: string; velocita?: number }) {
  const n = nativa()
  if (n && nativaHa('tts')) { n.parla(testo.slice(0, 1500), locale(), voce?.velocita ?? 1); return }
  if (!('speechSynthesis' in window)) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(testo.slice(0, 1500)); u.lang = 'it-IT'
  if (voce?.velocita) u.rate = voce.velocita
  const v = voce?.nome ? speechSynthesis.getVoices().find((x) => x.name === voce.nome) : undefined
  if (v) u.voice = v
  speechSynthesis.speak(u)
}
export const tace = () => { taceMonos(); nativa()?.taci(); if (typeof window !== 'undefined' && 'speechSynthesis' in window) speechSynthesis.cancel() }
