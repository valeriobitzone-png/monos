import { Switch } from './shadcn/switch.tsx'

/** Interruttore a capsula (shadcn/ui Switch, misura «capsula»). Il bersaglio di tocco resta di 44 px. */
export function Interruttore({ acceso, onCambia, etichetta, descrizione, disabilitato = false }: {
  acceso: boolean; onCambia: (v: boolean) => void; etichetta: string; descrizione?: string; disabilitato?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div className="min-w-0">
        <p className="m-0 text-corpo font-semibold">{etichetta}</p>
        {descrizione && <p className="m-0 text-base text-testo-2">{descrizione}</p>}
      </div>
      <div className="flex min-h-11 w-[84px] shrink-0 items-center justify-center">
        <Switch size="capsula" checked={acceso} onCheckedChange={onCambia} disabled={disabilitato} aria-label={etichetta} />
      </div>
    </div>
  )
}
