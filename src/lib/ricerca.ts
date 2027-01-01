// Ricerca globale: cerca solo in ciò che c'è davvero (MONOS, chat, progetti, artefatti dello Studio). Niente accenti, niente maiuscole.
export type Dove = 'monos' | 'chat' | 'progetto' | 'studio'
export interface Risultato { id: string; dove: Dove; titolo: string; dettaglio: string; vai: { tipo: 'chat'; monosId: string; progettoId?: string | null } | { tipo: 'progetto'; id: string } | { tipo: 'studio'; id: string } }
export interface Fonti {
  monos: { id: string; nome: string }[]
  conversazioni: Record<string, { ruolo: 'utente' | 'monos'; testo: string }[]>
  progetti: { id: string; nome: string; lavori: { nome: string }[] }[]
  artefatti: { id: string; nome: string; tipo: string; contenuto: string }[]
}
export const NOME_DOVE: Record<Dove, string> = { monos: 'MONOS', chat: 'Chat', progetto: 'Progetto', studio: 'Studio' }

const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
function estratto(testo: string, q: string): string {
  const t = testo.replace(/\s+/g, ' ')
  const i = norm(t).indexOf(q)
  const da = Math.max(0, i - 30)
  return (da > 0 ? '…' : '') + t.slice(da, da + 100) + (t.length > da + 100 ? '…' : '')
}

export function cerca(domanda: string, f: Fonti, max = 20): Risultato[] {
  const q = norm(domanda.trim())
  if (q.length < 2) return []
  const out: Risultato[] = []
  for (const m of f.monos) if (norm(m.nome).includes(q)) out.push({ id: `m-${m.id}`, dove: 'monos', titolo: m.nome, dettaglio: 'Apri la chat', vai: { tipo: 'chat', monosId: m.id } })
  for (const p of f.progetti) {
    const lavoro = p.lavori.find((l) => norm(l.nome).includes(q))
    if (norm(p.nome).includes(q) || lavoro) out.push({ id: `p-${p.id}`, dove: 'progetto', titolo: p.nome, dettaglio: lavoro ? lavoro.nome : 'Apri il progetto', vai: { tipo: 'progetto', id: p.id } })
  }
  for (const a of f.artefatti) {
    const nelTesto = a.tipo !== 'immagine' && norm(a.contenuto).includes(q)
    if (norm(a.nome).includes(q) || nelTesto) out.push({ id: `s-${a.id}`, dove: 'studio', titolo: a.nome, dettaglio: nelTesto ? estratto(a.contenuto, q) : 'Apri nello Studio', vai: { tipo: 'studio', id: a.id } })
  }
  const nomi = new Map(f.monos.map((m) => [m.id, m.nome]))
  for (const [filo, msgs] of Object.entries(f.conversazioni)) {
    const trovato = [...msgs].reverse().find((m) => norm(m.testo).includes(q))
    if (!trovato) continue
    const [monosId, prog] = filo.split('|')
    out.push({ id: `c-${filo}`, dove: 'chat', titolo: nomi.get(monosId) ?? monosId, dettaglio: estratto(trovato.testo, q), vai: { tipo: 'chat', monosId, progettoId: prog === '-' ? null : prog } })
  }
  return out.slice(0, max)
}
