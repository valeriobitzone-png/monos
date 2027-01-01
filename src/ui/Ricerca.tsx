import { lazy, Suspense, useEffect, useState } from 'react'
import { IcoCerca } from './Icone.tsx'
import { Suggerimento } from './Suggerimento.tsx'

const Dialogo = lazy(() => import('./RicercaDialogo.tsx'))

/** Ricerca globale: il bottone con la lente è subito lì; il dialogo (shadcn/ui Command) si carica alla prima apertura. Scorciatoia Cmd/Ctrl+K. */
export function Ricerca() {
  const [aperta, setAperta] = useState(false)
  const [caricata, setCaricata] = useState(false)
  const apri = () => { setCaricata(true); setAperta(true) }
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setCaricata(true); setAperta(true) } }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [])
  return (
    <>
      <Suggerimento testo="Cerca · Cmd+K">
        <button type="button" aria-label="Cerca" onClick={apri} onPointerEnter={() => setCaricata(true)}
          className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-s text-testo-2 transition-colors hover:bg-vetro"><IcoCerca /></button>
      </Suggerimento>
      {caricata && <Suspense fallback={null}><Dialogo aperta={aperta} onAperta={setAperta} /></Suspense>}
    </>
  )
}
