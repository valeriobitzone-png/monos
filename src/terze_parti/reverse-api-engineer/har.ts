// Funzioni di Reverse API Engineer (MIT, Copyright (c) 2025 kalil0321, commit 276e376, src/reverse_api/utils.py)
// riscritte in TypeScript: normalize_url, _validate_path_component, sanitize_domain, extract_domain_from_har.
// Vedi LICENSE in questa cartella.
export function normalizzaUrl(url: string): string {
  const u = url.trim()
  return u && !u.includes('://') ? `https://${u}` : u
}

/** Un pezzo di percorso scelto dall'utente: solo lettere, cifre, trattino e trattino basso, al massimo 64 caratteri. */
export function validaComponente(valore: string, etichetta = 'run_id'): void {
  if (!valore) throw new Error(`${etichetta} non può essere vuoto`)
  if (!/^[a-zA-Z0-9_-]+$/.test(valore)) throw new Error(`${etichetta} non valido: ammessi solo lettere, cifre, trattino e trattino basso`)
  if (valore.length > 64) throw new Error(`${etichetta} troppo lungo: ${valore.length} caratteri (massimo 64)`)
}

export function pulisciDominio(dominio: string): string {
  return dominio.replace(/^www\./, '').replace(/\.(com|org|net|io|co|app|dev)$/, '').replace(/[^a-zA-Z0-9]/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '').toLowerCase().slice(0, 50)
}

export function dominioDaHar(har: { log?: { entries?: { request?: { url?: string } }[] } }): string | null {
  const url = har.log?.entries?.[0]?.request?.url
  if (!url) return null
  try { return new URL(url).host } catch { return null }
}
