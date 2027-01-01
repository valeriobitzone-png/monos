import { lazy, Suspense, useEffect, useRef } from 'react'
import type { ImageGenerationHandle } from 'img-fx'
import { useRiduci } from './useRiduci.ts'
import { useTema } from './useTema.ts'

const Generazione = lazy(async () => {
  const { ImageGeneration } = await import('img-fx')
  return { default: ImageGeneration }
})

/** La foto allegata «si materializza» dal mosaico quando entra nel campo (img-fx, MIT, carica three solo alla prima foto).
 *  Con «riduci movimento», o se l'immagine non si legge, si vede subito la foto semplice. */
export function MiniaturaFoto({ src, nome }: { src: string; nome: string }) {
  const fermo = useRiduci(), tema = useTema()
  const h = useRef<ImageGenerationHandle>(null)
  useEffect(() => { if (fermo) return; const t = setTimeout(() => h.current?.triggerReveal({ hold: 'manual' }), 250); return () => clearTimeout(t) }, [fermo, src])
  const semplice = <img src={src} alt={nome} className="size-14 rounded-s object-cover" />
  if (fermo) return semplice
  return (
    <Suspense fallback={semplice}>
      <Generazione ref={h} preset="pixels-organic" theme={tema} images={[src]} pixelScale={0.8}>
        <div role="img" aria-label={nome} className="size-14 rounded-s" />
      </Generazione>
    </Suspense>
  )
}
