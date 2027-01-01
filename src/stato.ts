// Stato condiviso del Workspace: un solo posto, usato da tutte le schermate.
import { sceltaValida, type SceltaLingua } from './i18n/lingua.ts'
import { leggiCodiceCollegamento } from './lib/codiceCollegamento.ts'
import { useSyncExternalStore } from 'react'
import { impostaPreferenze } from './lib/suoni.ts'
import { prova, type Messaggio } from './lib/hermes.ts'
import type { Sezione } from './lessico.ts'
import { normalizzaPermessi, type Permessi } from './lib/politica.ts'
import type { Richiesta, Registro } from './dati/esempio.ts'
import { caricaBracci, salvaBracci, normalizzaBracci, nuovoIdBraccio, type Braccio } from './bracci.ts'
import { storieDi, caricaViste, salvaViste, type Storia } from './storie.ts'
import { caricaProgetti, salvaProgetti, nuovoIdProgetto, nuovoIdLavoro, normalizzaProgetti, type ProgettoV, type LavoroV, type Categoria } from './progetti.ts'
import { impacchetta, ultimoRoster } from './nucleo/roster.ts'
import { carica as caricaMonos, salva as salvaMonos, importa, normalizza, nuovoId, type Monos } from './monos.ts'
import { modoOverlay, inviaNativo, inGuscio, type DatiNativi } from './nativo.ts'
import { creaSincronia, type ConfigSync } from './nucleo/sync.ts'
import { archivioIndexedDB } from './nucleo/archivioIdb.ts'
import { eliminaDalVault } from './lib/vault.ts'
import { marcaControllo, leggiControllo, bozzaRestituzione } from './lib/controllo.ts'
import { costruisciConversazioni, statoAgenti, lettiPerFilo, nuovoId as nuovoIdEvento, type Evento, type StatoAgente, type StatoDi, type EsitoStrumento, type ModoPassaggio } from './nucleo/registro.ts'

export interface Impostazioni {
  suoni: boolean; vibrazioni: boolean; volume: number; riduciMovimento: boolean
  url: string
  /** La chiave si tiene solo per la sessione, salvo scelta esplicita di ricordarla su questo dispositivo. */
  ricordaChiave: boolean
  /** Introduzione all'avvio (solo desktop). */
  introduzione: boolean
  /** Aspetto: chiaro di base (come l'Ufficio), scuro a scelta, o come il sistema. Sempre vetro morbido. */
  tema: 'chiaro' | 'scuro' | 'auto'
  /** Colore secondario di tutta l'app (accenti, capsule, bagliori). «argento» = i token del tema (argento in chiaro, bianco-argento in scuro). */
  secondario: 'argento' | 'viola' | 'oro' | 'azzurro' | 'bronzo' | 'rosso' | 'lime'
  /** Compagno 2D animato sul desktop: acceso o no, e quale MONOS (null = il primo). */
  compagno: boolean
  compagnoId: string | null
  /** Cosa sta sul desktop fuori dall'app: il compagno che cammina. */
  presenza: 'compagno'
  /** Leggere ad alta voce le risposte (le domande dettate ricevono comunque risposta a voce). */
  parlaRisposte: boolean
  /** Quando MONO chiede il permesso: chiave della regola → 'chiedi' o 'solo' (da solo). Mancante = come da politica. */
  permessi: Permessi
  /** Lingua dell'interfaccia: «sistema» segue quella del dispositivo (italiano, inglese, cinese, hindi, spagnolo, francese). */
  lingua: SceltaLingua
  /** Barra laterale ridotta alle sole icone (desktop). */
  barraRidotta: boolean
  /** Colonna di contesto a destra (desktop): spenta di base, per tenere la vista leggera. */
  colonnaDestra: boolean
  /** Come si chiama chi usa l'app: i MONOS lo chiamano per nome. Vuoto = non detto. */
  nomeUtente: string
  /** Tema musicale di sottofondo: parte con l'apertura dell'app, segue Suoni e Volume. */
  /** Musica di sottofondo dopo l'apertura: spenta di base (il motivo suona solo sotto il logo). */
  sottofondo: boolean
  /** Muoversi a tempo con la musica: ascolta il microfono solo per trovare il ritmo (non registra né invia). Spento di base. */
  ritmo: boolean
  /** Instradamento automatico dei modelli in chat: sceglie, tra quelli che hai già collegati, il più adatto al compito. Spento di base. */
  instradaModelli: boolean
  /** Accorcia i messaggi vecchi quando li rimanda al modello: meno token a ogni risposta (acceso di base). */
  risparmiaToken: boolean
  /** Traduce da solo nella tua lingua le descrizioni inglesi di plugin e skill, con il modello di un MONOS collegato (usa la sua chiave o il suo piano). Acceso di base. */
  traduciDescrizioni: boolean
}
export type StatoCollegamento = 'non_configurato' | 'in_prova' | 'collegato' | 'errore'

