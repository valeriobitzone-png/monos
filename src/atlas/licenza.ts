// Atlas: controllo licenze FAIL-CLOSED. Qui c'è solo logica pura (provabile): nessuna rete, nessun file.
// Regola: ciò che entra nel catalogo dei componenti grafici deve avere una licenza AMMESSA dalla politica, provata sul testo della licenza.
// Politica di Valerio (10 nov 2026): MIT e Apache-2.0, dichiarando cosa si prende. Il mandato originale era «solo MIT»: resta disponibile come politica 'MIT_ONLY'.
// Tutto il resto è BLOCKED con un motivo leggibile. Il dubbio non passa mai: manca il testo, manca la nota di copyright, licenza discordante → non approvato.

export type Decisione = 'MIT_VERIFICATO' | 'APACHE_VERIFICATO' | 'PERMISSIVA_VERIFICATA' | 'REVISIONE_MANUALE' | 'BLOCKED'
/** Quali licenze entrano. 'MIT_E_APACHE' è la scelta in vigore; 'MIT_ONLY' è il mandato originale. */
export type Politica = 'MIT_ONLY' | 'MIT_E_APACHE' | 'PERMISSIVE'
/** Dal 10 nov 2026 (seconda risposta di Valerio): MIT, Apache-2.0 e le permissive brevi ISC, 0BSD, BSD-2/3, sempre dichiarando cosa si prende. */
export const POLITICA_IN_VIGORE: Politica = 'PERMISSIVE'
export const LICENZE_AMMESSE: Record<Politica, string[]> = { MIT_ONLY: ['MIT'], MIT_E_APACHE: ['MIT', 'Apache-2.0'], PERMISSIVE: ['MIT', 'Apache-2.0', 'ISC', '0BSD', 'BSD-2-Clause', 'BSD-3-Clause'] }
export const eAmmessa = (e: { decisione: Decisione }) => e.decisione === 'MIT_VERIFICATO' || e.decisione === 'APACHE_VERIFICATO' || e.decisione === 'PERMISSIVA_VERIFICATA'
export type CodiceRifiuto =
  | 'REJECT_NON_MIT' | 'REJECT_MIXED_UNTIL_FILE_AUDIT' | 'REJECT_PAID_OR_RESTRICTED' | 'REJECT_UNVERIFIED_ASSET'

export interface Esito {
  decisione: Decisione
  /** Espressione SPDX normalizzata (o null se non leggibile). */
  spdx: string | null
  codice: CodiceRifiuto | null
  /** Motivo in italiano, mostrabile all'utente. */
  motivo: string
  /** Riga di copyright trovata nel testo della licenza (serve per THIRD_PARTY_NOTICES). */
  copyright: string | null
  /** Cosa si deve fare per usarla: conservare LICENSE, NOTICE, indicare le modifiche. Vuoto per MIT (basta la nota di copyright). */
  obblighi?: string[]
}

export interface DatiLicenza {
  /** Campo `license` del package.json pinnato (stringa, {type} oppure vecchio `licenses: [...]`). */
  manifest: unknown
  /** Testo del file LICENSE del PACCHETTO (non del repo). Assente = non provato. */
  testoLicenza?: string | null
  /** Testo della licenza alla radice del repo, se diversa dal pacchetto. */
  testoRadice?: string | null
}

const ALTRE_NOTE: Record<string, string> = {
  'ISC': 'ISC è permissiva ma non è tra le licenze ammesse da questa politica.',
  'APACHE-2.0': 'Apache-2.0 è permissiva ma non è MIT: non entra con la politica «solo MIT».',
  'BSD-2-CLAUSE': 'BSD non è tra le licenze ammesse da questa politica.', 'BSD-3-CLAUSE': 'BSD non è tra le licenze ammesse da questa politica.',
  'CC0-1.0': 'CC0 non è MIT: asset e modelli CC0 restano fuori dal catalogo MIT.',
  'OFL-1.1': 'OFL (font) non è MIT: nessun file font senza prova MIT sul singolo file.',
  '0BSD': '0BSD non è tra le licenze ammesse da questa politica.', 'MPL-2.0': 'MPL-2.0 non è MIT.', 'LGPL-2.1': 'LGPL non è MIT.', 'GPL-3.0': 'GPL non è MIT.',
}

