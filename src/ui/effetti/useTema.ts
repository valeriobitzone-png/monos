import { useSyncExternalStore } from 'react'

/** Tema attuale per le librerie che lo chiedono: html[data-tema] vale «scuro» o «chiaro» (App.tsx lo risolve anche per «come il Mac»). */
function sub(f: () => void) {
  const o = new MutationObserver(f)
  o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] })
  return () => o.disconnect()
}
export function useTema(): 'dark' | 'light' {
  return useSyncExternalStore(sub, () => (document.documentElement.dataset.tema === 'scuro' ? 'dark' : 'light'), () => 'light')
}
