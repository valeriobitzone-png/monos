import { useEffect, useRef } from 'react'
import { creaAttore, type Attore, type Posa } from '../monos3d.ts'
import { presetDi, PRESET, type Occhi } from '../monos.ts'
import type { FormaOcchi } from '../lib/occhiMonos.ts'
import { useRiduci } from './effetti/useRiduci.ts'

/** Un passo della regia: posa del modello, espressione degli occhi, direzione dello sguardo (radianti) e durata in secondi. */
export interface Passo { p: Posa; o: Occhi; y: number; d: number }

/** Regia completa dell'editor: il MONOS cambia posa e sguardo, mai a caso e mai per più di qualche secondo nella stessa. */
export const REGIA_EDITOR: Passo[] = [
  { p: 'saluto', o: 'felice', y: 0, d: 3.6 },
  { p: 'riposo', o: 'naturale', y: -0.55, d: 3.0 },
  { p: 'pensa', o: 'curioso', y: 0.5, d: 3.4 },
  { p: 'parla', o: 'felice', y: 0.12, d: 3.6 },
  { p: 'braccia', o: 'naturale', y: 0.4, d: 3.0 },
  { p: 'ascolto', o: 'ascolto', y: -0.4, d: 3.2 },
  { p: 'esulta', o: 'sorpreso', y: 0, d: 2.8 },
  { p: 'riposo', o: 'curioso', y: 0.6, d: 2.8 },
]
/** Regia del saluto: il MONOS bianco che si presenta e chiede il nome. */
export const REGIA_SALUTO: Passo[] = [
  { p: 'saluto', o: 'felice', y: 0, d: 3.4 },
  { p: 'parla', o: 'felice', y: 0.1, d: 4.2 },
  { p: 'riposo', o: 'curioso', y: -0.3, d: 2.6 },
  { p: 'ascolto', o: 'ascolto', y: 0, d: 3.0 },
]

const LARG = 560, ALT = 720        // il fotogramma del modello, in pixel
const PIEDI = 0.967                // quanto in basso (0..1) stanno i piedi nel fotogramma intero

/** Passo attivo al tempo `t` (secondi) e quanto manca al successivo: pura, per provarla senza schermo. */
export function passoA(regia: Passo[], t: number): { i: number; resto: number } {
  const tot = regia.reduce((n, x) => n + x.d, 0)
  let r = ((t % tot) + tot) % tot
  for (let i = 0; i < regia.length; i++) { if (r < regia[i].d) return { i, resto: regia[i].d - r }; r -= regia[i].d }
  return { i: 0, resto: regia[0].d }
}

function rumore(): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = 96
  const x = c.getContext('2d')!, img = x.createImageData(96, 96)
  let s = 7
  for (let i = 0; i < img.data.length; i += 4) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const v = 150 + (s >>> 24) % 105; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255 }
  x.putImageData(img, 0, 0); return c
}

/** Il viola vivo del preset «Viola» di MONOS: nel tema chiaro dà luce al palco. */
const VIOLA = PRESET.find((p) => p.id === 'vivid_violet')!.hex

function rgba(hex: string, a: number): string {
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16)
  return `rgba(${r},${g},${b},${a})`
}

/**
 * Il palco: il MONOS (modello 3D vero) in piedi su un piedistallo di vetro satinato, con luci che si riflettono sul vetro e sul pavimento.
 * Cambia posa e sguardo seguendo la regia. Lo sfondo è quello del tema dell'app: il palco non dipinge niente dietro di sé.
 */