/** Porta qualunque forma del campo `license` a una stringa SPDX in maiuscolo/minuscolo coerente, oppure null. */
export function leggiSpdx(manifest: unknown): string | null {
  if (typeof manifest === 'string') return manifest.trim() || null
  if (manifest && typeof manifest === 'object') {
    const m = manifest as { type?: unknown; licenses?: unknown }
    if (typeof m.type === 'string') return m.type.trim() || null
    if (Array.isArray(m.licenses)) {
      const tipi = m.licenses.map(l => (l && typeof l === 'object' ? (l as { type?: unknown }).type : l)).filter((t): t is string => typeof t === 'string')
      if (tipi.length) return tipi.length === 1 ? tipi[0] : `(${tipi.join(' OR ')})`
    }
  }
  return null
}

/** Il testo è la licenza MIT? Cerca le due frasi che la definiscono e rifiuta clausole aggiunte. */
export function testoEMit(t: string): boolean {
  const s = t.replace(/\s+/g, ' ')
  return /permission is hereby granted, free of charge/i.test(s) && /the above copyright notice and this permission notice shall be included/i.test(s) && /without warranty of any kind|"as is"/i.test(s)
}
export function haClausolaAggiunta(t: string): boolean {
  return /commons clause|without limiting other conditions in the license|you may not sell|non-?commercial|no[- ]?sale/i.test(t.replace(/\s+/g, ' '))
}
export function rigaCopyright(t: string): string | null {
  // Una riga di copyright vera ha l'anno o il titolare; la frase «the above copyright notice…» della licenza non conta.
  for (const riga of t.split(/\r?\n/)) {
    if (/copyright notice|copyright holders? (?:be|shall)|copyright owner/i.test(riga)) continue
    if (/(?:\bcopyright\b|\(c\)|©)/i.test(riga) && /\b(?:19|20)\d{2}\b|\bby\b|©|\(c\)/i.test(riga) && riga.trim().length >= 8) return riga.trim().slice(0, 200)
    if (/^\s*copyright\s+[A-Za-z][^\n]{6,}$/i.test(riga) && !/\b(?:holders?|owners?|notice|law)\b/i.test(riga)) return riga.trim().slice(0, 200)   // «Copyright OpenJS Foundation and other contributors»
  }
  return null
}

export function testoEApache(t: string): boolean {
  const s = t.replace(/\s+/g, ' ')
  return /apache license/i.test(s) && /version 2\.0/i.test(s)
}
/** ISC e 0BSD hanno la stessa frase di permesso; solo ISC chiede di conservare l'avviso in tutte le copie. */
export function testoEIsc(t: string): boolean {
  const s = t.replace(/\s+/g, ' ')
  return /permission to use, copy, modify, and\/or distribute this software for any purpose with or without fee is hereby granted/i.test(s) && /provided that the above copyright notice and this permission notice appear in all copies/i.test(s)
}
export function testoE0bsd(t: string): boolean {
  const s = t.replace(/\s+/g, ' ')
  return /permission to use, copy, modify, and\/or distribute this software for any purpose with or without fee is hereby granted/i.test(s) && !/provided that the above copyright notice/i.test(s)
}
export function testoEBsd(t: string): 'BSD-2-Clause' | 'BSD-3-Clause' | null {
  const s = t.replace(/\s+/g, ' ')
  if (!/redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met/i.test(s)) return null
  if (!/redistributions of source code must retain the above copyright notice/i.test(s) || !/redistributions in binary form must reproduce the above copyright notice/i.test(s)) return null
  return /neither the name of .{0,120}nor the names of (?:its )?(?:other )?contributors may be used to endorse or promote products/i.test(s) ? 'BSD-3-Clause' : 'BSD-2-Clause'
}
type Famiglia = 'mit' | 'apache' | 'isc' | '0bsd' | 'bsd2' | 'bsd3' | 'altra'
/** Tutte le licenze che il testo contiene (un file LICENSE può riunire la licenza del codice e quella di una parte, come d3-ease o d3-scale-chromatic). */
function famiglie(t: string): Exclude<Famiglia, 'altra'>[] {
  const out: Exclude<Famiglia, 'altra'>[] = []
  if (testoEMit(t)) out.push('mit')
  if (testoEApache(t)) out.push('apache')
  if (testoEIsc(t)) out.push('isc')
  if (testoE0bsd(t)) out.push('0bsd')
  const b = testoEBsd(t)
  if (b === 'BSD-3-Clause') out.push('bsd3'); else if (b === 'BSD-2-Clause') out.push('bsd2')
  return out
}
function famiglia(t: string): Famiglia { return famiglie(t)[0] ?? 'altra' }
const FAM_SPDX: Record<Exclude<Famiglia, 'altra'>, string> = { mit: 'MIT', apache: 'Apache-2.0', isc: 'ISC', '0bsd': '0BSD', bsd2: 'BSD-2-Clause', bsd3: 'BSD-3-Clause' }
const OBBLIGHI_PERMISSIVE: Record<'isc' | '0bsd' | 'bsd2' | 'bsd3', string[]> = {
  isc: ['conservare l\'avviso di copyright e il testo del permesso in tutte le copie'],
  '0bsd': [],
  bsd2: ['conservare l\'avviso di copyright, le condizioni e la clausola di esclusione nel sorgente e nella documentazione dei binari'],
  bsd3: ['conservare l\'avviso di copyright, le condizioni e la clausola di esclusione nel sorgente e nella documentazione dei binari', 'non usare il nome dell\'autore o dei contributori per promuovere il prodotto'],
}

