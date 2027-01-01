// Vault di Mono · lato pagina.
// Le credenziali (chiavi API, accesso ChatGPT) stanno nel Portachiavi del Mac, gestite dall'app: qui arrivano solo i NOMI delle voci
// (servizio, etichetta, stato), mai il segreto. Per usarle la pagina chiede all'app di fare la chiamata (`provider.invia`, tipo «vault»).
// Gli agenti non hanno una strada per leggere un segreto: possono solo far partire una chiamata attraverso una voce che esiste.
// Limite onesto: un programma ostile già in esecuzione sul Mac può falsificare l'origine e usare le voci; il Vault protegge da pagine web e da
// chiamate casuali, non da un malware locale.
import { inGuscio, modoOverlay } from '../nativo.ts'
import type { Via } from './provider.ts'

export interface Ponte { base: string; codice?: string }
export interface VoceVault {
  id: string
  tipo: 'chiave' | 'abbonamento'
  servizio: string
  etichetta: string
  base: string
  account?: string
  stato: string
  creato: number
}

const CH_SYNC = 'mono.ws.sync.v1'

/** Dove sta l'app Mac: la pagina stessa dentro l'app, oppure l'indirizzo con codice che il telefono/browser ha ricordato. Altrimenti null. */
export function ponteMac(): Ponte | null {
  if (typeof location === 'undefined') return null
  try {
    if (inGuscio() || modoOverlay) return { base: location.origin }
    const j = JSON.parse(localStorage.getItem(CH_SYNC) ?? 'null') as Ponte | null
    return j?.base ? { base: j.base, codice: j.codice } : null
  } catch { return null }
}

const intest = (p: Ponte): Record<string, string> => ({ 'Content-Type': 'application/json', ...(p.codice ? { Authorization: `Bearer ${p.codice}` } : {}) })
const url = (p: Ponte, r: string) => `${p.base.replace(/\/+$/, '')}/mono/v1/${r}`

export const viaVault = (p: Ponte, id: string): Via => ({ tipo: 'vault', ponte: p.base, codice: p.codice, id })
export const viaProgramma = (p: Ponte, id: string): Via => ({ tipo: 'programma', ponte: p.base, codice: p.codice, id })

// ───────── Elenco in memoria (solo nomi) ─────────
let voci: VoceVault[] = []
let portachiavi = false
let raggiungibile = false
const ascoltatori = new Set<() => void>()
const avvisa = () => ascoltatori.forEach((a) => a())
export const ascoltaVault = (f: () => void): (() => void) => { ascoltatori.add(f); return () => { ascoltatori.delete(f) } }
export const vociVault = (): VoceVault[] => voci
export const voceVault = (id: string): VoceVault | undefined => voci.find((v) => v.id === id)
export const vaultHa = (id: string): boolean => voci.some((v) => v.id === id && v.stato === 'ok')
/** `raggiungibile`: l'app Mac risponde. `portachiavi`: il Portachiavi è usabile (senza, le voci vivono solo finché l'app è aperta). */
export const statoVault = () => ({ raggiungibile, portachiavi, voci })

export async function aggiornaVault(): Promise<boolean> {
  const p = ponteMac()
  if (!p) { if (raggiungibile || voci.length) { raggiungibile = false; voci = []; avvisa() } return false }
  try {
    const r = await fetch(url(p, 'vault'), { headers: intest(p) })
    if (!r.ok) throw new Error(String(r.status))
    const j = (await r.json()) as { voci?: VoceVault[]; portachiavi?: boolean }
    voci = Array.isArray(j.voci) ? j.voci.filter((v) => v && typeof v.id === 'string') : []
    portachiavi = j.portachiavi !== false
    raggiungibile = true
  } catch { raggiungibile = false; voci = [] }
  avvisa()
  return raggiungibile
}

export type Esito<T = object> = ({ ok: true } & T) | { ok: false; motivo: string }

async function post(p: Ponte, r: string, corpo: unknown): Promise<{ stato: number; j: Record<string, unknown> }> {
  const x = await fetch(url(p, r), { method: 'POST', headers: intest(p), body: JSON.stringify(corpo) })
  let j: Record<string, unknown> = {}
  try { j = (await x.json()) as Record<string, unknown> } catch { /* corpo vuoto */ }
  return { stato: x.status, j }
}

const motivoPonte = (stato: number, j: Record<string, unknown>) =>
  stato === 403 || stato === 401 ? 'L’app Mac non riconosce questa pagina: apri Mono dall’app o inserisci il codice in Impostazioni → Collegamento al PC.'
    : typeof j.errore === 'string' && j.errore !== 'json' ? String(j.errore) : `L’app Mac ha risposto con errore ${stato}.`

/** Mette una chiave nel Vault. `base` serve solo per «Altro servizio» e per i server tuoi: per i servizi noti la fissa l'app. */
export async function salvaNelVault(id: string, servizio: string, valore: string, opz: { base?: string; etichetta?: string } = {}): Promise<Esito> {
  const p = ponteMac()
  if (!p) return { ok: false, motivo: 'Il Vault è sull’app Mac, che qui non è collegata.' }
  try {
    const { stato, j } = await post(p, 'vault/salva', { id, servizio, valore, ...(opz.base ? { base: opz.base } : {}), ...(opz.etichetta ? { etichetta: opz.etichetta } : {}) })
    if (stato !== 200) return { ok: false, motivo: motivoPonte(stato, j) }
    await aggiornaVault()
    return { ok: true }
  } catch { return { ok: false, motivo: 'Impossibile raggiungere l’app sul Mac. Controlla che sia aperta.' } }
}

export async function eliminaDalVault(id: string): Promise<void> {
  const p = ponteMac()
  if (!p) return
  try { await post(p, 'vault/elimina', { id }); await aggiornaVault() } catch { /* app non raggiungibile: la voce resterà finché non la tolgono dall'app */ }
}

/** Avvia «Accedi con ChatGPT» (flusso aperto di OpenAI per le app): l'app apre il browser; poi si chiede lo stato finché non è fatto. */
export async function accediChatGPT(id: string): Promise<Esito<{ url: string; aperto: boolean }>> {
  const p = ponteMac()
  if (!p) return { ok: false, motivo: 'L’accesso con ChatGPT passa dall’app Mac, che qui non è collegata.' }
  try {
    const { stato, j } = await post(p, 'vault/accedi', { id, servizio: 'chatgpt' })
    if (stato !== 200 || typeof j.url !== 'string') return { ok: false, motivo: motivoPonte(stato, j) }
    return { ok: true, url: j.url, aperto: j.aperto === true }
  } catch { return { ok: false, motivo: 'Impossibile raggiungere l’app sul Mac. Controlla che sia aperta.' } }
}

export async function statoAccessoVault(id: string): Promise<{ stato: 'attesa' | 'ok' | 'errore' | 'nessuno'; account?: string; motivo?: string }> {
  const p = ponteMac()
  if (!p) return { stato: 'errore', motivo: 'App Mac non collegata.' }
  try {
    const r = await fetch(url(p, `vault/accesso?id=${encodeURIComponent(id)}`), { headers: intest(p) })
    const j = (await r.json()) as { stato?: string; account?: string; motivo?: string }
    const s = j.stato === 'ok' || j.stato === 'attesa' || j.stato === 'errore' ? j.stato : 'nessuno'
    if (s === 'ok') await aggiornaVault()
    return { stato: s, account: j.account, motivo: j.motivo }
  } catch { return { stato: 'errore', motivo: 'Impossibile raggiungere l’app sul Mac.' } }
}
