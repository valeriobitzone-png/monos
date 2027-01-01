import type { Evento } from './nucleo/registro.ts'
import type { Monos } from './monos.ts'
import type { ProgettoV } from './progetti.ts'

// Le storie di un MONOS sono gli highlights di ciò che ha fatto e finito nelle ultime 24 ore: solo fatti scritti nel registro
// (stato «finito», strumento riuscito, consegna a un altro) e lavori segnati «fatto» nei progetti. Niente storie inventate.
export interface Storia { id: string; ts: number; titolo: string; dettaglio?: string }
export const FINESTRA_STORIE = 24 * 3_600_000
export const MAX_STORIE = 10
const CH_VISTE = 'mono.storie.viste.v1'

export function storieDi(eventi: Iterable<Evento>, progetti: ProgettoV[], m: Pick<Monos, 'id' | 'nome'>, nomi: (id: string) => string, adesso: number): Storia[] {
  const da = adesso - FINESTRA_STORIE
  const out: Storia[] = []
  const visti = new Set<string>()
  for (const e of eventi) {
    if (e.ts < da || e.ts > adesso + 60_000 || e.filo !== m.id) continue
    if (e.tipo === 'agente.stato' && e.stato === 'finito') out.push({ id: e.id, ts: e.ts, titolo: 'Ha finito', ...(e.testo ? { dettaglio: e.testo } : {}) })
    else if (e.tipo === 'agente.strumento' && e.esito === 'ok' && e.testo) {
      const k = `${e.testo}|${Math.floor(e.ts / 600_000)}`   // lo stesso strumento nello stesso quarto d'ora vale una volta
      if (!visti.has(k)) { visti.add(k); out.push({ id: e.id, ts: e.ts, titolo: `Ha usato ${e.testo}` }) }
    } else if (e.tipo === 'agente.passa' && e.modo === 'consegna' && e.verso) out.push({ id: e.id, ts: e.ts, titolo: `Ha consegnato a ${nomi(e.verso)}`, ...(e.testo ? { dettaglio: e.testo } : {}) })
  }
  for (const p of progetti) for (const l of p.lavori) {
    if (l.stato === 'fatto' && l.chi === m.nome && l.fattoIl && l.fattoIl >= da && l.fattoIl <= adesso + 60_000) out.push({ id: `${p.id}:${l.id}`, ts: l.fattoIl, titolo: `Ha completato «${l.nome}»`, dettaglio: p.nome })
  }
  return out.sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1)).slice(-MAX_STORIE)
}

export function caricaViste(): Record<string, number> {
  try { const j = JSON.parse(localStorage.getItem(CH_VISTE) || '{}'); return j && typeof j === 'object' ? j : {} } catch { return {} }
}
export function salvaViste(v: Record<string, number>) { try { localStorage.setItem(CH_VISTE, JSON.stringify(v)) } catch { /* archivio non disponibile */ } }
/** C'è qualcosa che non ho ancora guardato? Decide se l'anello è colorato e gira, o resta fermo e spento. */
export const nonViste = (s: Storia[], vista: number | undefined): boolean => s.length > 0 && s[s.length - 1].ts > (vista ?? 0)
