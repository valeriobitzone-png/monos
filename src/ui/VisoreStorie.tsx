import { useEffect, useRef, useState } from 'react'
import { useStato, azioni } from '../stato.ts'
import { Avatar } from './Avatar.tsx'
import { fa } from './Base.tsx'
import { useRiduci } from './effetti/useRiduci.ts'
import { filmatoDi } from '../filmati.ts'

const DURATA = 5000

/** Le storie di un MONOS a schermo intero: una alla volta, tocco a destra avanti, a sinistra indietro. Sono highlights di cose finite davvero. */
export function VisoreStorie() {
  const { visoreStorie, storie, monos, adesso } = useStato()
  const m = monos.find((x) => x.id === visoreStorie)
  const lista = (visoreStorie && storie[visoreStorie]) || []
  const [i, setI] = useState(0)
  const chiudi = useRef<HTMLButtonElement>(null)
  const riduci = useRiduci()
  const id = visoreStorie
  const [filmato, setFilmato] = useState<{ id: string; url: string } | null>(null)
  const sid = lista[Math.min(i, Math.max(0, lista.length - 1))]?.id

  useEffect(() => { setI(0) }, [id])
  // il filmato della storia, se l'Ufficio 3D l'ha registrato quando è successo
  useEffect(() => {
    if (!sid) { setFilmato(null); return }
    let vivo = true, url: string | null = null
    void filmatoDi(sid).then((u) => { if (!vivo) { if (u) URL.revokeObjectURL(u); return } url = u; setFilmato(u ? { id: sid, url: u } : null) })
    return () => { vivo = false; if (url) URL.revokeObjectURL(url) }
  }, [sid])
  useEffect(() => { if (id) chiudi.current?.focus() }, [id])
  // si avanza da sole; con il movimento ridotto si passa a mano
  useEffect(() => {
    if (!id || riduci) return
    const t = window.setTimeout(() => (i < lista.length - 1 ? setI(i + 1) : esci()), DURATA)
    return () => clearTimeout(t)
  }, [id, i, lista.length, riduci])
  useEffect(() => {
    if (!id) return
    const tasti = (e: KeyboardEvent) => { if (e.key === 'Escape') esci(); else if (e.key === 'ArrowRight') avanti(); else if (e.key === 'ArrowLeft') indietro() }
    window.addEventListener('keydown', tasti)
    return () => window.removeEventListener('keydown', tasti)
  })
  if (!id || !m || lista.length === 0) return null
  const s = lista[Math.min(i, lista.length - 1)]

  function esci() { if (id) azioni.vediStorie(id); azioni.apriStorie(null) }
  function avanti() { if (i < lista.length - 1) setI(i + 1); else esci() }
  function indietro() { setI(Math.max(0, i - 1)) }

  return (
    <div role="dialog" aria-modal="true" aria-label={`Storie di ${m.nome}`} className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-0 sm:p-6">
      <div className="relative flex h-full w-full max-w-md flex-col overflow-hidden text-white sm:h-[min(100%,46rem)] sm:rounded-l"
        style={{ background: `linear-gradient(160deg, color-mix(in srgb, ${m.tuta} 55%, black) 0%, black 90%)` }}>
        <div className="flex gap-1 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]" aria-hidden="true">
          {lista.map((x, k) => <span key={x.id} className="visore-barra h-1 flex-1 overflow-hidden rounded-pieno bg-white/30" data-fatta={k < i} data-corrente={k === i}><span key={`${x.id}-${i}`} /></span>)}
        </div>
        <div className="flex items-center gap-3 px-4">
          <Avatar m={m} dim={40} />
          <div className="min-w-0 flex-1"><p className="m-0 truncate text-corpo font-semibold">{m.nome}</p><p className="m-0 text-nota text-white/80">{fa(s.ts, adesso)} · {i + 1}/{lista.length}</p></div>
          <button ref={chiudi} type="button" aria-label="Chiudi le storie" onClick={esci} className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-pieno bg-white/10 text-titolo text-white hover:bg-white/20">×</button>
        </div>
        <div className="relative flex flex-1 items-center justify-center px-8" aria-live="polite">
          {filmato && filmato.id === s.id && <video key={filmato.id} src={filmato.url} autoPlay muted loop playsInline aria-label="Ripresa dell'Ufficio 3D" className="absolute inset-0 h-full w-full object-cover opacity-80" />}
          <div className={`relative flex flex-col items-center gap-3 text-center ${filmato && filmato.id === s.id ? 'rounded-l bg-black/55 p-4' : ''}`}>
            <p className="m-0 text-titolo font-semibold leading-tight">{s.titolo}</p>
            {s.dettaglio && <p className="m-0 text-corpo text-white/85">{s.dettaglio}</p>}
          </div>
          <button type="button" aria-label="Storia precedente" onClick={indietro} className="absolute inset-y-0 left-0 w-1/3 cursor-pointer bg-transparent" />
          <button type="button" aria-label={i < lista.length - 1 ? 'Storia successiva' : 'Chiudi'} onClick={avanti} className="absolute inset-y-0 right-0 w-2/3 cursor-pointer bg-transparent" />
        </div>
        <p className="m-0 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-nota text-white/70">Highlights di ciò che ha finito nelle ultime 24 ore.</p>
      </div>
    </div>
  )
}
