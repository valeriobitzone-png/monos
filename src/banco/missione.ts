/**
 * Missione agentica: un Mono (con la sua scheda agente) riceve un compito, l'hub verifica il permesso, lo strumento
 * viene eseguito DAVVERO e il risultato resta con una prova (impronta + sintesi). Lo stato si salva a ogni passo,
 * così una ripresa dopo un'interruzione non rifà un'azione già avvenuta.
 *
 * Onestà: la «scheda agente» qui è un riepilogo locale di cosa il Mono può fare (ruolo + permessi dell'hub), non un
 * protocollo di rete tra agenti. Chi chiama fornisce `esegui` (l'azione vera) e, se può, `riconcilia` (controlla se
 * l'effetto esterno c'è già).
 */
import type { Hub, Chi } from './hub.ts'

export interface SchedaAgente { versione: 1; id: string; nome: string; ruolo: string; capacita: { connettore: string; operazione: string }[] }
export interface Compito { connettore: string; operazione: string; ingresso: { nome: string; impronta: string } }
export type StatoMissione = 'creata' | 'in-esecuzione' | 'completata' | 'fallita' | 'rifiutata' | 'da-verificare'
export interface Prova { ts: number; tipo: 'creata' | 'rifiutata' | 'avviata' | 'eseguita' | 'riconciliata' | 'fallita' | 'ripresa'; nota?: string }
export interface Missione { id: string; scheda: SchedaAgente; compito: Compito; stato: StatoMissione; tentativi: number; prove: Prova[]; risultato?: { impronta: string; sintesi: string } }
export interface Esito { impronta: string; sintesi: string }
export interface Archivio { leggi(): string | null; scrivi(testo: string): void }
export interface Esecutori {
  /** L'azione vera. Deve restituire un'impronta del risultato e una frase sul risultato. */
  esegui(m: Missione): Promise<Esito>
  /** Se l'azione era già stata fatta prima dell'interruzione, lo dice (e dà il risultato); altrimenti null. */
  riconcilia?(m: Missione): Promise<Esito | null>
  /** Se rifare l'azione non crea danni o duplicati. Senza questo, dopo un'interruzione dubbia la missione resta «da-verificare». */
  ripetibile?: boolean
}

const chiaveMissione = (monoId: string, c: Compito) => `${monoId}|${c.connettore}.${c.operazione}|${c.ingresso.impronta}`

/** La scheda riassume ruolo e cose che l'hub consente a QUEL Mono (non quello che potrebbe fare in teoria). */
export function schedaAgente(hub: Hub, mono: { id: string; nome: string; ruolo: string }): SchedaAgente {
  const chi: Chi = { tipo: 'mono', id: mono.id }
  const capacita: SchedaAgente['capacita'] = []
  for (const c of hub.elenco()) for (const o of c.operazioni) if (hub.puo(c.id, o.id, chi).ok) capacita.push({ connettore: c.id, operazione: o.id })
  return { versione: 1, id: mono.id, nome: mono.nome, ruolo: mono.ruolo, capacita }
}

export class Missioni {
  private lista = new Map<string, Missione>()
  private hub: Hub
  private ex: Esecutori
  private archivio: Archivio
  private ora: () => number
  constructor(hub: Hub, ex: Esecutori, archivio: Archivio, ora: () => number = Date.now) {
    this.hub = hub; this.ex = ex; this.archivio = archivio; this.ora = ora
    const grezzo = archivio.leggi()
    if (grezzo) { try { for (const m of JSON.parse(grezzo) as Missione[]) this.lista.set(m.id, m) } catch { /* archivio rovinato: si riparte vuoti */ } }
  }
  private salva() { this.archivio.scrivi(JSON.stringify([...this.lista.values()])) }
  private nota(m: Missione, tipo: Prova['tipo'], nota?: string) { m.prove.push({ ts: this.ora(), tipo, ...(nota ? { nota } : {}) }) }
  elenco(): Missione[] { return [...this.lista.values()] }
  trova(id: string) { return this.lista.get(id) }

  /** La stessa richiesta (stesso Mono, stesso strumento, stesso ingresso) è sempre la stessa missione: niente doppioni. */
  crea(scheda: SchedaAgente, compito: Compito): Missione {
    const id = chiaveMissione(scheda.id, compito)
    const gia = this.lista.get(id); if (gia) return gia
    const m: Missione = { id, scheda, compito, stato: 'creata', tentativi: 0, prove: [] }
    this.nota(m, 'creata'); this.lista.set(id, m); this.salva()
    return m
  }

  async avvia(id: string): Promise<Missione> {
    const m = this.lista.get(id); if (!m) throw new Error('Missione sconosciuta.')
    if (m.stato === 'completata' || m.stato === 'rifiutata' || m.stato === 'in-esecuzione') return m
    const chi: Chi = { tipo: 'mono', id: m.scheda.id }
    const p = this.hub.puo(m.compito.connettore, m.compito.operazione, chi)
    if (!p.ok) { m.stato = 'rifiutata'; this.nota(m, 'rifiutata', p.motivo); this.salva(); return m }
    return this.esegui(m, chi)
  }

  private async esegui(m: Missione, chi: Chi): Promise<Missione> {
    // lo stato «in esecuzione» si scrive PRIMA dell'azione: se tutto si interrompe, la ripresa sa che poteva essere partita
    m.stato = 'in-esecuzione'; m.tentativi += 1; this.nota(m, 'avviata'); this.salva()
    const r = await this.hub.usa(m.compito.connettore, m.compito.operazione, chi, () => this.ex.esegui(m))
    if (r.ok) { m.stato = 'completata'; m.risultato = r.valore; this.nota(m, 'eseguita', r.valore.sintesi) }
    else { m.stato = 'fallita'; this.nota(m, 'fallita', r.motivo) }
    this.salva(); return m
  }

  /** Dopo un riavvio: per ogni missione rimasta «in esecuzione» controlla l'effetto esterno prima di rifare qualsiasi cosa. */
  async riprendi(): Promise<Missione[]> {
    const toccate: Missione[] = []
    for (const m of this.lista.values()) {
      if (m.stato !== 'in-esecuzione') continue
      toccate.push(m); this.nota(m, 'ripresa')
      const trovato = this.ex.riconcilia ? await this.ex.riconcilia(m) : null
      if (trovato) { m.stato = 'completata'; m.risultato = trovato; this.nota(m, 'riconciliata', trovato.sintesi); this.salva(); continue }
      if (this.ex.ripetibile) { await this.esegui(m, { tipo: 'mono', id: m.scheda.id }); continue }
      m.stato = 'da-verificare'; this.nota(m, 'riconciliata', 'Non so se l’azione è partita: la lascio a te.'); this.salva()
    }
    return toccate
  }
}
