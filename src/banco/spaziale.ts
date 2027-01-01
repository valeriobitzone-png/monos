// Motore delle interazioni spaziali (Studio). Stessa semantica per mouse, touch, webcam e Quest 3: cambia la precisione dello strumento,
// non il comando né il documento. Regola centrale: VISUALIZZARE non è MODIFICARE. Selezione, isolamento, esploso e misura vivono solo nella
// vista; spostare una parte con GRAB/MOVE/ROTATE/SCALE è un'anteprima finché non si rilascia, e il rilascio salva UNA sola versione
// del documento (annullabile). Dalla webcam i movimenti piccoli vengono scartati e nessun parametro CAD cambia senza conferma esplicita.
import { applica, annulla, ripristina, puoAnnullare, puoRipristinare, parteDi, statoCorrente, figli, ErroreDocumento, type Documento, type Vec3, type Trasformazione } from './documento.ts'

export type Strumento = 'mouse' | 'touch' | 'webcam' | 'xr'

export type AzioneSpaziale =
  | { tipo: 'SELECT'; id: string | null; aggiungi?: boolean }
  | { tipo: 'GRAB'; id: string }
  | { tipo: 'RELEASE'; annulla?: boolean }
  | { tipo: 'MOVE'; delta: Vec3 }
  | { tipo: 'ROTATE'; delta: Vec3 }
  | { tipo: 'SCALE'; fattore: number }
  | { tipo: 'EXPLODE'; livello: number }
  | { tipo: 'REASSEMBLE' }
  | { tipo: 'ISOLATE'; id: string | null }
  | { tipo: 'MEASURE'; a: string; b: string }
  | { tipo: 'EDIT_PARAMETER'; id: string; nome: string; valore: number | string | boolean; conferma?: boolean }
  | { tipo: 'UNDO' }
  | { tipo: 'REDO' }

export interface Vista { selezione: string[]; isolata: string | null; esploso: number; misura: { a: string; b: string; distanza: number } | null }
export interface Anteprima { id: string; sposta: Vec3; ruota: Vec3; scala: number }
export type Effetto = 'vista' | 'anteprima' | 'commit' | 'annullato' | 'scartato' | 'nessuno'
export interface Esito { ok: boolean; effetto: Effetto; errore?: string }
export interface Registro { ts: number; strumento: Strumento; azione: AzioneSpaziale['tipo']; effetto: Effetto; ok: boolean; nota?: string }

/** Sotto queste soglie un movimento rilasciato NON viene salvato (unità del documento, gradi, rapporto di scala). */
export const SOGLIE: Record<Strumento, { sposta: number; ruota: number; scala: number }> = {
  mouse: { sposta: 0.01, ruota: 0.1, scala: 0.001 },
  touch: { sposta: 0.05, ruota: 0.5, scala: 0.005 },
  xr: { sposta: 0.1, ruota: 0.5, scala: 0.005 },
  webcam: { sposta: 3, ruota: 4, scala: 0.04 },
}

const somma = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const lunghezza = (v: Vec3) => Math.hypot(v[0], v[1], v[2])
const finito = (v: Vec3) => v.every(Number.isFinite)

/** Posizione assoluta (solo traslazioni, sufficiente per la distanza tra centri nel documento). */
export function posizioneAssoluta(d: Documento, id: string): Vec3 {
  const s = statoCorrente(d)
  let p: Vec3 = [0, 0, 0]
  let cur = s.parti.find((x) => x.id === id)
  let passi = 0
  while (cur && passi++ < 1000) { p = somma(p, cur.trasf.pos); cur = cur.genitore ? s.parti.find((x) => x.id === cur!.genitore) : undefined }
  return p
}

export class MotoreSpaziale {
  doc: Documento
  vista: Vista = { selezione: [], isolata: null, esploso: 0, misura: null }
  anteprima: Anteprima | null = null
  registro: Registro[] = []
  private autore: string
  private adesso: () => number

  constructor(doc: Documento, autore = 'utente', adesso: () => number = Date.now) { this.doc = doc; this.autore = autore; this.adesso = adesso }

