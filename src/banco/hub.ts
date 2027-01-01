/**
 * Connector Hub: registro dei collegamenti verso programmi e servizi esterni.
 *
 * Principi del mandato:
 *  - niente è "attivo" se non è stato rilevato/provato davvero: gli stati sono distinti e onesti;
 *  - nessuna installazione automatica di programmi, repository o server MCP: l'hub può solo proporre;
 *  - ogni uso passa dai permessi (utente, Mono, missione) e finisce nel registro;
 *  - la versione verificata è "fissata": se cambia, il connettore torna da riverificare;
 *  - un adapter con licenza MIT non rende MIT il programma che comanda (campo `licenza` descrive il PROGRAMMA).
 */

export type StatoConnettore = 'non-rilevato' | 'rilevato' | 'verificato' | 'da-riverificare' | 'errore' | 'disattivato'
export type Livello = 'lettura' | 'scrittura-cartella-lavoro' | 'esecuzione'

export interface Operazione { id: string; descrizione: string; livello: Livello; consuma?: 'crediti' | 'tempo' }

export interface Connettore {
  id: string
  nome: string
  /** Licenza del PROGRAMMA esterno, non del nostro adapter. */
  licenza: string
  /** Se la licenza impone cautele (copyleft forte, restrizioni d'uso). */
  attenzioneLicenza?: string
  operazioni: Operazione[]
  /** Come lo si ottiene: lo mostriamo, non lo eseguiamo mai da soli. */
  installazione: string
}

export interface StatoVoce {
  stato: StatoConnettore
  percorso?: string
  versione?: string
  /** Versione con cui l'ultima prova reale è riuscita. */
  versioneVerificata?: string
  provaTs?: number
  errore?: string
}

export interface Chi { tipo: 'utente' | 'mono' | 'missione'; id: string }
export interface Permesso { connettore: string; operazione: string; chi: Chi; consentito: boolean }
export interface Voce { ts: number; connettore: string; operazione: string; chi: Chi; esito: 'ok' | 'negato' | 'errore'; nota?: string }

export const CATALOGO: Connettore[] = [
  { id: 'blender', nome: 'Blender', licenza: 'GPL-3.0 (programma esterno, usato da riga di comando senza includerne il codice)', installazione: 'brew install --cask blender',
    operazioni: [
      { id: 'info', descrizione: 'Legge un modello: triangoli, ingombro, mesh chiusa o no', livello: 'lettura' },
      { id: 'converti', descrizione: 'Converte tra GLB, OBJ, STL, FBX', livello: 'scrittura-cartella-lavoro', consuma: 'tempo' },
    ] },
  { id: 'bambu', nome: 'Bambu Studio', licenza: 'AGPL-3.0 (programma esterno, solo apertura di file)', installazione: 'Scaricalo dal sito Bambu Lab',
    operazioni: [{ id: 'apri-3mf', descrizione: 'Apre un pacchetto 3MF nello slicer. Non slicia e non invia alla stampante', livello: 'scrittura-cartella-lavoro' }] },
  { id: 'freecad', nome: 'FreeCAD', licenza: 'LGPL-2.1+', installazione: 'brew install --cask freecad',
    operazioni: [{ id: 'step', descrizione: 'Legge un file STEP: volume, ingombro, validità; restituisce anche la mesh STL', livello: 'scrittura-cartella-lavoro', consuma: 'tempo' }] },
  { id: 'openscad', nome: 'OpenSCAD', licenza: 'GPL-2.0+ (programma esterno)', attenzioneLicenza: 'Nessun codice OpenSCAD viene incluso in Monos: solo eventuale uso come programma esterno.', installazione: 'brew install --cask openscad@snapshot',
    operazioni: [{ id: 'renderizza', descrizione: 'Compila un sorgente .scad in una mesh STL (non può leggere altri file)', livello: 'scrittura-cartella-lavoro', consuma: 'tempo' }] },
  { id: 'godot', nome: 'Godot', licenza: 'MIT', installazione: 'brew install --cask godot',
    operazioni: [{ id: 'importa', descrizione: 'Importa un .glb in un progetto temporaneo senza finestra e conta mesh e triangoli', livello: 'scrittura-cartella-lavoro', consuma: 'tempo' }] },
  { id: 'meshy', nome: 'Meshy (servizio)', licenza: 'Servizio commerciale: condizioni del fornitore', installazione: 'Serve un account e una chiave API personale', operazioni: [{ id: 'genera', descrizione: 'Genera un modello da testo o immagine', livello: 'esecuzione', consuma: 'crediti' }] },
  { id: 'ambro', nome: 'AmBro — Cognitive Core', licenza: 'Progetto proprio dell\'utente', installazione: 'Gira sull’SSD AMBRO a cicli di ricerca: Monos lo legge, non lo contiene né lo comanda', operazioni: [{ id: 'stato', descrizione: 'Legge battito e ultimo ciclo di ricerca del Cognitive Core (sola lettura)', livello: 'lettura' }, { id: 'ultimo-report', descrizione: 'Legge l’ultimo rapporto in italiano scritto dal Core', livello: 'lettura' }] },
]

/** Cosa Monos accetta di fare senza chiedere: solo letture. Tutto il resto vuole un permesso esplicito. */
const DEFAULT_CONSENTITO: Livello[] = ['lettura']

