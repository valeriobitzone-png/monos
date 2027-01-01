// MonoCapabilityVerifier · controlla dipendenze, autorizzazioni e canale: una capacità è «effettiva» solo se è disponibile, verificata,
// autorizzata e raggiungibile dalla chat di Monos. Così un MONOS non promette ciò che il suo runtime non gli consente.
import { piano as norm } from './testo.ts'
import type { Piano, CapAbbinata } from './abbinatore.ts'
import type { ProvaDef } from './profili.ts'
import { CATEGORIE, type Categoria } from '../lib/permessiProgramma.ts'
import { canaleDi, nomeFramework, type Inventario } from './scanner.ts'

const NOME_CAT = Object.fromEntries(CATEGORIE.map((c) => [c.id, c.nome])) as Record<Categoria, string>
export interface Bloccata { voce: CapAbbinata; motivo: string }
export type Azione =
  | { tipo: 'permesso'; id: string; titolo: string; dettaglio: string }
  | { tipo: 'skillpack'; id: string; titolo: string; dettaglio: string; cartella: string }
export interface Esito {
  effettive: CapAbbinata[]
  bloccate: Bloccata[]
  daVerificare: CapAbbinata[]
  mancanti: CapAbbinata[]
  /** Cose che MONOS farebbe solo dopo il consenso esplicito dell'utente. */
  daApprovare: Azione[]
  avvisi: string[]
}

/** `concessi`: le categorie di permessi del programma che l'utente ha acceso e che il programma sa far rispettare (vedi permessiProgramma.ts). */
const SERVE: Record<string, Categoria> = { mcp: 'connettori', tool: 'comandi', skill: 'leggi' }
export function verifica(p: Piano, inv: Inventario, consensi: string[] = [], concessi: Categoria[] = []): Esito {
  const canale = canaleDi(p.framework)
  const e: Esito = { effettive: [], bloccate: [], daVerificare: [], mancanti: [], daApprovare: [], avvisi: [] }
  for (const v of p.voci) {
    const { cap } = v
    if (v.stato === 'mancante') { e.mancanti.push(v); if (cap.livello === 'permesso') e.daApprovare.push({ tipo: 'permesso', id: cap.id, titolo: cap.nome, dettaglio: cap.nota ?? 'Permesso dedicato.' }); continue }
    if (v.stato === 'da_verificare') { e.daVerificare.push(v); continue }
    if (v.stato === 'ereditata' && v.verificata === false && cap.tipo !== 'modello') { e.daVerificare.push(v); continue }
    // permessi dedicati: restano spenti finché l'utente non li concede
    if (cap.livello === 'permesso' && !consensi.includes(cap.id)) {
      e.bloccate.push({ voce: v, motivo: 'Serve il tuo permesso dedicato.' })
      e.daApprovare.push({ tipo: 'permesso', id: cap.id, titolo: cap.nome, dettaglio: cap.nota ?? 'Permesso dedicato.' })
      continue
    }
    // gli strumenti del framework arrivano alla chat solo se il canale li porta
    if (v.stato === 'ereditata' && cap.tipo !== 'modello' && canale !== 'harness') {
      const serve = SERVE[cap.tipo]
      if (canale === 'programma' && serve && concessi.includes(serve)) { e.effettive.push(v); continue }
      e.bloccate.push({ voce: v, motivo: canale === 'programma'
        ? `Il programma ce l’ha, ma non gli hai ancora dato il permesso «${serve ? NOME_CAT[serve] : 'di lavorare'}»: accendilo qui sotto, in «Cosa può fare il programma».`
        : 'Questo collegamento non ha strumenti: per farlo serve un programma o un harness collegato.' })
      continue
    }
    e.effettive.push(v)
  }
  if (p.framework === 'deepseek') e.avvisi.push('DeepSeek Harness è un prototipo orientato al coding: conta solo ciò che l’installazione espone davvero.')
  if (!inv.rilevato && canale === 'harness') e.avvisi.push('Il framework non è stato esaminato: nessuna capacità dello strumento è verificata.')
  if (inv.rilevato && inv.cartellaSkill && ['claude-code', 'hermes', 'openclaw'].includes(p.framework)) {
    e.daApprovare.push({ tipo: 'skillpack', id: p.profilo.id, titolo: `Aggiungere lo SkillPack «${p.profilo.nome}»`, dettaglio: `Scrive una sola cartella con un file SKILL.md in ${inv.cartellaSkill}. Non tocca altro e non sovrascrive.`, cartella: inv.cartellaSkill })
  }
  return e
}

// ───────── Istruzioni del MONOS ─────────
const MAX_ISTRUZIONI = 1500
/** Il testo che il MONOS riceve come messaggio di sistema: identità del profilo, cosa può fare davvero, cosa NON deve promettere. */
export const MARCATORE = '[Profilo '
/** Le istruzioni scritte a mano dall'utente, senza il blocco che Monos aggiunge: così ricalcolarle non le duplica. */
export function separaBase(istruzioni: string | undefined): string {
  const t = istruzioni ?? ''
  const i = t.indexOf(MARCATORE)
  return (i >= 0 ? t.slice(0, i) : t).trim()
}
export function componiIstruzioni(p: Piano, e: Esito, base?: string): string {
  const puo = e.effettive.map((v) => v.cap.nome)
  const non = [...e.bloccate.map((b) => b.voce.cap.nome), ...e.mancanti.map((v) => v.cap.nome), ...e.daVerificare.map((v) => v.cap.nome)]
  const righe = [`${MARCATORE}${p.profilo.id}]`, p.profilo.prompt]
  if (puo.length) righe.push(`Capacità su cui puoi contare: ${puo.join(', ')}.`)
  if (non.length) righe.push(`Non hai a disposizione (non promettere di farlo, dillo): ${non.join(', ')}.`)
  if (p.aggiunte.length) righe.push(`Preferenze dell’utente: ${p.aggiunte.join('; ')}.`)
  const blocco = righe.join('\n')
  const extra = separaBase(base)
  // il blocco del profilo ha la precedenza: se manca spazio si accorcia il testo dell'utente, non il profilo
  const spazio = MAX_ISTRUZIONI - blocco.length - 2
  const testoUtente = extra ? (extra.length <= spazio ? extra : spazio > 20 ? `${extra.slice(0, spazio - 1).trimEnd()}…` : '') : ''
  const tutto = testoUtente ? `${testoUtente}\n\n${blocco}` : blocco
  return tutto.length <= MAX_ISTRUZIONI ? tutto : `${tutto.slice(0, MAX_ISTRUZIONI - 1).trimEnd()}…`
}

// ───────── Prove ─────────
export interface EsitoProva { id: string; ok: boolean; trovate: string[]; risposta: string }
/** Esegue le prove del profilo con una funzione che interroga davvero il MONOS. Una prova passa se la risposta contiene almeno `minimo` parole attese. */
export async function eseguiProve(prove: ProvaDef[], chiama: (prompt: string) => Promise<string>): Promise<{ esiti: EsitoProva[]; qualita: number | null }> {
  const esiti: EsitoProva[] = []
  for (const pr of prove) {
    let risposta = ''
    try { risposta = await chiama(pr.prompt) } catch { risposta = '' }
    const t = norm(risposta)
    const trovate = pr.attesi.filter((a) => t.includes(norm(a)))
    esiti.push({ id: pr.id, ok: trovate.length >= pr.minimo, trovate, risposta: risposta.slice(0, 400) })
  }
  const risposte = esiti.filter((x) => x.risposta)
  return { esiti, qualita: risposte.length ? esiti.filter((x) => x.ok).length / esiti.length : null }
}
