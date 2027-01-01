import { useSyncExternalStore } from 'react'
import { useStato } from '../../stato.ts'

const mq = typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
function sub(f: () => void) { mq?.addEventListener('change', f); return () => mq?.removeEventListener('change', f) }

/** Vero se il sistema o l'interruttore dell'app chiedono meno movimento. */
export function useRiduci(): boolean {
  const sistema = useSyncExternalStore(sub, () => mq?.matches ?? false)
  return sistema || useStato().impostazioni.riduciMovimento
}
