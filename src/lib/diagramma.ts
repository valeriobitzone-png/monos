// Diagrammi di flusso per la chat: codice nostro, regole di stile prese come principio dal riferimento MIT Diagram Design
// (linee sottili, nessuna ombra, un solo accento, etichette brevi). Dati in ingresso → SVG pulito; nulla di inventato.
export interface Nodo { id: string; etichetta: string; accento?: boolean }
export interface Arco { da: string; a: string; etichetta?: string }
export interface Diagramma { titolo?: string; nodi: Nodo[]; archi: Arco[] }

const L = 150, H = 44, GX = 56, GY = 24
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** Livello di ogni nodo = cammino più lungo dai nodi senza ingressi; i cicli non bloccano (il nodo resta dov'è). */
export function livelli(d: Diagramma): Map<string, number> {
  const lv = new Map<string, number>(d.nodi.map((n) => [n.id, 0]))
  for (let i = 0; i < d.nodi.length; i++) {
    let cambiato = false
    for (const e of d.archi) {
      if (!lv.has(e.da) || !lv.has(e.a)) continue
      if (lv.get(e.a)! < lv.get(e.da)! + 1 && lv.get(e.da)! + 1 < d.nodi.length) { lv.set(e.a, lv.get(e.da)! + 1); cambiato = true }
    }
    if (!cambiato) break
  }
  return lv
}

export function disegna(d: Diagramma): string {
  const ids = new Set(d.nodi.map((n) => n.id))
  const archi = d.archi.filter((e) => ids.has(e.da) && ids.has(e.a) && e.da !== e.a)
  const lv = livelli({ ...d, archi })
  const colonne = new Map<number, Nodo[]>()
  for (const n of d.nodi) colonne.set(lv.get(n.id)!, [...(colonne.get(lv.get(n.id)!) ?? []), n])
  const pos = new Map<string, { x: number; y: number }>()
  let altezza = 0
  for (const [c, ns] of colonne) ns.forEach((n, i) => { pos.set(n.id, { x: 16 + c * (L + GX), y: 16 + i * (H + GY) }); altezza = Math.max(altezza, 16 + (i + 1) * (H + GY)) })
  const larghezza = 16 + (Math.max(0, ...colonne.keys()) + 1) * (L + GX)
  const frecce = archi.map((e) => {
    const a = pos.get(e.da)!, b = pos.get(e.a)!
    const x1 = a.x + L, y1 = a.y + H / 2, x2 = b.x, y2 = b.y + H / 2, m = (x1 + x2) / 2
    return `<path d="M${x1} ${y1} C${m} ${y1} ${m} ${y2} ${x2} ${y2}" fill="none" stroke="currentColor" stroke-opacity=".55" stroke-width="1" marker-end="url(#f)"/>` +
      (e.etichetta ? `<text x="${m}" y="${(y1 + y2) / 2 - 4}" text-anchor="middle" font-size="10" fill="currentColor" fill-opacity=".7">${esc(e.etichetta)}</text>` : '')
  }).join('')
  const nodi = d.nodi.map((n) => { const p = pos.get(n.id)!; return `<rect x="${p.x}" y="${p.y}" width="${L}" height="${H}" rx="6" fill="none" stroke="${n.accento ? 'var(--accento, #7c5cff)' : 'currentColor'}" stroke-width="${n.accento ? 1.5 : 1}"/><text x="${p.x + L / 2}" y="${p.y + H / 2 + 4}" text-anchor="middle" font-size="12" fill="currentColor">${esc(n.etichetta.slice(0, 22))}</text>` }).join('')
  const titolo = d.titolo ? `<title>${esc(d.titolo)}</title>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${larghezza} ${altezza + 8}" role="img" aria-label="${esc(d.titolo ?? 'Diagramma')}">${titolo}<defs><marker id="f" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L8 4 L0 8 z" fill="currentColor" fill-opacity=".55"/></marker></defs>${frecce}${nodi}</svg>`
}
