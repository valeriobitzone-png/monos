// MonoIntentResolver · il nome (e l'eventuale descrizione) è il primo indizio per scegliere un profilo. Il risultato è una PROPOSTA:
// l'utente la conferma, la cambia o la ignora. Sotto la soglia non si propone nulla (meglio nessun suggerimento che uno sbagliato).
import { PROFILI, type Profilo } from './profili.ts'
import { piano } from './testo.ts'

export interface Proposta { profilo: Profilo; punteggio: number; perche: string }
const SOGLIA = 0.5

/** 0..1: quanto una parola chiave del profilo è presente nel testo (intera = 1, radice di una parola = 0.75, sigla corta solo intera). */
function peso(testo: string, parola: string): number {
  const t = ` ${testo} `, w = piano(parola)
  if (!w) return 0
  if (t.includes(` ${w} `)) return w.length < 4 ? 0.6 : 1   // una sigla corta da sola è un indizio debole
  if (w.length >= 4) { for (const tok of testo.split(' ')) if (tok.startsWith(w) || (tok.length >= 5 && w.startsWith(tok))) return 0.75 }
  return 0
}

export function proponi(nome: string, descrizione = ''): Proposta[] {
  const n = piano(nome), d = piano(descrizione)
  if (n.length < 2 && d.length < 3) return []
  const out: Proposta[] = []
  for (const p of PROFILI) {
    const idiNome = peso(n, p.id) || peso(n, p.nome), idiDesc = peso(d, p.nome)
    let best = Math.max(idiNome, idiDesc * 0.8), qual = idiNome >= idiDesc * 0.8 ? 'nel nome' : 'nella descrizione'
    let trovate = 0
    for (const k of p.parole) {
      const a = peso(n, k), b = peso(d, k) * 0.8
      const v = Math.max(a, b)
      if (v > 0) trovate++
      if (v > best) { best = v; qual = a >= b ? 'nel nome' : 'nella descrizione' }
    }
    const punteggio = Math.min(1, best + (trovate > 1 ? 0.1 * (trovate - 1) : 0))
    if (punteggio >= SOGLIA) out.push({ profilo: p, punteggio: +punteggio.toFixed(2), perche: `«${qual === 'nel nome' ? nome.trim() : descrizione.trim().slice(0, 30)}» richiama ${p.ruolo.toLowerCase()} (${qual})` })
  }
  return out.sort((x, y) => y.punteggio - x.punteggio || x.profilo.nome.localeCompare(y.profilo.nome))
}

export const migliore = (nome: string, descrizione = ''): Proposta | null => proponi(nome, descrizione)[0] ?? null
