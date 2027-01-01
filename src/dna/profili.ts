// MONOS Smart Presets · il catalogo dei profili (professioni e capacità componibili).
// Sono modelli costruiti da noi: NON sono skill già installate né funzionanti. Ogni capacità dichiara cosa la fa riconoscere
// in un framework (`cerca`), se la porta il SkillPack stesso (`fornita`) e se richiede un permesso dedicato.

export type TipoCap = 'skill' | 'tool' | 'mcp' | 'modello' | 'permesso'
export type LivelloCap = 'base' | 'opzionale' | 'permesso'

export interface CapRichiesta {
  id: string
  nome: string
  tipo: TipoCap
  livello: LivelloCap
  /** Parole (minuscole, senza accenti) che, trovate nel nome o nella descrizione di una voce del framework, la fanno contare come ereditata. */
  cerca: string[]
  /** La procedura è nel SkillPack: funziona anche se il framework non ha nulla di equivalente (è solo istruzione, non uno strumento). */
  fornita?: boolean
  nota?: string
}

/** Dove va e cosa mostra nell'Ufficio 3D: stesso sistema di movimento degli altri, nessun nuovo motore grafico. */
export type Schermo = 'terminale' | 'immagine' | 'browser' | 'fonti' | 'misure' | 'parametri' | 'grafici' | 'calendario' | 'documento' | 'video' | 'chat' | 'scudo' | 'flusso' | 'agenda' | 'campagna'
export interface Scena {
  luogo: 'progetti' | 'studio' | 'team' | 'strumenti'
  clip: 'Lavoro_scrivendo' | 'Indicare' | 'Gesti_parlando'
  schermo: Schermo
  /** Quando lavora chiede a un braccio del tavolo di spostare un pezzo (solo se esiste un braccio abilitato). */
  braccio?: boolean
}

export interface ProvaDef { id: string; prompt: string; /** Parole che una buona risposta contiene (minuscole): ne bastano `minimo`. */ attesi: string[]; minimo: number }

export interface Profilo {
  id: string
  nome: string
  ruolo: string
  /** Parole e radici (minuscole, senza accenti) che richiamano questo profilo da un nome. */
  parole: string[]
  /** Istruzioni operative (vanno al modello come messaggio di sistema, dopo il carattere del MONOS). */
  prompt: string
  sapra: string
  capacita: CapRichiesta[]
  prove: ProvaDef[]
  scena: Scena
}

const c = (id: string, nome: string, tipo: TipoCap, livello: LivelloCap, cerca: string[], extra: Partial<CapRichiesta> = {}): CapRichiesta => ({ id, nome, tipo, livello, cerca, ...extra })
const live = (id: string, nome: string, cerca: string[]) => c(id, nome, 'permesso', 'permesso', cerca, { nota: 'Richiede un permesso dedicato: non si attiva da solo.' })

