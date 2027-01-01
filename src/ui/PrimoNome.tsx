import { useEffect, useRef, useState } from 'react'
import { azioni } from '../stato.ts'
import { Pulsante } from './Base.tsx'
import { Campo } from './Campo.tsx'
import { ScenaMonos, REGIA_SALUTO } from './ScenaMonos.tsx'
import { pulisciNome } from '../lib/utente.ts'
import { suona } from '../lib/suoni.ts'
import { NUOVO } from '../monos.ts'

/**
 * Tra il logo e la creazione del primo MONOS: il MONOS bianco, quello originale, si presenta e chiede come ti chiami.
 * Il nome va nelle impostazioni: compare in basso a sinistra nella barra e arriva a ogni MONOS, che ti chiama così.
 */
export function PrimoNome({ onFine }: { onFine: () => void }) {
  const [nome, setNome] = useState('')
  const campo = useRef<HTMLInputElement>(null)
  const [esce, setEsce] = useState(false)
  useEffect(() => { const t = window.setTimeout(() => campo.current?.focus(), 700); return () => clearTimeout(t) }, [])
  const chiudi = (salva: boolean) => {
    if (esce) return
    const n = pulisciNome(nome)
    if (salva && n) { azioni.impostazioni({ nomeUtente: n }); suona('ciao') }
    setEsce(true); window.setTimeout(onFine, 450)
  }
  const valido = pulisciNome(nome).length > 0
  return (
    <div role="dialog" aria-modal="true" aria-label="Come ti chiami?" data-esce={esce}
      className="apertura fixed inset-0 z-[190] flex flex-col items-center justify-center gap-2 overflow-hidden bg-fondo px-4"
      style={{ opacity: esce ? 0 : 1, transition: 'opacity .45s var(--ease-mono)' }}>
      <div aria-hidden="true" className="apertura-alone" />
      <div className="entra relative z-10 flex w-full max-w-xl flex-col items-center gap-1">
        <ScenaMonos tuta={NUOVO.tuta} regia={REGIA_SALUTO} etichetta="MONOS, il tuo primo compagno, ti saluta" className="h-[min(52vh,470px)] w-[min(86vw,376px)]" />
        <form className="flex w-full flex-col items-center gap-3" onSubmit={(e) => { e.preventDefault(); if (valido) chiudi(true) }}>
          <div className="vetro vetro-denso flex flex-col items-center justify-center rounded-pieno px-12 py-6 text-center" style={{ borderRadius: '50%/60%' }}>
            <h1 className="m-0 text-grande font-bold text-testo">Ciao, io sono MONOS.</h1>
            <p className="m-0 text-corpo text-testo-2">Come ti chiami?</p>
          </div>
          <label htmlFor="nome-utente-primo" className="sr-only">Il tuo nome</label>
          <Campo ref={campo} id="nome-utente-primo" maxLength={40} autoComplete="given-name" placeholder="Il tuo nome" value={nome} onChange={(e) => setNome(e.target.value)} className="max-w-xs text-center" />
          <div className="flex items-center gap-3">
            <Pulsante type="submit" tono="primario" disabled={!valido}>Continua</Pulsante>
            <Pulsante type="button" tono="testo" onClick={() => chiudi(false)}>Salta</Pulsante>
          </div>
        </form>
      </div>
    </div>
  )
}