export interface Stato {
  sezione: Sezione
  impostazioni: Impostazioni
  chiave: string
  collegamento: { stato: StatoCollegamento; messaggio: string; modelli: string[] }
  richieste: Richiesta[]
  registro: Registro[]
  richiestaAperta: string | null
  monos: Monos[]
  /** I bracci robotici dell'Ufficio, creati qui. */
  bracci: Braccio[]
  /** I progetti veri: li vedono anche telefono e Ufficio. */
  progetti: ProgettoV[]
  /** Gli highlights di ciò che ogni MONOS ha finito nelle ultime 24 ore (anello sull'avatar). */
  storie: Record<string, Storia[]>
  storieViste: Record<string, number>
  visoreStorie: string | null
  /** 'nuovo' per crearne uno, l'id per modificarne uno, null chiuso. */
  editorBraccio: string | null
  /** Chat aperta: MONOS e, se serve, progetto. Una chat per ogni coppia MONOS + progetto («generale» senza progetto). */
  chat: { monosId: string; progettoId: string | null } | null
  progettoAperto: string | null
  /** 'nuovo' per crearne uno, l'id per modificarne uno, null chiuso. */
  editor: string | null
  conversazioni: Record<string, Messaggio[]>
  /** Ciò che hai già visto, per filo (sincronizzato tra i dispositivi): non torna nell'Inbox. */
  letti: Record<string, { verso: string; ts: number }>
  introVisibile: boolean
  /** Testo da portare nel campo della chat (es. dallo Studio): la chat lo prende una volta e lo svuota. */
  bozza: string
  /** Sincronia delle conversazioni con il nucleo (app Mac o nucleo da riga di comando). */
  /** Ultimo stato dichiarato di ogni MONOS (da tutti i dispositivi). Chi non ha dichiarato nulla non compare. */
  agenti: Record<string, StatoDi>
  sincronia: { attiva: boolean; collegato: boolean; errore: string; inCoda: number }
  /** Un solo istante per tutta la vista: ore e scadenze non si contraddicono. */
  adesso: number
}

const CH_IMP = 'mono.ws.impostazioni.v1'
const CH_KEY = 'mono.ws.chiave.v1'
const CH_CHAT = 'mono.ws.chat.v1'   // vecchio archivio delle chat: letto una volta sola e portato nel registro
const CH_SYNC = 'mono.ws.sync.v1'
const CH_DISP = 'mono.nucleo.disp.v1'

const base: Impostazioni = { suoni: true, vibrazioni: true, volume: 0.6, riduciMovimento: false, url: '', ricordaChiave: false, introduzione: false, tema: 'chiaro', secondario: 'argento', compagno: true, compagnoId: null, presenza: 'compagno', parlaRisposte: false, permessi: {}, barraRidotta: false, colonnaDestra: false, nomeUtente: '', sottofondo: false, ritmo: false, instradaModelli: false, risparmiaToken: true, traduciDescrizioni: true, lingua: 'sistema' }

function leggi<T>(k: string, d: T): T { try { const g = localStorage.getItem(k); return g ? (JSON.parse(g) as T) : d } catch { return d } }

const dalGuscio: DatiNativi = (typeof window !== 'undefined' && window.__monosIniziale) || {}

function caricaTutto() {
  const imp = { ...base, ...leggi<Partial<Impostazioni>>(CH_IMP, {}) }
  imp.permessi = normalizzaPermessi(imp.permessi)
  imp.lingua = sceltaValida(imp.lingua)
  imp.presenza = 'compagno'
  if ((imp.secondario as string) === 'auto') imp.secondario = 'argento'
  if ((imp.secondario as string) === 'lilla') imp.secondario = 'viola'
  if (!['argento', 'viola', 'oro', 'azzurro', 'bronzo', 'rosso', 'lime'].includes(imp.secondario)) imp.secondario = 'argento'
  // gli overlay non hanno un archivio loro: leggono ciò che il guscio ha salvato per l'app
  if (modoOverlay) {
    if (typeof dalGuscio.compagno === 'boolean') imp.compagno = dalGuscio.compagno
    if ('compagnoId' in dalGuscio) imp.compagnoId = dalGuscio.compagnoId ?? null
    if (typeof dalGuscio.parlaRisposte === 'boolean') imp.parlaRisposte = dalGuscio.parlaRisposte
  }
  let chiave = ''
  try { chiave = (imp.ricordaChiave ? localStorage.getItem(CH_KEY) : sessionStorage.getItem(CH_KEY)) ?? '' } catch { /* archivio non disponibile */ }
  return { imp, chiave }
}

