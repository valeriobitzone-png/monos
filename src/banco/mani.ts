// Gesti della mano → azioni spaziali. Lavora su 21 punti per mano (formato MediaPipe Hand Landmarker) e non conosce la webcam:
// si prova con mani sintetiche. Cose che DEVONO valere (webcam 2D ≠ tracciamento XR preciso):
//  - isteresi e permanenza minima: una posa deve durare qualche fotogramma, e per uscirne serve oltrepassare un'altra soglia;
//  - filtro One-Euro sul puntatore (toglie il tremolio senza ritardare i movimenti veloci);
//  - perdere la mano durante la presa NON salva nulla (RELEASE con annulla);
//  - selezionare è innocuo (solo vista); afferrare richiede di tenere il pizzico; salvare lo decide il motore con soglie più alte per la webcam.
import type { AzioneSpaziale, Strumento } from './spaziale.ts'
import type { Vec3 } from './documento.ts'

export interface Punto { x: number; y: number; z: number }
export interface Mano { lato: 'Left' | 'Right'; punti: Punto[] }
export interface FotogrammaMani { t: number; mani: Mano[] }
export type PosaMano = 'aperta' | 'pinch' | 'pugno'

const dist = (a: Punto, b: Punto) => Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * 0.5)
export const PUNTI_MANO = 21

export function valida(m: Mano): boolean { return Array.isArray(m.punti) && m.punti.length === PUNTI_MANO && m.punti.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)) }
export const dimensionePalmo = (m: Mano): number => dist(m.punti[0]!, m.punti[9]!)

function centroPalmo(m: Mano): Punto {
  const idx = [0, 5, 9, 13, 17]
  return { x: idx.reduce((s, i) => s + m.punti[i]!.x, 0) / 5, y: idx.reduce((s, i) => s + m.punti[i]!.y, 0) / 5, z: idx.reduce((s, i) => s + m.punti[i]!.z, 0) / 5 }
}
/** Distanza media delle quattro dita dal centro del palmo, in dimensioni di palmo: mano aperta ≈ 1.6, pugno ≈ 0.5. */
export function chiusura(m: Mano): number {
  const c = centroPalmo(m), s = dimensionePalmo(m) || 1e-6
  return [8, 12, 16, 20].reduce((t, i) => t + dist(m.punti[i]!, c), 0) / 4 / s
}
/** Distanza pollice–indice in dimensioni di palmo. */
export const aperturaPizzico = (m: Mano): number => dist(m.punti[4]!, m.punti[8]!) / (dimensionePalmo(m) || 1e-6)
export function puntatore(m: Mano, posa: PosaMano): Punto {
  if (posa === 'pinch') { const a = m.punti[4]!, b = m.punti[8]!; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 } }
  return m.punti[8]!
}

export const SOGLIE_MANO = { pugnoEntra: 0.9, pugnoEsce: 1.15, pinchEntra: 0.3, pinchEsce: 0.5 }

/** Posa con isteresi: dalla posa precedente si esce solo oltrepassando la soglia "di uscita". */
export function classifica(m: Mano, prima: PosaMano = 'aperta'): PosaMano {
  const c = chiusura(m), p = aperturaPizzico(m), S = SOGLIE_MANO
  const pugno = prima === 'pugno' ? c < S.pugnoEsce : c < S.pugnoEntra
  if (pugno) return 'pugno'
  const pizzico = prima === 'pinch' ? p < S.pinchEsce : p < S.pinchEntra
  return pizzico ? 'pinch' : 'aperta'
}

