// Un termine per cosa. Se il progetto dice «scheda», «consenso», «collegamento», si usano questi.
export const L = {
  esempio: 'ESEMPIO · non collegato',
  consenti: 'Consenti',
  rifiuta: 'Rifiuta',
  riprova: 'Riprova',
  chiudi: 'Chiudi',
  tu: 'Tu',
  inCorso: 'In corso',
  appenaFatto: 'Appena fatto',
} as const

export type Sezione = 'oggi' | 'chat' | 'progetti' | 'libreria' | 'studio' | 'approvazioni' | 'impostazioni' | 'altro'
/** Barra laterale (desktop). */
export const SEZIONI: { id: Sezione; nome: string }[] = [
  { id: 'oggi', nome: 'Oggi' },
  { id: 'chat', nome: 'Chat' },
  { id: 'progetti', nome: 'Progetti' },
  { id: 'libreria', nome: 'Libreria' },
  { id: 'studio', nome: 'Studio' },
  { id: 'approvazioni', nome: 'Inbox' },
  { id: 'impostazioni', nome: 'Impostazioni' },
]
/** Barra in basso (telefono): le altre voci stanno sotto «Altro». */
export const SEZIONI_TEL: { id: Sezione; nome: string }[] = [
  { id: 'oggi', nome: 'Oggi' },
  { id: 'chat', nome: 'Chat' },
  { id: 'progetti', nome: 'Progetti' },
  { id: 'libreria', nome: 'Libreria' },
  { id: 'altro', nome: 'Altro' },
]
export const SOTTO_ALTRO: Sezione[] = ['studio', 'approvazioni', 'impostazioni']

/** Come si chiamano nell'interfaccia i bracci robotici dell'Ufficio (un termine solo, qui). */
export const OPERATORE = { singolare: 'operatore', plurale: 'Operatori', nuovo: 'Nuovo operatore', modifica: 'Modifica operatore' } as const
