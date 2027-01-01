// Dice perché un telefono non arriva al Mac, invece di restare su «Non raggiungibile».
import type { Collegamento } from './codiceCollegamento.ts'
export type EsitoProva = 'ok' | 'codice' | 'rete' | 'altro'

export async function provaCollegamento(c: Collegamento, f: typeof fetch = fetch, attesaMs = 6000): Promise<EsitoProva> {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), attesaMs)
  try {
    const r = await f(`${c.base}/mono/v1/eventi?dopo=0`, { headers: { Authorization: `Bearer ${c.codice}` }, signal: ac.signal })
    return r.ok ? 'ok' : r.status === 401 || r.status === 403 ? 'codice' : 'altro'
  } catch { return 'rete' } finally { clearTimeout(t) }
}

export const messaggioProva = (e: EsitoProva): string => e === 'ok' ? 'Collegato: la chat del Mac è qui.'
  : e === 'codice' ? 'Il Mac risponde ma non riconosce il codice: sul Mac tocca «Nuovo codice» e inquadra il QR di nuovo.'
  : e === 'rete' ? 'Non arrivo al Mac. Controlla che Tailscale sia acceso su telefono e Mac, con lo stesso account, e che l’app MONOS sul Mac sia aperta.'
  : 'Il Mac ha risposto in modo inatteso: aggiorna MONOS sul Mac e riprova.'