/** Filtro One-Euro (Casiez et al. 2012): tremolio basso quando la mano è ferma, ritardo basso quando è veloce. */
export class FiltroUnEuro {
  private x: number | null = null
  private dx = 0
  private t = 0
  private minCut: number; private beta: number; private dCut: number
  constructor(minCut = 1.0, beta = 8, dCut = 1.0) { this.minCut = minCut; this.beta = beta; this.dCut = dCut }
  private alfa(cut: number, dt: number) { const r = 2 * Math.PI * cut * dt; return r / (r + 1) }
  filtra(v: number, tMs: number): number {
    if (this.x === null) { this.x = v; this.t = tMs; return v }
    const dt = Math.max((tMs - this.t) / 1000, 1e-3)
    this.t = tMs
    const d = (v - this.x) / dt
    this.dx += this.alfa(this.dCut, dt) * (d - this.dx)
    const cut = this.minCut + this.beta * Math.abs(this.dx)
    this.x += this.alfa(cut, dt) * (v - this.x)
    return this.x
  }
  azzera() { this.x = null; this.dx = 0 }
}

export interface ContestoGesti { esploso: number; inMano: boolean }
export interface OpzioniMani {
  /** Cosa c'è sotto il puntatore (coordinate normalizzate 0..1, già specchiate). Restituisce l'id della parte. */
  trova: (x: number, y: number) => string | null
  contesto: () => ContestoGesti
  /** Unità del documento per ogni "schermo intero" di movimento. */
  ampiezza?: number
  /** Trasforma lo spostamento normalizzato sullo schermo in uno spostamento nello spazio del modello (di base: x destra, y su). */
  proietta?: (dx: number, dy: number, ampiezza: number) => Vec3
  strumento?: Strumento
  fotogrammiPosa?: number
  attesaPresaMs?: number
  attesaComandoMs?: number
}
export interface StatoMani { pose: Record<string, PosaMano>; puntatore: { x: number; y: number } | null; modo: 'libero' | 'pizzico' | 'presa' | 'due-mani' }
export interface RisultatoMani { azioni: { azione: AzioneSpaziale; strumento: Strumento }[]; stato: StatoMani }

interface PerMano { posa: PosaMano; candidata: PosaMano; conta: number; fx: FiltroUnEuro; fy: FiltroUnEuro; ultimo: { x: number; y: number } | null; storia: { t: number; x: number }[] }

export class RiconoscitoreMani {
  private mani = new Map<string, PerMano>()
  private modo: StatoMani['modo'] = 'libero'
  private inizioPizzico = 0
  private obiettivo: string | null = null
  private ultimaDistanza: number | null = null
  private ultimoAngolo: number | null = null
  private statoDue: 'pugni' | 'aperte' | null = null
  private dueDa = -1e9
  private dueDist = 0
  private ultimoDue = -1e9
  private ultimoComando = -1e9
  private ultimoPizzico = -1e9
  private o: OpzioniMani
  constructor(o: OpzioniMani) { this.o = o }

  private get strumento(): Strumento { return this.o.strumento ?? 'webcam' }
  private amp() { return this.o.ampiezza ?? 400 }
  private proietta(dx: number, dy: number): Vec3 { return this.o.proietta ? this.o.proietta(dx, dy, this.amp()) : [dx * this.amp(), -dy * this.amp(), 0] }

  azzera() { this.mani.clear(); this.modo = 'libero'; this.obiettivo = null; this.ultimaDistanza = null; this.ultimoAngolo = null; this.statoDue = null }