const norm = (x: string) => x.trim().replace(/^\(+|\)+$/g, '').trim()
const nomeCanonico = (x: string) => /^mit$/i.test(x) ? 'MIT' : /^apache-2\.0$/i.test(x) ? 'Apache-2.0' : /^isc$/i.test(x) ? 'ISC' : /^0bsd$/i.test(x) ? '0BSD' : /^bsd-2-clause$/i.test(x) ? 'BSD-2-Clause' : /^bsd-3-clause$/i.test(x) ? 'BSD-3-Clause' : x

type Espressione =
  | { tipo: 'commons' } | { tipo: 'non-letta' } | { tipo: 'composta-vietata' } | { tipo: 'mista' }
  | { tipo: 'singola'; l: string } | { tipo: 'or'; l: string[] } | { tipo: 'and'; l: string[] }
/** Legge un'espressione SPDX: singola, alternative (OR), insieme (AND). Con WITH, + o misture OR/AND non si decide da soli. */
function leggiEspressione(spdx: string): Espressione {
  const s = spdx.trim()
  if (/commons[- ]clause/i.test(s)) return { tipo: 'commons' }
  if (/^(noassertion|unlicensed|none|custom|proprietary)$/i.test(s) || /^see license/i.test(s)) return { tipo: 'non-letta' }
  if (/\bWITH\b|\+/i.test(s)) return { tipo: 'composta-vietata' }
  const haOr = /\bOR\b/i.test(s), haAnd = /\bAND\b/i.test(s)
  if (haOr && haAnd) return { tipo: 'mista' }
  if (haOr) return { tipo: 'or', l: norm(s).split(/\s+OR\s+/i).map(x => nomeCanonico(norm(x))) }
  if (haAnd) return { tipo: 'and', l: norm(s).split(/\s+AND\s+/i).map(x => nomeCanonico(norm(x))) }
  return { tipo: 'singola', l: nomeCanonico(norm(s)) }
}

const blocca = (spdx: string | null, codice: CodiceRifiuto, motivo: string, copyright: string | null = null): Esito =>
  ({ decisione: 'BLOCKED', spdx, codice, motivo, copyright })

const OBBLIGHI_APACHE = ['conservare il file LICENSE', 'conservare il file NOTICE, se esiste', 'indicare le modifiche fatte ai file']

