import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Button } from './shadcn/button.tsx'
import { Skeleton } from './shadcn/skeleton.tsx'
import { Alert, AlertDescription, AlertTitle } from './shadcn/alert.tsx'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from './shadcn/empty.tsx'
import { cn } from '../lib/cn.ts'

type Tono = 'primario' | 'secondario' | 'testo'
/** Pulsante MONO sopra il Button di shadcn/ui: bersaglio da 44 px, vetro per il secondario, colore secondario al passaggio per il primario. */
export function Pulsante({ tono = 'secondario', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { tono?: Tono }) {
  const variante = tono === 'primario' ? 'default' : tono === 'testo' ? 'ghost' : 'secondary'
  return (
    <Button {...p} variant={variante}
      className={cn('h-auto min-h-11 min-w-11 cursor-pointer rounded-s px-4 py-2 text-corpo font-semibold',
        tono === 'primario' && 'hover:bg-secondario hover:text-inchiostro disabled:bg-vetro-2 disabled:text-testo-2 disabled:opacity-100',
        tono === 'secondario' && 'vetro-piano text-testo hover:bg-vetro-2 disabled:text-testo-2 disabled:opacity-100',
        tono === 'testo' && 'bg-transparent text-accento hover:bg-vetro hover:text-accento disabled:text-testo-2',
        className)} />
  )
}

export function Carta({ children, className = '', senzaMargine = false, ...p }: { children: ReactNode; className?: string; senzaMargine?: boolean } & React.HTMLAttributes<HTMLElement>) {
  return <section {...p} className={`vetro rounded-m ${senzaMargine ? '' : 'p-4'} ${className}`}>{children}</section>
}

type Segno = 'esempio' | 'viva' | 'attesa' | 'errore' | 'fatto'
/** Ogni stato ha forma, testo e colore: mai solo il colore. */
export function Pillola({ segno, children }: { segno: Segno; children: ReactNode }) {
  const m: Record<Segno, { box: string; punto: ReactNode }> = {
    esempio: { box: 'border border-dashed border-testo-2 text-testo-2 bg-vetro', punto: <span aria-hidden="true" className="inline-block size-2 rounded-pieno border border-testo-2" /> },
    viva: { box: 'border border-accento text-accento bg-vetro', punto: <span aria-hidden="true" className="anim-punto-vivo inline-block size-2 rounded-pieno bg-secondario" /> },
    attesa: { box: 'border border-lilla text-lilla bg-lilla-velo', punto: <span aria-hidden="true" className="inline-block size-2 rotate-45 bg-lilla" /> },
    errore: { box: 'border border-errore text-errore bg-errore-velo', punto: <span aria-hidden="true" className="inline-block text-nota font-bold leading-none">!</span> },
    fatto: { box: 'border border-ok text-ok bg-ok-velo', punto: <svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2 5.2l2 2 4-4.4" /></svg> },
  }
  const s = m[segno]
  return <span className={`inline-flex items-center gap-1.5 rounded-capsula px-2.5 py-0.5 text-nota font-semibold ${s.box}`}>{s.punto}{children}</span>
}

/** Stato vuoto (shadcn/ui Empty): dice cosa manca e cosa fare. */
export function Vuoto({ titolo, testo, azione }: { titolo: string; testo?: string; azione?: ReactNode }) {
  return (
    <Empty className="items-start justify-start gap-2 border border-linea p-4 text-left md:p-4">
      <EmptyHeader className="max-w-none items-start gap-1 text-left">
        <EmptyTitle className="text-corpo font-semibold">{titolo}</EmptyTitle>
        {testo && <EmptyDescription className="text-base text-testo-2">{testo}</EmptyDescription>}
      </EmptyHeader>
      {azione}
    </Empty>
  )
}

/** Errore (shadcn/ui Alert): cosa è successo e cosa fare. */
export function Errore({ titolo, testo, azione }: { titolo: string; testo: string; azione?: ReactNode }) {
  return (
    <Alert variant="destructive" className="flex flex-col items-start gap-2 rounded-m border-errore bg-errore-velo p-4">
      <AlertTitle className="line-clamp-none text-corpo font-semibold text-errore">{titolo}</AlertTitle>
      <AlertDescription className="text-base text-testo">{testo}</AlertDescription>
      {azione}
    </Alert>
  )
}

export function Scheletro({ righe = 3 }: { righe?: number }) {
  return (
    <div role="status" aria-label="Caricamento" className="flex flex-col gap-2">
      {Array.from({ length: righe }, (_, i) => <Skeleton key={i} className="scheletro h-4 bg-transparent" style={{ width: `${90 - i * 14}%` }} />)}
    </div>
  )
}

export function minutiA(scade: number, adesso: number): string {
  const m = Math.max(0, Math.round((scade - adesso) / 60_000))
  return m < 1 ? 'scade ora' : `scade tra ${m} min`
}
export function fa(quando: number, adesso: number): string {
  const m = Math.max(0, Math.round((adesso - quando) / 60_000))
  return m < 1 ? 'adesso' : `${m} min fa`
}