export function ScenaMonos({ tuta, forma, regia = REGIA_EDITOR, className = '', etichetta }: { tuta: string; forma?: FormaOcchi; regia?: Passo[]; className?: string; etichetta?: string }) {
  const tela = useRef<HTMLCanvasElement>(null)
  const riduci = useRiduci()
  const vista = useRef({ tuta, forma, regia, riduci })
  vista.current = { tuta, forma, regia, riduci }

  useEffect(() => {
    let vivo = true, raf = 0
    let attore: Attore | null = null
    const sprite = document.createElement('canvas'); sprite.width = LARG; sprite.height = ALT
    const sx = sprite.getContext('2d')!
    const grana = rumore()
    const t0 = performance.now()
    let prima = t0, ultimaTinta = '', yaw = 0, chiusi = 0, ultimoPasso = -1
    void creaAttore({ tuta, forma }).then((a) => { if (vivo) attore = a })

    const piedistallo = (g: CanvasRenderingContext2D, W: number, H: number, t: number, tinta0: string, mosso: boolean) => {
      // nel tema chiaro luci e piedistallo sono viola: si vedono sullo sfondo chiaro (con il bianco perla del MONOS sarebbero invisibili)
      const chiaro = document.documentElement.dataset.tema !== 'scuro'
      const tinta = chiaro ? VIOLA : tinta0
      const cx = W / 2, yT = H * 0.8, rx = Math.min(W * 0.38, H * 0.3), ry = rx * 0.2, alt = H * 0.075
      // luce dall'alto: due fasci che ondeggiano appena
      for (const k of [-1, 1]) {
        const dx = mosso ? Math.sin(t * 0.5 + k) * rx * 0.08 : 0
        const f = g.createLinearGradient(0, 0, 0, yT)
        f.addColorStop(0, chiaro ? 'rgba(150,105,245,0.50)' : 'rgba(255,255,255,0.32)'); f.addColorStop(1, rgba(tinta, 0.0))
        g.fillStyle = f; g.beginPath()
        g.moveTo(cx + k * rx * 0.1 + dx, 0); g.lineTo(cx + k * rx * 0.34 + dx, 0); g.lineTo(cx + k * rx * 1.05, yT); g.lineTo(cx + k * rx * 0.35, yT); g.closePath(); g.fill()
      }
      // ombra e alone di colore sul pavimento
      const ombra = g.createRadialGradient(cx, yT + alt + ry * 0.7, 0, cx, yT + alt + ry * 0.7, rx * 1.35)
      ombra.addColorStop(0, chiaro ? 'rgba(70,30,140,0.34)' : 'rgba(20,26,60,0.30)'); ombra.addColorStop(0.55, rgba(tinta, chiaro ? 0.30 : 0.14)); ombra.addColorStop(1, chiaro ? 'rgba(70,30,140,0)' : 'rgba(20,26,60,0)')
      g.fillStyle = ombra; g.beginPath(); g.ellipse(cx, yT + alt + ry * 0.7, rx * 1.35, ry * 1.9, 0, 0, Math.PI * 2); g.fill()
      // corpo del piedistallo: vetro satinato, più chiaro a sinistra, più scuro a destra
      const lato = new Path2D()
      lato.moveTo(cx - rx, yT); lato.lineTo(cx - rx, yT + alt); lato.ellipse(cx, yT + alt, rx, ry, 0, Math.PI, 0, true); lato.lineTo(cx + rx, yT); lato.ellipse(cx, yT, rx, ry, 0, 0, Math.PI, false); lato.closePath()
      const gl = g.createLinearGradient(cx - rx, 0, cx + rx, 0)
      if (chiaro) { gl.addColorStop(0, 'rgba(190,160,255,0.45)'); gl.addColorStop(0.16, 'rgba(225,208,255,0.85)'); gl.addColorStop(0.42, 'rgba(170,135,245,0.62)'); gl.addColorStop(0.78, 'rgba(125,85,215,0.62)'); gl.addColorStop(1, 'rgba(85,50,170,0.66)') }
      else { gl.addColorStop(0, 'rgba(255,255,255,0.22)'); gl.addColorStop(0.16, 'rgba(255,255,255,0.70)'); gl.addColorStop(0.42, 'rgba(235,240,255,0.34)'); gl.addColorStop(0.78, 'rgba(190,200,235,0.30)'); gl.addColorStop(1, 'rgba(110,120,170,0.34)') }
      g.fillStyle = gl; g.fill(lato)
      g.save(); g.clip(lato)
      g.globalAlpha = 0.10; g.fillStyle = g.createPattern(grana, 'repeat')!; g.fillRect(cx - rx, yT - ry, rx * 2, alt + ry * 2); g.globalAlpha = 1   // la grana del satinato
      // fascia di luce che attraversa il vetro
      const w = rx * 0.5, x = cx - rx - w + (((mosso ? t * 0.22 : 0.4) % 1.5) / 1.5) * (rx * 2 + w * 2)
      const fl = g.createLinearGradient(x, 0, x + w, 0)
      fl.addColorStop(0, 'rgba(255,255,255,0)'); fl.addColorStop(0.5, 'rgba(255,255,255,0.65)'); fl.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = fl; g.fillRect(x, yT - ry, w, alt + ry * 2)
      // bordo inferiore illuminato dal colore del MONOS
      g.strokeStyle = rgba(tinta, 0.55); g.lineWidth = Math.max(2, H * 0.004); g.beginPath(); g.ellipse(cx, yT + alt - 2, rx - 2, ry, 0, 0, Math.PI); g.stroke()
      g.restore()
      g.strokeStyle = chiaro ? 'rgba(80,40,160,0.40)' : 'rgba(70,80,130,0.22)'; g.lineWidth = 1.2; g.stroke(lato)
      // piano superiore
      const top = new Path2D(); top.ellipse(cx, yT, rx, ry, 0, 0, Math.PI * 2)
      const gt = g.createRadialGradient(cx - rx * 0.25, yT - ry * 0.3, 0, cx, yT, rx)
      if (chiaro) { gt.addColorStop(0, 'rgba(236,224,255,0.95)'); gt.addColorStop(0.7, 'rgba(190,160,250,0.78)'); gt.addColorStop(1, 'rgba(150,110,235,0.70)') }
      else { gt.addColorStop(0, 'rgba(255,255,255,0.90)'); gt.addColorStop(0.7, 'rgba(228,234,252,0.62)'); gt.addColorStop(1, 'rgba(190,200,235,0.50)') }
      g.fillStyle = gt; g.fill(top)
      g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 2; g.stroke(top)
      g.save(); g.shadowColor = rgba(tinta, 0.95); g.shadowBlur = H * (chiaro ? 0.04 : 0.025); g.strokeStyle = rgba(tinta, chiaro ? 0.9 : 0.6); g.lineWidth = 2
      g.beginPath(); g.ellipse(cx, yT, rx * 0.86, ry * 0.86, 0, 0, Math.PI * 2); g.stroke(); g.restore()
      return { cx, yT, rx, ry, top }
    }

    const quadro = (adesso: number) => {
      if (!vivo) return
      const c = tela.current
      const { riduci: fermo, regia: R, tuta: tt, forma: ff } = vista.current
      raf = requestAnimationFrame(quadro)
      if (!c || !attore) return
      if (fermo && adesso - prima < 90) return   // meno movimento: un fotogramma ogni tanto basta
      const dt = Math.min(0.05, (adesso - prima) / 1000); prima = adesso
      const t = (adesso - t0) / 1000
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const W = Math.max(2, Math.round(c.clientWidth * dpr)), H = Math.max(2, Math.round(c.clientHeight * dpr))
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H }
      const tinta = presetDi(tt).hex
      if (tinta !== ultimaTinta) { ultimaTinta = tinta }
      void attore.imposta({ tuta: tt, forma: ff })
      const passo = fermo ? R[0] : R[passoA(R, t).i]
      const iPasso = fermo ? 0 : passoA(R, t).i
      if (iPasso !== ultimoPasso) { ultimoPasso = iPasso; attore.posa(fermo ? 'riposo' : passo.p, 0.45); attore.postura('in_piedi') }
      // sguardo e occhi: si muove piano verso la direzione del passo; ogni tanto ammicca
      yaw += ((fermo ? 0 : passo.y) - yaw) * Math.min(1, dt * 2.4); attore.yaw = yaw
      chiusi = (t % 4.2) > 4.08 ? 1 : 0
      attore.occhi(chiusi ? 'blink' : (fermo ? 'naturale' : passo.o))
      attore.avanza(dt, fermo)
      attore.disegna(sx, LARG, ALT, 'corpo')

      const g = c.getContext('2d')!
      g.clearRect(0, 0, W, H)
      const { cx, yT, rx, ry, top } = piedistallo(g, W, H, t, tinta, !fermo)
      const sh = H * 0.76, sw = sh * (LARG / ALT), y0 = yT - PIEDI * sh + 3
      // riflesso sul piano di vetro: il MONOS capovolto, dentro l'ellisse, sfumato
      g.save(); g.clip(top); g.globalAlpha = 0.2
      g.translate(0, 2 * (yT + 3)); g.scale(1, -1); g.drawImage(sprite, cx - sw / 2, y0, sw, sh); g.restore()
      g.save(); g.clip(top)
      const vel = g.createLinearGradient(0, yT, 0, yT + ry); vel.addColorStop(0, 'rgba(255,255,255,0)'); vel.addColorStop(1, 'rgba(235,240,255,0.5)')
      g.fillStyle = vel; g.fillRect(cx - rx, yT, rx * 2, ry); g.restore()
      const c2 = g.createRadialGradient(cx, yT + 2, 0, cx, yT + 2, rx * 0.5)
      c2.addColorStop(0, 'rgba(25,32,80,0.32)'); c2.addColorStop(1, 'rgba(25,32,80,0)')
      g.fillStyle = c2; g.beginPath(); g.ellipse(cx, yT + 2, rx * 0.5, ry * 0.55, 0, 0, Math.PI * 2); g.fill()   // ombra di contatto sotto i piedi
      g.drawImage(sprite, cx - sw / 2, y0, sw, sh)
    }
    raf = requestAnimationFrame(quadro)
    return () => { vivo = false; cancelAnimationFrame(raf) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return <canvas ref={tela} role="img" aria-label={etichetta ?? 'Il tuo MONOS sul palco'} className={className} />
}
