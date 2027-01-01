import { useEffect, useRef, useState } from 'react'
import { Avatar } from './Avatar.tsx'
import { NUOVO } from '../monos.ts'
import { useRiduci } from './effetti/useRiduci.ts'
import { inGuscio } from '../nativo.ts'

const CHIAVE = 'mono.apertura.v1'

/** L'apertura va vista a ogni avvio dell'app Mac; nel browser solo la prima volta. `?apertura=1` la forza, i test automatici la saltano. */
export function aperturaDovuta(): boolean {
  try {
    if (/[?&]apertura=1/.test(location.search)) return true
    if (/[?&]apertura=0/.test(location.search)) return false
    if (navigator.webdriver) return false
    if (inGuscio()) return true
    if (localStorage.getItem(CHIAVE)) return false
    localStorage.setItem(CHIAVE, '1')
    return true
  } catch { return false }
}

/** Ascolta Esc, Invio, spazio e il tocco: l'apertura si può sempre saltare. */
function useSalta(onFine: () => void) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') onFine() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onFine])
}

/** Si dissolve in 0,6 s, poi chiama `dopo`. */
function useUscita(durata: number, onFine: () => void) {
  const [esce, setEsce] = useState(false)
  const fine = useRef(onFine); fine.current = onFine
  const finito = useRef(false)
  const esci = () => { if (finito.current) return; finito.current = true; setEsce(true); window.setTimeout(() => fine.current(), 600) }
  useEffect(() => { const t = window.setTimeout(esci, durata); return () => clearTimeout(t) }, [durata]) // eslint-disable-line react-hooks/exhaustive-deps
  return { esce, esci }
}

/** Logo MONOS che appare: goccia di vetro, scritta svelata con riflesso satinato che la attraversa. */
export function AperturaLogo({ onFine }: { onFine: () => void }) {
  const riduci = useRiduci()
  const { esce, esci } = useUscita(riduci ? 1400 : 3300, onFine)
  useSalta(esci)
  const b = import.meta.env.BASE_URL
  const maschera = `url(${b}logo/MONOS_logo_bianco.svg)`
  return (
    <div role="presentation" onClick={esci} data-esce={esce}
      className="apertura fixed inset-0 z-[200] flex cursor-pointer select-none items-center justify-center overflow-hidden bg-fondo">
      <div aria-hidden="true" className="apertura-alone" />
      <div className="relative flex flex-col items-center">
        <div aria-hidden="true" className="apertura-goccia vetro absolute left-1/2 top-1/2 rounded-pieno" />
        <div className="apertura-scritta relative" role="img" aria-label="MONOS">
          <img src={`${b}logo/MONOS_logo_colori.svg`} alt="" draggable={false} className="logo-chiaro block h-[clamp(64px,13vw,132px)] w-auto" />
          <img src={`${b}logo/MONOS_logo_bianco.svg`} alt="" draggable={false} className="logo-scuro block h-[clamp(64px,13vw,132px)] w-auto" />
          <span aria-hidden="true" className="apertura-riflesso" style={{ WebkitMaskImage: maschera, maskImage: maschera }} />
        </div>
      </div>
    </div>
  )
}

/** Il primo MONOS, in stile cinema: bande nere che si ritirano, il MONOS sale nella luce, poi compare l'editor. */
export function AperturaPrimo({ onFine }: { onFine: () => void }) {
  const riduci = useRiduci()
  const { esce, esci } = useUscita(riduci ? 1600 : 4200, onFine)
  useSalta(esci)
  return (
    <div role="presentation" onClick={esci} data-esce={esce}
      className="apertura primo fixed inset-0 z-[200] flex cursor-pointer select-none flex-col items-center justify-center overflow-hidden bg-fondo">
      <div aria-hidden="true" className="apertura-alone" />
      <div aria-hidden="true" className="banda banda-su" />
      <div aria-hidden="true" className="banda banda-giu" />
      <div className="relative z-10 flex flex-col items-center gap-6 px-6 text-center">
        <div className="primo-monos relative">
          <div aria-hidden="true" className="apertura-goccia vetro absolute left-1/2 top-1/2 rounded-pieno" style={{ width: 300, height: 300 }} />
          <Avatar m={NUOVO} dim={172} className="relative" />
        </div>
        <h1 className="primo-titolo m-0 text-grande font-bold text-testo">Il tuo primo MONOS</h1>
        <p className="primo-sotto m-0 max-w-sm text-corpo text-testo-2">Un nome, un colore, uno sguardo. Il resto lo imparate insieme.</p>
      </div>
    </div>
  )
}