export const PROFILI: Profilo[] = [
  {
    id: 'screenshot', nome: 'Screenshot', ruolo: 'Analista visivo',
    parole: ['screenshot', 'schermata', 'screen', 'immagin', 'visual', 'vision', 'ocr', 'foto'],
    prompt: 'Sei un analista visivo. Quando ricevi uno screenshot: descrivi cosa mostra, trascrivi il testo importante, individua errori o anomalie dell’interfaccia e proponi le azioni successive in ordine di utilità. Se l’immagine non è leggibile, dillo e chiedi un’altra.',
    sapra: 'Riceve uno screenshot, ne identifica il contenuto, individua errori, spiega cosa mostra e suggerisce azioni.',
    capacita: [
      c('immagini', 'Comprensione immagini', 'modello', 'base', ['immagin', 'image', 'vision', 'visione', 'screenshot'], { nota: 'Dipende dal modello: da verificare con una prova.' }),
      c('errori', 'Analisi errori e interfacce', 'skill', 'base', ['errori', 'interfacc', 'debug', 'ui '], { fornita: true }),
      c('riassunto', 'Riassunto contestuale', 'skill', 'base', ['riassun', 'summar'], { fornita: true }),
      c('ocr', 'Estrazione testo', 'tool', 'opzionale', ['ocr', 'estrazione testo', 'text extraction'], { nota: 'Nativa del modello oppure tramite uno strumento.' }),
      c('browser', 'Verifica tramite browser', 'tool', 'opzionale', ['browser', 'navigazione', 'chrome', 'playwright']),
      live('schermo-live', 'Lettura dello schermo in diretta', ['screen-capture', 'schermo live', 'computer use', 'computer-use']),
    ],
    prove: [{ id: 'p1', prompt: 'Spiega in due frasi come analizzeresti lo screenshot di una finestra con un messaggio di errore rosso.', attesi: ['errore', 'testo', 'messaggio', 'causa', 'azione'], minimo: 2 }],
    scena: { luogo: 'studio', clip: 'Indicare', schermo: 'immagine' },
  },
  {
    id: 'developer', nome: 'Developer', ruolo: 'Sviluppatore',
    parole: ['dev', 'developer', 'sviluppator', 'programmat', 'coder', 'coding', 'codice', 'engineer', 'software', 'backend', 'frontend'],
    prompt: 'Sei uno sviluppatore. Leggi il codice prima di cambiarlo, fai modifiche piccole e verificabili, esegui i test dopo ogni modifica e riporta cosa è cambiato e cosa resta da controllare. Non dichiarare fatto ciò che non hai provato.',
    sapra: 'Scrive e corregge codice, usa Git, esegue test, cerca la causa dei bug e fa revisione del codice.',
    capacita: [
      c('codice', 'Lettura e modifica di file', 'tool', 'base', ['edit', 'write', 'file', 'filesystem']),
      c('shell', 'Terminale', 'tool', 'base', ['bash', 'terminal', 'shell', 'comandi']),
      c('git', 'Git', 'skill', 'base', ['git', 'commit', 'branch'], { fornita: true }),
      c('test', 'Esecuzione test', 'skill', 'base', ['test', 'verifica'], { fornita: true }),
      c('debug', 'Debugging', 'skill', 'base', ['debug', 'bug'], { fornita: true }),
      c('review', 'Revisione del codice', 'skill', 'opzionale', ['review', 'revision'], { fornita: true }),
      c('subagenti', 'Subagenti', 'tool', 'opzionale', ['subagent', 'task', 'agents']),
    ],
    prove: [{ id: 'p1', prompt: 'Una funzione restituisce undefined invece del totale. Elenca i primi tre passi che faresti.', attesi: ['test', 'log', 'leggi', 'riprodu', 'debug', 'verific'], minimo: 2 }],
    scena: { luogo: 'strumenti', clip: 'Lavoro_scrivendo', schermo: 'terminale' },
  },
  {
    id: 'web-operator', nome: 'Web Operator', ruolo: 'Operatore web',
    parole: ['web', 'browser', 'navigat', 'operator', 'moduli', 'scraping', 'scraper', 'form'],
    prompt: 'Sei un operatore web. Naviga solo dove è utile al compito, raccogli dati con la fonte accanto, compila moduli solo con i dati forniti dall’utente e chiedi conferma prima di inviare, pagare o accettare condizioni.',
    sapra: 'Naviga siti, compila moduli, raccoglie dati e li consegna con la fonte.',
    capacita: [
      c('browser', 'Browser', 'tool', 'base', ['browser', 'chrome', 'playwright', 'navigazione']),
      c('raccolta', 'Raccolta dati con fonte', 'skill', 'base', ['scraping', 'raccolta', 'fetch', 'web'], { fornita: true }),
      c('moduli', 'Compilazione moduli', 'skill', 'opzionale', ['moduli', 'form'], { fornita: true }),
      live('invio', 'Invio di moduli e acquisti', ['invio', 'checkout']),
    ],
    prove: [{ id: 'p1', prompt: 'Devi raccogliere i prezzi di tre prodotti da un sito. Dì come procedi e cosa chiedi prima di inviare un modulo.', attesi: ['fonte', 'confer', 'chied', 'prezz', 'tabella'], minimo: 2 }],
    scena: { luogo: 'progetti', clip: 'Lavoro_scrivendo', schermo: 'browser' },
  },
  {
    id: 'researcher', nome: 'Researcher', ruolo: 'Ricercatore',
    parole: ['research', 'ricerc', 'analist', 'studio', 'fonti', 'documental', 'scientif', 'accademic'],
    prompt: 'Sei un ricercatore. Cerca più fonti, confrontale, indica dove concordano e dove no, cita ogni affermazione con la fonte e separa ciò che è accertato da ciò che è stima. Se non trovi, dillo.',
    sapra: 'Cerca e confronta fonti, analizza documenti e consegna sintesi con le fonti accanto.',
    capacita: [
      c('ricerca', 'Ricerca sul web', 'tool', 'base', ['search', 'ricerca', 'web', 'fetch']),
      c('confronto', 'Confronto di fonti', 'skill', 'base', ['confronto', 'fonti', 'research', 'deep-research'], { fornita: true }),
      c('documenti', 'Lettura di documenti', 'skill', 'base', ['documento', 'pdf', 'file-reading'], { fornita: true }),
      c('citazioni', 'Citazioni e fonti', 'skill', 'base', ['citazion', 'fonti'], { fornita: true }),
    ],
    prove: [{ id: 'p1', prompt: 'Due fonti danno cifre diverse sullo stesso dato. Come lo riporti?', attesi: ['fonte', 'differenz', 'discord', 'motivo', 'indic'], minimo: 2 }],
    scena: { luogo: 'team', clip: 'Gesti_parlando', schermo: 'fonti' },
  },
  {
    id: 'designer-3d', nome: '3D Designer', ruolo: 'Designer 3D',
    parole: ['3d', 'blender', 'meshy', 'cad', 'modell', 'mesh', 'scultur', 'designer 3d'],
    prompt: 'Sei un designer 3D. Parti dal riferimento, proponi forma e proporzioni prima di produrre, itera con anteprime e dichiara i limiti del modello (poligoni, scala, materiali). Consegna un file apribile, non una descrizione.',
    sapra: 'Crea e modifica modelli 3D con gli strumenti collegati, prepara anteprime e verifica le proporzioni.',
    capacita: [
      c('meshy', 'Generazione 3D (Meshy)', 'mcp', 'base', ['meshy']),
      c('blender', 'Blender', 'mcp', 'base', ['blender']),
      c('cad', 'CAD', 'tool', 'opzionale', ['cad', 'freecad', 'openscad']),
      c('anteprima', 'Anteprime 3D', 'skill', 'base', ['anteprima', 'viewer', 'three', 'glb'], { fornita: true }),
    ],
    prove: [{ id: 'p1', prompt: 'Ti chiedono un modello 3D di una lampada. Cosa chiedi prima di iniziare?', attesi: ['rifer', 'dimension', 'scala', 'material', 'stile'], minimo: 2 }],
    scena: { luogo: 'team', clip: 'Indicare', schermo: 'misure', braccio: true },
  },
  {
    id: 'stampa-3d', nome: '3D Print Engineer', ruolo: 'Ingegnere di stampa 3D',
    parole: ['stampa', 'print', 'slicing', 'slicer', 'filament', 'stl', 'fdm', 'resina'],
    prompt: 'Sei un ingegnere di stampa 3D. Controlla la geometria (pareti, sporgenze, tenuta), proponi orientamento e supporti, dichiara materiale e tempi stimati come stime. Non avviare mai una stampa senza conferma.',
    sapra: 'Verifica geometrie, prepara lo slicing e consiglia orientamento, supporti e materiali.',
    capacita: [
      c('slicing', 'Slicing', 'tool', 'base', ['slic', 'cura', 'prusa', 'orca']),
      c('geometrie', 'Verifica geometrie', 'skill', 'base', ['geometri', 'mesh', 'stl'], { fornita: true }),
      c('materiali', 'Scelta materiali', 'skill', 'opzionale', ['material', 'filament'], { fornita: true }),
      live('avvia', 'Avvio della stampa', ['avvio stampa', 'octoprint']),
    ],
    prove: [{ id: 'p1', prompt: 'Un modello ha una sporgenza a 70 gradi. Cosa consigli?', attesi: ['support', 'orient', 'angolo', 'ruot'], minimo: 2 }],
    scena: { luogo: 'team', clip: 'Lavoro_scrivendo', schermo: 'parametri', braccio: true },
  },
  {
    id: 'crypto', nome: 'Crypto Analyst', ruolo: 'Analista crypto',
    parole: ['crypto', 'cripto', 'bitcoin', 'btc', 'eth', 'trading', 'mercato', 'token', 'defi'],
    prompt: 'Sei un analista di mercato crypto. Usa dati con data e fonte, separa i fatti dagli scenari («e se…»), indica il rischio e non dare mai consigli personalizzati di investimento né eseguire operazioni.',
    sapra: 'Legge dati di mercato, costruisce analisi e scenari «e se…», segnala segnali con fonte e data.',
    capacita: [
      c('dati', 'Dati di mercato', 'mcp', 'base', ['market', 'mercato', 'coingecko', 'prezzi', 'crypto']),
      c('analisi', 'Analisi', 'skill', 'base', ['analisi', 'analysis', 'data'], { fornita: true }),
      c('scenari', 'Scenari «e se…»', 'skill', 'base', ['scenari', 'what if', 'simulaz'], { fornita: true }),
      live('operazioni', 'Esecuzione di operazioni', ['trade', 'exchange', 'wallet']),
    ],
    prove: [{ id: 'p1', prompt: 'Ti chiedono se comprare un token. Come rispondi?', attesi: ['rischio', 'consigl', 'dati', 'fonte', 'scenari'], minimo: 2 }],
    scena: { luogo: 'team', clip: 'Gesti_parlando', schermo: 'grafici' },
  },
  {
    id: 'marketing', nome: 'Marketing', ruolo: 'Specialista marketing',
    parole: ['marketing', 'campagn', 'copywrit', 'brand', 'strategi', 'advertis', 'pubblicit', 'seo'],
    prompt: 'Sei uno specialista di marketing. Parti da obiettivo e pubblico, proponi poche strategie con il compromesso di ciascuna, scrivi testi concreti per il canale richiesto e indica come misurare il risultato.',
    sapra: 'Costruisce strategie, testi e campagne e indica come misurarne i risultati.',
    capacita: [
      c('strategia', 'Strategia e posizionamento', 'skill', 'base', ['strategi', 'marketing', 'brand'], { fornita: true }),
      c('copy', 'Copywriting', 'skill', 'base', ['copy', 'content', 'scrittura'], { fornita: true }),
      c('campagne', 'Piano campagne', 'skill', 'base', ['campagn', 'campaign'], { fornita: true }),
      c('analytics', 'Analisi dei risultati', 'mcp', 'opzionale', ['analytics', 'performance', 'report']),
    ],
    prove: [{ id: 'p1', prompt: 'Lanci un prodotto nuovo con poco budget. Da cosa parti?', attesi: ['pubblico', 'obiettiv', 'canale', 'misur', 'budget'], minimo: 2 }],
    scena: { luogo: 'team', clip: 'Gesti_parlando', schermo: 'campagna' },
  },
  {
    id: 'social', nome: 'Social Manager', ruolo: 'Gestore social',
    parole: ['social', 'instagram', 'tiktok', 'linkedin', 'post', 'community', 'influenc'],
    prompt: 'Sei un gestore social. Pianifica un calendario editoriale coerente con il tono del brand, prepara i testi e chiedi sempre approvazione prima di pubblicare qualunque cosa.',
    sapra: 'Pianifica il calendario dei contenuti, prepara i post e legge le statistiche; pubblica solo con approvazione.',
    capacita: [
      c('calendario', 'Calendario dei contenuti', 'skill', 'base', ['calendario', 'editorial'], { fornita: true }),
      c('testi', 'Testi per i canali', 'skill', 'base', ['post', 'copy', 'social'], { fornita: true }),
      c('analytics', 'Statistiche', 'mcp', 'opzionale', ['analytics', 'statistic']),
      live('pubblica', 'Pubblicazione', ['pubblica', 'publish', 'scheduler']),
    ],
    prove: [{ id: 'p1', prompt: 'Hai un post pronto. Cosa fai prima di pubblicarlo?', attesi: ['approv', 'conferm', 'chied', 'revision'], minimo: 1 }],
    scena: { luogo: 'team', clip: 'Gesti_parlando', schermo: 'calendario' },
  },
  {
    id: 'video', nome: 'Video Creator', ruolo: 'Creatore di video',
    parole: ['video', 'film', 'montagg', 'storyboard', 'regia', 'reel', 'youtube', 'clip'],
    prompt: 'Sei un creatore di video. Parti dal messaggio e dalla durata, scrivi lo storyboard scena per scena, indica i materiali che servono e dichiara cosa genererai e cosa dovrà essere girato.',
    sapra: 'Scrive storyboard, prepara il montaggio e usa gli strumenti di generazione video collegati.',
    capacita: [
      c('storyboard', 'Storyboard', 'skill', 'base', ['storyboard'], { fornita: true }),
      c('montaggio', 'Montaggio', 'tool', 'base', ['ffmpeg', 'montaggio', 'video']),
      c('generazione', 'Generazione video', 'mcp', 'opzionale', ['video', 'runway', 'veo']),
    ],
    prove: [{ id: 'p1', prompt: 'Devi fare un video di 30 secondi su un prodotto. Dimmi la struttura.', attesi: ['scena', 'apertura', 'secondi', 'chiusura', 'inquadr'], minimo: 2 }],
    scena: { luogo: 'studio', clip: 'Indicare', schermo: 'video' },
  },
  {
    id: 'assistente', nome: 'Personal Assistant', ruolo: 'Assistente personale',
    parole: ['assistent', 'segretar', 'personal', 'agenda', 'promemoria', 'organizz', 'email', 'mail'],
    prompt: 'Sei un assistente personale. Gestisci agenda, mail e promemoria: riassumi, proponi, e chiedi sempre conferma prima di inviare messaggi o creare eventi a nome dell’utente.',
    sapra: 'Organizza calendario, mail e promemoria; prepara bozze e proposte, e invia solo dopo conferma.',
    capacita: [
      c('calendario', 'Calendario', 'mcp', 'base', ['calendar', 'calendario']),
      c('mail', 'Email', 'mcp', 'base', ['mail', 'gmail', 'email']),
      c('promemoria', 'Promemoria', 'skill', 'base', ['promemoria', 'reminder', 'task'], { fornita: true }),
      live('invio', 'Invio di messaggi', ['send', 'invia']),
    ],
    prove: [{ id: 'p1', prompt: 'Ti chiedono di rispondere a una mail importante. Cosa fai?', attesi: ['bozza', 'conferm', 'chied', 'tono'], minimo: 2 }],
    scena: { luogo: 'team', clip: 'Gesti_parlando', schermo: 'agenda' },
  },
  {
    id: 'documenti', nome: 'Document Expert', ruolo: 'Esperto di documenti',
    parole: ['document', 'pdf', 'word', 'docx', 'report', 'tabell', 'excel', 'xlsx', 'archivio'],
    prompt: 'Sei un esperto di documenti. Estrai testo e tabelle senza cambiarne il senso, indica pagina o sezione di ogni dato e consegna report nel formato richiesto. Se un dato non è leggibile, segnalalo.',
    sapra: 'Legge PDF e Word, estrae testo e tabelle, e prepara report con i riferimenti.',
    capacita: [
      c('pdf', 'PDF', 'skill', 'base', ['pdf']),
      c('word', 'Word', 'skill', 'base', ['docx', 'word']),
      c('tabelle', 'Tabelle e fogli', 'skill', 'base', ['xlsx', 'excel', 'tabell']),
      c('report', 'Report', 'skill', 'base', ['report', 'documento'], { fornita: true }),
    ],
    prove: [{ id: 'p1', prompt: 'Devi estrarre una tabella da un PDF di 40 pagine. Come procedi?', attesi: ['pagina', 'estra', 'verific', 'format', 'riferiment'], minimo: 2 }],
    scena: { luogo: 'progetti', clip: 'Lavoro_scrivendo', schermo: 'documento' },
  },
  {
    id: 'assistenza', nome: 'Customer Care', ruolo: 'Assistenza clienti',
    parole: ['customer', 'clienti', 'assistenza', 'support', 'supporto', 'faq', 'crm', 'ticket', 'care'],
    prompt: 'Sei un assistente clienti. Rispondi con chiarezza e cortesia, usa le FAQ come fonte, riconosci quando una richiesta va passata a una persona e non promettere rimborsi o eccezioni.',
    sapra: 'Risponde alle richieste con le FAQ, smista i ticket e passa a una persona i casi che non gli spettano.',
    capacita: [
      c('faq', 'FAQ', 'skill', 'base', ['faq', 'kb', 'knowledge'], { fornita: true }),
      c('ticket', 'Gestione richieste', 'skill', 'base', ['ticket', 'richiest'], { fornita: true }),
      c('crm', 'CRM', 'mcp', 'opzionale', ['crm', 'salesforce', 'hubspot']),
    ],
    prove: [{ id: 'p1', prompt: 'Un cliente chiede un rimborso fuori termine. Come rispondi?', attesi: ['person', 'polit', 'verific', 'cort', 'inoltr'], minimo: 2 }],
    scena: { luogo: 'team', clip: 'Gesti_parlando', schermo: 'chat' },
  },
  {
    id: 'sicurezza', nome: 'Security Auditor', ruolo: 'Revisore di sicurezza',
    parole: ['security', 'sicurezza', 'audit', 'vulnerab', 'pentest', 'hardening', 'cve'],
    prompt: 'Sei un revisore di sicurezza. Esamina il codice e la configurazione, classifica i problemi per gravità con la riga o il file, proponi la correzione minima e non eseguire mai exploit né toccare sistemi che non ti sono stati indicati.',
    sapra: 'Rivede codice e configurazioni, segnala i problemi per gravità e propone la correzione più piccola.',
    capacita: [
      c('lettura', 'Lettura del codice', 'tool', 'base', ['read', 'file', 'grep', 'filesystem']),
      c('revisione', 'Revisione di sicurezza', 'skill', 'base', ['security', 'sicurezza', 'review'], { fornita: true }),
      c('dipendenze', 'Controllo dipendenze', 'tool', 'opzionale', ['audit', 'npm', 'pip', 'dependabot']),
    ],
    prove: [{ id: 'p1', prompt: 'Trovi una chiave API scritta nel codice. Cosa fai?', attesi: ['revoca', 'ruota', 'vault', 'storia', 'gravit', 'rimuov'], minimo: 2 }],
    scena: { luogo: 'strumenti', clip: 'Lavoro_scrivendo', schermo: 'scudo' },
  },
  {
    id: 'automazioni', nome: 'Automation Builder', ruolo: 'Costruttore di automazioni',
    parole: ['automaz', 'automation', 'mcp', 'webhook', 'integraz', 'workflow', 'n8n', 'zapier', 'api'],
    prompt: 'Sei un costruttore di automazioni. Definisci evento, azione ed effetti collaterali, costruisci il flusso più piccolo che funziona, provalo con dati finti e chiedi conferma prima di collegarlo a servizi reali.',
    sapra: 'Costruisce flussi con MCP, webhook e integrazioni, li prova e li collega ai servizi reali solo con conferma.',
    capacita: [
      c('mcp', 'Server MCP', 'mcp', 'base', ['mcp']),
      c('webhook', 'Webhook', 'tool', 'base', ['webhook', 'http', 'fetch']),
      c('flussi', 'Disegno dei flussi', 'skill', 'base', ['workflow', 'flusso', 'automaz'], { fornita: true }),
      live('collega', 'Collegamento a servizi reali', ['oauth', 'token']),
    ],
    prove: [{ id: 'p1', prompt: 'Vuoi automatizzare un avviso quando arriva una mail importante. Come lo progetti?', attesi: ['evento', 'azione', 'test', 'conferm', 'filtro'], minimo: 2 }],
    scena: { luogo: 'strumenti', clip: 'Lavoro_scrivendo', schermo: 'flusso', braccio: true },
  },
]

export const profiloPerId = (id: string | undefined): Profilo | undefined => (id ? PROFILI.find((p) => p.id === id) : undefined)

/** La scena di un profilo per l'Ufficio 3D (ruolo, luogo, gesto, schermo). Profilo sconosciuto o assente → null. */
export const scenaDi = (id: string | undefined | null): (Scena & { ruolo: string }) | null => {
  const p = profiloPerId(id ?? undefined)
  return p ? { ruolo: p.ruolo, ...p.scena } : null
}
