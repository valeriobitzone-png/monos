// Comandi a parole (voce o testo) → patch sullo stesso widget. Regole in italiano, nessun modello: se non capisce, lo dice e non cambia nulla.
import { tutti, dominio, tondo, type Widget, type Dato } from './schema.ts'
import type { Patch } from './stato.ts'

export type Comando =
  | { t: 'patch'; patch: Patch[]; descrizione: string }
  | { t: 'annulla' } | { t: 'ripeti' }
  | { t: 'no'; motivo: string }

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9% .,]/g, ' ').replace(/\s+/g, ' ').trim()
const num = (s: string) => Number(s.replace(',', '.'))

type Bersaglio = { nodoId: string; tipo: 'dati'; i: number; etichetta: string } | { nodoId: string; tipo: 'cursore'; etichetta: string; valore: number; min: number; max: number; passo: number }

function bersagli(w: Widget): Bersaglio[] {
  const out: Bersaglio[] = []
  for (const n of tutti(w.radice)) {
    if (!n.id) continue
    if (n.componente === 'GraficoBarre' || n.componente === 'GraficoLinea') (n.props?.dati as Dato[] | undefined)?.forEach((d, i) => out.push({ nodoId: n.id!, tipo: 'dati', i, etichetta: d.etichetta }))
    if (n.componente === 'Cursore') out.push({ nodoId: n.id, tipo: 'cursore', etichetta: String(n.props?.etichetta ?? n.id), valore: Number(n.props?.valore ?? 0), min: Number(n.props?.min ?? 0), max: Number(n.props?.max ?? 100), passo: Number(n.props?.passo ?? 1) })
  }
  return out
}

function trovaBersaglio(w: Widget, frase: string): { ok: true; b: Bersaglio } | { ok: false; motivo: string } {
  const tutte = bersagli(w)
  const f = norm(frase)
  const hit = tutte.filter((b) => f.includes(norm(b.etichetta)))
  // se una etichetta è contenuta in un'altra, vince la più lunga («ricerca» vs «ricerca web»)
  const lunga = hit.filter((b) => !hit.some((o) => o !== b && norm(o.etichetta).includes(norm(b.etichetta)) && norm(o.etichetta).length > norm(b.etichetta).length))
  if (lunga.length === 1) return { ok: true, b: lunga[0] }
  if (lunga.length > 1) return { ok: false, motivo: `non so quale: ${lunga.map((b) => b.etichetta).join(', ')}` }
  if (tutte.length === 1) return { ok: true, b: tutte[0] }
  return { ok: false, motivo: `quale elemento? ${tutte.slice(0, 6).map((b) => b.etichetta).join(', ')}` }
}

function valoreAttuale(w: Widget, b: Bersaglio): number {
  if (b.tipo === 'cursore') return b.valore
  const n = tutti(w.radice).find((x) => x.id === b.nodoId)!
  return (n.props!.dati as Dato[])[b.i].valore
}
function patchValore(w: Widget, b: Bersaglio, nuovo: number): Patch[] {
  if (b.tipo === 'cursore') return [{ nodo: b.nodoId, prop: 'valore', valore: Math.min(b.max, Math.max(b.min, nuovo)) }]
  const n = tutti(w.radice).find((x) => x.id === b.nodoId)!
  const v = Math.max(0, Math.round(nuovo * 100) / 100)
  const dati = (n.props!.dati as Dato[]).map((d, i) => (i === b.i ? { ...d, valore: v } : d))
  return [{ nodo: b.nodoId, prop: 'dati', valore: dati }]
}
/** Prima di cambiare una barra si fissa il dominio com'è ora (le altre non cambiano scala); se il nuovo valore lo supera, si allarga. */
function fissaDominio(w: Widget, b: Bersaglio, nuovo: number): Patch[] {
  if (b.tipo !== 'dati') return []
  const n = tutti(w.radice).find((x) => x.id === b.nodoId)!
  if (n.componente !== 'GraficoBarre') return []
  const dati = n.props!.dati as Dato[]
  const att = dominio(dati, n.props!.max as number | undefined)
  const serve = Math.max(att, nuovo > att ? tondo(nuovo * 1.25) : 0)
  return n.props!.max === serve ? [] : [{ nodo: b.nodoId, prop: 'max', valore: serve }]
}

export function interpreta(w: Widget, frase: string): Comando {
  const f = norm(frase)
  if (!f) return { t: 'no', motivo: 'comando vuoto' }
  if (/^(annulla|indietro|torna indietro)\b/.test(f)) return { t: 'annulla' }
  if (/^(ripeti|rifai|avanti)\b/.test(f)) return { t: 'ripeti' }

  // «rinomina il titolo in X»
  const ren = /^(rinomina|chiama) (il )?(titolo|grafico|tabella) (in|come) (.+)$/.exec(f)
  if (ren) {
    const orig = frase.trim().match(/(?:in|come)\s+(.+)$/i)?.[1] ?? ren[5]
    const carta = tutti(w.radice).find((n) => n.componente === 'Carta' && n.id)
    if (!carta) return { t: 'no', motivo: 'nessun titolo modificabile (manca un id sulla Carta)' }
    return { t: 'patch', patch: [{ nodo: carta.id!, prop: 'titolo', valore: orig.replace(/[.!]$/, '') }], descrizione: `titolo → ${orig}` }
  }

  // «allunga la barra X di 20%», «aumenta X di 5», «accorcia X del 10%»
  const rel = /^(allunga|aumenta|alza|accorcia|diminuisci|riduci|abbassa)\b(.*?)(?:\b(?:di|del|dell|al|a)\b)\s*(-?\d+(?:[.,]\d+)?)\s*(%?)(?:\s.*)?$/.exec(f)
  if (rel) {
    const su = /^(allunga|aumenta|alza)/.test(rel[1])
    const t = trovaBersaglio(w, rel[2])
    if (!t.ok) return { t: 'no', motivo: t.motivo }
    const att = valoreAttuale(w, t.b)
    const q = Math.abs(num(rel[3]))
    const delta = rel[4] === '%' ? att * (q / 100) : q
    const nuovo = att + (su ? delta : -delta)
    return { t: 'patch', patch: [...fissaDominio(w, t.b, nuovo), ...patchValore(w, t.b, nuovo)], descrizione: `${t.b.etichetta}: ${att} → ${Math.round(nuovo * 100) / 100}` }
  }
  // «imposta X a 40», «metti X a 40»
  const imp = /^(imposta|metti|porta|portala|portalo)\b(.*?)\b(?:a|su|al)\s*(-?\d+(?:[.,]\d+)?)\s*%?$/.exec(f)
  if (imp) {
    const t = trovaBersaglio(w, imp[2])
    if (!t.ok) return { t: 'no', motivo: t.motivo }
    const nuovo = num(imp[3])
    return { t: 'patch', patch: [...fissaDominio(w, t.b, nuovo), ...patchValore(w, t.b, nuovo)], descrizione: `${t.b.etichetta} = ${nuovo}` }
  }
  return { t: 'no', motivo: 'non ho capito: prova «allunga la barra X di 20%», «imposta X a 40», «annulla»' }
}
