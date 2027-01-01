// Il catalogo aperto: i profili di serie più gli SkillPack importati dall'utente (controllati all'ingresso), e le prove eseguite.
import { PROFILI, type Profilo } from './profili.ts'
import { importaPack, esportaPack, type EsitoImporta } from './manifesto.ts'

const CH_PACK = 'mono.dna.packs.v1'
const CH_PROVE = 'mono.dna.prove.v1'
const leggi = <T,>(k: string, d: T): T => { try { const g = typeof localStorage === 'undefined' ? null : localStorage.getItem(k); return g ? (JSON.parse(g) as T) : d } catch { return d } }
const scrivi = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* archivio non disponibile */ } }

/** Gli SkillPack importati restano come testo YAML e si ricontrollano ogni volta che si leggono. */
export function packImportati(): Profilo[] {
  const out: Profilo[] = []
  for (const t of leggi<string[]>(CH_PACK, [])) { const r = importaPack(t); if (r.ok && !PROFILI.some((p) => p.id === r.profilo.id) && !out.some((p) => p.id === r.profilo.id)) out.push(r.profilo) }
  return out
}
export const catalogo = (): Profilo[] => [...PROFILI, ...packImportati()]
export const profiloDi = (id: string | undefined): Profilo | undefined => (id ? catalogo().find((p) => p.id === id) : undefined)

/** Controlla e aggiunge uno SkillPack. Non ne installa nulla altrove: entra solo nel catalogo di questa app. */
export function aggiungiPack(testo: string): EsitoImporta {
  const r = importaPack(testo)
  if (!r.ok) return r
  if (catalogo().some((p) => p.id === r.profilo.id)) return { ok: false, motivi: [`Esiste già un profilo con id «${r.profilo.id}».`] }
  scrivi(CH_PACK, [...leggi<string[]>(CH_PACK, []), esportaPack(r.profilo)])
  return r
}
export function rimuoviPack(id: string) {
  scrivi(CH_PACK, leggi<string[]>(CH_PACK, []).filter((t) => { const r = importaPack(t); return !(r.ok && r.profilo.id === id) }))
}

// ───────── qualità misurata (prove) ─────────
export interface MisuraProve { ok: number; tot: number; ts: number }
const chiaveProve = (profilo: string, framework: string, modello: string) => `${profilo}|${framework}|${modello || '-'}`
export const leggiProve = (profilo: string, framework: string, modello: string): MisuraProve | null => leggi<Record<string, MisuraProve>>(CH_PROVE, {})[chiaveProve(profilo, framework, modello)] ?? null
export function salvaProve(profilo: string, framework: string, modello: string, ok: number, tot: number) {
  const t = leggi<Record<string, MisuraProve>>(CH_PROVE, {})
  t[chiaveProve(profilo, framework, modello)] = { ok, tot, ts: Date.now() }
  scrivi(CH_PROVE, t)
}