export const chiaveChat = (monosId: string, progettoId: string | null) => `${monosId}|${progettoId ?? '-'}`

const deposito = { get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* archivio non disponibile */ } }, togli: (k: string) => { try { localStorage.removeItem(k) } catch { /* archivio non disponibile */ } } }

/** Nome di questo dispositivo nel registro: nato la prima volta e poi fisso. */
function dispositivo(): string {
  let d = deposito.get(CH_DISP)
  if (!d) { d = `d-${nuovoIdEvento().slice(0, 8)}`; deposito.set(CH_DISP, d) }
  return d
}

/** Dove sta il nucleo. Dentro l'app Mac (finestra, compagno) è la pagina stessa: stessa origine, niente codice.
 *  Un telefono apre l'indirizzo dell'app Mac con ?codice=…: lo ricorda. Altrove si imposta a mano in Impostazioni. */
function configSincronia(): ConfigSync | null {
  if (typeof location === 'undefined') return null
  const coll = new URLSearchParams(location.search).get('collega')   // dal QR: l'app Android riceve monos://collega?c=… e apre la pagina con questo parametro
  const dalCodice = coll ? leggiCodiceCollegamento(`MONOS:${coll}`) : null
  if (coll) {
    if (dalCodice) deposito.set(CH_SYNC, JSON.stringify(dalCodice))
    const u = new URL(location.href); u.searchParams.delete('collega'); history.replaceState(null, '', u.pathname + u.search + u.hash)
  }
  const q = new URLSearchParams(location.search).get('codice')
  if (q) {
    deposito.set(CH_SYNC, JSON.stringify({ base: location.origin, codice: q }))
    const u = new URL(location.href); u.searchParams.delete('codice'); history.replaceState(null, '', u.pathname + u.search + u.hash)
  }
  const salvato = leggi<ConfigSync | null>(CH_SYNC, null)
  if (salvato?.base) return salvato
  if (inGuscio() || modoOverlay) return { base: location.origin }
  return null
}

const sync = creaSincronia({ deposito, dispositivo: dispositivo(), config: configSincronia(), archivio: archivioIndexedDB() })
// Le chat di prima (archivio locale) entrano nel registro una volta sola, poi quel vecchio archivio si toglie.
;(() => {
  const vecchie = leggi<Record<string, Messaggio[]>>(CH_CHAT, {})
  const chiavi = Object.keys(vecchie)
  if (!chiavi.length) return
  let t = Date.now() - 86_400_000
  for (const k of chiavi) for (const m of vecchie[k] ?? []) { if (m?.testo && (m.ruolo === 'utente' || m.ruolo === 'monos')) sync.scrivi({ tipo: 'msg', filo: k, ruolo: m.ruolo, testo: m.testo, ts: t++ }) }
  try { localStorage.removeItem(CH_CHAT) } catch { /* archivio non disponibile */ }
})()
const statoSync = () => { const s = sync.stato(); return { attiva: !!configSincronia(), collegato: s.collegato, errore: s.errore, inCoda: s.inCoda } }

const iniziale = caricaTutto()
const adesso0 = Date.now()
const desktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)').matches
const sistemaRiduci = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

let stato: Stato = {
  sezione: 'oggi',
  impostazioni: iniziale.imp,
  chiave: iniziale.chiave,
  collegamento: { stato: 'non_configurato', messaggio: 'Nessun server configurato.', modelli: [] },
  richieste: [],
  registro: [],
  richiestaAperta: null,
  monos: (modoOverlay && modoOverlay !== 'bolla') ? normalizza(dalGuscio.monos) : (() => { const l = caricaMonos(); return l.length ? l : normalizza(dalGuscio.monos) })(),
  bracci: modoOverlay ? [] : caricaBracci(),
  progetti: modoOverlay ? [] : caricaProgetti(),
  storie: {},
  storieViste: caricaViste(),
  visoreStorie: null,
  editorBraccio: null,
  chat: null,
  progettoAperto: null,
  editor: null,
  conversazioni: costruisciConversazioni(sync.tutti()),
  letti: lettiPerFilo(sync.tutti()),
  agenti: statoAgenti(sync.tutti()),
  sincronia: statoSync(),
  bozza: '',
  introVisibile: false,
  adesso: adesso0,
}
impostaPreferenze({ suoni: stato.impostazioni.suoni, vibrazioni: stato.impostazioni.vibrazioni, volume: stato.impostazioni.volume })

