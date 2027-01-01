// Lavagna del piano di missione nell'Ufficio: decide SOLO cosa mostrare, a partire dai passi veri dei MONOS.
// Niente passi di esempio: senza passi la lavagna dice che è vuota.
import type { Missione, Passo } from './monos.ts'

export interface RigaLavagna { monos: string; missione: string; fatti: number; totale: number; passi: Passo[] }
export const MAX_RIGHE_LAVAGNA = 3

/** Le missioni ATTIVE che hanno un piano a passi, una riga per missione, prima quelle più avanti da fare (meno completate). */
export function righeLavagna(monos: unknown): RigaLavagna[] {
  if (!Array.isArray(monos)) return []
  const out: RigaLavagna[] = []
  for (const m of monos) {
    if (!m || typeof m !== 'object') continue
    const o = m as { nome?: unknown; missioni?: unknown }
    if (typeof o.nome !== 'string' || !o.nome.trim() || !Array.isArray(o.missioni)) continue
    for (const x of o.missioni as Missione[]) {
      if (!x || x.attiva !== true || typeof x.testo !== 'string' || !Array.isArray(x.passi) || !x.passi.length) continue
      const passi = x.passi.filter((p) => p && typeof p.testo === 'string' && p.testo.trim()).map((p) => ({ id: String(p.id), testo: p.testo.trim(), fatto: p.fatto === true }))
      if (!passi.length) continue
      out.push({ monos: o.nome.trim(), missione: x.testo.trim(), fatti: passi.filter((p) => p.fatto).length, totale: passi.length, passi })
    }
  }
  return out.map((r, i) => ({ r, i })).sort((a, b) => (a.r.fatti === a.r.totale ? 1 : 0) - (b.r.fatti === b.r.totale ? 1 : 0) || a.i - b.i).map((x) => x.r).slice(0, MAX_RIGHE_LAVAGNA)
}
