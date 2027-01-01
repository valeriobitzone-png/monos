// Markdown minimo e sicuro per le risposte dei MONOS: titoli, paragrafi, elenchi, citazioni, righe, tabelle, grassetto, corsivo, codice in riga, link https.
// Niente HTML grezzo: tutto ciò che non è sintassi riconosciuta resta testo. Pensato per lo streaming: un blocco a metà si legge già come blocco.
export type Inline = { t: 'testo'; v: string } | { t: 'forte'; v: Inline[] } | { t: 'enfasi'; v: Inline[] } | { t: 'barrato'; v: Inline[] } | { t: 'codice'; v: string } | { t: 'link'; v: Inline[]; href: string }
export type Blocco =
  | { t: 'titolo'; livello: 1 | 2 | 3 | 4; v: Inline[] }
  | { t: 'p'; v: Inline[] }
  | { t: 'elenco'; ordinato: boolean; voci: Inline[][] }
  | { t: 'citazione'; v: Blocco[] }
  | { t: 'riga' }
  | { t: 'tabella'; testa: Inline[][]; corpo: Inline[][][] }

const LINK_OK = /^https?:\/\/[^\s<>"']+$/i

export function inline(s: string): Inline[] {
  const out: Inline[] = []
  let i = 0
  let buf = ''
  const svuota = () => { if (buf) { out.push({ t: 'testo', v: buf }); buf = '' } }
  while (i < s.length) {
    const c = s[i]
    if (c === '\\' && i + 1 < s.length && /[\\`*_~\[\]()#>-]/.test(s[i + 1])) { buf += s[i + 1]; i += 2; continue }
    if (c === '`') {
      const f = s.indexOf('`', i + 1)
      if (f > i + 1) { svuota(); out.push({ t: 'codice', v: s.slice(i + 1, f) }); i = f + 1; continue }
    }
    if ((s.startsWith('**', i) || s.startsWith('__', i))) {
      const m = s.slice(i, i + 2), f = s.indexOf(m, i + 2)
      if (f > i + 2) { svuota(); out.push({ t: 'forte', v: inline(s.slice(i + 2, f)) }); i = f + 2; continue }
    }
    if (s.startsWith('~~', i)) {
      const f = s.indexOf('~~', i + 2)
      if (f > i + 2) { svuota(); out.push({ t: 'barrato', v: inline(s.slice(i + 2, f)) }); i = f + 2; continue }
    }
    if ((c === '*' || c === '_') && s[i + 1] !== ' ' && s[i + 1] !== c) {
      // il corsivo con «_» solo ai bordi delle parole (snake_case non si tocca)
      const prima = i === 0 ? ' ' : s[i - 1]
      if (c === '*' || /[\s(]/.test(prima)) {
        const f = s.indexOf(c, i + 1)
        if (f > i + 1 && s[f - 1] !== ' ' && (c === '*' || !/[A-Za-z0-9]/.test(s[f + 1] ?? ' '))) { svuota(); out.push({ t: 'enfasi', v: inline(s.slice(i + 1, f)) }); i = f + 1; continue }
      }
    }
    if (c === '[') {
      const m = /^\[([^\]\n]+)\]\(([^)\s]+)\)/.exec(s.slice(i))
      if (m && LINK_OK.test(m[2])) { svuota(); out.push({ t: 'link', v: inline(m[1]), href: m[2] }); i += m[0].length; continue }
    }
    if (c === 'h' && /^https?:\/\//.test(s.slice(i, i + 8))) {
      const m = /^https?:\/\/[^\s<>"')\]]+[^\s<>"')\].,;:!?]/.exec(s.slice(i))
      if (m && LINK_OK.test(m[0])) { svuota(); out.push({ t: 'link', v: [{ t: 'testo', v: m[0] }], href: m[0] }); i += m[0].length; continue }
    }
    buf += c; i++
  }
  svuota()
  return out
}

const RIGA_TAB = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/
const celle = (r: string): string[] => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((x) => x.trim())

export function blocchi(testo: string): Blocco[] {
  const righe = testo.replace(/\r\n?/g, '\n').split('\n')
  const out: Blocco[] = []
  let i = 0
  while (i < righe.length) {
    const r = righe[i]
    if (!r.trim()) { i++; continue }
    const t = /^(#{1,4})\s+(.*?)\s*#*\s*$/.exec(r)
    if (t) { out.push({ t: 'titolo', livello: t[1].length as 1 | 2 | 3 | 4, v: inline(t[2]) }); i++; continue }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(r)) { out.push({ t: 'riga' }); i++; continue }
    if (/^\s*>/.test(r)) {
      const q: string[] = []
      while (i < righe.length && /^\s*>/.test(righe[i])) { q.push(righe[i].replace(/^\s*>\s?/, '')); i++ }
      out.push({ t: 'citazione', v: blocchi(q.join('\n')) }); continue
    }
    const el = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(r)
    if (el) {
      const ordinato = /\d/.test(el[1])
      const voci: Inline[][] = []
      while (i < righe.length) {
        const m = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(righe[i])
        if (m && /\d/.test(m[1]) === ordinato) { voci.push(inline(m[2])); i++ }
        else if (righe[i].trim() && /^\s{2,}\S/.test(righe[i]) && voci.length) { voci[voci.length - 1] = [...voci[voci.length - 1], { t: 'testo', v: ' ' }, ...inline(righe[i].trim())]; i++ }
        else break
      }
      out.push({ t: 'elenco', ordinato, voci }); continue
    }
    if (r.includes('|') && i + 1 < righe.length && RIGA_TAB.test(righe[i + 1]) && righe[i + 1].includes('-')) {
      const testa = celle(r).map(inline)
      i += 2
      const corpo: Inline[][][] = []
      while (i < righe.length && righe[i].includes('|') && righe[i].trim()) { corpo.push(celle(righe[i]).map(inline)); i++ }
      out.push({ t: 'tabella', testa, corpo }); continue
    }
    const p: string[] = []
    while (i < righe.length && righe[i].trim() && !/^(#{1,4}\s|\s*>|\s*([-*+]|\d+[.)])\s)/.test(righe[i]) && !/^\s*([-*_])(\s*\1){2,}\s*$/.test(righe[i])) { p.push(righe[i]); i++ }
    if (!p.length) { p.push(righe[i]); i++ }
    out.push({ t: 'p', v: inline(p.join('\n')) })
  }
  return out
}
/** C'è qualcosa da disegnare oltre al testo semplice? Se no, il messaggio resta com'è. */
export const èSemplice = (bl: Blocco[]): boolean => bl.length === 1 && bl[0].t === 'p' && bl[0].v.every((x) => x.t === 'testo')
