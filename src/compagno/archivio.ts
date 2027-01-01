// Impostazioni e stato del compagno nel dispositivo (livello di presenza, modalità mini, sicurezza). Chiave `mono.compagno.v1`.
// L'arresto si salva SUBITO e non scade: dopo un riavvio il compagno resta fermo finché Valerio non riprende.
import { useSyncExternalStore } from 'react'
import { livello } from './presenza.ts'
import type { Livello } from './reazioni.ts'
import { STATO_INIZIALE, normalizza, ferma, riprendi, impostaModo, type StatoSicurezza, type ModoControllo } from './sicurezza.ts'
import { ascoltaArresto, inviaArresto } from '../nativo.ts'

export interface ImpCompagno { livello: Livello; mini: boolean; colonna: boolean; /** Ti affianca: guarda lo schermo da solo quando cambia qualcosa. Spento di base. */ affianca: boolean; sicurezza: StatoSicurezza }
const CHIAVE = 'mono.compagno.v1'
function carica(): ImpCompagno {
  try {
    const x = JSON.parse(localStorage.getItem(CHIAVE) ?? 'null') as Record<string, unknown> | null
    if (x && typeof x === 'object') return { livello: livello(x.livello), mini: x.mini === true, colonna: x.colonna === true, affianca: x.affianca === true, sicurezza: normalizza(x.sicurezza) }
  } catch { /* archivio illeggibile: si riparte dai valori di base */ }
  return { livello: 'normale', mini: false, colonna: false, affianca: false, sicurezza: { ...STATO_INIZIALE } }
}
let s: ImpCompagno = carica()
const ascoltatori = new Set<() => void>()
function imposta(p: Partial<ImpCompagno>, daGuscio = false) {
  const prima = s.sicurezza.fermato
  s = { ...s, ...p }
  try { localStorage.setItem(CHIAVE, JSON.stringify(s)) } catch { /* spazio finito: vale per questa sessione */ }
  if (!daGuscio && s.sicurezza.fermato !== prima) inviaArresto(s.sicurezza.fermato)
  ascoltatori.forEach((f) => f())
}
// L'arresto può arrivare dal guscio (scorciatoia globale, menu) o da un'altra finestra della stessa app (localStorage condiviso)
ascoltaArresto((v) => { if (v !== s.sicurezza.fermato) imposta({ sicurezza: v ? ferma(s.sicurezza, Date.now(), 'Scorciatoia o menu') : riprendi(s.sicurezza) }, true) })
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === CHIAVE) { s = carica(); ascoltatori.forEach((f) => f()) } })
if (s.sicurezza.fermato) inviaArresto(true)

export const useCompagno = (): ImpCompagno => useSyncExternalStore((f) => { ascoltatori.add(f); return () => ascoltatori.delete(f) }, () => s)
export const leggiCompagno = (): ImpCompagno => s
export const compagnoAzioni = {
  livello(l: Livello) { imposta({ livello: l }) },
  mini(v: boolean) { imposta({ mini: v }) },
  colonna(v: boolean) { imposta({ colonna: v }) },
  affianca(v: boolean) { imposta({ affianca: v }) },
  ferma(motivo?: string) { imposta({ sicurezza: ferma(s.sicurezza, Date.now(), motivo) }) },
  riprendi() { imposta({ sicurezza: riprendi(s.sicurezza) }) },
  modo(m: ModoControllo) { imposta({ sicurezza: impostaModo(s.sicurezza, m) }) },
}

// ── dati per compilare i moduli: restano nel dispositivo, il modello conosce solo i NOMI delle chiavi ──
import { normalizzaProfilo, type Profilo, type ChiaveProfilo } from './browser.ts'
const CH_PROFILO = 'mono.compagno.profilo.v1'
let prof: Profilo = (() => { try { return normalizzaProfilo(JSON.parse(localStorage.getItem(CH_PROFILO) ?? 'null')) } catch { return {} } })()
const asProfilo = new Set<() => void>()
export const useProfilo = (): Profilo => useSyncExternalStore((f) => { asProfilo.add(f); return () => asProfilo.delete(f) }, () => prof)
export const leggiProfilo = (): Profilo => prof
export const profiloAzioni = {
  imposta(k: ChiaveProfilo, v: string) {
    prof = normalizzaProfilo({ ...prof, [k]: v })
    try { localStorage.setItem(CH_PROFILO, JSON.stringify(prof)) } catch { /* spazio finito */ }
    asProfilo.forEach((f) => f())
  },
}
