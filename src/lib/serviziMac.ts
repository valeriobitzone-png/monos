// Servizi locali sul Mac (Hermes, decisori, voce): l'app Mac dice quali ascoltano su 127.0.0.1 e, per Laya-MLX, li installa e li avvia con una ricetta fissa.
// Fuori dall'app Mac non c'è modo di saperlo: si risponde null, mai un'ipotesi.
import { useCallback, useEffect, useState } from 'react'
import { ponteMac } from './vault.ts'

/** Il codice del Mac, se questo dispositivo è collegato da fuori (telefono, browser): senza, l'app risponde 401. */
const intesta = (): Record<string, string> => { const c = ponteMac()?.codice; return c ? { Authorization: `Bearer ${c}` } : {} }

export interface StatoServizio { attivo: boolean; comando?: boolean; cartella?: boolean; installato?: boolean; inCorso?: boolean; errore?: string }
export type IdServizio = 'hermes' | 'laya-mlx' | 'rizzo-flow' | 'thx-02' | 'voce'
export type StatoServizi = Partial<Record<IdServizio, StatoServizio>>
export const HERMES_URL = 'http://127.0.0.1:8642'

type F = typeof fetch
const senza = (b: string) => b.replace(/\/+$/, '')
export async function leggiServizi(base: string | null, f: F = fetch): Promise<StatoServizi | null> {
  if (!base) return null
  try { const r = await f(`${senza(base)}/mono/v1/servizi`, { headers: intesta() }); return r.ok ? ((await r.json()) as StatoServizi) : null } catch { return null }
}
export async function azioneServizio(base: string | null, azione: 'installa' | 'avvia', id: IdServizio, f: F = fetch): Promise<boolean> {
  if (!base) return false
  try { const r = await f(`${senza(base)}/mono/v1/servizi/${azione}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...intesta() }, body: JSON.stringify({ id }) }); return r.ok } catch { return false }
}

/** Legge lo stato dei servizi all'apertura e, finché qualcosa si sta installando, ogni 3 secondi. `null` = non lo so (non sono nell'app Mac). */
export function useServizi() {
  const [s, setS] = useState<StatoServizi | null>(null)
  const [fatto, setFatto] = useState(false)
  const aggiorna = useCallback(async () => { setS(await leggiServizi(ponteMac()?.base ?? null)); setFatto(true) }, [])
  useEffect(() => { void aggiorna() }, [aggiorna])
  const inCorso = !!s && Object.values(s).some((x) => x?.inCorso)
  useEffect(() => { if (!inCorso) return; const t = setInterval(() => void aggiorna(), 3000); return () => clearInterval(t) }, [inCorso, aggiorna])
  return { servizi: s, letto: fatto, aggiorna }
}
