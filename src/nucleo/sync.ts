// Nucleo di Mono · sincronia.
// Un dispositivo scrive i suoi eventi in una coda locale e li spedisce al custode del registro (l'app sul Mac, oppure il nucleo
// da riga di comando); a ogni giro ritira quelli che gli mancano. Offline si continua a scrivere: la coda parte appena torna la rete.
import { validaEvento, nuovoId, daTenere, SOGLIA_COMPATTAZIONE, type Evento, type EventoN } from './registro.ts'

export interface Deposito { get(k: string): string | null; set(k: string, v: string): void; togli?(k: string): void }
/** Dove un dispositivo tiene il registro: a differenza del `Deposito` (stringhe, ~5 MB) scrive solo ciò che cambia, quindi regge anni di eventi (IndexedDB). */
export interface ArchivioLocale {
  carica(): Promise<{ eventi: unknown[]; coda: unknown[]; cursore: number | null }>
  /** Una sola scrittura atomica: eventi aggiunti, eventi tolti, coda e cursore. */
  salva(d: { aggiungi: Evento[]; togli: string[]; coda: Evento[]; cursore: number }): Promise<void>
}
export interface ConfigSync { base: string; codice?: string }
export interface StatoSync { collegato: boolean; errore: string; inCoda: number; ultimoGiro: number }

const K_EV = 'mono.nucleo.eventi.v1'
const K_CODA = 'mono.nucleo.coda.v1'
const K_CUR = 'mono.nucleo.cursore.v1'

type Fetch = (url: string, init?: RequestInit) => Promise<Response>

export interface Sincronia {
  tutti(): Evento[]
  /** Cresce a ogni cambio dell'insieme degli eventi (anche quando se ne tolgono): serve a chi ricalcola solo se è cambiato qualcosa. */
  versione(): number
  /** Si risolve quando l'archivio del dispositivo è stato letto e unito (subito, se non ce n'è uno). */
  pronta(): Promise<void>
  /** Scrive un evento (subito visibile, poi spedito). */
  scrivi(e: Omit<Evento, 'id' | 'ts' | 'disp'> & { ts?: number }): Evento
  /** Un giro: spedisce la coda e ritira il nuovo. */
  giro(): Promise<StatoSync>
  avvia(ms?: number): void
  ferma(): void
  imposta(c: ConfigSync | null): void
  stato(): StatoSync
  ascolta(f: () => void): () => void
}

function leggi<T>(d: Deposito, k: string, v: T): T { try { const g = d.get(k); return g ? (JSON.parse(g) as T) : v } catch { return v } }

