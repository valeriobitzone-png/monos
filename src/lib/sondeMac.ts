// Sonde reali sul Mac per `rilevaFramework`: chiede all'app Mac se esistono i comandi e le cartelle dei framework noti.
// Fuori dall'app Mac non c'è nessuna sonda: si risponde «non presente», mai un'ipotesi.
import { FRAMEWORK_NOTI, rilevaFramework, type Rilevato, type Sonde } from './rilevaFramework.ts'

type Risposta = { comandi?: Record<string, boolean>; cartelle?: Record<string, boolean> }

/** `base` = indirizzo dell'app Mac (di solito la stessa origine). */
export function sondeMac(base: string, f: typeof fetch = fetch, codice?: string): Sonde {
  let cache: Promise<Risposta> | null = null
  const carica = (): Promise<Risposta> => {
    cache ??= (async () => {
      const c = [...new Set(FRAMEWORK_NOTI.flatMap((x) => x.comandi))].join(',')
      const d = [...new Set(FRAMEWORK_NOTI.flatMap((x) => x.cartelle))].map(encodeURIComponent).join(',')
      const r = await f(`${base.replace(/\/+$/, '')}/mono/v1/sonde?c=${encodeURIComponent(c)}&d=${d}`, codice ? { headers: { Authorization: `Bearer ${codice}` } } : undefined)
      if (!r.ok) throw new Error(`sonde: ${r.status}`)
      return (await r.json()) as Risposta
    })()
    return cache
  }
  return {
    comandoEsiste: async (n) => !!(await carica()).comandi?.[n],
    cartellaEsiste: async (p) => !!(await carica()).cartelle?.[p],
  }
}

export const rilevaSulMac = (base: string, f?: typeof fetch, codice?: string): Promise<Rilevato[]> => rilevaFramework(sondeMac(base, f, codice))