/** Giudica UN pacchetto o UN componente. Fail-closed: serve il dichiarato E il testo, e devono dire la stessa cosa. */
export function giudicaLicenza(d: DatiLicenza, politica: Politica = POLITICA_IN_VIGORE): Esito {
  const ammesse = LICENZE_AMMESSE[politica]
  const nomePolitica = politica === 'MIT_ONLY' ? 'solo MIT' : politica === 'MIT_E_APACHE' ? 'MIT e Apache-2.0' : 'MIT, Apache-2.0, ISC, 0BSD, BSD-2/3'
  const spdx = leggiSpdx(d.manifest)
  if (!spdx) return blocca(null, 'REJECT_UNVERIFIED_ASSET', 'Licenza non dichiarata: senza prova non entra.')
  const ex = leggiEspressione(spdx)
  if (ex.tipo === 'commons') return blocca(spdx, 'REJECT_PAID_OR_RESTRICTED', 'MIT con Commons Clause: non è MIT puro, vieta la rivendita.')
  if (ex.tipo === 'non-letta') return blocca(spdx, 'REJECT_UNVERIFIED_ASSET', `Licenza «${spdx}»: non verificabile, quindi bloccata.`)
  if (ex.tipo === 'composta-vietata' || ex.tipo === 'mista') return blocca(spdx, 'REJECT_MIXED_UNTIL_FILE_AUDIT', `«${spdx}» unisce più licenze o eccezioni: bloccata finché ogni file non è controllato.`)

  // Quali licenze possono essere quella effettiva del testo letto.
  let candidate: string[] = []
  if (ex.tipo === 'singola') {
    if (!ammesse.includes(ex.l)) return blocca(spdx, 'REJECT_NON_MIT', (ALTRE_NOTE[ex.l.toUpperCase()] ?? `«${ex.l}» non è tra le licenze ammesse.`) + ` Politica: ${nomePolitica}.`)
    candidate = [ex.l]
  } else if (ex.tipo === 'or') {
    const buone = ex.l.filter(l => ammesse.includes(l))
    if (!buone.length) return blocca(spdx, 'REJECT_NON_MIT', `«${spdx}»: nessuna alternativa è ammessa (politica: ${nomePolitica}).`)
    // Con «solo MIT» un'alternativa MIT non passa da sola (scelta manuale); con MIT e Apache una scelta tra licenze ammesse è sicura.
    if (politica === 'MIT_ONLY') return { decisione: 'REVISIONE_MANUALE', spdx, codice: 'REJECT_MIXED_UNTIL_FILE_AUDIT', motivo: `«${spdx}» offre MIT come ramo: serve una scelta manuale esplicita, non passa da sola.`, copyright: null }
    candidate = buone
  } else {
    // AND: tutte le licenze devono essere ammesse. Con le politiche vecchie si controllano a mano; con PERMISSIVE le prova il testo, se le contiene tutte.
    if (ex.l.some(l => !ammesse.includes(l))) return blocca(spdx, 'REJECT_MIXED_UNTIL_FILE_AUDIT', `«${spdx}» unisce licenze non tutte ammesse: bloccata finché ogni file non è controllato.`)
    if (politica === 'PERMISSIVE') candidate = ex.l
    else return { decisione: 'REVISIONE_MANUALE', spdx, codice: 'REJECT_MIXED_UNTIL_FILE_AUDIT', motivo: `«${spdx}» unisce licenze ammesse: serve controllare i file uno per uno.`, copyright: null }
  }

  const testo = d.testoLicenza ?? null
  if (!testo || !testo.trim()) return blocca(spdx, 'REJECT_UNVERIFIED_ASSET', `Il manifest dice ${spdx} ma il file LICENSE del pacchetto non è stato letto: dichiarato, non provato.`)
  if (haClausolaAggiunta(testo)) return blocca(spdx, 'REJECT_PAID_OR_RESTRICTED', 'Il testo della licenza contiene una clausola aggiunta (non è la licenza pura).')
  if (politica === 'PERMISSIVE') return giudicaTestoPermissivo(spdx, ex, candidate, testo, d.testoRadice ?? null)
  const fam = famiglia(testo)
  const famAmmessa = (f: Famiglia) => f !== 'altra' && candidate.includes(FAM_SPDX[f])
  if (!famAmmessa(fam)) return blocca(spdx, 'REJECT_NON_MIT', `Il manifest dice ${spdx} ma il testo della licenza non corrisponde (è ${fam === 'altra' ? 'un\'altra licenza' : FAM_SPDX[fam]}).`)
  if (d.testoRadice && d.testoRadice.trim()) {
    if (haClausolaAggiunta(d.testoRadice)) return blocca(spdx, 'REJECT_PAID_OR_RESTRICTED', 'La licenza alla radice del repo ha una clausola aggiunta: diversa da quella del pacchetto.')
    if (famiglia(d.testoRadice) !== fam) return blocca(spdx, 'REJECT_MIXED_UNTIL_FILE_AUDIT', 'La licenza alla radice del repo è diversa da quella del pacchetto: licenze discordanti.')
  }
  const cr = rigaCopyright(testo)
  if (fam === 'apache') return { decisione: 'APACHE_VERIFICATO', spdx: 'Apache-2.0', codice: null, motivo: 'Apache-2.0: testo letto. Va dichiarata, con LICENSE e NOTICE conservati.', copyright: cr, obblighi: OBBLIGHI_APACHE }
  if (fam === 'isc' || fam === '0bsd' || fam === 'bsd2' || fam === 'bsd3') {
    if (fam !== '0bsd' && !cr) return { decisione: 'REVISIONE_MANUALE', spdx: FAM_SPDX[fam], codice: null, motivo: `${FAM_SPDX[fam]} senza riga di copyright: la nota va conservata, serve controllo manuale.`, copyright: null }
    return { decisione: 'PERMISSIVA_VERIFICATA', spdx: FAM_SPDX[fam], codice: null, motivo: `${FAM_SPDX[fam]}: testo letto${cr ? ' e riga di copyright trovata' : ''}. Va dichiarata.`, copyright: cr, obblighi: OBBLIGHI_PERMISSIVE[fam] }
  }
  if (!cr) return { decisione: 'REVISIONE_MANUALE', spdx: 'MIT', codice: null, motivo: 'MIT ma senza riga di copyright: la nota va conservata, serve controllo manuale.', copyright: null }
  return { decisione: 'MIT_VERIFICATO', spdx: 'MIT', codice: null, motivo: 'MIT esatto, testo e riga di copyright letti.', copyright: cr }
}

