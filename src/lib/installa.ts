// Installazione su Android: l'icona sulla schermata Home che apre la versione mobile.
// Solo Android (Chrome). Il pulsante «Installa» usa l'evento del browser; se non c'è, si spiega la strada a mano.
export interface EventoInstalla extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

let evento: EventoInstalla | null = null
const ascoltatori = new Set<() => void>()
const avvisa = () => ascoltatori.forEach((f) => f())

export const staiSuAndroid = (ua: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean => /Android/i.test(ua)
export const giaInstallata = (): boolean => {
  try { return window.matchMedia('(display-mode: standalone)').matches || new URLSearchParams(location.search).get('da') === 'icona' } catch { return false }
}
/** Il browser installa come vera app solo da https (o localhost): da http resta il collegamento sulla Home. */
export const connessioneSicura = (): boolean => typeof window !== 'undefined' && (window.isSecureContext === true)

export function avviaInstalla(): void {
  if (typeof window === 'undefined') return
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); evento = e as EventoInstalla; avvisa() })
  window.addEventListener('appinstalled', () => { evento = null; avvisa() })
  if ('serviceWorker' in navigator && window.isSecureContext && location.protocol === 'https:') void navigator.serviceWorker.register('/sw.js').catch(() => { /* senza copia offline l'app funziona lo stesso */ })
}
export const ascoltaInstalla = (f: () => void): (() => void) => { ascoltatori.add(f); return () => { ascoltatori.delete(f) } }
export const installabile = (): boolean => evento !== null
export async function installa(): Promise<'accettata' | 'rifiutata' | 'non disponibile'> {
  if (!evento) return 'non disponibile'
  const e = evento; evento = null; avvisa()
  await e.prompt()
  const { outcome } = await e.userChoice
  return outcome === 'accepted' ? 'accettata' : 'rifiutata'
}
