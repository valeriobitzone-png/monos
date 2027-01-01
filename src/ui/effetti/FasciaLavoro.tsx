import type { ReactNode } from 'react'
import { BorderBeam } from 'border-beam'
import { useRiduci } from './useRiduci.ts'
import { useTema } from './useTema.ts'

/** Un filo di luce che corre lungo il bordo mentre il MONOS lavora (border-beam, MIT). Acceso solo con `lavora`; con «riduci movimento»
 *  la luce non gira: resta un respiro lento sul bordo (pulse-inner), che dice lo stesso stato. */
export function FasciaLavoro({ lavora, children }: { lavora: boolean; children: ReactNode }) {
  const fermo = useRiduci()
  return (
    <BorderBeam className="min-w-0 flex-1" size={fermo ? 'pulse-inner' : 'line'} colorVariant="ocean" theme={useTema()} strength={0.85} active={lavora} duration={fermo ? 4 : 2.4} data-lavora={lavora}>
      {children}
    </BorderBeam>
  )
}
