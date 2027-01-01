// Nucleo di Mono · elenco dei MONOS e dei bracci.
// L'elenco è un evento `roster`: vale l'ultimo per tempo. Così desktop, telefono e Ufficio 3D mostrano gli stessi personaggi.
// Dentro ci sono solo nomi, colori, carattere e modo di collegamento: mai chiavi o credenziali (stanno nel Vault).
import { normalizza, type Monos } from '../monos.ts'
import { normalizzaBracci, type Braccio } from '../bracci.ts'
import { normalizzaProgetti, type ProgettoV } from '../progetti.ts'
import { ordina, type Evento } from './registro.ts'

export interface Roster { monos: Monos[]; bracci: Braccio[]; progetti: ProgettoV[] }

export function impacchetta(r: Roster): string { return JSON.stringify({ v: 1, monos: r.monos, bracci: r.bracci, progetti: r.progetti }) }

export function leggiRoster(testo: string | undefined): Roster | null {
  if (!testo) return null
  try {
    const j = JSON.parse(testo) as { monos?: unknown; bracci?: unknown; progetti?: unknown }
    if (!j || typeof j !== 'object') return null
    return { monos: normalizza(j.monos), bracci: normalizzaBracci(j.bracci), progetti: normalizzaProgetti(j.progetti) }
  } catch { return null }
}

/** L'ultimo elenco scritto da qualunque dispositivo (per tempo, poi per id). */
export function ultimoRoster(eventi: Iterable<Evento>): { ts: number; disp: string; roster: Roster } | null {
  let u: Evento | null = null
  for (const e of eventi) if (e.tipo === 'roster' && (!u || ordina(u, e) < 0)) u = e
  if (!u) return null
  const roster = leggiRoster(u.testo)
  return roster ? { ts: u.ts, disp: u.disp, roster } : null
}
