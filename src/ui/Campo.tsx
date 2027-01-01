import { Input } from './shadcn/input.tsx'
import { Textarea } from './shadcn/textarea.tsx'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './shadcn/select.tsx'
import { cn } from '../lib/cn.ts'

const base = 'h-auto min-h-11 w-full rounded-s border-bordo-forte bg-vetro-2 px-4 text-corpo dark:bg-vetro-2'

/** Campo di testo (shadcn/ui Input) a misura MONO: bersaglio da 44 px, vetro chiaro. */
export function Campo({ className, ...p }: React.ComponentProps<typeof Input>) { return <Input {...p} className={cn(base, className)} /> }
export function AreaTesto({ className, ...p }: React.ComponentProps<typeof Textarea>) { return <Textarea {...p} className={cn(base, 'py-2.5', className)} /> }

/** Menu a tendina (shadcn/ui Select). */
export function Menu<T extends string>({ valore, opzioni, onCambia, etichetta, className }: {
  valore: T; opzioni: { id: T; nome: string }[]; onCambia: (v: T) => void; etichetta: string; className?: string
}) {
  return (
    <Select value={valore} onValueChange={(v) => onCambia(v as T)}>
      <SelectTrigger aria-label={etichetta} className={cn('min-h-11 w-fit min-w-40 rounded-s border-bordo-forte bg-vetro-2 px-4 text-corpo data-[size=default]:h-auto dark:bg-vetro-2', className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        {opzioni.map((o) => <SelectItem key={o.id} value={o.id} className="min-h-11 text-corpo">{o.nome}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}
