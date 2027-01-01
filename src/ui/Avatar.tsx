import { useEffect, useState } from 'react'
import type { Occhi, Monos } from '../monos.ts'
import { Tela } from './Tela.tsx'
import { useRiduci } from './effetti/useRiduci.ts'

type Vista = Pick<Monos, 'tuta' | 'occhi' | 'forma'>

/** Immagine profilo: la testa vera di MONOS (resa dal modello 3D), con visiera, occhi e battito di ciglia. */
export function Avatar({ m, dim = 48, occhi, vivo = true, className = '' }: { m: Vista; dim?: number; occhi?: Occhi; vivo?: boolean; className?: string }) {
  const riduci = useRiduci()
  const [chiuso, setChiuso] = useState(false)
  useEffect(() => {
    if (!vivo || riduci) return
    let t = 0
    const ciclo = () => {
      t = window.setTimeout(() => { setChiuso(true); t = window.setTimeout(() => { setChiuso(false); ciclo() }, 130) }, 2800 + Math.random() * 3500)
    }
    ciclo()
    return () => clearTimeout(t)
  }, [vivo, riduci])
  const o = chiuso ? 'blink' : (occhi ?? m.occhi)
  return (
    <div aria-hidden="true" className={`vetro-piano relative shrink-0 overflow-hidden rounded-pieno ${className}`} style={{ width: dim, height: dim }}>
      <Tela c={m} occhi={o} px={Math.max(96, Math.min(256, dim * 3))} className="absolute" style={{ width: '112%', left: '-6%', top: '-6%', height: 'auto' }} />
    </div>
  )
}
