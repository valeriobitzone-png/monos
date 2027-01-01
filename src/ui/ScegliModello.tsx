import { useState } from 'react'
import { IconCheck as CheckIcon } from '@tabler/icons-react'
import { Campo } from './Campo.tsx'
import { Pulsante } from './Base.tsx'
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from './shadcn/command.tsx'
import type { Suggerito } from '../lib/modelliSuggeriti.ts'

/** Scelta del modello in tre livelli: prima le proposte (con a cosa servono), poi l'elenco intero del servizio, in fondo un nome scritto a mano.
 *  `base` aggiunge la scelta «nessuno»: il modello di base del programma (principale) o nessun ripiego. */
export function ScegliModello({ etichetta, valore, elenco, suggeriti, onScegli, base, segnaposto = 'Scrivi il nome del modello' }: {
  etichetta: string; valore?: string; elenco: string[]; suggeriti: Suggerito[]; onScegli: (m: string | undefined) => void
  base?: { nome: string; spiega: string }; segnaposto?: string
}) {
  const [libero, setLibero] = useState('')
  const [q, setQ] = useState('')
  const scelte: { id: string | undefined; nome: string; spiega: string }[] = [
    ...(base ? [{ id: undefined, nome: base.nome, spiega: base.spiega }] : []),
    ...suggeriti.map((s) => ({ id: s.nome, nome: s.nome, spiega: s.ruolo })),
  ]
  const fuori = valore && !scelte.some((s) => s.id === valore) && !elenco.includes(valore) ? valore : ''
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
      <legend className="sr-only">{etichetta}</legend>
      {scelte.length > 0 && (
        <div role="radiogroup" aria-label={etichetta} className="grid gap-2 sm:grid-cols-2">
          {scelte.map((s) => {
            const on = s.id === valore
            return (
              <button key={s.id ?? '__base'} type="button" role="radio" aria-checked={on} onClick={() => onScegli(s.id)}
                className={`flex min-h-14 cursor-pointer items-start gap-2 rounded-m border p-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${on ? 'border-testo bg-vetro-2' : 'border-bordo-forte hover:bg-vetro-2'}`}>
                <span aria-hidden="true" className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-pieno border ${on ? 'border-ok bg-ok-velo text-ok' : 'border-bordo-forte'}`}>{on && <CheckIcon className="size-3.5" />}</span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-corpo font-semibold">{s.nome}</span>
                  <span className="text-nota text-testo-2">{s.spiega}</span>
                </span>
              </button>
            )
          })}
        </div>
      )}
      {elenco.length > 0 && (
        <details className="rounded-m border border-bordo-forte">
          <summary className="flex min-h-11 cursor-pointer items-center px-3 text-base font-semibold">Tutti i modelli del servizio ({elenco.length})</summary>
          <Command className="vetro-piano rounded-b-m border-t border-bordo-forte" label={etichetta}>
            <CommandInput value={q} onValueChange={setQ} placeholder="Cerca nell’elenco" aria-label="Cerca nell’elenco" autoComplete="off" spellCheck={false} />
            <CommandList className="max-h-52">
              <CommandEmpty>Nessun modello con questo nome.</CommandEmpty>
              {elenco.map((m) => (
                <CommandItem key={m} value={m} className="min-h-11" onSelect={() => { onScegli(m); setQ('') }}>
                  <span className="min-w-0 flex-1 truncate">{m}</span>
                  {valore === m && <CheckIcon aria-label="Scelto" className="size-4" />}
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </details>
      )}
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-base font-semibold">Un altro nome
          <Campo value={libero} onChange={(e) => setLibero(e.target.value)} placeholder={segnaposto} autoComplete="off" spellCheck={false} maxLength={120}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (libero.trim()) { onScegli(libero.trim()); setLibero('') } } }} />
        </label>
        <Pulsante type="button" disabled={!libero.trim()} onClick={() => { onScegli(libero.trim()); setLibero('') }}>Usa</Pulsante>
      </div>
      <p className="m-0 text-nota text-testo-2" role="status">{valore ? `${etichetta}: ${fuori ? `«${fuori}» (scritto da te)` : valore}` : base ? `${etichetta}: ${base.nome.toLowerCase()}` : 'Nessun modello scelto.'}</p>
    </fieldset>
  )
}
