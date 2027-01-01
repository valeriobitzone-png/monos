import { useEffect, useRef, useState } from 'react'
import { useRiduci } from './useRiduci.ts'

/** Numero che sale al valore vero (pattern number-ticker di Magic UI, MIT). A riposo mostra SEMPRE il valore reale. */
export function NumeroAnimato({ valore, durata = 800 }: { valore: number; durata?: number }) {
  const riduci = useRiduci()
  const [mostrato, setMostrato] = useState(valore)
  const da = useRef(valore)
  useEffect(() => {
    if (riduci || da.current === valore) { setMostrato(valore); da.current = valore; return }
    const inizio = performance.now(); const partenza = da.current
    let id = 0
    const passo = (t: number) => {
      const k = Math.min(1, (t - inizio) / durata)
      setMostrato(Math.round(partenza + (valore - partenza) * (1 - Math.pow(1 - k, 3))))
      if (k < 1) id = requestAnimationFrame(passo); else da.current = valore
    }
    id = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(id)
  }, [valore, riduci, durata])
  return <span className="tabular-nums" aria-label={String(valore)}><span aria-hidden="true">{mostrato}</span></span>
}
