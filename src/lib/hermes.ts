// Collegamento al server Hermes sul Mac (API compatibile OpenAI: /v1/models e /v1/chat/completions).
// Non provato contro un server vero da questo ambiente: la prova va fatta sul Mac.

export type EsitoProva =
  | { ok: true; modelli: string[] }
  | { ok: false; motivo: string }

const LOCALE = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|.*\.local$|.*\.ts\.net$)/

/** Normalizza l'indirizzo. Rifiuta http fuori da rete locale o Tailscale: la chiave viaggerebbe in chiaro. */
export function normalizza(url: string): { ok: true; base: string } | { ok: false; motivo: string } {
  const t = url.trim().replace(/\/+$/, '')
  if (!t) return { ok: false, motivo: 'Scrivi l’indirizzo del server.' }
  let u: URL
  try { u = new URL(t) } catch { return { ok: false, motivo: 'L’indirizzo non è valido. Esempio: http://100.64.0.1:8642' } }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, motivo: 'L’indirizzo deve iniziare con http:// o https://.' }
  if (u.protocol === 'http:' && !LOCALE.test(u.hostname)) {
    return { ok: false, motivo: 'Fuori dalla rete di casa o da Tailscale serve https: con http la chiave viaggerebbe in chiaro.' }
  }
  return { ok: true, base: `${u.protocol}//${u.host}${u.pathname === '/' ? '' : u.pathname}` }
}

function intestazioni(chiave: string): HeadersInit {
  return chiave ? { Authorization: `Bearer ${chiave}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' }
}

export async function prova(url: string, chiave: string, ms = 6000): Promise<EsitoProva> {
  const n = normalizza(url)
  if (!n.ok) return n
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), ms)
  try {
    const r = await fetch(`${n.base}/v1/models`, { headers: intestazioni(chiave), signal: ac.signal })
    if (r.status === 401 || r.status === 403) return { ok: false, motivo: 'Il server risponde ma non accetta la chiave. Controlla la chiave API.' }
    if (!r.ok) return { ok: false, motivo: `Il server ha risposto con errore ${r.status}.` }
    const j = (await r.json()) as { data?: { id?: string }[] }
    const modelli = (j.data ?? []).map((m) => m.id ?? '').filter(Boolean)
    return { ok: true, modelli }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return { ok: false, motivo: `Nessuna risposta in ${Math.round(ms / 1000)} secondi. Il Mac è acceso e raggiungibile?` }
    return { ok: false, motivo: 'Impossibile raggiungere il server. Controlla indirizzo e rete; se il server è acceso, deve anche consentire questa origine (CORS).' }
  } finally {
    clearTimeout(timer)
  }
}

import type { Reazioni } from '../nucleo/registro.ts'
export interface Messaggio { ruolo: 'utente' | 'monos'; testo: string; id?: string; reazioni?: Reazioni }

/** Risposta in streaming: restituisce i pezzi di testo man mano che arrivano. */
/** `immagine` (data URL) si allega all'ultimo messaggio dell'utente: serve un modello che veda le immagini. */
export async function* chat(url: string, chiave: string, modello: string, storia: Messaggio[], segnale?: AbortSignal, immagine?: string, sistema?: string): AsyncGenerator<string> {
  const n = normalizza(url)
  if (!n.ok) throw new Error(n.motivo)
  const r = await fetch(`${n.base}/v1/chat/completions`, {
    method: 'POST',
    headers: intestazioni(chiave),
    signal: segnale,
    body: JSON.stringify({
      model: modello,
      stream: true,
      messages: [
        ...(sistema?.trim() ? [{ role: 'system', content: sistema.trim() }] : []),
        ...storia.map((m, i) => ({
          role: m.ruolo === 'utente' ? 'user' : 'assistant',
          content: immagine && i === storia.length - 1 && m.ruolo === 'utente' ? [{ type: 'text', text: m.testo }, { type: 'image_url', image_url: { url: immagine } }] : m.testo,
        })),
      ],
    }),
  })
  if (!r.ok || !r.body) throw new Error(r.status === 401 || r.status === 403 ? 'Chiave non accettata.' : `Errore del server (${r.status}).`)
  const lettore = r.body.getReader()
  const dec = new TextDecoder()
  let resto = ''
  for (;;) {
    const { done, value } = await lettore.read()
    if (done) break
    resto += dec.decode(value, { stream: true })
    const righe = resto.split('\n')
    resto = righe.pop() ?? ''
    for (const riga of righe) {
      const t = riga.trim()
      if (!t.startsWith('data:')) continue
      const dato = t.slice(5).trim()
      if (dato === '[DONE]') return
      try {
        const pezzo = (JSON.parse(dato) as { choices?: { delta?: { content?: string } }[] }).choices?.[0]?.delta?.content
        if (pezzo) yield pezzo
      } catch { /* riga non JSON: si ignora */ }
    }
  }
}