/** Applica il tema alla pagina. Chiamata all'avvio e a ogni cambio (anche del sistema, se «auto»). */
export function applicaTema(t: Impostazioni['tema']) {
  const scuro = t === 'scuro' || (t === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.tema = scuro ? 'scuro' : 'chiaro'
}
/** Applica il colore secondario scelto. «argento» non scrive nulla: decidono i token del tema. */
export function applicaSecondario(c: Impostazioni['secondario']) {
  if (c === 'argento') delete document.documentElement.dataset.sec
  else document.documentElement.dataset.sec = c
}
if (typeof document !== 'undefined') { applicaTema(stato.impostazioni.tema); applicaSecondario(stato.impostazioni.secondario) }

const ascoltatori = new Set<() => void>()
function imposta(parziale: Partial<Stato>) {
  stato = { ...stato, ...parziale }
  // cambiano i MONOS o i progetti: cambiano anche le storie (i lavori finiti)
  if (!modoOverlay && !('storie' in parziale) && ('monos' in parziale || 'progetti' in parziale)) stato = { ...stato, storie: calcolaStorie() }
  ascoltatori.forEach((f) => f())
}

/** Dice al guscio quali sono i MONOS dell'app, così gli overlay mostrano gli stessi (il guscio li salva in un file). */
function pubblica() {
  if (modoOverlay) return
  inviaNativo({ t: 'monos', monos: stato.monos, bracci: stato.bracci, compagno: stato.impostazioni.compagno, compagnoId: stato.impostazioni.compagnoId, presenza: stato.impostazioni.presenza, parlaRisposte: stato.impostazioni.parlaRisposte, tema: stato.impostazioni.tema, introduzione: stato.impostazioni.introduzione })
}
if (typeof window !== 'undefined') {
  // il guscio avvisa quando i dati cambiano (solo gli overlay li applicano: l'app è la fonte)
  window.__monosDati = (d) => {
    // nell'app: dal menu del guscio si può accendere/spegnere il compagno; lo ricordiamo nelle impostazioni
    if (!modoOverlay) { if (typeof d.compagno === 'boolean' && d.compagno !== stato.impostazioni.compagno) azioni.impostazioni({ compagno: d.compagno }); return }
    imposta({ monos: normalizza(d.monos), impostazioni: { ...stato.impostazioni, compagno: typeof d.compagno === 'boolean' ? d.compagno : stato.impostazioni.compagno, compagnoId: 'compagnoId' in d ? (d.compagnoId ?? null) : stato.impostazioni.compagnoId, presenza: 'compagno', parlaRisposte: typeof d.parlaRisposte === 'boolean' ? d.parlaRisposte : stato.impostazioni.parlaRisposte } })
  }
  setTimeout(pubblica, 0)
}
// Ogni novità del registro (dall'app, dal compagno, dal telefono) rinfresca le conversazioni di tutte le viste
// L'elenco dei MONOS e dei bracci viaggia nel registro: l'ultimo scritto da un dispositivo vale per tutti (desktop, telefono, Ufficio).
const CH_ROSTER_TS = 'mono.roster.ts.v1'
let tsRoster = Number(deposito.get(CH_ROSTER_TS) ?? 0) || 0
let rosterIniziale = false
function scriviRoster() {
  if (modoOverlay) return
  try { const e = sync.scrivi({ tipo: 'roster', filo: 'roster', testo: impacchetta({ monos: stato.monos, bracci: stato.bracci, progetti: stato.progetti }) }); tsRoster = e.ts; deposito.set(CH_ROSTER_TS, String(tsRoster)) } catch { /* elenco troppo grande o non valido: resta solo qui */ }
}
function applicaRoster() {
  if (modoOverlay) return
  const u = ultimoRoster(sync.tutti())
  if (u && u.ts > tsRoster) {
    // un altro dispositivo ha cambiato l'elenco dopo di noi: lo adottiamo
    tsRoster = u.ts; deposito.set(CH_ROSTER_TS, String(tsRoster))
    salvaMonos(u.roster.monos); salvaBracci(u.roster.bracci); salvaProgetti(u.roster.progetti)
    imposta({ monos: u.roster.monos, bracci: u.roster.bracci, progetti: u.roster.progetti })
    pubblica()
  } else if (!u && !rosterIniziale && sync.stato().collegato && (stato.monos.length || stato.bracci.length || stato.progetti.length)) {
    rosterIniziale = true; scriviRoster()   // il nucleo non ha ancora un elenco: gli diamo il nostro
  }
}
/** Rifà le storie dagli eventi e dai lavori finiti. Solo ciò che è davvero successo nelle ultime 24 ore. */
function calcolaStorie(): Record<string, Storia[]> {
  const ev = Array.from(sync.tutti())
  const nomi = (id: string) => stato.monos.find((m) => m.id === id)?.nome ?? stato.bracci.find((b) => b.id === id)?.nome ?? 'un altro MONOS'
  const out: Record<string, Storia[]> = {}
  for (const m of stato.monos) { const s = storieDi(ev, stato.progetti, m, nomi, Date.now()); if (s.length) out[m.id] = s }
  return out
}
/** Gli eventi NUOVI del registro (non lo storico che c'era all'avvio): serve a chi reagisce a ciò che accade ora, come il compagno. */
const visti = new Set<string>(sync.tutti().map((e) => e.id))
const ascoltatoriEventi = new Set<(nuovi: Evento[]) => void>()
sync.ascolta(() => { const nuovi = sync.tutti().filter((e) => !visti.has(e.id)); if (!nuovi.length) return; nuovi.forEach((e) => visti.add(e.id)); ascoltatoriEventi.forEach((f) => f(nuovi)) })
export function ascoltaEventi(f: (nuovi: Evento[]) => void): () => void { ascoltatoriEventi.add(f); return () => ascoltatoriEventi.delete(f) }
// Il giro di sincronia avvisa ogni 1,5 s anche quando non è cambiato nulla: si ricalcola (e si ridisegna) solo se sono arrivati eventi
// o se è cambiato lo stato del collegamento. La versione cresce a ogni evento aggiunto o tolto (la compattazione ne toglie: non basta più contarli).
let firmaRegistro = ''
sync.ascolta(() => {
  const ev = sync.tutti(), s = statoSync()
  const fEv = `${sync.versione()}#`, firma = `${fEv}${s.attiva}|${s.collegato}|${s.errore}|${s.inCoda}`
  if (firma === firmaRegistro) return
  const soloCollegamento = firmaRegistro.startsWith(fEv)
  firmaRegistro = firma
  if (soloCollegamento) imposta({ sincronia: s })
  else imposta({ conversazioni: costruisciConversazioni(ev), agenti: statoAgenti(ev), letti: lettiPerFilo(ev), sincronia: s, ...(modoOverlay ? {} : { storie: calcolaStorie() }) })
  applicaRoster()
})
if (!modoOverlay) stato = { ...stato, storie: calcolaStorie() }
if (typeof window !== 'undefined') {
  sync.avvia(1500)
  setInterval(() => imposta({ storie: calcolaStorie() }), 60_000)   // una storia scade dopo 24 ore
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void sync.giro() })
}
/** Lo stato adesso, fuori da React (per l'avvio). */
/** Indirizzo e codice con cui questo dispositivo è collegato al Mac (per verificarlo), se c'è. */
export const collegamentoSalvato = (): { base: string; codice: string } | null => { const c = leggi<{ base?: string; codice?: string } | null>(CH_SYNC, null); return c?.base && c.codice ? { base: c.base, codice: c.codice } : null }
export const leggiStato = (): Stato => stato
export function ascoltaStato(f: () => void): () => void { ascoltatori.add(f); return () => { ascoltatori.delete(f) } }
export function useStato(): Stato { return useSyncExternalStore((f) => { ascoltatori.add(f); return () => ascoltatori.delete(f) }, () => stato) }

