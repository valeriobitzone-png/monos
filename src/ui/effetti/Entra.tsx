import type { ReactNode } from 'react'

/** Comparsa a cascata (pattern blur-fade di Magic UI, MIT). */
export function Entra({ children, i = 0, className = '' }: { children: ReactNode; i?: number; className?: string }) {
  return <div className={`entra ${className}`} style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}>{children}</div>
}
