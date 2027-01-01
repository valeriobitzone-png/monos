// Atlas: risoluzione minima degli intervalli di versione npm (^ ~ >= > <= < = x * || trattino), scritta da zero per non aggiungere dipendenze.
// Serve all'audit per scegliere la versione che npm sceglierebbe nella chiusura delle dipendenze. Le versioni pre-release sono escluse salvo richiesta esatta.

export type Ver = [number, number, number]
export function leggiVer(s: string): Ver | null {
  const m = s.trim().replace(/^v/, '').match(/^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?(?:\+.*)?$/)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}
export const preRelease = (s: string) => /^\d+\.\d+\.\d+-/.test(s.trim().replace(/^v/, ''))
export function cmp(a: Ver, b: Ver) { return a[0] - b[0] || a[1] - b[1] || a[2] - b[2] }

type Vincolo = (v: Ver) => boolean
function parziale(s: string): { v: Ver; livello: 0 | 1 | 2 | 3 } | null {
  const m = s.trim().replace(/^v/, '').match(/^(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:-[0-9A-Za-z.-]+)?$/)
  if (!m) return null
  const p = [m[1], m[2], m[3]].map(x => (x === undefined || /[xX*]/.test(x)) ? null : Number(x))
  let livello: 0 | 1 | 2 | 3 = 3
  if (p[0] === null) livello = 0; else if (p[1] === null) livello = 1; else if (p[2] === null) livello = 2
  return { v: [p[0] ?? 0, p[1] ?? 0, p[2] ?? 0], livello }
}
function comparatore(op: string, testo: string): Vincolo | null {
  const p = parziale(testo); if (!p) return null
  const { v, livello } = p
  const su: Ver = livello === 3 ? v : livello === 2 ? [v[0], v[1] + 1, 0] : livello === 1 ? [v[0] + 1, 0, 0] : [Infinity, 0, 0]
  switch (op) {
    case '': case '=': return x => livello === 0 ? true : cmp(x, v) >= 0 && (livello === 3 ? cmp(x, v) === 0 : cmp(x, su) < 0)
    case '^': {
      let alto: Ver
      if (v[0] > 0 || livello <= 1) alto = [v[0] + 1, 0, 0]
      else if (v[1] > 0 || livello === 2) alto = [0, v[1] + 1, 0]
      else alto = [0, 0, v[2] + 1]
      return x => cmp(x, v) >= 0 && cmp(x, alto) < 0
    }
    case '~': { const alto: Ver = livello <= 1 ? [v[0] + 1, 0, 0] : [v[0], v[1] + 1, 0]; return x => cmp(x, v) >= 0 && cmp(x, alto) < 0 }
    case '>=': return x => cmp(x, v) >= 0
    case '>': return x => livello === 3 ? cmp(x, v) > 0 : cmp(x, su) >= 0
    case '<=': return x => livello === 3 ? cmp(x, v) <= 0 : cmp(x, su) < 0
    case '<': return x => cmp(x, v) < 0
  }
  return null
}
export function soddisfa(intervallo: string, versione: string): boolean {
  const v = leggiVer(versione); if (!v) return false
  const r = intervallo.trim()
  if (r === '' || r === '*' || r === 'latest') return true
  return r.split('||').some(alt => {
    let t = alt.trim().replace(/\s+-\s+/, ' - ')
    const h = t.match(/^(\S+)\s+-\s+(\S+)$/)
    if (h) { const a = comparatore('>=', h[1]), b = comparatore('<=', h[2]); return !!a && !!b && a(v) && b(v) }
    t = t.replace(/(>=|<=|>|<|=|\^|~)\s+/g, '$1')
    const parti = t.split(/\s+/).filter(Boolean)
    if (!parti.length) return true
    return parti.every(p => { const m = p.match(/^(>=|<=|>|<|=|\^|~)?(.+)$/); const c = m ? comparatore(m[1] ?? '', m[2]) : null; return !!c && c(v) })
  })
}
/** La versione più alta, tra quelle date, che soddisfa l'intervallo (senza pre-release). Null se nessuna. */
export function scegli(intervallo: string, versioni: string[]): string | null {
  const ok = versioni.filter(x => !preRelease(x) && soddisfa(intervallo, x)).map(x => ({ x, v: leggiVer(x)! })).sort((a, b) => cmp(b.v, a.v))
  return ok[0]?.x ?? null
}