export class Hub {
  private stati = new Map<string, StatoVoce>()
  private permessi: Permesso[] = []
  private disattivati = new Set<string>()
  readonly registro: Voce[] = []
  private ora: () => number
  private catalogo: Connettore[]
  constructor(ora: () => number = Date.now, catalogo: Connettore[] = CATALOGO) { this.ora = ora; this.catalogo = catalogo; for (const c of catalogo) this.stati.set(c.id, { stato: 'non-rilevato' }) }

  elenco() { return this.catalogo.map((c) => ({ ...c, ...this.stato(c.id) })) }
  stato(id: string): StatoVoce {
    const s = this.stati.get(id); if (!s) return { stato: 'non-rilevato' }
    return this.disattivati.has(id) ? { ...s, stato: 'disattivato' } : s
  }

  /** Esito della rilevazione fatta dal guscio nativo (mai inventata qui). */
  rileva(id: string, r: { trovato: boolean; percorso?: string; versione?: string }) {
    const prima = this.stati.get(id) ?? { stato: 'non-rilevato' as StatoConnettore }
    if (!r.trovato) { this.stati.set(id, { stato: 'non-rilevato' }); return }
    const cambiata = prima.versioneVerificata && r.versione && prima.versioneVerificata !== r.versione
    this.stati.set(id, { ...prima, stato: cambiata || prima.stato === 'da-riverificare' ? 'da-riverificare' : prima.stato === 'verificato' ? 'verificato' : 'rilevato', percorso: r.percorso, versione: r.versione })
  }

  /** Registra una prova REALE riuscita (o fallita). Solo da qui un connettore diventa "verificato". */
  provaEseguita(id: string, esito: { ok: boolean; versione?: string; errore?: string }) {
    const prima = this.stati.get(id) ?? { stato: 'non-rilevato' as StatoConnettore }
    this.stati.set(id, esito.ok
      ? { ...prima, stato: 'verificato', versioneVerificata: esito.versione ?? prima.versione, versione: esito.versione ?? prima.versione, provaTs: this.ora(), errore: undefined }
      : { ...prima, stato: 'errore', provaTs: this.ora(), errore: esito.errore ?? 'prova fallita' })
  }

  disattiva(id: string, v = true) { if (v) this.disattivati.add(id); else this.disattivati.delete(id) }

  concedi(connettore: string, operazione: string, chi: Chi, consentito = true) {
    this.permessi = this.permessi.filter((p) => !(p.connettore === connettore && p.operazione === operazione && p.chi.tipo === chi.tipo && p.chi.id === chi.id))
    this.permessi.push({ connettore, operazione, chi, consentito })
  }

  /** Può `chi` eseguire l'operazione? Un permesso esplicito (anche negativo) vince; altrimenti valgono i default. */
  puo(connettore: string, operazione: string, chi: Chi): { ok: boolean; motivo?: string } {
    const c = this.catalogo.find((x) => x.id === connettore)
    const op = c?.operazioni.find((o) => o.id === operazione)
    if (!c || !op) return { ok: false, motivo: 'Operazione sconosciuta: non è nell\'elenco consentito.' }
    const s = this.stato(connettore)
    if (s.stato === 'disattivato') return { ok: false, motivo: 'Connettore disattivato.' }
    if (s.stato === 'non-rilevato') return { ok: false, motivo: `${c.nome} non è stato trovato. Installazione (la fai tu): ${c.installazione}` }
    if (s.stato === 'errore') return { ok: false, motivo: `L'ultima prova è fallita: ${s.errore ?? 'errore'}` }
    const esplicito = this.permessi.find((p) => p.connettore === connettore && p.operazione === operazione && p.chi.tipo === chi.tipo && p.chi.id === chi.id)
    if (esplicito) return esplicito.consentito ? { ok: true } : { ok: false, motivo: 'Negato dai permessi.' }
    // una missione eredita solo ciò che l'utente ha concesso alla missione; un Mono non agisce da solo oltre la lettura
    if (DEFAULT_CONSENTITO.includes(op.livello)) return { ok: true }
    return { ok: false, motivo: 'Serve un permesso esplicito per questa operazione.' }
  }

  /** Esegue `fn` solo se i permessi lo consentono; tutto finisce nel registro. Non installa e non scarica mai nulla. */
  async usa<T>(connettore: string, operazione: string, chi: Chi, fn: () => Promise<T>): Promise<{ ok: true; valore: T } | { ok: false; motivo: string }> {
    const p = this.puo(connettore, operazione, chi)
    if (!p.ok) { this.registro.push({ ts: this.ora(), connettore, operazione, chi, esito: 'negato', nota: p.motivo }); return { ok: false, motivo: p.motivo ?? 'Negato.' } }
    try {
      const valore = await fn()
      this.registro.push({ ts: this.ora(), connettore, operazione, chi, esito: 'ok' })
      return { ok: true, valore }
    } catch (e) {
      const m = (e as Error).message
      this.registro.push({ ts: this.ora(), connettore, operazione, chi, esito: 'errore', nota: m })
      return { ok: false, motivo: m }
    }
  }

  /** Cosa l'hub può SOLO proporre: mai eseguire. */
  proposteInstallazione() {
    return this.catalogo.filter((c) => this.stato(c.id).stato === 'non-rilevato' && !c.id.startsWith('ambro') && c.id !== 'meshy').map((c) => ({ id: c.id, nome: c.nome, comando: c.installazione, licenza: c.licenza, attenzione: c.attenzioneLicenza ?? null }))
  }
}
