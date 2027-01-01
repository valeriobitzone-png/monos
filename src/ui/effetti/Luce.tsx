import type { HTMLAttributes, ReactNode } from 'react'

/** Luce che segue il puntatore (pattern magic-card di Magic UI, MIT). Anche da tastiera: al focus la luce va al centro. */
export function Luce({ children, className = '', ...p }: { children: ReactNode; className?: string } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...p} className={`luce ${className}`}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        e.currentTarget.style.setProperty('--x', `${e.clientX - r.left}px`)
        e.currentTarget.style.setProperty('--y', `${e.clientY - r.top}px`)
      }}
      onFocus={(e) => { e.currentTarget.style.setProperty('--x', '50%'); e.currentTarget.style.setProperty('--y', '50%') }}>
      {children}
    </div>
  )
}
