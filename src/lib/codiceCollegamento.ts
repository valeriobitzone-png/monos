// Un solo codice per collegare un dispositivo al Mac: «MONOS:» + indirizzo e codice (base64). Il telefono lo incolla e basta.
// Si accetta anche il vecchio indirizzo completo (http://…/?codice=…), così nulla di quanto già in uso smette di funzionare.
export interface Collegamento { base: string; codice: string }

const b64 = (s: string): string => btoa(unescape(encodeURIComponent(s)))
const unb64 = (s: string): string => decodeURIComponent(escape(atob(s)))

export const creaCodiceCollegamento = (c: Collegamento): string => `MONOS:${b64(JSON.stringify({ b: c.base, c: c.codice }))}`

export function leggiCodiceCollegamento(testo: string): Collegamento | null {
  const t = testo.trim()
  if (/^MONOS:/i.test(t)) {
    try { const j = JSON.parse(unb64(t.slice(6).replace(/\s+/g, ''))) as { b?: unknown; c?: unknown }; return typeof j.b === 'string' && typeof j.c === 'string' && /^https?:\/\//.test(j.b) && j.c ? { base: j.b.replace(/\/+$/, ''), codice: j.c } : null } catch { return null }
  }
  try { const u = new URL(t); const codice = u.searchParams.get('codice'); return codice && /^https?:$/.test(u.protocol) ? { base: u.origin, codice } : null } catch { return null }
}
