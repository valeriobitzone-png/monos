import type { ReactNode } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from './shadcn/tooltip.tsx'

/** Etichetta che compare al passaggio o al fuoco sui pulsanti con la sola icona (shadcn/ui Tooltip). */
export function Suggerimento({ testo, children }: { testo: ReactNode; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{testo}</TooltipContent>
    </Tooltip>
  )
}
