import { useRef, type ReactNode } from 'react'
import { useIsMobile } from '../hooks/use-mobile.ts'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from './shadcn/drawer.tsx'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from './shadcn/sheet.tsx'

/** Scheda di decisione: sul telefono sale dal basso e si tira giù (Drawer), sul desktop si apre di lato (Sheet). Mai una finestra di sistema.
 *  Il focus va alla scheda, non a un pulsante: Invio per sbaglio non decide nulla. Esc o tocco fuori = chiudere senza decidere. */
export function Foglio({ titolo, onChiudi, children }: { titolo: string; onChiudi: () => void; children: ReactNode }) {
  const mobile = useIsMobile()
  const ref = useRef<HTMLDivElement>(null)
  const alFuoco = (e: Event) => { e.preventDefault(); ref.current?.focus() }
  const cambia = (aperta: boolean) => { if (!aperta) onChiudi() }
  if (mobile) {
    return (
      <Drawer open onOpenChange={cambia}>
        <DrawerContent ref={ref} tabIndex={-1} onOpenAutoFocus={alFuoco} className="max-h-[85dvh] outline-none">
          <DrawerTitle className="sr-only">{titolo}</DrawerTitle>
          <DrawerDescription className="sr-only">Decidi, oppure chiudi senza decidere.</DrawerDescription>
          <div className="overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
        </DrawerContent>
      </Drawer>
    )
  }
  return (
    <Sheet open onOpenChange={cambia}>
      <SheetContent ref={ref} tabIndex={-1} side="right" onOpenAutoFocus={alFuoco} className="w-[480px] max-w-full gap-0 overflow-y-auto p-5 outline-none sm:max-w-[480px]">
        <SheetTitle className="sr-only">{titolo}</SheetTitle>
        <SheetDescription className="sr-only">Decidi, oppure chiudi senza decidere.</SheetDescription>
        <div className="pt-6">{children}</div>
      </SheetContent>
    </Sheet>
  )
}
