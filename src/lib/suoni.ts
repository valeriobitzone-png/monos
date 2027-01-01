// Suoni e vibrazioni del Workspace. Accesi dall'inizio, con interruttore (decisione del 4 nov).
// Tutto sintetizzato qui con la Web Audio API: nessun file audio di terzi.
// I browser fanno partire l'audio solo dopo il primo tocco: prima di allora il suono è muto.

export type Suono = 'tocco' | 'consenso' | 'rifiuto' | 'richiesta' | 'errore' | 'ciao'

interface Preferenze { suoni: boolean; vibrazioni: boolean; volume: number }
let pref: Preferenze = { suoni: true, vibrazioni: true, volume: 0.6 }
export function impostaPreferenze(p: Preferenze) { pref = p }

let ctx: AudioContext | null = null
export function contesto(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  ctx ??= new AC()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

// Sblocca l'audio al primo tocco (richiesto dai browser).
if (typeof window !== 'undefined') {
  const sblocca = () => { contesto(); window.removeEventListener('pointerdown', sblocca) }
  window.addEventListener('pointerdown', sblocca)
}

function nota(c: AudioContext, freq: number, t: number, durata: number, vol: number, tipo: OscillatorType = 'sine') {
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = tipo
  o.frequency.setValueAtTime(freq, t)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + durata)
  o.connect(g).connect(c.destination)
  o.start(t)
  o.stop(t + durata + 0.03)
}

const NOTE: Record<Suono, [number, number][]> = {
  tocco: [[880, 0]],
  consenso: [[660, 0], [880, 0.09]],
  rifiuto: [[440, 0], [330, 0.09]],
  richiesta: [[784, 0], [988, 0.12]],
  errore: [[300, 0], [250, 0.1]],
  ciao: [[523, 0], [659, 0.11], [784, 0.22], [1047, 0.34]],
}
const DURATA: Record<Suono, number> = { tocco: 0.07, consenso: 0.16, rifiuto: 0.16, richiesta: 0.2, errore: 0.18, ciao: 0.24 }
const VIBRA: Record<Suono, number | number[]> = {
  tocco: 8,
  consenso: [14, 40, 14],
  rifiuto: 35,
  richiesta: [20, 60, 20],
  errore: [40, 40, 40],
  ciao: [10, 50, 10, 50, 20],
}

export function vibrazioneDisponibile(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
}

/** I browser vietano suono e vibrazione prima del primo tocco: prima di allora si resta muti, senza errori. */
function toccato(): boolean {
  return typeof navigator === 'undefined' || (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive !== false
}

export function suona(s: Suono) {
  if (!toccato()) return
  if (pref.suoni) {
    const c = contesto()
    if (c && c.state === 'running') {
      const t0 = c.currentTime + 0.01
      for (const [f, dt] of NOTE[s]) nota(c, f, t0 + dt, DURATA[s], 0.08 * pref.volume)
    }
  }
  if (pref.vibrazioni && vibrazioneDisponibile()) navigator.vibrate(VIBRA[s])
}
