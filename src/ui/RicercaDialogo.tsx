import { useMemo, useState } from 'react'
import { useStato, azioni } from '../stato.ts'
import { useStudio, studio } from '../dati/studioStato.ts'
import { cerca, NOME_DOVE, type Risultato } from '../lib/ricerca.ts'
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from './shadcn/command.tsx'
import { suona } from '../lib/suoni.ts'

/** Il dialogo di ricerca (shadcn/ui Command). Si carica solo alla prima apertura. L'ordine dei risultati è il nostro (`cerca`), il filtro di cmdk è spento. */
export default function RicercaDialogo({ aperta, onAperta }: { aperta: boolean; onAperta: (v: boolean) => void }) {
  const { monos, conversazioni, progetti } = useStato()
  const { lista } = useStudio()
  const [q, setQ] = useState('')
  const risultati = useMemo(() => cerca(q, { monos, conversazioni, progetti, artefatti: lista }), [q, monos, conversazioni, progetti, lista])
  const gruppi = useMemo(() => {
    const m = new Map<Risultato['dove'], Risultato[]>()
    for (const r of risultati) m.set(r.dove, [...(m.get(r.dove) ?? []), r])
    return [...m.entries()]
  }, [risultati])

  function vai(r: Risultato) {
    suona('tocco'); onAperta(false); setQ('')
    if (r.vai.tipo === 'chat') azioni.apriChat(r.vai.monosId, r.vai.progettoId ?? null)
    else if (r.vai.tipo === 'progetto') azioni.apriProgetto(r.vai.id)
    else { azioni.vai('studio'); studio.apri(r.vai.id) }
  }

  return (
    <CommandDialog open={aperta} onOpenChange={(v) => { onAperta(v); if (!v) setQ('') }} shouldFilter={false} title="Cerca" description="Cerca MONOS, chat, progetti e file" showCloseButton={false}>
      <CommandInput value={q} onValueChange={setQ} placeholder="Cerca MONOS, chat, progetti, file" aria-label="Cerca" />
      <CommandList>
        {q.trim().length >= 2 && risultati.length === 0 && <CommandEmpty>Nessun risultato.</CommandEmpty>}
        {gruppi.map(([dove, voci]) => (
          <CommandGroup key={dove} heading={NOME_DOVE[dove]}>
            {voci.map((r) => (
              <CommandItem key={r.id} value={r.id} onSelect={() => vai(r)} className="min-h-11 flex-col items-start gap-0">
                <span className="w-full truncate text-corpo font-semibold">{r.titolo}</span>
                <span className="w-full truncate text-base text-testo-2">{r.dettaglio}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  )
}