export const azioni = {
  vai(sezione: Sezione) { imposta({ sezione, chat: sezione === 'chat' ? stato.chat : null, progettoAperto: sezione === 'progetti' ? stato.progettoAperto : null }) },
  apriRichiesta(id: string | null) { imposta({ richiestaAperta: id }) },
  aggiornaOra() { imposta({ adesso: Date.now() }) },
  chiudiIntro() { imposta({ introVisibile: false }) },
  mostraIntro() { imposta({ introVisibile: true }) },

  apriChat(monosId: string | null, progettoId: string | null = null) {
    imposta({ sezione: 'chat', chat: monosId ? { monosId, progettoId } : null, progettoAperto: null })
  },
  /** Apre la chat di un MONOS con un testo già scritto nel campo (non lo invia). */
  chatConBozza(monosId: string, testo: string) { imposta({ sezione: 'chat', chat: { monosId, progettoId: null }, progettoAperto: null, bozza: testo }) },
  /** Mette un testo nel campo della chat senza cambiare schermata (la chat dello Studio sta nel suo widget). */
  scriviBozza(testo: string) { imposta({ bozza: testo }) },
  prendiBozza(): string { const b = stato.bozza; if (b) imposta({ bozza: '' }); return b },
  apriProgetto(id: string | null) { imposta({ sezione: 'progetti', progettoAperto: id, chat: null }) },
  /** Crea un progetto vero: compare sul telefono, nella Project Wall e (quando è finito) nella Galleria dell'Ufficio. */
  creaProgetto(nome: string, categoria: Categoria): string | null {
    const n = nome.trim()
    if (!n) return null
    const id = nuovoIdProgetto()
    const lista = normalizzaProgetti([...stato.progetti, { id, nome: n, categoria, lavori: [], creato: Date.now() }])
    if (!lista.some((p) => p.id === id)) return null
    salvaProgetti(lista); imposta({ progetti: lista }); scriviRoster()
    return id
  },
  eliminaProgetto(id: string) {
    const lista = stato.progetti.filter((p) => p.id !== id)
    salvaProgetti(lista)
    imposta({ progetti: lista, progettoAperto: stato.progettoAperto === id ? null : stato.progettoAperto, chat: stato.chat?.progettoId === id ? { ...stato.chat, progettoId: null } : stato.chat })
    scriviRoster()
  },
  aggiungiLavoro(progettoId: string, l: Pick<LavoroV, 'nome' | 'chi' | 'priorita' | 'tipo'>) {
    const lista = normalizzaProgetti(stato.progetti.map((p) => (p.id === progettoId
      ? { ...p, lavori: [...p.lavori, { ...l, id: nuovoIdLavoro(), stato: 'da_fare', dopo: [] }] } : p)))
    salvaProgetti(lista); imposta({ progetti: lista }); scriviRoster()
  },
  cambiaLavoro(progettoId: string, lavoroId: string, patch: Partial<Pick<LavoroV, 'stato' | 'chi' | 'priorita' | 'dopo'>>) {
    const lista = normalizzaProgetti(stato.progetti.map((p) => (p.id !== progettoId ? p : {
      ...p, lavori: p.lavori.map((l) => {
        if (l.id !== lavoroId) return l
        const nuovo = { ...l, ...patch }
        return patch.stato && patch.stato !== l.stato ? { ...nuovo, fattoIl: patch.stato === 'fatto' ? Date.now() : undefined } : nuovo
      }),
    })))
    salvaProgetti(lista); imposta({ progetti: lista }); scriviRoster()
  },
  eliminaLavoro(progettoId: string, lavoroId: string) {
    const lista = normalizzaProgetti(stato.progetti.map((p) => (p.id !== progettoId ? p : { ...p, lavori: p.lavori.filter((l) => l.id !== lavoroId) })))
    salvaProgetti(lista); imposta({ progetti: lista }); scriviRoster()
  },
  apriEditor(id: string | null) { imposta({ editor: id }) },
  apriEditorBraccio(id: string | null) { imposta({ editorBraccio: id }) },
  salvaBraccio(b: Omit<Braccio, 'id'> & { id?: string }): string {
    const id = b.id ?? nuovoIdBraccio()
    const [voce] = normalizzaBracci([{ ...b, id }])
    if (!voce) return id
    const lista = stato.bracci.some((x) => x.id === id) ? stato.bracci.map((x) => (x.id === id ? voce : x)) : [...stato.bracci, voce]
    const ok = normalizzaBracci(lista)
    salvaBracci(ok)
    imposta({ bracci: ok, editorBraccio: null })
    scriviRoster()
    return id
  },
  eliminaBraccio(id: string) {
    const lista = stato.bracci.filter((x) => x.id !== id)
    salvaBracci(lista)
    imposta({ bracci: lista, editorBraccio: null })
    scriviRoster()
  },

  salvaMonos(m: Omit<Monos, 'id'> & { id?: string }): string {
    const id = m.id ?? nuovoId()
    const voce: Monos = { ...m, id }
    const lista = stato.monos.some((x) => x.id === id) ? stato.monos.map((x) => (x.id === id ? voce : x)) : [...stato.monos, voce]
    salvaMonos(lista)
    imposta({ monos: lista, editor: null })
    pubblica(); scriviRoster()
    return id
  },
  eliminaMonos(id: string) {
    void eliminaDalVault(id)   // la credenziale se ne va con il MONOS
    const lista = stato.monos.filter((x) => x.id !== id)
    salvaMonos(lista)
    sync.scrivi({ tipo: 'filo.cancella', filo: `${id}|*` })
    // un braccio che serviva questo MONOS torna al motore di MONO
    const bracci = stato.bracci.map((b) => (b.guidatoDa === id ? { ...b, decisore: 'motore' as const, guidatoDa: undefined } : b))
    salvaBracci(bracci)
    imposta({ monos: lista, bracci, editor: null, chat: stato.chat?.monosId === id ? null : stato.chat })
    pubblica(); scriviRoster()
  },
  importaMonos(testo: string): { ok: true; n: number } | { ok: false; motivo: string } {
    const r = importa(testo)
    if (!r.ok) return r
    const noti = new Set(stato.monos.map((m) => m.id))
    const nuovi = r.monos.filter((m) => !noti.has(m.id))
    const lista = [...stato.monos, ...nuovi]
    salvaMonos(lista)
    imposta({ monos: lista })
    pubblica(); scriviRoster()
    return { ok: true, n: nuovi.length }
  },
  /** Aggiunge un messaggio al filo: subito visibile qui, poi sugli altri dispositivi (app, compagno, telefono, Ufficio). */
  aggiungiMessaggio(chiave: string, ruolo: Messaggio['ruolo'], testo: string): string | null {
    if (!testo) return null
    return sync.scrivi({ tipo: 'msg', filo: chiave, ruolo, testo }).id
  },
  /** Reagisce a un messaggio con un'emoji (o una faccina MONOS). Stessa emoji di nuovo = la toglie. `chi` è chi reagisce. */
  reagisci(chiave: string, messaggioId: string, chi: Messaggio['ruolo'], emoji: string) {
    const attuale = stato.conversazioni[chiave]?.find((m) => m.id === messaggioId)?.reazioni?.[chi]
    sync.scrivi({ tipo: 'reazione', filo: chiave, ruolo: chi, verso: messaggioId, testo: attuale === emoji ? '-' : emoji })
  },
  apriStorie(monosId: string | null) {
    if (monosId && !stato.storie[monosId]?.length) return
    imposta({ visoreStorie: monosId })
  },
  /** Le storie di un MONOS sono state guardate: l'anello si spegne finché non ne arriva una nuova. */
  vediStorie(monosId: string) {
    const ultima = stato.storie[monosId]?.at(-1)?.ts
    if (!ultima || (stato.storieViste[monosId] ?? 0) >= ultima) return
    const v = { ...stato.storieViste, [monosId]: ultima }
    salvaViste(v); imposta({ storieViste: v })
  },
  /** Dichiara cosa sta facendo un MONOS (visibile su tutti i dispositivi). Solo fatti: «lavora» mentre risponde davvero. */
  /** Segna come visto ciò che è nel filo di un MONOS (messaggi e novità): lo scrive nel registro, quindi vale su tutti i dispositivi. Non scrive se non c'è nulla di nuovo. */
  segnaLetto(monosId: string, progettoId: string | null = null) {
    const k = chiaveChat(monosId, progettoId)
    const ultimo = stato.conversazioni[k]?.at(-1)
    if (ultimo?.ruolo === 'monos' && ultimo.id && stato.letti[k]?.verso !== ultimo.id) sync.scrivi({ tipo: 'letto', filo: k, verso: ultimo.id })
    const a = stato.agenti[monosId]
    if (a?.stato === 'attende' && (stato.letti[monosId]?.ts ?? 0) < a.ts) sync.scrivi({ tipo: 'letto', filo: monosId, verso: '*' })
  },
  statoAgente(monosId: string, st: StatoAgente, compito?: string) {
    sync.scrivi({ tipo: 'agente.stato', filo: monosId, stato: st, ...(compito ? { testo: compito } : {}) })
  },
  /** Prendi il controllo: il MONOS smette di agire da solo e aspetta («Tuo il controllo»). Il segnale è il suo stato dichiarato, quindi lo vedono l'Ufficio e gli altri dispositivi. */
  prendiControllo(monosId: string) {
    const s = stato.agenti[monosId]
    if (s && s.stato === 'ascolta' && leggiControllo(s.compito)) return
    sync.scrivi({ tipo: 'agente.stato', filo: monosId, stato: 'ascolta', testo: marcaControllo(s) })
  },
  /** Restituisce il controllo al MONOS dopo un tuo intervento: torna allo stato di prima (finito/errore → libero) e ti dà la bozza da mandargli in chat, che invii tu. Se il controllo non era tuo, non fa nulla. */
  restituisciControllo(monosId: string, nota = ''): string {
    const s = stato.agenti[monosId]
    const c = s && s.stato === 'ascolta' ? leggiControllo(s.compito) : null
    if (!c) return ''
    const torna: StatoAgente = c.prima === 'finito' || c.prima === 'errore' ? 'libero' : c.prima
    sync.scrivi({ tipo: 'agente.stato', filo: monosId, stato: torna, ...(c.compito ? { testo: c.compito } : {}) })
    return bozzaRestituzione(nota, c.compito)
  },
  /** Uno strumento usato da un MONOS: `avvio`, poi `ok` o `errore`. L'Ufficio lo mostra solo se è davvero successo. */
  strumento(monosId: string, nome: string, esito: EsitoStrumento) {
    if (nome.trim()) sync.scrivi({ tipo: 'agente.strumento', filo: monosId, testo: nome.slice(0, 200), esito })
  },
  /** Un MONOS coinvolge un altro: delega, consegna, chiede aiuto o una revisione. */
  passa(da: string, verso: string, modo: ModoPassaggio, cosa?: string) {
    if (da !== verso) sync.scrivi({ tipo: 'agente.passa', filo: da, verso, modo, ...(cosa ? { testo: cosa.slice(0, 200) } : {}) })
  },
  /** Collega questo dispositivo a un nucleo (indirizzo + codice), o lo scollega con `null`. */
  collegaNucleo(c: ConfigSync | null) {
    if (c) deposito.set(CH_SYNC, JSON.stringify(c)); else { try { localStorage.removeItem(CH_SYNC) } catch { /* archivio non disponibile */ } }
    sync.imposta(c ?? ((inGuscio() || modoOverlay) ? { base: location.origin } : null))
    imposta({ sincronia: statoSync() })
  },

  impostazioni(p: Partial<Impostazioni>) {
    const imp = { ...stato.impostazioni, ...p }
    impostaPreferenze({ suoni: imp.suoni, vibrazioni: imp.vibrazioni, volume: imp.volume })
    try {
      localStorage.setItem(CH_IMP, JSON.stringify(imp))
      if ('ricordaChiave' in p) {
        if (imp.ricordaChiave) { localStorage.setItem(CH_KEY, stato.chiave); sessionStorage.removeItem(CH_KEY) }
        else { sessionStorage.setItem(CH_KEY, stato.chiave); localStorage.removeItem(CH_KEY) }
      }
    } catch { /* archivio non disponibile */ }
    if ('tema' in p) applicaTema(imp.tema)
    if ('secondario' in p) applicaSecondario(imp.secondario)
    imposta({ impostazioni: imp })
    if ('compagno' in p || 'compagnoId' in p || 'tema' in p || 'presenza' in p || 'parlaRisposte' in p) pubblica()
  },
  chiave(chiave: string) {
    try { if (stato.impostazioni.ricordaChiave) localStorage.setItem(CH_KEY, chiave); else sessionStorage.setItem(CH_KEY, chiave) } catch { /* archivio non disponibile */ }
    imposta({ chiave })
  },
  async provaCollegamento() {
    imposta({ collegamento: { stato: 'in_prova', messaggio: 'Provo…', modelli: [] } })
    const r = await prova(stato.impostazioni.url, stato.chiave)
    imposta({
      collegamento: r.ok
        ? { stato: 'collegato', messaggio: r.modelli.length ? `Collegato · ${r.modelli.length} modelli` : 'Collegato', modelli: r.modelli }
        : { stato: 'errore', messaggio: r.motivo, modelli: [] },
    })
    return r.ok
  },
  decidi(id: string, consenso: boolean) {
    const r = stato.richieste.find((x) => x.id === id)
    if (!r) return
    const voce: Registro = { id: `reg-${id}`, testo: `${consenso ? 'Consentito' : 'Rifiutato'}: ${r.cosa}`, quando: Date.now() }
    imposta({ richieste: stato.richieste.filter((x) => x.id !== id), registro: [voce, ...stato.registro], richiestaAperta: null })
  },
}
