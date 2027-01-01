import { Tabs, TabsList, TabsTrigger } from './shadcn/tabs.tsx'
import { cn } from '../lib/cn.ts'

/** Schede a capsula (shadcn/ui Tabs): per cambiare la parte della pagina che si vede. Frecce per spostarsi. */
export function Schede<T extends string>({ valore, opzioni, onCambia, etichetta, className, piena = false }: {
  valore: T; opzioni: { id: T; nome: string }[]; onCambia: (v: T) => void; etichetta: string; className?: string
  /** Una riga sola larga quanto il contenitore, con le voci in parti uguali (per i fogli stretti). */
  piena?: boolean
}) {
  return (
    <Tabs value={valore} onValueChange={(v) => onCambia(v as T)} className={piena ? 'w-full' : 'w-fit max-w-full'}>
      <TabsList aria-label={etichetta} className={cn('vetro-piano h-auto group-data-[orientation=horizontal]/tabs:h-auto gap-1 rounded-capsula p-1', piena ? 'grid w-full' : 'w-fit max-w-full flex-wrap justify-start', className)}
        style={piena ? { gridTemplateColumns: `repeat(${opzioni.length}, minmax(0, 1fr))` } : undefined}>
        {opzioni.map((o) => (
          <TabsTrigger key={o.id} value={o.id}
            className={cn('min-h-11 cursor-pointer rounded-capsula border-0 text-base font-semibold text-testo shadow-none hover:bg-vetro-2 data-[state=active]:bg-primario data-[state=active]:text-su-primario data-[state=active]:shadow-none dark:data-[state=active]:bg-primario dark:data-[state=active]:text-su-primario', piena ? 'min-w-0 truncate px-1' : 'min-w-20 flex-none px-5')}>
            {o.nome}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}
