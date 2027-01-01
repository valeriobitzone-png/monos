import type { Testi } from './dizionario.ts'
import { A } from './testi/a.ts'
import { B } from './testi/b.ts'
import { C } from './testi/c.ts'
import { D } from './testi/d.ts'
import { E } from './testi/e.ts'
import { F } from './testi/f.ts'
import { G } from './testi/g.ts'
import { H } from './testi/h.ts'
import { I } from './testi/i.ts'
// Il dizionario: chiave = testo italiano così com'è nell'interfaccia (spazi ridotti, numeri sostituiti da {n}),
// valore = traduzioni nell'ordine en, zh, hi, es, fr. Un testo non presente resta in italiano.
export const TESTI: Testi = { ...A, ...B, ...C, ...D, ...E, ...F, ...G, ...H, ...I }
