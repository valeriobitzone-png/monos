import { lazy, Suspense, type ReactNode } from 'react'
import { useRiduci } from './useRiduci.ts'
import { useTema } from './useTema.ts'

const Metallo = lazy(async () => {
  const { MetalFx, isMetalFxSupported } = await import('metal-fx')
  return { default: ({ children, tema, fermo }: { children: ReactNode; tema: 'dark' | 'light'; fermo: boolean }) =>
    isMetalFxSupported() ? <MetalFx variant="circle" preset="silver" theme={tema} paused={fermo} strength={0.9}>{children}</MetalFx> : <>{children}</> }
})

/** Anello di metallo liquido attorno al tasto di invio, solo quando c'è qualcosa pronto da inviare (metal-fx, MIT; shader Paper Shaders, Apache-2.0).
 *  Senza WebGL2 il tasto resta com'è; con «riduci movimento» il metallo è fermo. */
export function InviaMetallo({ pronto, children }: { pronto: boolean; children: ReactNode }) {
  const tema = useTema(), fermo = useRiduci()
  if (!pronto) return <>{children}</>
  return <Suspense fallback={children}><Metallo tema={tema} fermo={fermo}>{children}</Metallo></Suspense>
}
