/**
 * `Fetch` che passa dal Vault dell'app Mac: la chiave (per esempio quella di Meshy) resta nel Portachiavi e la pagina
 * non la vede mai. L'app aggiunge da sola l'autorizzazione; qui si tolgono le intestazioni che non servono.
 * Vale solo per l'indirizzo base della voce (l'app rifiuta altri host).
 */
import type { Fetch } from './gateway.ts'

export interface PonteVault { base: string; codice?: string }

export function fetchVault(ponte: PonteVault, idVoce: string, baseServizio: string, f: typeof fetch = fetch): Fetch {
  const radice = baseServizio.replace(/\/+$/, '')
  return async (url, init) => {
    if (!url.startsWith(radice + '/')) throw new Error('Indirizzo fuori dal servizio della chiave.')
    const percorso = url.slice(radice.length)
    const metodo = (init?.method ?? 'GET').toUpperCase()
    const intestazioni: Record<string, string> = {}
    for (const [k, v] of Object.entries(init?.headers ?? {})) if (k.toLowerCase() === 'content-type' || k.toLowerCase() === 'accept') intestazioni[k] = v
    const r = await f(`${ponte.base.replace(/\/+$/, '')}/mono/v1/proxy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(ponte.codice ? { Authorization: `Bearer ${ponte.codice}` } : {}) },
      body: JSON.stringify({ id: idVoce, metodo, percorso, intestazioni, ...(init?.body !== undefined ? { corpo: init.body } : {}) }),
    })
    return { ok: r.ok, status: r.status, json: () => r.json(), text: () => r.text() }
  }
}
