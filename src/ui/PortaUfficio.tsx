import { useState } from 'react'
import { apriUfficio } from '../nativo.ts'
import { suona } from '../lib/suoni.ts'
import { IcoCubo } from './Icone.tsx'

/** Porta scorrevole per entrare nell'Ufficio 3D. Due ante di vetro: si socchiudono al puntatore, si aprono al clic.
 *  Se l'Ufficio non risponde lo dice, con l'indirizzo provato: niente porte che si aprono sul vuoto. */
export function PortaUfficio({ ridotta }: { ridotta: boolean }) {
  const [stato, setStato] = useState<'chiusa' | 'apre' | 'errore'>('chiusa')
  const [errore, setErrore] = useState('')

  async function entra() {
    if (stato === 'apre') return
    suona('tocco'); setErrore(''); setStato('apre')
    const r = await apriUfficio(`${location.origin}/ufficio/ufficio.html`)
    if (r.ok) { suona('consenso'); setTimeout(() => setStato('chiusa'), 1400) }
    else { suona('errore'); setErrore(r.errore ?? 'L’Ufficio non risponde.'); setTimeout(() => setStato('errore'), 500) }
  }

  return (
    <div className="flex flex-col gap-1">
      <button type="button" className="group flex w-full cursor-pointer flex-col gap-1.5 rounded-s bg-transparent p-0 text-left" onClick={() => void entra()}
        aria-label="Entra nell’Ufficio 3D" title="Ufficio 3D">
        <span className="porta" data-stato={stato} data-ridotta={ridotta}>
          <span className="porta-interno" aria-hidden="true" />
          {ridotta && <span className="porta-icona" aria-hidden="true"><IcoCubo /></span>}
          <span className="porta-anta porta-sx" aria-hidden="true" />
          <span className="porta-anta porta-dx" aria-hidden="true" />
          <span className="porta-spia" aria-hidden="true" />
        </span>
        {!ridotta && (
          <span className="flex items-baseline justify-between gap-2 px-1">
            <span className="text-corpo font-semibold">Ufficio 3D</span>
            <span className="text-base text-testo-2">{stato === 'apre' ? 'Apro…' : 'Entra'}</span>
          </span>
        )}
      </button>
      {errore && !ridotta && <p role="status" className="m-0 px-1 text-nota text-errore">{errore}</p>}
    </div>
  )
}
