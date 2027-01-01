/**
 * Le componenti del Laboratorio personale (stile officina): cosa c'è, da dove viene, con che licenza e in che stato REALE.
 * Gli stati sono onesti: «integrato» vuol dire che il codice gira dentro MONOS e ha un test; «esterno» che si usa un'app o un servizio
 * fuori da MONOS; «non verificato» che è scritto ma non provato con la chiave, la stampante o il visore veri.
 */
export type StatoComponente = 'integrato' | 'esterno' | 'non-verificato' | 'previsto'
export type Fase = 'creare' | 'vedere' | 'scomporre' | 'riparare' | 'stampare' | 'collegare'

export interface Componente {
  id: string
  nome: string
  fase: Fase
  cosa: string
  licenza: string
  stato: StatoComponente
  /** una frase sul limite vero, mai promesse */
  limite: string
}

export const COMPONENTI: Componente[] = [
  { id: 'three', nome: 'three.js', fase: 'vedere', cosa: 'Tavolo 3D, viste, sezione, esploso, selezione delle parti.', licenza: 'MIT', stato: 'integrato', limite: 'Legge .glb a file singolo; .gltf con file esterni va impacchettato prima.' },
  { id: 'gltf-transform', nome: 'glTF Transform + meshoptimizer', fase: 'riparare', cosa: 'Ottimizzazione e livelli di dettaglio del .glb.', licenza: 'MIT', stato: 'integrato', limite: 'Riduce i triangoli, non ripara una mesh aperta.' },
  { id: 'analisi', nome: 'Analisi della geometria', fase: 'riparare', cosa: 'Bordi aperti, sbalzi, spessori, controllo UV.', licenza: 'MONOS', stato: 'integrato', limite: 'Stima su campioni: non sostituisce l’anteprima di Bambu Studio.' },
  { id: 'manifold', nome: 'Manifold (manifold-3d)', fase: 'scomporre', cosa: 'Tagli a piano e booleane che restano chiusi: ogni parte è stampabile.', licenza: 'Apache-2.0', stato: 'integrato', limite: 'Vuole una mesh chiusa e a tenuta. Una mesh da generatore va prima riparata.' },
  { id: 'connettori', nome: 'Connettori di stampa', fase: 'scomporre', cosa: 'Spina con sede (perno e foro con gioco) e tassello separato.', licenza: 'MONOS', stato: 'integrato', limite: 'Provati su forme semplici; su un modello organico vanno guardati nell’anteprima.' },
  { id: 'disposizione', nome: 'Piatto Bambu Lab X2D', fase: 'stampare', cosa: 'Misure del piatto (256 × 256 × 260 mm con un ugello), controllo che ogni parte entri, disposizione sul piatto.', licenza: 'MONOS', stato: 'integrato', limite: 'Le misure del piatto vanno confermate sul tuo profilo in Bambu Studio.' },
  { id: '3mf', nome: '3MF standard (fflate)', fase: 'stampare', cosa: 'Un file con un oggetto per parte, in millimetri, già disposto.', licenza: 'MIT', stato: 'integrato', limite: 'Contiene la geometria, non i profili di stampa né i colori.' },
  { id: 'bambu-studio', nome: 'Bambu Studio', fase: 'stampare', cosa: 'Profili, supporti, anteprima delle fette e invio alla stampante: la stampa vera passa da qui.', licenza: 'AGPL-3.0', stato: 'esterno', limite: 'Non è incorporato in MONOS (licenza): l’app Mac lo apre col file pronto. Apertura non ancora provata sul tuo Mac finché non la lanci.' },
  { id: 'bambu-taglio', nome: 'Strumento Taglio di Bambu Studio', fase: 'scomporre', cosa: 'Tagli con perno, tassello, incastro o coda di rondine direttamente nello slicer.', licenza: 'AGPL-3.0', stato: 'esterno', limite: 'Si usa dentro Bambu Studio: serve se vuoi un connettore diverso dai due di MONOS.' },
  { id: 'stampante', nome: 'Stampante Bambu Lab X2D', fase: 'collegare', cosa: 'Invio diretto del lavoro e stato della stampa.', licenza: 'Prodotto Bambu Lab', stato: 'previsto', limite: 'MONOS non parla con la stampante: si invia da Bambu Studio.' },
  { id: 'meshy', nome: 'Meshy', fase: 'creare', cosa: 'Da testo o da foto a modello 3D (anteprima poi texture).', licenza: 'Servizio a pagamento', stato: 'non-verificato', limite: 'La richiesta è pronta, ma serve una tua chiave e non è mai stata provata. Le mesh generate spesso non sono chiuse.' },
  { id: 'tripo', nome: 'Tripo', fase: 'creare', cosa: 'Da testo o da foto a modello 3D.', licenza: 'Servizio a pagamento', stato: 'non-verificato', limite: 'Come Meshy: richiesta pronta, nessuna prova con la chiave vera.' },
  { id: 'build123d', nome: 'Modello da codice (build123d)', fase: 'creare', cosa: 'Descrivi l’oggetto e il codice lo costruisce con misure esatte: la strada giusta per pezzi meccanici.', licenza: 'Apache-2.0', stato: 'esterno', limite: 'Gira su un computer con Python, chiesto a un MONOS in chat. L’abilità /render vista in Claude Code è un progetto giovane: la usiamo come idea, non come dipendenza.' },
  { id: 'blender', nome: 'Blender', fase: 'riparare', cosa: 'Riparazione e ritocco di mesh difficili, tramite il collegamento Blender già installato.', licenza: 'GPL-3.0', stato: 'esterno', limite: 'Programma a parte: non si incorpora, si pilota.' },
  { id: 'fusion', nome: 'Autodesk Fusion', fase: 'creare', cosa: 'CAD parametrico per pezzi meccanici: esploso automatico o manuale per asse, animazione di montaggio, assistente AI che genera geometria modificabile.', licenza: 'Prodotto Autodesk (uso personale gratuito, limiti)', stato: 'esterno', limite: 'Programma a parte, non incorporabile. MONOS lo usa come riferimento (l’esploso per asse dello Studio nasce da qui) e riceve file STEP/STL/glb esportati.' },
  { id: 'tinkercad', nome: 'Tinkercad', fase: 'creare', cosa: 'Modellazione da browser per principianti: solidi e fori combinati, export STL, OBJ e glTF.', licenza: 'Servizio Autodesk gratuito', stato: 'esterno', limite: 'Adatto a forme semplici; non si pilota da MONOS: si apre l’export nello Studio.' },
  { id: 'xr', nome: 'Visore (WebXR, Quest 3)', fase: 'vedere', cosa: 'Il modello sul tavolo, afferrato con le mani.', licenza: 'MONOS', stato: 'non-verificato', limite: 'Scritto, mai provato su un visore.' },
]

export const FASI: { id: Fase; nome: string }[] = [
  { id: 'creare', nome: 'Creare' }, { id: 'vedere', nome: 'Vedere' }, { id: 'riparare', nome: 'Riparare' },
  { id: 'scomporre', nome: 'Scomporre' }, { id: 'stampare', nome: 'Stampare' }, { id: 'collegare', nome: 'Collegare' },
]

export const ETICHETTA_STATO: Record<StatoComponente, string> = { integrato: 'Integrato', esterno: 'App esterna', 'non-verificato': 'Non verificato', previsto: 'Previsto' }

/** Licenze che non si incorporano nel codice di MONOS: si aprono come programmi a parte. */
export const NON_INCORPORABILI = /^(AGPL|GPL)/i