const OBBLIGHI_MIT = ['conservare l\'avviso di copyright e il testo MIT']
/** Con PERMISSIVE vale il TESTO: un file LICENSE può contenere più licenze ammesse (d3-ease, victory-vendor). Se il manifest non coincide ma il testo è tutto ammesso, si accetta e si scrive la discordanza. */
function giudicaTestoPermissivo(spdx: string, ex: Espressione, candidate: string[], testo: string, radice: string | null): Esito {
  const fams = famiglie(testo)
  if (!fams.length) return blocca(spdx, 'REJECT_NON_MIT', `Il manifest dice ${spdx} ma il testo non è una delle licenze ammesse (MIT, Apache-2.0, ISC, 0BSD, BSD-2/3).`)
  if (radice && radice.trim()) {
    if (haClausolaAggiunta(radice)) return blocca(spdx, 'REJECT_PAID_OR_RESTRICTED', 'La licenza alla radice del repo ha una clausola aggiunta: diversa da quella del pacchetto.')
    const fr = famiglie(radice)
    if (fr.length && !fr.some(f => fams.includes(f)) ) return blocca(spdx, 'REJECT_MIXED_UNTIL_FILE_AUDIT', 'La licenza alla radice del repo è diversa da quella del pacchetto: licenze discordanti.')
  }
  const nomi = fams.map(f => FAM_SPDX[f])
  const coincide = ex.tipo === 'and' ? (ex as { l: string[] }).l.every(l => nomi.includes(l)) : nomi.some(n => candidate.includes(n))
  const nota = coincide ? '' : ` Discordanza: il manifest dice ${spdx}, il testo contiene ${nomi.join(' + ')}; vale il testo.`
  const cr = rigaCopyright(testo)
  const senzaRiga = fams.every(f => f === '0bsd' || f === 'apache')   // 0BSD e Apache-2.0 non chiedono una riga di copyright nel testo
  if (!cr && !senzaRiga) return { decisione: 'REVISIONE_MANUALE', spdx: nomi.join(' + '), codice: null, motivo: `${nomi.join(' + ')} senza riga di copyright: la nota va conservata, serve controllo manuale.${nota}`, copyright: null }
  const obblighi = [...new Set(fams.flatMap(f => f === 'apache' ? OBBLIGHI_APACHE : f === 'mit' ? OBBLIGHI_MIT : OBBLIGHI_PERMISSIVE[f]))]
  if (fams.length === 1 && fams[0] === 'mit' && coincide) return { decisione: 'MIT_VERIFICATO', spdx: 'MIT', codice: null, motivo: 'MIT esatto, testo e riga di copyright letti.', copyright: cr }
  if (fams.length === 1 && fams[0] === 'apache' && coincide) return { decisione: 'APACHE_VERIFICATO', spdx: 'Apache-2.0', codice: null, motivo: 'Apache-2.0: testo letto. Va dichiarata, con LICENSE e NOTICE conservati.', copyright: cr, obblighi }
  const unico = fams.length === 1 ? nomi[0] : nomi.join(' + ')
  return { decisione: fams.length === 1 && fams[0] === 'mit' ? 'MIT_VERIFICATO' : 'PERMISSIVA_VERIFICATA', spdx: unico, codice: null, motivo: `${unico}: testo letto${cr ? ' e riga di copyright trovata' : ''}. Va dichiarata.${nota}`, copyright: cr, obblighi: fams.length === 1 && fams[0] === 'mit' ? undefined : obblighi }
}

