import { RadioGroup } from 'radix-ui'
import { cn } from '../lib/cn.ts'

/** Scelta singola a capsula segmentata (aspetto, filtri). Radix RadioGroup: frecce per spostarsi, un solo valore. Stato = forma piena + testo, non solo colore. */
export function Scelta<T extends string>({ valore, opzioni, onCambia, etichetta, className = '' }: {
  valore: T; opzioni: { id: T; nome: string }[]; onCambia: (v: T) => void; etichetta: string; className?: string
}) {
  return (
    <RadioGroup.Root value={valore} onValueChange={(v) => onCambia(v as T)} aria-label={etichetta} orientation="horizontal"
      className={cn('vetro-piano inline-flex w-fit max-w-full flex-wrap gap-1 rounded-capsula p-1', className)}>
      {opzioni.map((o) => (
        <RadioGroup.Item key={o.id} value={o.id}
          className="min-h-11 min-w-20 cursor-pointer rounded-capsula px-5 text-base font-semibold text-testo outline-none transition-colors hover:bg-vetro-2 focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=checked]:bg-primario data-[state=checked]:text-su-primario">
          {o.nome}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  )
}
