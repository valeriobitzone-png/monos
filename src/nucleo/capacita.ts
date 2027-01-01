// Registro delle capacità del nuovo Mono. Nasce vuoto di eredità: ogni voce «esiste» solo se c'è una prova che si può rifare.
// Rischio alto = passa sempre da un gate (Approvazioni). Lo stato lo scrive chi costruisce la capacità, insieme alla prova.
export type StatoCapacita = 'esiste' | 'pianificata' | 'spenta'
export type RischioCapacita = 'basso' | 'medio' | 'alto'
export interface Capacita {
  id: string
  titolo: string
  area: string
  rischio: RischioCapacita
  stato: StatoCapacita
  /** Come si verifica. Per le pianificate: cosa manca. */
  prova: string
}

export const CAPACITA: Capacita[] = [
  { id: 'chat.sincronizzata', titolo: 'Stessa chat su tutti i dispositivi', area: 'Memoria', rischio: 'basso', stato: 'esiste',
    prova: 'App, compagno e telefono scrivono nello stesso registro di eventi. 24 prove automatiche; Mac + telefono contro un nucleo vero; sul Mac la finestra ritira un messaggio scritto da un altro dispositivo.' },
  { id: 'compagno.fuori_app', titolo: 'Compagno sul desktop, fuori dall’app', area: 'Presenza', rischio: 'basso', stato: 'esiste',
    prova: 'App Mac compilata ed eseguita; il compagno carica gli stessi MONOS dell’app. Da fermo non cammina: siede su finestre e barre, saluta, si guarda attorno, si sdraia annoiato e ogni tanto salta su un’altra finestra. Provato in browser con finestre finte; sul Mac vero da vedere. Il notch è stato tolto: le sue funzioni sono nel compagno e nell’app.' },
  { id: 'rete.tailscale', titolo: 'Rete accesa di base, solo su Tailscale', area: 'Sincronia', rischio: 'medio', stato: 'esiste',
    prova: 'Sul Mac l’app ascolta solo sull’indirizzo Tailscale (verificato con lsof), sempre col codice. Dal telefono da provare: dal Mac stesso l’indirizzo Tailscale non risponde.' },
  { id: 'monos.editor', titolo: 'Creare e modificare i MONOS', area: 'Identità', rischio: 'basso', stato: 'esiste',
    prova: '11 colori dell’Ufficio, visiera sempre nera; prove automatiche su archivio e importazione.' },
  { id: 'modello.collegamento', titolo: 'Parlare con un modello (server compatibile OpenAI)', area: 'Modelli', rischio: 'medio', stato: 'esiste',
    prova: 'Provato con un server finto in streaming. Server vero (Hermes sul Mac) non ancora provato.' },
  { id: 'approvazioni.gate', titolo: 'Azioni a rischio alto solo dopo approvazione', area: 'Controllo', rischio: 'alto', stato: 'pianificata',
    prova: 'La schermata Approvazioni mostra esempi etichettati. Manca il collegamento a vere azioni e il registro delle decisioni.' },
  { id: 'ufficio3d.chat', titolo: 'Chat e stato degli agenti dell’Ufficio 3D nello stesso registro', area: 'Memoria', rischio: 'basso', stato: 'pianificata',
    prova: 'Il vecchio Ufficio (mono-ui) è stato eliminato il 5 nov: il nuovo Ufficio va costruito da zero. Pronti: protocollo e hook React in nucleo/ufficio3d.' },
  { id: 'ufficio.porta', titolo: 'Porta scorrevole per entrare nell’Ufficio 3D (app desktop)', area: 'Presenza', rischio: 'basso', stato: 'esiste',
    prova: 'Porta provata in browser (chiusa, in apertura, errore). Finestra nativa compilata e aperta sul Mac; non c’è ancora un nuovo Ufficio da mostrare (il vecchio è stato eliminato).' },
  { id: 'github.connettore', titolo: 'Collegamento a GitHub', area: 'Strumenti', rischio: 'medio', stato: 'pianificata', prova: 'Non iniziato. Il repo Monos non è ancora raggiungibile dalla sessione.' },
  { id: 'sandbox.linux', titolo: 'Sandbox Linux per eseguire codice', area: 'Strumenti', rischio: 'alto', stato: 'pianificata', prova: 'Non iniziato. Solo dentro un gate.' },
  { id: 'studio.hand_tracking', titolo: 'Studio con hand tracking', area: 'Strumenti', rischio: 'basso', stato: 'pianificata', prova: 'Non iniziato.' },
  { id: 'monos.vr', titolo: 'MONOS 3D in VR', area: 'Presenza', rischio: 'basso', stato: 'pianificata', prova: 'Non iniziato. Stesso modello GLB dell’Ufficio.' },
]
