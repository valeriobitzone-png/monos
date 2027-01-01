// Il motivo di MONOS: un tema originale e allegro in Sol maggiore a 138 bpm. Melodia saltellante a onda quadra morbida, basso sincopato,
// campanelle di arpeggio e un colpetto sul secondo e quarto battito. Scritto qui e generato con la Web Audio API: nessun file, nessun brano di terzi.
// Suona sotto la scritta MONO all'apertura e sfuma appena finisce la scena del logo; resta come sottofondo solo se lo accendi tu nelle Impostazioni.
import { contesto } from './suoni.ts'

export const BPM = 138
type Nota = [nome: string, inizio: number, durata: number]   // inizio e durata in battiti

const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
/** Frequenza di una nota scritta come «C5», «F#4»: La4 = 440 Hz. */
export function frequenza(n: string): number {
  const m = /^([A-G])([#b]?)(\d)$/.exec(n)
  if (!m) throw new Error(`nota non valida: ${n}`)
  const semi = SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12
  return 440 * Math.pow(2, (semi - 69) / 12)
}

type Accordo = { radice: string; terza: string; quinta: string }
const ACC: Record<string, Accordo> = {
  G: { radice: 'G', terza: 'B', quinta: 'D' }, C: { radice: 'C', terza: 'E', quinta: 'G' }, D: { radice: 'D', terza: 'F#', quinta: 'A' },
  Bm: { radice: 'B', terza: 'D', quinta: 'F#' }, Em: { radice: 'E', terza: 'G', quinta: 'B' },
}
/** Sedici battute da quattro battiti: quattro frasi che salgono, si rispondono e ritornano a Sol. */
export const GIRO = ['G', 'G', 'C', 'D', 'G', 'Bm', 'C', 'D', 'Em', 'C', 'G', 'D', 'C', 'D', 'G', 'G'] as const

// melodia: per ogni battuta, coppie [nota, durata in battiti]. Ogni battuta somma 4.
const MELODIA: [string, number][][] = [
  [['D5', .5], ['G5', .5], ['B5', .5], ['G5', .5], ['A5', 1], ['G5', 1]],
  [['D5', .5], ['G5', .5], ['B5', .5], ['D6', .5], ['B5', 1], ['A5', 1]],
  [['E5', .5], ['G5', .5], ['C6', .5], ['G5', .5], ['E6', 1], ['D6', 1]],
  [['F#5', .5], ['A5', .5], ['D6', .5], ['A5', .5], ['C6', 1.5], ['B5', .5]],
  [['G5', .5], ['B5', .5], ['D6', 1], ['B5', .5], ['G5', .5], ['A5', 1]],
  [['F#5', .5], ['B5', .5], ['D6', .5], ['B5', .5], ['F#6', 1], ['E6', 1]],
  [['E6', .5], ['D6', .5], ['C6', .5], ['G5', .5], ['E5', 1], ['G5', 1]],
  [['A5', .5], ['F#5', .5], ['A5', .5], ['D6', .5], ['D6', 2]],
  [['E5', 1], ['G5', .5], ['B5', .5], ['E6', 1], ['B5', 1]],
  [['C6', 1], ['G5', .5], ['E5', .5], ['G5', 1], ['C6', 1]],
  [['B5', 1], ['D6', .5], ['G6', .5], ['D6', 1], ['B5', 1]],
  [['A5', .5], ['B5', .5], ['C6', .5], ['D6', .5], ['F#6', 2]],
  [['G5', .5], ['C6', .5], ['E6', .5], ['C6', .5], ['G6', 1], ['E6', 1]],
  [['F#6', .5], ['D6', .5], ['A5', .5], ['D6', .5], ['F#6', 1], ['A6', 1]],
  [['G6', 1], ['D6', .5], ['B5', .5], ['G5', 1], ['B5', 1]],
  [['D6', .5], ['B5', .5], ['G5', 1], ['G5', 2]],
]
export const BATTUTE = GIRO.length
export const BATTITI = BATTUTE * 4

export function melodia(): Nota[] {
  const out: Nota[] = []
  MELODIA.forEach((b, i) => { let t = i * 4; for (const [n, d] of b) { if (n !== 'R') out.push([n, t, d]); t += d } })
  return out
}
export function basso(): Nota[] {
  const out: Nota[] = []
  GIRO.forEach((nome, i) => {
    const a = ACC[nome], t = i * 4
    out.push([`${a.radice}2`, t, .7], [`${a.quinta}2`, t + 1.5, .4], [`${a.radice}3`, t + 2, .7], [`${a.quinta}2`, t + 3.5, .4])
  })
  return out
}
export function arpeggio(): Nota[] {
  const out: Nota[] = []
  GIRO.forEach((nome, i) => {
    const a = ACC[nome]
    const g = [`${a.radice}4`, `${a.terza}4`, `${a.quinta}4`, `${a.terza}4`]
    for (let k = 0; k < 8; k++) out.push([g[k % 4], i * 4 + k * .5, .4])
  })
  return out
}
export function durataGiroSecondi(): number { return BATTITI * 60 / BPM }

// ---- riproduzione ----
interface Attiva { ferma: () => void; volume: (v: number) => void; sfuma: (secondi: number) => void }
let attiva: Attiva | null = null
let voluto = 0.6
export const inMusica = (): boolean => attiva !== null
/** Volume massimo del tema: resta un sottofondo, mai sopra la voce o i suoni dell'interfaccia. */
export function livello(volume: number): number { return volume <= 0 ? 0 : Math.max(0.0001, Math.min(1, volume)) * 0.11 }

/** `entrata`: secondi di dissolvenza in apertura (nell'apertura del logo serve breve, nel sottofondo lunga). */
export function avviaMusica(volume: number, entrata = 2.2): void {
  voluto = volume
  if (attiva) { attiva.volume(volume); return }
  const c = contesto()
  if (!c) return
  const master = c.createGain(); master.gain.value = 0.0001
  const morbido = c.createBiquadFilter(); morbido.type = 'lowpass'; morbido.frequency.value = 3200
  const eco = c.createDelay(1); eco.delayTime.value = 0.28
  const rit = c.createGain(); rit.gain.value = 0.22
  const echoMix = c.createGain(); echoMix.gain.value = 0.28
  const comp = c.createDynamicsCompressor()
  master.connect(morbido); morbido.connect(comp); morbido.connect(eco); eco.connect(rit); rit.connect(eco); eco.connect(echoMix); echoMix.connect(comp); comp.connect(c.destination)
  const bus = master

  const voce = (f: number, t: number, d: number, tipo: OscillatorType, vol: number, att = 0.008, rel = 0.09) => {
    const o = c.createOscillator(), g = c.createGain()
    o.type = tipo; o.frequency.setValueAtTime(f, t)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + att)
    g.gain.exponentialRampToValueAtTime(vol * 0.55, t + Math.max(att + 0.01, d * 0.6))
    g.gain.exponentialRampToValueAtTime(0.0001, t + d + rel)
    o.connect(g).connect(bus); o.start(t); o.stop(t + d + rel + 0.03)
  }
  const tic = (t: number, vol: number) => {   // colpetto di rumore filtrato sul secondo e quarto battito
    const n = Math.floor(c.sampleRate * 0.06), buf = c.createBuffer(1, n, c.sampleRate), dati = buf.getChannelData(0)
    let x = 12345; for (let i = 0; i < n; i++) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; dati[i] = ((x / 4294967296) * 2 - 1) * (1 - i / n) }
    const s = c.createBufferSource(); s.buffer = buf
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 3800; f.Q.value = 0.8
    const g = c.createGain(); g.gain.value = vol
    s.connect(f).connect(g).connect(bus); s.start(t)
  }

  const m = melodia(), b = basso(), a = arpeggio()
  const battito = 60 / BPM
  let t0 = c.currentTime + 0.15, giro = 0, idx = { m: 0, b: 0, a: 0 }, tickN = 0
  const programma = (fino: number) => {
    // pianifica tutte le note che cadono prima di `fino` (tempo del contesto)
    for (;;) {
      const base = t0 + giro * BATTITI * battito
      const prossime: { t: number; k: 'm' | 'b' | 'a' | 't' }[] = []
      if (idx.m < m.length) prossime.push({ t: base + m[idx.m][1] * battito, k: 'm' })
      if (idx.b < b.length) prossime.push({ t: base + b[idx.b][1] * battito, k: 'b' })
      if (idx.a < a.length) prossime.push({ t: base + a[idx.a][1] * battito, k: 'a' })
      if (tickN < BATTITI / 2) prossime.push({ t: base + (tickN * 2 + 1) * battito, k: 't' })
      if (prossime.length === 0) { giro++; idx = { m: 0, b: 0, a: 0 }; tickN = 0; continue }
      prossime.sort((x, y) => x.t - y.t)
      const n = prossime[0]
      if (n.t > fino) return
      if (n.k === 'm') { const [nome, , d] = m[idx.m++]; voce(frequenza(nome), n.t, d * battito * 0.92, 'square', 0.5, 0.01, 0.12) }
      else if (n.k === 'b') { const [nome, , d] = b[idx.b++]; voce(frequenza(nome), n.t, d * battito, 'triangle', 0.9, 0.006, 0.07) }
      else if (n.k === 'a') { const [nome, , d] = a[idx.a++]; voce(frequenza(nome), n.t, d * battito, 'sine', 0.22, 0.006, 0.1) }
      else { tic(n.t, 0.16); tickN++ }
    }
  }
  const ciclo = window.setInterval(() => { if (c.state === 'running') programma(c.currentTime + 0.6) }, 150)
  const riprendi = () => { if (c.state === 'suspended') void c.resume() }
  const alTocco = () => { riprendi(); window.removeEventListener('pointerdown', alTocco); window.removeEventListener('keydown', alTocco) }
  window.addEventListener('pointerdown', alTocco); window.addEventListener('keydown', alTocco)
  // si sposta il tempo di partenza se il contesto era sospeso: la musica inizia quando l'audio è sbloccato
  const sblocco = () => { if (c.state === 'running') { t0 = c.currentTime + 0.1; c.removeEventListener('statechange', sblocco) } }
  if (c.state !== 'running') c.addEventListener('statechange', sblocco)
  const nascosta = () => { if (document.hidden) void c.suspend(); else riprendi() }
  document.addEventListener('visibilitychange', nascosta)
  master.gain.setValueAtTime(0.0001, c.currentTime)
  master.gain.exponentialRampToValueAtTime(Math.max(0.0001, livello(voluto)), c.currentTime + Math.max(0.2, entrata))   // entra con dolcezza
  attiva = {
    volume(v) { voluto = v; master.gain.cancelScheduledValues(c.currentTime); master.gain.setTargetAtTime(Math.max(0.0001, livello(v)), c.currentTime, 0.2) },
    sfuma(sec) {
      master.gain.cancelScheduledValues(c.currentTime); master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), c.currentTime)
      master.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + Math.max(0.2, sec))
      window.setTimeout(() => attiva?.ferma(), Math.max(0.2, sec) * 1000 + 80)
    },
    ferma() {
      window.clearInterval(ciclo); document.removeEventListener('visibilitychange', nascosta)
      window.removeEventListener('pointerdown', alTocco); window.removeEventListener('keydown', alTocco)
      master.gain.cancelScheduledValues(c.currentTime); master.gain.setTargetAtTime(0.0001, c.currentTime, 0.25)
      window.setTimeout(() => { try { master.disconnect(); comp.disconnect() } catch { /* già scollegato */ } }, 1500)
      attiva = null
    },
  }
}
export function fermaMusica(): void { attiva?.ferma() }
/** Abbassa piano il volume fino al silenzio e poi ferma (la fine della scena del logo). */
export function sfumaMusica(secondi = 1.6): void { attiva?.sfuma(secondi) }
