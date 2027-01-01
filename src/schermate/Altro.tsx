import { useStato, azioni } from '../stato.ts'
import { SOTTO_ALTRO, SEZIONI, type Sezione } from '../lessico.ts'
import { IcoStudio, IcoApprova, IcoImpost } from '../ui/Icone.tsx'
import { Titolo } from '../ui/Titolo.tsx'
import { suona } from '../lib/suoni.ts'
import type { ReactNode } from 'react'

const ICO: Partial<Record<Sezione, ReactNode>> = { studio: <IcoStudio />, approvazioni: <IcoApprova />, impostazioni: <IcoImpost /> }

export function Altro() {
  const { richieste } = useStato()
  return (
    <div className="flex flex-col gap-6">
      <Titolo>Altro</Titolo>
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {SOTTO_ALTRO.map((id) => (
          <li key={id}>
            <button type="button" onClick={() => { suona('tocco'); azioni.vai(id) }}
              className="vetro flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-m px-4 text-left text-corpo font-semibold">
              {ICO[id]}
              <span>{SEZIONI.find((s) => s.id === id)?.nome}</span>
              {id === 'approvazioni' && richieste.length > 0 && <span className="ml-auto rounded-capsula bg-lilla px-2 text-nota font-bold text-su-primario">{richieste.length}</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
