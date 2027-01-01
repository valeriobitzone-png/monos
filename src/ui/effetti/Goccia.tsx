import { createContext, useContext, type ReactNode } from 'react'
import { Liquid } from 'liquid-gooey'
import { useRiduci } from './useRiduci.ts'

const InLiquido = createContext(false)

/** Gli allegati dello stesso messaggio si toccano e si fondono come gocce (liquid-gooey, MIT): più pezzi uniti dicono «partono insieme, in un solo invio».
 *  Con un allegato solo, o con «riduci movimento», i chip restano separati e fermi. */
export function Goccia({ children, unite }: { children: ReactNode; unite: boolean }) {
  const fermo = useRiduci()
  if (fermo || !unite) return <div className="flex flex-wrap gap-2">{children}</div>
  return (
    <InLiquido.Provider value>
      <Liquid className="flex flex-wrap gap-1" blur={5} contrast={16} fill="var(--t-vetro-2)" shadow="0 2px 6px rgb(11 16 32 / 0.08)">{children}</Liquid>
    </InLiquido.Provider>
  )
}
export function GocciaVoce({ children }: { children: ReactNode }) {
  return useContext(InLiquido) ? <Liquid.Item>{children}</Liquid.Item> : <>{children}</>
}
