// Una risposta di un MONOS, dall'inizio alla fine: scrive il messaggio dell'utente, dichiara che il MONOS lavora (lo vedono tutti i
// dispositivi), riceve a pezzi, scrive la risposta e dichiara che ha finito, o che è andata male. Usata da chat e compagno
// dichiarano lo stato con lo stesso `azioni.statoAgente`.
import { azioni } from '../stato.ts'
import type { Messaggio } from './hermes.ts'
import { chatPunto, type Punto } from './provider.ts'

export interface Richiesta {
  monosId: string
  filo: string
  /** Quello che si legge nella chat. */
  testo: string
  /** Quello che si manda al modello, se è diverso (es. con la richiesta di guida). */
  perIlModello?: string
  storia: Messaggio[]
  punto: Punto; modello: string
  /** Istruzioni del MONOS: vanno al modello come messaggio di sistema. */
  sistema?: string
  /** Schermata (data URL) allegata solo a questa richiesta: NON si salva nella chat né si sincronizza. */
  immagine?: string
  segnale?: AbortSignal
  onPezzo?: (accumulato: string) => void
}
export type Esito = { ok: true; testo: string } | { ok: false; errore: string; annullato: boolean }

export async function rispondi(r: Richiesta): Promise<Esito> {
  azioni.aggiungiMessaggio(r.filo, 'utente', r.testo)
  azioni.statoAgente(r.monosId, 'lavora', r.immagine ? 'guarda lo schermo e risponde' : 'sta rispondendo')
  const storia = [...r.storia, { ruolo: 'utente' as const, testo: r.perIlModello ?? r.testo }]
  let acc = ''
  try {
    for await (const e of chatPunto(r.punto, { modello: r.modello, storia, segnale: r.segnale, immagine: r.immagine, sistema: r.sistema })) { if (e.t === 'testo') { acc += e.v; r.onPezzo?.(acc) } }
    if (acc) azioni.aggiungiMessaggio(r.filo, 'monos', acc)
    azioni.statoAgente(r.monosId, 'libero')
    return { ok: true, testo: acc }
  } catch (e) {
    const annullato = (e as Error).name === 'AbortError'
    if (acc) azioni.aggiungiMessaggio(r.filo, 'monos', acc)
    azioni.statoAgente(r.monosId, annullato ? 'libero' : 'errore', annullato ? undefined : ((e as Error).message || 'nessuna risposta').slice(0, 120))
    return { ok: false, errore: (e as Error).message || 'Nessuna risposta.', annullato }
  }
}
