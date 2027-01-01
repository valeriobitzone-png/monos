// Ciclo di miglioramento misurato (metodo, non codice di terzi): obiettivo e metrica fissati dall'utente,
// un solo cambiamento per volta, misura contro la base, si tiene solo se migliora oltre il margine, altrimenti si ripristina.
// Nulla è «miglioramento» senza una misura registrata. Limiti di tempo e di prove sempre dichiarati.
export interface Obiettivo { nome: string; metrica: string; direzione: 'sale' | 'scende'; margine: number; maxProve: number; maxMs: number }
export interface Prova { n: number; idea: string; misura: number | null; base: number; esito: 'tenuta' | 'ripristinata' | 'errore'; ts: number }
export interface Stato { obiettivo: Obiettivo; base: number; prove: Prova[]; fermo?: 'limite_prove' | 'limite_tempo' | 'errore' }

export const nuovo = (obiettivo: Obiettivo, base: number): Stato => ({ obiettivo, base, prove: [] })

export function migliora(o: Obiettivo, base: number, misura: number): boolean {
  return o.direzione === 'sale' ? misura > base + o.margine : misura < base - o.margine
}

/** Registra una prova. `misura` null = l'esperimento è fallito: si ripristina e il ciclo si ferma al primo errore. */
export function registra(s: Stato, idea: string, misura: number | null, ts: number): Stato {
  if (s.fermo) return s
  const n = s.prove.length + 1
  if (misura === null || !Number.isFinite(misura)) {
    return { ...s, prove: [...s.prove, { n, idea, misura: null, base: s.base, esito: 'errore', ts }], fermo: 'errore' }
  }
  const tenuta = migliora(s.obiettivo, s.base, misura)
  const prove = [...s.prove, { n, idea, misura, base: s.base, esito: tenuta ? 'tenuta' as const : 'ripristinata' as const, ts }]
  return { ...s, base: tenuta ? misura : s.base, prove, fermo: n >= s.obiettivo.maxProve ? 'limite_prove' : undefined }
}

export const puoContinuare = (s: Stato, inizio: number, ora: number): boolean => !s.fermo && ora - inizio < s.obiettivo.maxMs && s.prove.length < s.obiettivo.maxProve

export function riepilogo(s: Stato, base0: number): string {
  const t = s.prove.filter((p) => p.esito === 'tenuta').length
  return `${s.obiettivo.nome}: ${s.prove.length} prove, ${t} tenute, ${s.prove.length - t} scartate; ${s.obiettivo.metrica} da ${base0} a ${s.base}${s.fermo ? ` (fermo: ${s.fermo})` : ''}`
}
