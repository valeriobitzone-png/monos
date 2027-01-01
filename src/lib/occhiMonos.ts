// Motore degli occhi di MONOS: lo stesso dell'Ufficio 3D (monos_eyes.js, dal disegno SVG di Valerio), qui tipizzato.
// Ogni stato è una trasformazione (apertura, scala, inclinazione, curvatura, sguardo) del disegno canonico: nessuna sagoma nuova.
// «sx»/«dx» = lato dello SCHERMO.
export interface Parametri { lookX: number; lookY: number; openSx: number; openDx: number; scale: number; tilt: number; bend: number; glow: number }
export const PARAMS: Parametri = { lookX: 0, lookY: 0, openSx: 1, openDx: 1, scale: 1, tilt: 0, bend: 0, glow: 1 }
type Traccia = [number, number][]
export interface Clip { duration: number; tracks: Record<string, Traccia> }
export interface Forma { viewBox: [number, number, number, number]; eyes: { pts: [number, number][] }[] }
export interface Animazioni { clips: Record<string, Clip> }
/** Forma degli occhi scelta dall'utente: «nostri» = il disegno di Valerio, «tondi» e «capsula» sono generate sulla stessa scatola, così tutti gli stati (apertura, sguardo, inclinazione) valgono uguale. */
export type FormaOcchi = 'nostri' | 'tondi' | 'capsula'
export function formaDa(base: Forma, tipo: FormaOcchi): Forma {
  if (tipo === 'nostri') return base
  const N = 160
  return {
    ...base,
    eyes: base.eyes.map((e) => {
      const c = bbox(e.pts), pts: [number, number][] = []
      if (tipo === 'tondi') {
        const r = Math.min(c.hw, c.hh) * 0.95
        for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; pts.push([c.cx + r * Math.cos(a), c.cy + r * Math.sin(a)]) }
      } else {
        // capsula orizzontale: due semicerchi uniti da tratti dritti
        const hh = c.hh * 0.62, hw = c.hw, per = 2 * (hw - hh) * 2 + 2 * Math.PI * hh
        for (let i = 0; i < N; i++) {
          const d = (i / N) * per, l = 2 * (hw - hh), arco = Math.PI * hh
          if (d < l) pts.push([c.cx - (hw - hh) + d, c.cy - hh])
          else if (d < l + arco) { const a = -Math.PI / 2 + ((d - l) / arco) * Math.PI; pts.push([c.cx + (hw - hh) + hh * Math.cos(a), c.cy + hh * Math.sin(a)]) }
          else if (d < 2 * l + arco) pts.push([c.cx + (hw - hh) - (d - l - arco), c.cy + hh])
          else { const a = Math.PI / 2 + ((d - 2 * l - arco) / arco) * Math.PI; pts.push([c.cx - (hw - hh) + hh * Math.cos(a), c.cy + hh * Math.sin(a)]) }
        }
      }
      return { pts }
    }),
  }
}
const ease = (t: number) => t * t * (3 - 2 * t)

export class MonosEyes {
  W: number; H: number; vb: Forma['viewBox']
  canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  p: Parametri = { ...PARAMS }
  private polys: { pts: [number, number][]; c: { cx: number; cy: number; hw: number; hh: number } }[]
  constructor(private shape: Forma, private anims: Animazioni, width = 1024) {
    this.vb = shape.viewBox
    this.W = width; this.H = Math.round((width * this.vb[3]) / this.vb[2])
    this.canvas = Object.assign(document.createElement('canvas'), { width: this.W, height: this.H })
    this.ctx = this.canvas.getContext('2d')!
    this.polys = shape.eyes.map((e) => ({ pts: e.pts, c: bbox(e.pts) }))
    this.draw()
  }
  /** Cambia la forma degli occhi e ridisegna. */
  cambiaForma(f: Forma): void {
    this.polys = f.eyes.map((e) => ({ pts: e.pts, c: bbox(e.pts) })); this.draw()
  }
  sample(a: Clip, t: number): Parametri {
    const out: Record<string, number> = { ...PARAMS }
    for (const [k, tr] of Object.entries(a.tracks)) {
      let i = 0
      while (i < tr.length - 1 && tr[i + 1][0] <= t) i++
      if (i >= tr.length - 1) { out[k] = tr[tr.length - 1][1]; continue }
      const [t0, v0] = tr[i], [t1, v1] = tr[i + 1]
      const u = ease(Math.min(1, Math.max(0, (t - t0) / (t1 - t0))))
      out[k] = v0 + (v1 - v0) * u
    }
    return out as unknown as Parametri
  }
  /** Mette gli occhi in uno stato fermo: clip del motore all'istante dato (`rest` = occhi naturali). */
  stato(clip: string, t: number): void {
    const a = clip === 'rest' ? null : this.anims.clips[clip]
    const nuovo = a ? this.sample(a, t) : { ...PARAMS }
    if (JSON.stringify(nuovo) === JSON.stringify(this.p)) return
    this.p = nuovo; this.draw()
  }
  private path(poly: (typeof this.polys)[number], side: number, p: Parametri): Path2D {
    const { c } = poly, s = this.W / this.vb[2], x0 = this.vb[0], y0 = this.vb[1]
    const open = side === 0 ? p.openSx : p.openDx, rot = ((side === 0 ? 1 : -1) * p.tilt * Math.PI) / 180, cs = Math.cos(rot), sn = Math.sin(rot)
    const path = new Path2D()
    poly.pts.forEach(([x, y], i) => {
      let u = x - c.cx, v = y - c.cy
      v += p.bend * c.hh * (u / c.hw) ** 2
      v *= open; u *= p.scale; v *= p.scale
      const ru = u * cs - v * sn, rv = u * sn + v * cs
      const X = (c.cx + ru + p.lookX - x0) * s, Y = (c.cy + rv + p.lookY - y0) * s
      if (i) path.lineTo(X, Y); else path.moveTo(X, Y)
    })
    path.closePath(); return path
  }
  draw(): void {
    const { ctx, W, H, p } = this
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H)
    const paths = this.polys.map((po, i) => this.path(po, i, p)); const g = Math.max(0, p.glow)
    ctx.globalCompositeOperation = 'lighter'
    for (const [col, blur, a] of [['#1F7AFF', W * 0.07, 0.9], ['#39D6FF', W * 0.03, 0.7], ['#4FB6FF', W * 0.014, 0.6]] as const) {
      ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = blur; ctx.globalAlpha = Math.min(1, a * g)
      ctx.shadowOffsetX = W * 4; ctx.fillStyle = '#000'
      for (const pa of paths) { ctx.save(); ctx.translate(-W * 4, 0); ctx.fill(pa); ctx.restore() }
      ctx.restore()
    }
    ctx.globalCompositeOperation = 'source-over'
    for (const pa of paths) {
      ctx.fillStyle = '#F2FAFF'; ctx.fill(pa)
      ctx.save(); ctx.clip(pa); ctx.strokeStyle = 'rgba(169,222,255,0.6)'; ctx.lineWidth = W * 0.014; ctx.stroke(pa); ctx.restore()
    }
  }
}
function bbox(pts: [number, number][]) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, hw: (x1 - x0) / 2, hh: (y1 - y0) / 2 }
}
