// Browser del compagno: regole pure sui campi e sui clic (il lavoro sulla pagina lo fa il guscio, che le ricontrolla).
export interface CampoInfo { tipo?: string; etichetta?: string; nome?: string; autocomplete?: string }
const SEGRETO = /(password|passwd|pwd|cvv|cvc|carta|card|iban|codice fiscale|fiscal|ssn|pin\b|otp|verifica|segret|secret|token)/i
/** Un campo che il compagno non compila mai da sé. */
export function campoSensibile(c: CampoInfo): boolean {
  if ((c.tipo ?? '').toLowerCase() === 'password') return true
  if (/^cc-|one-time-code|current-password|new-password/i.test(c.autocomplete ?? '')) return true
  return SEGRETO.test(`${c.etichetta ?? ''} ${c.nome ?? ''}`)
}
const AZIONE_DELICATA = /(acquist|compra|paga|ordina|conferma|invia|manda|pubblica|elimina|cancella|accedi|login|entra|registrati|iscriviti|abbonati|installa|scarica|autorizza|consenti)/i
/** Un clic che compie qualcosa di serio: chiede sempre il tuo consenso. */
export function clicDelicato(e: { tipo?: string; etichetta?: string; invia?: boolean }): boolean {
  return e.invia === true || (e.tipo ?? '').toLowerCase() === 'submit' || AZIONE_DELICATA.test(e.etichetta ?? '')
}

/** Dati per compilare i moduli: elenco CHIUSO di chiavi. Niente documenti, codice fiscale, carte, password. */
export const CHIAVI_PROFILO = ['nome', 'cognome', 'email', 'telefono', 'indirizzo', 'citta', 'cap', 'paese'] as const
export type ChiaveProfilo = (typeof CHIAVI_PROFILO)[number]
export type Profilo = Partial<Record<ChiaveProfilo, string>>
export function normalizzaProfilo(x: unknown): Profilo {
  const out: Profilo = {}
  if (!x || typeof x !== 'object') return out
  for (const k of CHIAVI_PROFILO) { const v = (x as Record<string, unknown>)[k]; if (typeof v === 'string' && v.trim() && !testoSecretoProfilo(v)) out[k] = v.trim().slice(0, 120) }
  return out
}
function testoSecretoProfilo(v: string): boolean { return /\d{12,}/.test(v.replace(/[\s-]/g, '')) }
/** Le chiavi per cui c'è un valore: al modello si dicono SOLO i nomi, mai i valori. */
export const chiaviDisponibili = (p: Profilo): ChiaveProfilo[] => CHIAVI_PROFILO.filter((k) => !!p[k])

/** Riassunto della pagina per il modello: testo + elenco numerato degli elementi (senza valori dei campi sensibili). */
export function descriviPagina(p: { url: string; titolo: string; testo: string; elementi: { i: number; tag: string; tipo: string; etichetta: string; valore?: string; sensibile?: boolean; invia?: boolean }[] }): string {
  const righe = p.elementi.slice(0, 60).map((e) => `[${e.i}] ${e.tag}${e.tipo ? `(${e.tipo})` : ''} «${e.etichetta.slice(0, 60)}»${e.sensibile ? ' SENSIBILE' : ''}${e.invia ? ' INVIA' : ''}${e.valore && !e.sensibile ? ` = «${e.valore.slice(0, 40)}»` : ''}`)
  return `Pagina: ${p.titolo} (${p.url})\n\nTesto:\n${p.testo.slice(0, 3000)}\n\nElementi:\n${righe.join('\n')}`
}