  private fine(strumento: Strumento, a: AzioneSpaziale, e: Esito, nota?: string): Esito {
    this.registro.push({ ts: this.adesso(), strumento, azione: a.tipo, effetto: e.effetto, ok: e.ok, nota: nota ?? e.errore })
    if (this.registro.length > 500) this.registro.splice(0, this.registro.length - 500)
    return e
  }
  private no(strumento: Strumento, a: AzioneSpaziale, errore: string): Esito { return this.fine(strumento, a, { ok: false, effetto: 'nessuno', errore }) }

  esegui(a: AzioneSpaziale, strumento: Strumento = 'mouse'): Esito {
    const s = statoCorrente(this.doc)
    const esiste = (id: string) => s.parti.some((p) => p.id === id)
    switch (a.tipo) {
      case 'SELECT': {
        if (a.id === null) { this.vista = { ...this.vista, selezione: [] }; return this.fine(strumento, a, { ok: true, effetto: 'vista' }) }
        if (!esiste(a.id)) return this.no(strumento, a, `Parte inesistente: ${a.id}`)
        const sel = this.vista.selezione
        const nuova = a.aggiungi ? (sel.includes(a.id) ? sel.filter((x) => x !== a.id) : [...sel, a.id]) : (sel.length === 1 && sel[0] === a.id ? [] : [a.id])
        this.vista = { ...this.vista, selezione: nuova }
        return this.fine(strumento, a, { ok: true, effetto: 'vista' })
      }
      case 'GRAB': {
        if (!esiste(a.id)) return this.no(strumento, a, `Parte inesistente: ${a.id}`)
        if (this.anteprima) return this.no(strumento, a, 'Una parte è già in mano: rilasciala prima')
        this.anteprima = { id: a.id, sposta: [0, 0, 0], ruota: [0, 0, 0], scala: 1 }
        this.vista = { ...this.vista, selezione: [a.id] }
        return this.fine(strumento, a, { ok: true, effetto: 'anteprima' })
      }
      case 'MOVE': case 'ROTATE': {
        if (!this.anteprima) return this.no(strumento, a, 'Nessuna parte in mano')
        if (!finito(a.delta)) return this.no(strumento, a, 'Movimento non valido')
        if (a.tipo === 'MOVE') this.anteprima = { ...this.anteprima, sposta: somma(this.anteprima.sposta, a.delta) }
        else this.anteprima = { ...this.anteprima, ruota: somma(this.anteprima.ruota, a.delta) }
        return this.fine(strumento, a, { ok: true, effetto: 'anteprima' })
      }
      case 'SCALE': {
        if (!this.anteprima) return this.no(strumento, a, 'Nessuna parte in mano')
        if (!Number.isFinite(a.fattore) || a.fattore <= 0) return this.no(strumento, a, 'Fattore di scala non valido')
        this.anteprima = { ...this.anteprima, scala: Math.min(100, Math.max(0.01, this.anteprima.scala * a.fattore)) }
        return this.fine(strumento, a, { ok: true, effetto: 'anteprima' })
      }
      case 'RELEASE': {
        const p = this.anteprima
        if (!p) return this.no(strumento, a, 'Nessuna parte in mano')
        this.anteprima = null
        if (a.annulla) return this.fine(strumento, a, { ok: true, effetto: 'annullato' }, 'anteprima scartata')
        const so = SOGLIE[strumento]
        const parte = parteDi(this.doc, p.id)
        if (!parte) return this.fine(strumento, a, { ok: false, effetto: 'nessuno', errore: 'La parte non esiste più' })
        const muove = lunghezza(p.sposta) >= so.sposta
        const ruota = lunghezza(p.ruota) >= so.ruota
        const scala = Math.abs(p.scala - 1) >= so.scala
        if (!muove && !ruota && !scala) return this.fine(strumento, a, { ok: true, effetto: 'scartato' }, 'sotto la soglia: nessuna modifica salvata')
        const t: Partial<Trasformazione> = {}
        if (muove) t.pos = somma(parte.trasf.pos, p.sposta)
        if (ruota) t.rot = somma(parte.trasf.rot, p.ruota)
        if (scala) t.scala = parte.trasf.scala.map((x) => x * p.scala) as Vec3
        try { this.doc = applica(this.doc, { tipo: 'trasforma', id: p.id, trasf: t, posa: true }, this.autore, `Posizionata da ${strumento}`, this.adesso()) }
        catch (e) { return this.fine(strumento, a, { ok: false, effetto: 'nessuno', errore: e instanceof ErroreDocumento ? e.message : 'Salvataggio non riuscito' }) }
        return this.fine(strumento, a, { ok: true, effetto: 'commit' })
      }
      case 'EXPLODE': {
        if (!Number.isFinite(a.livello)) return this.no(strumento, a, 'Livello non valido')
        this.vista = { ...this.vista, esploso: Math.min(1, Math.max(0, a.livello)) }
        return this.fine(strumento, a, { ok: true, effetto: 'vista' })
      }
      case 'REASSEMBLE': this.vista = { ...this.vista, esploso: 0 }; return this.fine(strumento, a, { ok: true, effetto: 'vista' })
      case 'ISOLATE': {
        if (a.id !== null && !esiste(a.id)) return this.no(strumento, a, `Parte inesistente: ${a.id}`)
        this.vista = { ...this.vista, isolata: this.vista.isolata === a.id ? null : a.id }
        return this.fine(strumento, a, { ok: true, effetto: 'vista' })
      }
      case 'MEASURE': {
        if (!esiste(a.a) || !esiste(a.b)) return this.no(strumento, a, 'Parte inesistente')
        const pa = posizioneAssoluta(this.doc, a.a), pb = posizioneAssoluta(this.doc, a.b)
        this.vista = { ...this.vista, misura: { a: a.a, b: a.b, distanza: lunghezza([pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]]) } }
        return this.fine(strumento, a, { ok: true, effetto: 'vista' })
      }
      case 'EDIT_PARAMETER': {
        // Questa è la sola azione che cambia davvero una feature CAD. Dalla webcam serve una conferma esplicita: un gesto non basta.
        if (strumento === 'webcam' && !a.conferma) return this.no(strumento, a, 'Dalla webcam un parametro CAD cambia solo con conferma esplicita')
        if (this.anteprima) return this.no(strumento, a, 'Rilascia prima la parte che hai in mano')
        try { this.doc = applica(this.doc, { tipo: 'imposta-parametro', id: a.id, nome: a.nome, valore: a.valore }, this.autore, '', this.adesso()) }
        catch (e) { return this.no(strumento, a, e instanceof ErroreDocumento ? e.message : 'Modifica non riuscita') }
        return this.fine(strumento, a, { ok: true, effetto: 'commit' })
      }
      case 'UNDO': {
        if (this.anteprima) { this.anteprima = null; return this.fine(strumento, a, { ok: true, effetto: 'annullato' }, 'anteprima scartata') }
        if (!puoAnnullare(this.doc)) return this.no(strumento, a, 'Niente da annullare')
        this.doc = annulla(this.doc); this.ripulisciVista()
        return this.fine(strumento, a, { ok: true, effetto: 'annullato' })
      }
      case 'REDO': {
        if (!puoRipristinare(this.doc)) return this.no(strumento, a, 'Niente da ripristinare')
        this.doc = ripristina(this.doc); this.ripulisciVista()
        return this.fine(strumento, a, { ok: true, effetto: 'annullato' })
      }
    }
  }

  /** Dopo un annulla la vista non deve puntare a parti che non esistono più. */
  private ripulisciVista(): void {
    const ids = new Set(statoCorrente(this.doc).parti.map((p) => p.id))
    this.vista = { ...this.vista, selezione: this.vista.selezione.filter((x) => ids.has(x)), isolata: this.vista.isolata && ids.has(this.vista.isolata) ? this.vista.isolata : null, misura: this.vista.misura && ids.has(this.vista.misura.a) && ids.has(this.vista.misura.b) ? this.vista.misura : null }
  }

  /** Una parte e i suoi discendenti, per esplodere o isolare un sottoinsieme. */
  sottoalbero(id: string): string[] { return [id, ...figli(statoCorrente(this.doc), id)] }
}
