// Spezza il testo di una risposta in pezzi: prosa e blocchi di codice (``` … ```). Un blocco non ancora chiuso (risposta in arrivo) è già un blocco.
export type Pezzo = { t: 'testo'; v: string } | { t: 'codice'; v: string; lingua: string }

export function spezza(testo: string): Pezzo[] {
  const out: Pezzo[] = []
  const re = /```([^\n`]*)\n?([\s\S]*?)(```|$)/g
  let ultimo = 0
  for (let m = re.exec(testo); m; m = re.exec(testo)) {
    if (m[0] === '') { re.lastIndex++; continue }
    if (m.index > ultimo) out.push({ t: 'testo', v: testo.slice(ultimo, m.index) })
    out.push({ t: 'codice', lingua: m[1].trim(), v: m[2].replace(/\n$/, '') })
    ultimo = m.index + m[0].length
  }
  if (ultimo < testo.length) out.push({ t: 'testo', v: testo.slice(ultimo) })
  return out.filter((p) => p.t === 'codice' || p.v.trim() !== '').map((p) => (p.t === 'testo' ? { ...p, v: p.v.replace(/^\n+|\n+$/g, '') } : p))
}
