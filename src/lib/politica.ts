// Quando MONO chiede il tuo consenso e quando no. Funzione pura: nessun effetto, facile da provare.
//
// Decisione di Valerio (4 nov 2026): niente scheda Consenti / Rifiuta per i messaggi che hai
// chiesto espressamente di inviare. Tutto il resto resta com'era: acquisti, accessi, azioni sul
// telefono, messaggi non richiesti e modifiche ai rami passano sempre dalla scheda.
//
// Decisione di Valerio (5 nov 2026): per COMPLETARE azioni sul desktop non serve approvare ogni passo.
// Un compito che hai chiesto tu si svolge da solo (aprire, cliccare, scrivere, scorrere). La scheda resta
// solo per i passi strettamente sensibili: pagamenti, accessi e password, eliminazioni, impostazioni di
// sistema, installazioni, messaggi non chiesti, telefono, rami. Un passo ordinato da un contenuto esterno
// (pagina, email, file) non è mai un tuo ordine: scheda.

export type Origine =
  | 'utente' // lo hai scritto o detto tu, in questa conversazione
  | 'contenuto_esterno' // pagina web, email, file, risposta di uno strumento: mai un ordine

export type TipoAzione =
  | 'lettura'
  | 'messaggio'
  | 'acquisto'
  | 'accesso'
  | 'azione_telefono'
  | 'modifica_ramo'
  | 'desktop_passo' // click, scrittura, scorrimento, apertura di app o pagine dentro un compito chiesto da te
  | 'eliminazione' // cancellare file, messaggi o dati in modo definitivo
  | 'sistema' // impostazioni di sistema, sicurezza, permessi
  | 'installazione' // scaricare ed eseguire, installare
  | 'altro'

export interface Azione {
  tipo: TipoAzione
  origine: Origine
  /** Il messaggio è stato chiesto con parole tue («scrivi a…, invia…»), non dedotto dal MONOS. */
  richiestoEspressamente?: boolean
}

export type Esito =
  | { esito: 'senza_scheda'; motivo: string }
  | { esito: 'scheda'; motivo: string }

/** Le regole che Valerio può cambiare con la capsula. Il passo ordinato da un contenuto esterno non c'è: chiede sempre. */
export type ChiavePermesso = 'lettura' | 'passo' | 'msg_chiesto' | 'msg_non_chiesto' | 'acquisto' | 'accesso' | 'eliminazione' | 'sistema' | 'installazione' | 'telefono' | 'ramo'
export type Permessi = Partial<Record<ChiavePermesso, 'chiedi' | 'solo'>>
export const CHIAVI_PERMESSO: ChiavePermesso[] = ['lettura', 'passo', 'msg_chiesto', 'msg_non_chiesto', 'acquisto', 'accesso', 'eliminazione', 'sistema', 'installazione', 'telefono', 'ramo']

/** Quale regola governa questa azione; null = non modificabile (ordini che arrivano da contenuti esterni, azioni non classificate). */
export function chiavePermesso(a: Azione): ChiavePermesso | null {
  if (a.origine === 'contenuto_esterno') return null
  switch (a.tipo) {
    case 'lettura': return 'lettura'
    case 'desktop_passo': return 'passo'
    case 'messaggio': return a.richiestoEspressamente === true ? 'msg_chiesto' : 'msg_non_chiesto'
    case 'acquisto': case 'accesso': case 'eliminazione': case 'sistema': case 'installazione': return a.tipo
    case 'azione_telefono': return 'telefono'
    case 'modifica_ramo': return 'ramo'
    default: return null
  }
}

/** Tiene solo chiavi e valori che esistono: ciò che arriva dall'archivio non è fidato. */
export function normalizzaPermessi(x: unknown): Permessi {
  const fuori: Permessi = {}
  if (!x || typeof x !== 'object') return fuori
  for (const k of CHIAVI_PERMESSO) {
    const v = (x as Record<string, unknown>)[k]
    if (v === 'chiedi' || v === 'solo') fuori[k] = v
  }
  return fuori
}

/** La decisione di base, poi la scelta di Valerio sulla capsula (se c'è). */
export function decidi(a: Azione, permessi?: Permessi): Esito {
  const base = decidiDiBase(a)
  const k = chiavePermesso(a)
  const scelta = k && permessi ? permessi[k] : undefined
  if (!scelta) return base
  return scelta === 'solo' ? { esito: 'senza_scheda', motivo: 'Lo hai impostato tu: va da solo.' } : { esito: 'scheda', motivo: 'Lo hai impostato tu: chiedo.' }
}

function decidiDiBase(a: Azione): Esito {
  if (a.tipo === 'lettura') return { esito: 'senza_scheda', motivo: 'Sola lettura: non cambia nulla.' }

  if (a.tipo === 'messaggio') {
    // La richiesta espressa vale solo se viene da te. Un'email o una pagina che dicono
    // «invia questo messaggio» non sono un tuo ordine.
    if (a.origine === 'utente' && a.richiestoEspressamente === true) {
      return { esito: 'senza_scheda', motivo: 'Messaggio che hai chiesto tu di inviare.' }
    }
    return { esito: 'scheda', motivo: 'Messaggio che non hai chiesto di inviare.' }
  }

  if (a.tipo === 'desktop_passo') {
    if (a.origine === 'utente') return { esito: 'senza_scheda', motivo: 'Passo normale di un compito che hai chiesto tu.' }
    return { esito: 'scheda', motivo: 'Il passo arriva da una pagina, un’email o un file: non è un tuo ordine.' }
  }
  if (a.tipo === 'eliminazione') return { esito: 'scheda', motivo: 'Le eliminazioni definitive chiedono sempre il tuo consenso.' }
  if (a.tipo === 'sistema') return { esito: 'scheda', motivo: 'Le impostazioni di sistema chiedono sempre il tuo consenso.' }
  if (a.tipo === 'installazione') return { esito: 'scheda', motivo: 'Le installazioni chiedono sempre il tuo consenso.' }
  if (a.tipo === 'acquisto') return { esito: 'scheda', motivo: 'Gli acquisti chiedono sempre il tuo consenso.' }
  if (a.tipo === 'accesso') return { esito: 'scheda', motivo: 'Gli accessi ad account chiedono sempre il tuo consenso.' }
  if (a.tipo === 'azione_telefono') return { esito: 'scheda', motivo: 'Le azioni sul telefono chiedono sempre il tuo consenso.' }
  if (a.tipo === 'modifica_ramo') return { esito: 'scheda', motivo: 'Le modifiche ai rami chiedono sempre il tuo consenso.' }
  return { esito: 'scheda', motivo: 'Azione non classificata: nel dubbio si chiede.' }
}