export function creaSincronia(opz: { deposito: Deposito; dispositivo: string; config: ConfigSync | null; fetch?: Fetch; archivio?: ArchivioLocale | null; ora?: () => number }): Sincronia {
  const { deposito: dep, dispositivo } = opz
  const f: Fetch = opz.fetch ?? ((u, i) => fetch(u, i))
  const adesso = opz.ora ?? Date.now
  let config = opz.config
  const eventi = new Map<string, Evento>()
  for (const e of leggi<unknown[]>(dep, K_EV, [])) { const v = validaEvento(e); if (v) eventi.set(v.id, v) }
  let coda: Evento[] = []
  for (const e of leggi<unknown[]>(dep, K_CODA, [])) { const v = validaEvento(e); if (v) coda.push(v) }
  let cursore = leggi<number>(dep, K_CUR, 0)
  const st: StatoSync = { collegato: false, errore: '', inCoda: coda.length, ultimoGiro: 0 }
  const ascoltatori = new Set<() => void>()
  let inGiro: Promise<StatoSync> | null = null

  // Dove si scrive: con un archivio del dispositivo solo le differenze (eventi aggiunti/tolti, coda, cursore); senza, o se si rompe, tutto in un colpo nel deposito.
  const arch = opz.archivio ?? null
  let usaArch = !!arch
  let versione = 0
  let contaNuovi = 0
  const daAggiungere = new Map<string, Evento>()
  const daTogliere = new Set<string>()
  let catena: Promise<void> = Promise.resolve()
  const salvaDeposito = () => {
    try { dep.set(K_EV, JSON.stringify([...eventi.values()])); dep.set(K_CODA, JSON.stringify(coda)); dep.set(K_CUR, String(cursore)) } catch { /* archivio pieno o non disponibile: si resta in memoria */ }
  }
  const scriviArch = (): Promise<void> => {
    const d = { aggiungi: [...daAggiungere.values()], togli: [...daTogliere], coda: coda.slice(), cursore }
    daAggiungere.clear(); daTogliere.clear()
    return arch!.salva(d).catch(() => { usaArch = false; salvaDeposito() })   // l'archivio non risponde: si torna al deposito, che ha tutto in memoria
  }
  let pronta: Promise<void> = Promise.resolve()
  const salva = () => {
    if (!usaArch) { salvaDeposito(); return }
    catena = catena.then(async () => { await pronta; if (usaArch) await scriviArch() })
  }
  /** Toglie dal dispositivo gli eventi che non cambiano più nulla (stessa regola del custode). I numeri e il cursore non si toccano. */
  const compattaLocale = () => {
    contaNuovi = 0
    const tenuti = daTenere([...eventi.values()], adesso())
    if (tenuti.length === eventi.size) return
    const restano = new Set(tenuti.map((e) => e.id))
    for (const id of [...eventi.keys()]) if (!restano.has(id)) { eventi.delete(id); daAggiungere.delete(id); daTogliere.add(id) }
    versione++
  }
  /** Mette un evento nuovo nell'insieme (e nel prossimo salvataggio). Vero se non c'era. */
  const aggiungiLocale = (v: Evento): boolean => {
    if (eventi.has(v.id)) return false
    eventi.set(v.id, v); daAggiungere.set(v.id, v); daTogliere.delete(v.id); versione++; contaNuovi++
    return true
  }
  const avvisa = () => ascoltatori.forEach((a) => a())
  const intest = (): HeadersInit => (config?.codice ? { Authorization: `Bearer ${config.codice}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' })
  const url = (p: string) => `${(config?.base ?? '').replace(/\/+$/, '')}/mono/v1/${p}`

  const vieneDalDeposito = eventi.size > 0 || coda.length > 0 || cursore > 0
  if (arch) {
    pronta = arch.carica().then(async (c) => {
      let nuovi = false
      for (const x of c.eventi) { const v = validaEvento(x); if (v && !eventi.has(v.id)) { eventi.set(v.id, v); nuovi = true } }
      const inCoda = new Set(coda.map((e) => e.id))
      for (const x of c.coda) { const v = validaEvento(x); if (v && !inCoda.has(v.id)) { coda.push(v); inCoda.add(v.id) } }
      if (c.cursore !== null && c.cursore > cursore) cursore = c.cursore
      // la prima volta (o dopo un'interruzione) ciò che stava solo nel deposito passa nell'archivio, poi si libera il deposito
      if (vieneDalDeposito) {
        await arch.salva({ aggiungi: [...eventi.values()], togli: [], coda: coda.slice(), cursore })
        if (dep.togli) { dep.togli(K_EV); dep.togli(K_CODA); dep.togli(K_CUR) }
        daAggiungere.clear()
      }
      compattaLocale()
      if (daTogliere.size || daAggiungere.size) await scriviArch()
      st.inCoda = coda.length
      if (nuovi) versione++
      avvisa()
    }).catch(() => { usaArch = false; salvaDeposito() })
  }
  // ── rete ──
  // Due mestieri separati: spedire la coda (subito, appena si scrive) e ritirare il nuovo (a giri brevi, oppure con attesa lunga: la richiesta resta
  // aperta sul custode finché arriva un evento). Così scrivere non aspetta mai un'attesa in corso.
  let spedizione: Promise<void> | null = null
  async function spedisci(): Promise<void> {
    while (coda.length) {
      const invio = coda.slice(0, 200)
      const r = await f(url('eventi'), { method: 'POST', headers: intest(), body: JSON.stringify({ eventi: invio }) })
      if (r.status === 401 || r.status === 403) throw new Error('Codice non accettato.')
      if (!r.ok) throw new Error(`Errore del nucleo (${r.status}).`)
      const ids = new Set(invio.map((e) => e.id))
      coda = coda.filter((e) => !ids.has(e.id))
    }
  }
  const spedisciUna = () => (spedizione ??= spedisci().finally(() => { spedizione = null }))

  let lungaSupportata = true   // il custode risponde ad `attendi`? (uno vecchio la ignora: si torna ai giri a tempo)
  /** Ritira gli eventi nuovi. Con `attesa` (secondi) la prima richiesta può restare aperta finché c'è qualcosa. Vero se è arrivato qualcosa. */
  let ricevutiUltimo = 0   // quanti eventi ha portato l'ultimo ritiro (anche già noti, come i propri)
  async function ritira(attesa = 0, ctl?: AbortController): Promise<boolean> {
    let cambiato = false
    ricevutiUltimo = 0
    for (let i = 0; i < 20; i++) {
      const lunga = attesa > 0 && i === 0
      const scade = lunga && ctl ? setTimeout(() => { ctl.abort() }, (attesa + 10) * 1000) : null   // un collegamento morto (telefono tornato dal sonno) non resta appeso
      let r: Response
      try { r = await f(url(`eventi?dopo=${cursore}${lunga ? `&attendi=${attesa}` : ''}`), { headers: intest(), ...(ctl ? { signal: ctl.signal } : {}) }) } finally { if (scade) clearTimeout(scade) }
      if (r.status === 401 || r.status === 403) throw new Error('Codice non accettato.')
      if (!r.ok) throw new Error(`Errore del nucleo (${r.status}).`)
      const j = (await r.json()) as { eventi?: unknown[]; ultimo?: number; ancora?: boolean; totale?: number; lunga?: boolean }
      if (lunga) lungaSupportata = j.lunga === true
      // il custode ha meno eventi di quanti ne ho già ritirati: è stato azzerato o cambiato. Si riparte da zero e gli si rimanda tutto (per id, senza doppioni).
      if (typeof j.totale === 'number' && j.totale < cursore) { cursore = 0; coda = [...eventi.values()]; continue }
      ricevutiUltimo += (j.eventi ?? []).length
      for (const x of j.eventi ?? []) { const v = validaEvento(x); if (v && aggiungiLocale(v)) cambiato = true }
      if (typeof j.ultimo === 'number' && j.ultimo > cursore) cursore = j.ultimo
      if (!j.ancora) break
    }
    return cambiato
  }

  let fermataVolontaria = false
  /** Un passo di rete con il suo esito: stato del collegamento, compattazione, salvataggio, avviso. */
  async function passo(op: () => Promise<boolean>): Promise<StatoSync> {
    if (!config) { st.collegato = false; st.errore = ''; return st }
    try {
      await pronta
      const cambiato = await op()
      st.collegato = true; st.errore = ''
      if (contaNuovi >= SOGLIA_COMPATTAZIONE) compattaLocale()
      salva()
      if (cambiato) avvisa()
    } catch (e) {
      if ((e as Error).name === 'AbortError' && fermataVolontaria) { fermataVolontaria = false; return st }   // interrotto da noi (fine o cambio di nucleo): non è un errore
      st.collegato = false
      st.errore = (e as Error).name === 'AbortError' ? 'Nucleo non raggiungibile.' : (e as Error).message || 'Nucleo non raggiungibile.'
    }
    st.inCoda = coda.length; st.ultimoGiro = Date.now()
    avvisa()
    return st
  }
  const eseguiGiro = () => passo(async () => { await spedisciUna(); return ritira(0) })

  // ── ciclo ad attesa lunga ──
  let attivo = false
  let attesaLunga: AbortController | null = null
  let sonno: { t: ReturnType<typeof setTimeout>; fine: () => void } | null = null
  const dormi = (ms: number) => new Promise<void>((ok) => { const t = setTimeout(() => { sonno = null; ok() }, ms); sonno = { t, fine: () => { clearTimeout(t); sonno = null; ok() } } })
  async function ciclo(ms: number) {
    // un primo giro breve: lo stato del collegamento si sa subito, non dopo la prima attesa (fino a 25 s)
    if (config) await eseguiGiro()
    while (attivo) {
      if (!config) { await dormi(ms); continue }
      fermataVolontaria = false
      const ctl = attesaLunga = new AbortController()
      const t0 = Date.now()
      const e = await passo(async () => { await spedisciUna(); return ritira(lungaSupportata ? 25 : 0, ctl) })
      if (!attivo) break
      // se il custode non fa attese lunghe, o ha risposto subito senza novità, o c'è un errore: si aspetta il giro successivo come prima
      if (!lungaSupportata || !e.collegato || (ricevutiUltimo === 0 && Date.now() - t0 < 500)) await dormi(ms)
    }
  }

  return {
    tutti: () => [...eventi.values()],
    versione: () => versione,
    pronta: () => pronta,
    scrivi(e) {
      const ev: Evento = { ...e, id: nuovoId(), ts: e.ts ?? Date.now(), disp: dispositivo }
      const v = validaEvento(ev)
      if (!v) throw new Error('Evento non valido.')
      aggiungiLocale(v); coda.push(v); st.inCoda = coda.length
      if (contaNuovi >= SOGLIA_COMPATTAZIONE) compattaLocale()
      salva(); avvisa()
      // col ciclo ad attesa lunga attivo basta spedire: il custode sveglia anche la nostra attesa. Altrimenti un giro completo, come sempre.
      if (config) { if (attivo) void passo(async () => { await spedisciUna(); return false }); else void this.giro() }
      return v
    },
    giro() { return (inGiro ??= eseguiGiro().finally(() => { inGiro = null })) },
    avvia(ms = 1500) { if (attivo) return; attivo = true; void ciclo(ms) },
    ferma() { attivo = false; fermataVolontaria = true; attesaLunga?.abort(); sonno?.fine() },
    imposta(c) { config = c; if (!c) { st.collegato = false; st.errore = '' } if (attivo) { fermataVolontaria = true; attesaLunga?.abort(); sonno?.fine() } avvisa(); if (c) void this.giro() },
    stato: () => ({ ...st }),
    ascolta(a) { ascoltatori.add(a); return () => ascoltatori.delete(a) },
  }
}

export type { Evento, EventoN }