// ---------- chiusura delle dipendenze e degli asset ----------

export interface NodoDip { nome: string; versione: string; esito: Esito; /** 'runtime' entra nell'export, 'sviluppo' no. */ ambito: 'runtime' | 'sviluppo' }
export interface EsitoChiusura { ok: boolean; bloccanti: { nome: string; versione: string; motivo: string }[]; contati: number; scartatiSviluppo: number }

/** Tutta la catena che VIENE DISTRIBUITA deve essere MIT_VERIFICATO. Gli strumenti di sviluppo non contano, ma restano contati a parte. */
export function giudicaChiusura(nodi: NodoDip[]): EsitoChiusura {
  const runtime = nodi.filter(n => n.ambito === 'runtime')
  const bloccanti = runtime.filter(n => !eAmmessa(n.esito)).map(n => ({ nome: n.nome, versione: n.versione, motivo: `${n.esito.spdx ?? '?'}: ${n.esito.motivo}` }))
  return { ok: bloccanti.length === 0, bloccanti, contati: runtime.length, scartatiSviluppo: nodi.length - runtime.length }
}

export interface AssetDichiarato { percorso: string; tipo: 'icona' | 'font' | 'modello3d' | 'texture' | 'immagine' | 'shader' | 'dati'; licenza?: string | null; sha256?: string | null; testoLicenza?: string | null }

/** Un asset senza prova esatta (licenza MIT, testo, SHA-256) è bloccato: CC0, OFL e simili non sono MIT. */
export function giudicaAsset(a: AssetDichiarato, politica: Politica = POLITICA_IN_VIGORE): Esito {
  if (!a.licenza) return blocca(null, 'REJECT_UNVERIFIED_ASSET', `${a.tipo} «${a.percorso}»: licenza sconosciuta.`)
  if (!a.sha256) return blocca(a.licenza, 'REJECT_UNVERIFIED_ASSET', `${a.tipo} «${a.percorso}»: manca l'impronta SHA-256 del file.`)
  const e = giudicaLicenza({ manifest: a.licenza, testoLicenza: a.testoLicenza }, politica)
  if (e.decisione === 'BLOCKED') return { ...e, motivo: `${a.tipo} «${a.percorso}»: ${e.motivo}` }
  return e
}

// ---------- import che portano una licenza diversa ----------

/** Import frequenti con licenza FUORI dalla politica (ISC, a pagamento, miste) e il sostituto proposto. Serve a proporre la correzione, non ad approvarla. */
export const SOSTITUTI_MIT: Record<string, { licenza: string; sostituto: string }> = {
  'lucide-react': { licenza: 'ISC', sostituto: 'oggi ammesso con la politica PERMISSIVE; nel prodotto resta Tabler (MIT)' },
  'react-icons': { licenza: 'per set diversi', sostituto: 'un solo set MIT (Tabler, Phosphor, Heroicons, Feather)' },
  'gsap': { licenza: 'GreenSock Standard', sostituto: 'CSS e Web Animations' },
  'tldraw': { licenza: 'commerciale', sostituto: 'React Flow o Konva (MIT)' },
}
export function sostitutoMit(nomePacchetto: string) { return SOSTITUTI_MIT[nomePacchetto] ?? null }
