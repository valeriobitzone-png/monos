// Capsula di sessione: invece di rimandare ad ogni turno tutta la conversazione (o di tagliarla a caso), i messaggi vecchi diventano
// un piccolo JSON fatto solo di ciò che è stato davvero detto: richieste, esiti, file, indirizzi, quanti blocchi di codice. Nessuna
// chiamata a un modello (quindi nessun costo e nessuna invenzione): estrazione a regole, uguale per ogni abbonamento o chiave.
// Il confine avanza a blocchi, così la capsula resta identica per più turni e la parte iniziale del prompt si può riusare (cache).
import type { Messaggio } from './hermes.ts'

export interface Capsula { v: 1; n: number; turni: { u?: string; r?: string; e?: string[] }[]; file?: string[]; url?: string[]; codice?: number; persi?: number; aperta?: string; fatti?: string[] }
export interface OpzioniCapsula { interi?: number; blocco?: number; maxCar?: number }

const frase = (t: string, max: number): string => {
  const pulito = t.replace(/```[\s\S]*?```/g, ' ').replace(/\s+/g, ' ').trim()
  const f = /^.{12,}?[.!?](?=\s|$)/.exec(pulito)?.[0] ?? pulito
  return f.length <= max ? f : `${f.slice(0, max).replace(/\s+\S*$/, '')}…`
}
const ESITO = /^(?:[-*•]\s*)?(?:decis[oa]|scelt[oa]|fatto|creat[oa]|aggiunt[oa]|corrett[oa]|risolt[oa]|usiamo|useremo|userò|conclusione|attenzione|manca|errore)\b.{0,140}/i
const PAROLE = /\b(?:ricorda|decis[oa]|decidiamo|importante|limite|scadenza|budget|massimo|minimo|obbligatori[oa]|vietato|mai|sempre|solo|usa|usiamo|useremo|responsabile|fonti|fase|piano|deve|devono|non)\b/i
const modello = (f: string): string => f.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').slice(0, 60)
/** Le frasi che portano un dato da non perdere (limiti, divieti, scelte, numeri, nomi di file), ovunque stiano nella conversazione.
 *  Le strutture che si ripetono quasi uguali (es. «punto 4 … punto 6 …») sono riempitivo e si scartano dopo la seconda volta. */
function frasiChiave(vecchi: Pick<Messaggio, 'ruolo' | 'testo'>[], max: number, maxCar: number): string[] {
  const viste = new Map<string, number>(), cand: { f: string; i: number; p: number }[] = []
  let i = 0
  for (const m of vecchi) {
    for (const f0 of m.testo.replace(/```[\s\S]*?```/g, ' ').split(/(?<=[.!?])\s+|\n+/)) {
      const f = f0.replace(/^\s*(?:[-*•]\s*)?/, '').trim()
      if (f.length < 12 || f.length > 200) continue
      const k = modello(f), n = (viste.get(k) ?? 0) + 1; viste.set(k, n)
      if (n > 2) continue
      const p = (PAROLE.test(f) ? 2 : 0) + (/\b\d{2,}\b|\d+\s*(?:%|€|euro|min|ore|giorni)/i.test(f) ? 2 : 0) + (f.match(FILE) ? 2 : 0) + (/^(?:ricorda|ho deciso|decis|importante|attenzione)/i.test(f) ? 3 : 0) + (/\b[A-Z][a-zà-ù]+\s+[A-Z][a-zà-ù]+\b/.test(f) ? 1 : 0)
      if (p >= 2) cand.push({ f: f.slice(0, 150), i: i++, p })
    }
  }
  const scelte = [...cand].sort((a, b) => b.p - a.p || a.i - b.i).slice(0, max)
  let tot = 0
  const entrano = scelte.filter((c) => (tot += c.f.length + 3) <= maxCar)
  return entrano.sort((a, b) => a.i - b.i).map((c) => c.f)
}
const FILE = /(?:[\w.-]+\/)*[\w.-]+\.(?:tsx?|jsx?|json|md|swift|kt|py|css|html|sh|yml|yaml|toml)\b/g
const URL_ = /https?:\/\/[^\s)>\]"']+/g

export function costruisciCapsula(vecchi: Pick<Messaggio, 'ruolo' | 'testo'>[], maxCar = 1600): Capsula {
  const file = new Set<string>(), url = new Set<string>()
  let codice = 0
  const turni: Capsula['turni'] = []
  let cur: Capsula['turni'][number] = {}
  for (const m of vecchi) {
    codice += (m.testo.match(/```/g)?.length ?? 0) / 2 | 0
    for (const f of m.testo.match(FILE) ?? []) if (file.size < 14) file.add(f)
    for (const u of m.testo.match(URL_) ?? []) if (url.size < 6) url.add(u)
    if (m.ruolo === 'utente') { if (cur.u || cur.r) { turni.push(cur); cur = {} } cur.u = frase(m.testo, 140) }
    else {
      cur.r = frase(m.testo, 140)
      const es = m.testo.replace(/```[\s\S]*?```/g, '').split('\n').map((r) => r.trim()).filter((r) => ESITO.test(r)).slice(0, 2).map((r) => r.slice(0, 150))
      if (es.length) cur.e = es
    }
  }
  if (cur.u || cur.r) turni.push(cur)
  const fatti = frasiChiave(vecchi, 12, Math.round(maxCar * 0.5))
  const c: Capsula = { v: 1, n: vecchi.length, ...(fatti.length ? { fatti } : {}), turni, ...(file.size ? { file: [...file] } : {}), ...(url.size ? { url: [...url] } : {}), ...(codice ? { codice } : {}) }
  // domanda ancora aperta: l'ultima richiesta con «?» a cui non è seguita una risposta
  const ultimo = turni[turni.length - 1]
  if (ultimo?.u?.includes('?') && !ultimo.r) c.aperta = ultimo.u
  while (JSON.stringify(c).length > maxCar && c.turni.length > 2) { c.turni.shift(); c.persi = (c.persi ?? 0) + 1 }   // si perdono i turni più antichi, mai i più recenti; il conto dice quanti (come il «loss report» di context-diamond)
  return c
}

/** Storia ridotta: capsula dei messaggi vecchi + ultimi messaggi interi. Con pochi messaggi non cambia nulla. */
export function conCapsula<T extends Pick<Messaggio, 'ruolo' | 'testo'>>(storia: T[], o: OpzioniCapsula = {}): T[] {
  const interi = Math.max(2, o.interi ?? 6), blocco = Math.max(1, o.blocco ?? 4)
  if (storia.length <= interi + blocco) return storia
  const taglio = Math.floor((storia.length - interi) / blocco) * blocco   // confine a blocchi: stabile per più turni
  if (taglio < 2) return storia
  const testo = `[Riassunto automatico dei ${taglio} messaggi precedenti, JSON: fatti=frasi da non perdere, u=richiesta dell'utente, r=risposta, e=esiti, persi=turni omessi per spazio]\n${JSON.stringify(costruisciCapsula(storia.slice(0, taglio), o.maxCar))}`
  const resto = storia.slice(taglio)
  if (resto[0].ruolo === 'utente') return [{ ...resto[0], testo: `${testo}\n\n${resto[0].testo}` }, ...resto.slice(1)]
  return [{ ...resto[0], ruolo: 'utente', testo } as T, ...resto]
}
