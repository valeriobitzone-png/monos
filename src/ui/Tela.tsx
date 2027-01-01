import { useEffect, useRef } from 'react'
import { ritratto, ritrattoPronto, type Colori } from '../monos3d.ts'
import type { Occhi } from '../monos.ts'

/** Ritratto di MONOS: la testa (o la sola visiera) del modello 3D vero, con i colori scelti e gli occhi nello stato scelto. */
export function Tela({ c, occhi, soloVisiera = false, px = 192, className = '', style }: {
  c: Colori; occhi: Occhi; soloVisiera?: boolean; px?: number; className?: string; style?: React.CSSProperties
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const taglio = soloVisiera ? 'visiera' : 'testa'
  useEffect(() => {
    let vivo = true
    const disegna = (cv: HTMLCanvasElement) => {
      const el = ref.current
      if (!vivo || !el) return
      if (el.width !== cv.width || el.height !== cv.height) { el.width = cv.width; el.height = cv.height }
      const x = el.getContext('2d')!
      x.clearRect(0, 0, el.width, el.height); x.drawImage(cv, 0, 0)
    }
    const subito = ritrattoPronto(c, occhi, taglio, px)
    if (subito) disegna(subito)
    else void ritratto(c, occhi, taglio, px).then(disegna).catch(() => { /* modello non caricato: resta vuoto, nessun dato inventato */ })
    return () => { vivo = false }
  }, [c.tuta, c.forma, occhi, taglio, px])
  return <canvas ref={ref} aria-hidden="true" className={className} style={style} />
}