  aggiorna(f: FotogrammaMani): RisultatoMani {
    const out: RisultatoMani['azioni'] = []
    const emetti = (azione: AzioneSpaziale) => out.push({ azione, strumento: this.strumento })
    const need = this.o.fotogrammiPosa ?? 3
    const valide = f.mani.filter(valida)

    // mani sparite: chi non c'è più perde la posa; se si stava tenendo una parte, NON si salva
    const presenti = new Set(valide.map((m) => m.lato))
    let persaPresa = false
    for (const k of [...this.mani.keys()]) if (!presenti.has(k as Mano['lato'])) { this.mani.delete(k); persaPresa = true }
    if (persaPresa && (this.modo === 'presa' || this.modo === 'due-mani' || this.modo === 'pizzico') && valide.length === 0) {
      if (this.o.contesto().inMano) emetti({ tipo: 'RELEASE', annulla: true })
      this.modo = 'libero'; this.obiettivo = null; this.ultimaDistanza = null; this.ultimoAngolo = null
    }

    const pose: Record<string, PosaMano> = {}
    const puntatori: Record<string, { x: number; y: number }> = {}
    for (const m of valide) {
      let h = this.mani.get(m.lato)
      if (!h) { h = { posa: 'aperta', candidata: 'aperta', conta: 0, fx: new FiltroUnEuro(), fy: new FiltroUnEuro(), ultimo: null, storia: [] }; this.mani.set(m.lato, h) }
      const c = classifica(m, h.posa)
      if (c === h.posa) { h.candidata = c; h.conta = 0 }
      else if (c === h.candidata) { h.conta++; if (h.conta >= need) { h.posa = c; h.conta = 0 } }
      else { h.candidata = c; h.conta = 1 }
      pose[m.lato] = h.posa
      const raw = puntatore(m, h.posa)
      const p = { x: h.fx.filtra(raw.x, f.t), y: h.fy.filtra(raw.y, f.t) }
      puntatori[m.lato] = p
      h.storia.push({ t: f.t, x: m.punti[0]!.x }); while (h.storia.length && f.t - h.storia[0]!.t > 500) h.storia.shift()
    }

    const L = this.mani.get('Left'), R = this.mani.get('Right')
    const ctx = this.o.contesto()
    const duePizzichi = !!L && !!R && L.posa === 'pinch' && R.posa === 'pinch'

    // ── due mani che pizzicano mentre si ha una parte in mano: scala e rotazione ──
    if (duePizzichi && ctx.inMano && puntatori.Left && puntatori.Right) {
      const a = puntatori.Left, b = puntatori.Right
      const d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI
      if (this.modo !== 'due-mani') { this.modo = 'due-mani'; this.ultimaDistanza = d; this.ultimoAngolo = ang }
      else {
        if (this.ultimaDistanza && d > 1e-4 && Math.abs(d / this.ultimaDistanza - 1) > 0.01) { emetti({ tipo: 'SCALE', fattore: d / this.ultimaDistanza }); this.ultimaDistanza = d }
        let da = ang - (this.ultimoAngolo ?? ang); if (da > 180) da -= 360; if (da < -180) da += 360
        if (Math.abs(da) > 1) { emetti({ tipo: 'ROTATE', delta: [0, 0, da] }); this.ultimoAngolo = ang }
      }
      return { azioni: out, stato: this.stato(pose, puntatori) }
    }
    if (this.modo === 'due-mani') { this.modo = ctx.inMano ? 'presa' : 'libero'; this.ultimaDistanza = null; this.ultimoAngolo = null; for (const h of this.mani.values()) h.ultimo = null }

    // ── una mano che pizzica: seleziona subito (innocuo), afferra se il pizzico dura ──
    const pizzica = [L, R].find((h) => h && h.posa === 'pinch')
    const latoPizzica = L && L.posa === 'pinch' ? 'Left' : R && R.posa === 'pinch' ? 'Right' : null
    if (pizzica && latoPizzica) {
      const p = puntatori[latoPizzica]!
      this.ultimoPizzico = f.t
      if (this.modo === 'libero') {
        this.modo = 'pizzico'; this.inizioPizzico = f.t; pizzica.ultimo = p
        this.obiettivo = this.o.trova(p.x, p.y)
        if (this.obiettivo) emetti({ tipo: 'SELECT', id: this.obiettivo })
      } else if (this.modo === 'pizzico' && !this.obiettivo) {
        // il puntatore può arrivare sulla parte con un attimo di ritardo (filtro): si ritenta finché dura il pizzico
        this.obiettivo = this.o.trova(p.x, p.y)
        if (this.obiettivo) { this.inizioPizzico = f.t; emetti({ tipo: 'SELECT', id: this.obiettivo }) }
      } else if (this.modo === 'pizzico' && this.obiettivo && f.t - this.inizioPizzico >= (this.o.attesaPresaMs ?? 300)) {
        this.modo = 'presa'; pizzica.ultimo = p
        emetti({ tipo: 'GRAB', id: this.obiettivo })
      } else if (this.modo === 'presa' && pizzica.ultimo && pizzica.candidata === 'pinch') {
        // se la mano sta già aprendosi (uscita dal pizzico in attesa di conferma) il puntatore salta: si congela
        const dx = p.x - pizzica.ultimo.x, dy = p.y - pizzica.ultimo.y
        if (Math.hypot(dx, dy) > 1e-4) { emetti({ tipo: 'MOVE', delta: this.proietta(dx, dy) }); pizzica.ultimo = p }
      }
    } else if (this.modo === 'presa' || this.modo === 'pizzico') {
      if (this.modo === 'presa') emetti({ tipo: 'RELEASE' })
      this.modo = 'libero'; this.obiettivo = null
      for (const h of this.mani.values()) h.ultimo = null
    }

    // ── comandi a due mani: esplodi (due pugni che si aprono allontanandosi) e ricomponi (due mani aperte che si chiudono avvicinandosi) ──
    if (this.modo === 'libero' && L && R && !ctx.inMano) {
      const a = valide.find((m) => m.lato === 'Left')!, b = valide.find((m) => m.lato === 'Right')!
      const dMani = Math.hypot(a.punti[0]!.x - b.punti[0]!.x, a.punti[0]!.y - b.punti[0]!.y)
      const pronto = f.t - this.ultimoComando > (this.o.attesaComandoMs ?? 1200)
      const ora: 'pugni' | 'aperte' | null = L.posa === 'pugno' && R.posa === 'pugno' ? 'pugni' : L.posa === 'aperta' && R.posa === 'aperta' ? 'aperte' : null
      if (ora === null) { if (f.t - this.ultimoDue > 1000) this.statoDue = null }
      else {
        this.ultimoDue = f.t
        if (ora !== this.statoDue) {
          if (this.statoDue === 'pugni' && ora === 'aperte' && f.t - this.dueDa < 4000 && pronto && ctx.esploso === 0 && dMani > this.dueDist * 1.25) { emetti({ tipo: 'EXPLODE', livello: 1 }); this.ultimoComando = f.t }
          else if (this.statoDue === 'aperte' && ora === 'pugni' && f.t - this.dueDa < 4000 && pronto && ctx.esploso > 0 && dMani < this.dueDist * 0.8) { emetti({ tipo: 'REASSEMBLE' }); this.ultimoComando = f.t }
          this.statoDue = ora; this.dueDa = f.t; this.dueDist = dMani
        }
      }
    } else if (!(L && R)) { this.statoDue = null }

    // ── scorrimento della mano aperta verso sinistra/destra: annulla / ripristina ──
    if (this.modo === 'libero' && !ctx.inMano && f.t - this.ultimoPizzico > 600) {
      const solo = valide.length === 1 ? this.mani.get(valide[0]!.lato) : undefined
      if (solo && solo.posa === 'aperta' && f.t - this.ultimoComando > (this.o.attesaComandoMs ?? 1200) && solo.storia.length > 3) {
        const prima = solo.storia[0]!, ora = solo.storia.at(-1)!
        const dx = ora.x - prima.x, dt = ora.t - prima.t
        if (dt > 120 && dt <= 450 && Math.abs(dx) > 0.28) {
          emetti({ tipo: dx < 0 ? 'UNDO' : 'REDO' }); this.ultimoComando = f.t; solo.storia = []
        }
      }
    }

    return { azioni: out, stato: this.stato(pose, puntatori) }
  }

  private stato(pose: Record<string, PosaMano>, p: Record<string, { x: number; y: number }>): StatoMani {
    const uno = p.Right ?? p.Left ?? null
    return { pose, puntatore: uno, modo: this.modo }
  }
}
