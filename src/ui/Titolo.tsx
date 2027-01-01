import type { ReactNode } from 'react'
export function Titolo({ children, sotto, azione }: { children: ReactNode; sotto?: ReactNode; azione?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-grande tracking-tight">{children}</h1>
        {sotto && <p className="sottotitoli m-0 text-corpo text-testo-2">{sotto}</p>}
      </div>
      {azione}
    </header>
  )
}
