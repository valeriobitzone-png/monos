// Collegamento di ogni MONOS a un servizio di intelligenza: chiave API di un provider, OpenRouter con login, server locale o Hermes.
// Non provato con chiavi vere da questo ambiente: i flussi sono scritti sulla documentazione dei provider e coperti da prove con risposte finte.
import type { PermessiProgramma } from './permessiProgramma.ts'
import { normalizza as normalizzaUrl } from './hermes.ts'
import type { Messaggio, EsitoProva } from './hermes.ts'

export type ServizioId = 'anthropic' | 'openai' | 'gemini' | 'openrouter' | 'xai' | 'deepseek' | 'moonshot' | 'qwen'
  | 'mistral' | 'groq' | 'together' | 'fireworks' | 'cerebras' | 'nvidia' | 'huggingface' | 'deepinfra' | 'sambanova' | 'cohere' | 'vercel' | 'altro'
/** Formato dell'API: «openai» (chat/completions), «anthropic» (messages), «responses» (OpenAI Responses, usato dal login ChatGPT)
 *  o «programma» (un programma installato sul Mac, lanciato dall'app). */
export type Formato = 'openai' | 'anthropic' | 'responses' | 'programma'
export interface Servizio {
  id: ServizioId
  nome: string
  formato: 'openai' | 'anthropic'
  base: string
  /** Pezzo tra la base e /chat/completions o /models. */
  prefisso: string
  /** Dove l'utente crea la chiave. */
  paginaChiavi: string
  /** Aspetto tipico della chiave: serve solo ad avvisare, non a rifiutare. */
  inizio?: string
  /** Login diretto senza copiare la chiave. */
  oauth?: boolean
  nota: string
}

export const SERVIZI: Servizio[] = [
  { id: 'anthropic', nome: 'Anthropic · Claude', formato: 'anthropic', base: 'https://api.anthropic.com', prefisso: '/v1', paginaChiavi: 'https://console.anthropic.com/settings/keys', inizio: 'sk-ant-',
    nota: 'Chiave API della Console Anthropic (a consumo). Se hai l’abbonamento Claude, scegli «Abbonamento» → Claude Code: usa quello, senza chiave.' },
  { id: 'openai', nome: 'OpenAI', formato: 'openai', base: 'https://api.openai.com', prefisso: '/v1', paginaChiavi: 'https://platform.openai.com/api-keys', inizio: 'sk-',
    nota: 'Chiave API della piattaforma OpenAI (a consumo). Se hai ChatGPT, scegli «Abbonamento» → Accedi con ChatGPT.' },
  { id: 'gemini', nome: 'Google · Gemini', formato: 'openai', base: 'https://generativelanguage.googleapis.com/v1beta/openai', prefisso: '', paginaChiavi: 'https://aistudio.google.com/apikey', inizio: 'AIza',
    nota: 'La chiave si crea gratis in Google AI Studio.' },
  { id: 'openrouter', nome: 'OpenRouter', formato: 'openai', base: 'https://openrouter.ai/api', prefisso: '/v1', paginaChiavi: 'https://openrouter.ai/keys', inizio: 'sk-or-', oauth: true,
    nota: 'Un solo conto per molti modelli. Puoi entrare con il login, senza copiare nulla.' },
  { id: 'xai', nome: 'xAI · Grok', formato: 'openai', base: 'https://api.x.ai', prefisso: '/v1', paginaChiavi: 'https://console.x.ai', inizio: 'xai-',
    nota: 'Chiave API di xAI (a consumo). Con l’abbonamento Grok usa «Abbonamento» → Grok.' },
  { id: 'deepseek', nome: 'DeepSeek', formato: 'openai', base: 'https://api.deepseek.com', prefisso: '', paginaChiavi: 'https://platform.deepseek.com/api_keys', inizio: 'sk-',
    nota: 'DeepSeek non ha un abbonamento da usare qui: si entra solo con la chiave API.' },
  { id: 'moonshot', nome: 'Moonshot · Kimi', formato: 'openai', base: 'https://api.moonshot.ai', prefisso: '/v1', paginaChiavi: 'https://platform.moonshot.ai/console/api-keys', inizio: 'sk-',
    nota: 'Chiave API della piattaforma Moonshot (a consumo). Con l’abbonamento Kimi usa «Abbonamento» → Kimi Code.' },
  { id: 'qwen', nome: 'Alibaba · Qwen', formato: 'openai', base: 'https://dashscope-intl.aliyuncs.com/compatible-mode', prefisso: '/v1', paginaChiavi: 'https://modelstudio.console.alibabacloud.com/?tab=dashboard#/api-key', inizio: 'sk-',
    nota: 'Chiave API di Alibaba Model Studio (a consumo, sede internazionale). Con Qwen Code usa «Abbonamento» → Qwen Code.' },
  { id: 'mistral', nome: 'Mistral', formato: 'openai', base: 'https://api.mistral.ai', prefisso: '/v1', paginaChiavi: 'https://console.mistral.ai/api-keys',
    nota: 'Chiave API della piattaforma Mistral (a consumo).' },
  { id: 'groq', nome: 'Groq', formato: 'openai', base: 'https://api.groq.com/openai', prefisso: '/v1', paginaChiavi: 'https://console.groq.com/keys', inizio: 'gsk_',
    nota: 'Modelli aperti molto veloci. Esiste un piano gratuito con limiti.' },
  { id: 'together', nome: 'Together AI', formato: 'openai', base: 'https://api.together.xyz', prefisso: '/v1', paginaChiavi: 'https://api.together.ai/settings/api-keys',
    nota: 'Modelli aperti a consumo.' },
  { id: 'fireworks', nome: 'Fireworks AI', formato: 'openai', base: 'https://api.fireworks.ai/inference', prefisso: '/v1', paginaChiavi: 'https://app.fireworks.ai/settings/users/api-keys', inizio: 'fw_',
    nota: 'Modelli aperti a consumo. I nomi dei modelli sono del tipo «accounts/fireworks/models/…».' },
  { id: 'cerebras', nome: 'Cerebras', formato: 'openai', base: 'https://api.cerebras.ai', prefisso: '/v1', paginaChiavi: 'https://cloud.cerebras.ai', inizio: 'csk-',
    nota: 'Inferenza molto veloce di modelli aperti.' },
  { id: 'nvidia', nome: 'NVIDIA NIM', formato: 'openai', base: 'https://integrate.api.nvidia.com', prefisso: '/v1', paginaChiavi: 'https://build.nvidia.com', inizio: 'nvapi-',
    nota: 'Chiave di build.nvidia.com: modelli ospitati da NVIDIA.' },
  { id: 'huggingface', nome: 'Hugging Face', formato: 'openai', base: 'https://router.huggingface.co', prefisso: '/v1', paginaChiavi: 'https://huggingface.co/settings/tokens', inizio: 'hf_',
    nota: 'Token con permesso «Make calls to Inference Providers». Il router sceglie il fornitore del modello.' },
  { id: 'deepinfra', nome: 'DeepInfra', formato: 'openai', base: 'https://api.deepinfra.com', prefisso: '/v1/openai', paginaChiavi: 'https://deepinfra.com/dash/api_keys',
    nota: 'Modelli aperti a consumo.' },
  { id: 'sambanova', nome: 'SambaNova', formato: 'openai', base: 'https://api.sambanova.ai', prefisso: '/v1', paginaChiavi: 'https://cloud.sambanova.ai/apis',
    nota: 'Modelli aperti ospitati da SambaNova.' },
  { id: 'cohere', nome: 'Cohere', formato: 'openai', base: 'https://api.cohere.ai/compatibility', prefisso: '/v1', paginaChiavi: 'https://dashboard.cohere.com/api-keys',
    nota: 'Strato compatibile OpenAI di Cohere (modelli Command). Alcune opzioni specifiche di Cohere non ci sono.' },
  { id: 'vercel', nome: 'Vercel AI Gateway', formato: 'openai', base: 'https://ai-gateway.vercel.sh', prefisso: '/v1', paginaChiavi: 'https://vercel.com/dashboard/ai-gateway',
    nota: 'Un solo conto Vercel per molti modelli di fornitori diversi.' },
  { id: 'altro', nome: 'Altro servizio', formato: 'openai', base: '', prefisso: '/v1', paginaChiavi: '', nota: 'Qualunque servizio compatibile OpenAI: scrivi l’indirizzo.' },
]
export const servizio = (id: ServizioId | undefined): Servizio | undefined => SERVIZI.find((s) => s.id === id)

/** Un punto d'arrivo pronto all'uso: dove, con quale chiave, in quale formato. */
export interface Punto {
  formato: Formato
  base: string
  prefisso: string
  chiave: string
  /** Se c'è, la chiamata passa dal Mac: il Vault di Mono aggiunge la credenziale (qui non c'è mai) oppure lancia il programma. */
  via?: Via
}
/** Il ponte verso l'app Mac. `id`: la voce del Vault (tipo «vault») o il programma (tipo «programma»). */
export interface Via { tipo: 'vault' | 'programma'; ponte: string; codice?: string; id: string }

export function puntoDi(s: Servizio, chiave: string, urlLibero?: string): { ok: true; punto: Punto } | { ok: false; motivo: string } {
  let base = s.base
  if (s.id === 'altro') {
    const n = normalizzaUrl(urlLibero ?? '')
    if (!n.ok) return n
    base = n.base
  }
  if (!chiave.trim()) return { ok: false, motivo: 'Manca la chiave.' }
  return { ok: true, punto: { formato: s.formato, base, prefisso: s.prefisso, chiave: chiave.trim() } }
}

/** Avviso gentile se la chiave non ha l'aspetto di quel servizio (non blocca). */
export function avvisoChiave(s: Servizio, chiave: string): string {
  const k = chiave.trim()
  if (!k) return ''
  if (/\s/.test(k)) return 'La chiave contiene spazi: controlla di averla copiata intera.'
  if (s.inizio && !k.startsWith(s.inizio)) return `Di solito le chiavi di ${s.nome} iniziano con «${s.inizio}». Se sei sicuro, vai avanti.`
  return ''
}

function intestazioni(p: Punto): Record<string, string> {
  if (p.formato === 'anthropic') {
    return { 'x-api-key': p.chiave, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true', 'Content-Type': 'application/json' }
  }
  return p.chiave ? { Authorization: `Bearer ${p.chiave}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' }
}

const JSON_H = { 'Content-Type': 'application/json' }
const intestazioniVia = (via: Via): Record<string, string> => (via.codice ? { ...JSON_H, Authorization: `Bearer ${via.codice}` } : { ...JSON_H })

/** Unica porta per le chiamate ai servizi: diretta con la chiave, oppure attraverso il Vault del Mac (la credenziale non passa di qui). */
export function invia(p: Punto, percorso: string, o: { metodo?: 'GET' | 'POST'; corpo?: unknown; segnale?: AbortSignal; extra?: Record<string, string> } = {}): Promise<Response> {
  const metodo = o.metodo ?? 'GET'
  const corpo = o.corpo === undefined ? undefined : JSON.stringify(o.corpo)
  if (p.via?.tipo === 'vault') {
    const extra = { ...(p.formato === 'anthropic' ? { 'anthropic-version': '2023-06-01' } : {}), ...(corpo ? { 'content-type': 'application/json' } : {}), ...o.extra }
    return fetch(`${p.via.ponte.replace(/\/+$/, '')}/mono/v1/proxy`, {
      method: 'POST', headers: intestazioniVia(p.via), signal: o.segnale,
      body: JSON.stringify({ id: p.via.id, metodo, percorso, intestazioni: extra, ...(corpo ? { corpo } : {}) }),
    })
  }
  return fetch(`${p.base}${percorso}`, { method: metodo, headers: { ...intestazioni(p), ...o.extra }, signal: o.segnale, ...(corpo ? { body: corpo } : {}) })
}

const motivoHttp = (status: number): string =>
  status === 401 || status === 403 ? 'Il servizio non accetta la credenziale. Controlla che sia intera e attiva (o rifai l’accesso).'
    : status === 429 ? 'Troppe richieste o credito esaurito: controlla il piano del servizio.'
    : `Il servizio ha risposto con errore ${status}.`

/** Verifica credenziale e rete chiedendo l'elenco dei modelli. Restituisce solo quelli adatti alla chat. */
export async function provaPunto(p: Punto, ms = 8000): Promise<EsitoProva> {
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), ms)
  try {
    if (p.formato === 'programma') return await provaProgramma(p, ac.signal)
    const r = await invia(p, `${p.prefisso}/models${p.formato === 'anthropic' ? '?limit=100' : ''}`, { segnale: ac.signal })
    if (!r.ok) {
      // il login ChatGPT può non esporre l'elenco: il collegamento c'è, il modello si scrive a mano
      if (p.formato === 'responses' && r.status !== 401) return { ok: true, modelli: [] }
      return { ok: false, motivo: motivoHttp(r.status) }
    }
    const j = (await r.json()) as { data?: { id?: string; name?: string }[]; models?: { name?: string }[] }
    const ids = (j.data ?? []).map((m) => m.id ?? m.name ?? '').filter(Boolean)
    const modelli = (ids.length ? ids : (j.models ?? []).map((m) => m.name ?? '').filter(Boolean)).map((m) => m.replace(/^models\//, ''))
    return { ok: true, modelli: soloChat(modelli) }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return { ok: false, motivo: `Nessuna risposta in ${Math.round(ms / 1000)} secondi. Controlla la rete.` }
    return { ok: false, motivo: p.via ? 'Impossibile raggiungere l’app sul Mac. Controlla che sia aperta.' : 'Impossibile raggiungere il servizio. Controlla la rete; se è un servizio tuo, deve consentire questa origine (CORS).' }
  } finally {
    clearTimeout(timer)
  }
}

/** Stato di un programma installato sul Mac, come lo racconta l'app. */
export interface StatoProgramma { id: string; nome: string; comando: string; installato: boolean; collegato?: boolean; modelloSelezionabile?: boolean }
export async function elencoProgrammi(via: Omit<Via, 'id' | 'tipo'>, segnale?: AbortSignal): Promise<StatoProgramma[] | null> {
  try {
    const r = await fetch(`${via.ponte.replace(/\/+$/, '')}/mono/v1/programmi`, { headers: intestazioniVia({ ...via, tipo: 'programma', id: '' }), signal: segnale })
    if (!r.ok) return null
    const j = (await r.json()) as { programmi?: StatoProgramma[] }
    return Array.isArray(j.programmi) ? j.programmi : null
  } catch { return null }
}
async function provaProgramma(p: Punto, segnale: AbortSignal): Promise<EsitoProva> {
  if (!p.via) return { ok: false, motivo: 'Serve l’app Mono sul Mac.' }
  const l = await elencoProgrammi(p.via, segnale)
  if (!l) return { ok: false, motivo: 'Impossibile raggiungere l’app sul Mac. Controlla che sia aperta.' }
  const c = l.find((x) => x.id === p.via!.id)
  if (!c || !c.installato) return { ok: false, motivo: 'Il programma non è installato su questo Mac.' }
  if (c.collegato === false) return { ok: false, motivo: `Installato ma non collegato: nel Terminale esegui «${c.comando} login».` }
  return { ok: true, modelli: [] }
}

/** Toglie dall'elenco ciò che non serve in chat (immagini, voce, embedding, moderazione). */
export function soloChat(modelli: string[]): string[] {
  const no = /(embed|whisper|tts|dall-e|moderation|transcribe|audio|realtime|image|imagen|veo|aqa|rerank)/i
  const buoni = modelli.filter((m) => !no.test(m))
  return (buoni.length ? buoni : modelli).sort((a, b) => a.localeCompare(b))
}

// ───────── Chat in streaming con eventi ─────────

export type Evento =
  | { t: 'testo'; v: string }
  | { t: 'ragiona'; v: string }
  | { t: 'strumento'; nome: string }
  /** Token veri dichiarati dal servizio (non stime): ciò che è stato mandato, ciò che è tornato, quanto veniva dalla cache. Ogni campo arriva quando il servizio lo dice. */
  | { t: 'uso'; dentro?: number; fuori?: number; cache?: number }

interface Opzioni { permessiProgramma?: PermessiProgramma; modello: string; storia: Messaggio[]; segnale?: AbortSignal; immagine?: string; sistema?: string }

export async function* chatPunto(p: Punto, o: Opzioni): AsyncGenerator<Evento> {
  if (p.formato === 'programma') { yield* chatProgramma(p, o); return }
  const ultimo = o.storia.length - 1
  let percorso: string, corpo: unknown
  if (p.formato === 'anthropic') {
    percorso = `${p.prefisso}/messages`
    corpo = {
      model: o.modello, max_tokens: 4096, stream: true,
      ...(o.sistema?.trim() ? { system: o.sistema.trim() } : {}),
      messages: o.storia.map((m, i) => ({
        role: m.ruolo === 'utente' ? 'user' : 'assistant',
        content: o.immagine && i === ultimo && m.ruolo === 'utente' ? [dataUrlAnthropic(o.immagine), { type: 'text', text: m.testo }] : m.testo,
      })),
    }
  } else if (p.formato === 'responses') {
    percorso = `${p.prefisso}/responses`
    corpo = {
      model: o.modello, stream: true, store: false,
      ...(o.sistema?.trim() ? { instructions: o.sistema.trim() } : {}),
      input: o.storia.map((m, i) => ({
        role: m.ruolo === 'utente' ? 'user' : 'assistant',
        content: m.ruolo === 'utente'
          ? [{ type: 'input_text', text: m.testo }, ...(o.immagine && i === ultimo ? [{ type: 'input_image', image_url: o.immagine }] : [])]
          : [{ type: 'output_text', text: m.testo }],
      })),
    }
  } else {
    percorso = `${p.prefisso}/chat/completions`
    corpo = {
      model: o.modello, stream: true, stream_options: { include_usage: true },
      messages: [
        ...(o.sistema?.trim() ? [{ role: 'system', content: o.sistema.trim() }] : []),
        ...o.storia.map((m, i) => ({
          role: m.ruolo === 'utente' ? 'user' : 'assistant',
          content: o.immagine && i === ultimo && m.ruolo === 'utente' ? [{ type: 'text', text: m.testo }, { type: 'image_url', image_url: { url: o.immagine } }] : m.testo,
        })),
      ],
    }
  }
  const r = await invia(p, percorso, { metodo: 'POST', corpo, segnale: o.segnale })
  if (!r.ok || !r.body) throw new Error(await erroreRisposta(r))
  const lettore = r.body.getReader()
  const dec = new TextDecoder()
  let resto = ''
  const visti = new Set<number>()
  for (;;) {
    const { done, value } = await lettore.read()
    if (done) break
    resto += dec.decode(value, { stream: true })
    const righe = resto.split('\n')
    resto = righe.pop() ?? ''
    for (const riga of righe) {
      const t = riga.trim()
      if (!t.startsWith('data:')) continue
      const dato = t.slice(5).trim()
      if (dato === '[DONE]') return
      let j: Record<string, unknown>
      try { j = JSON.parse(dato) as Record<string, unknown> } catch { continue }
      const u = usoDa(j); if (u) yield u
      if (p.formato === 'anthropic') {
        const e = eventoAnthropic(j)
        if (e === 'fine') return
        if (e) yield e
      } else if (p.formato === 'responses') {
        const e = eventoResponses(j)
        if (e === 'fine') return
        if (e) yield e
      } else {
        yield* eventiOpenAI(j, visti)
      }
    }
  }
}

async function erroreRisposta(r: Response): Promise<string> {
  let dettaglio = ''
  try { const j = (await r.json()) as { error?: { message?: string } | string; errore?: string; dettaglio?: string }; dettaglio = typeof j.error === 'string' ? j.error : j.error?.message ?? j.dettaglio ?? j.errore ?? '' } catch { /* corpo non JSON */ }
  return `${motivoHttp(r.status)}${dettaglio ? ` (${dettaglio.slice(0, 160)})` : ''}`
}

/** Un programma installato risponde a un solo testo: la conversazione si appiattisce, le immagini non passano. */
export function promptProgramma(o: Pick<Opzioni, 'storia' | 'sistema'>): string {
  const righe = o.storia.map((m) => `${m.ruolo === 'utente' ? 'Utente' : 'Tu'}: ${m.testo}`)
  const sis = o.sistema?.trim() ?? ''
  const testa = sis ? `Istruzioni: ${sis}\n\n` : ''
  // un programma ha già un suo modo di presentarsi (es. «sono Claude»): se c'è l'identità del MONOS, la si ripete in coda, dove pesa di più
  const identita = /^Sei «[^»\n]+»[^\n]*/.exec(sis)?.[0]
  const coda = identita ? `\n\n(Ricorda: ${identita} Rispondi sempre con questa identità, mai con quella del programma o del modello che ti fa parlare.)` : ''
  return o.storia.length <= 1 ? `${testa}${o.storia[0]?.testo ?? ''}${coda}` : `${testa}Conversazione finora:\n${righe.slice(0, -1).join('\n')}\n\nRispondi all'ultimo messaggio dell'utente.\nUtente: ${o.storia[o.storia.length - 1].testo}${coda}`
}

/** L'uscita dei programmi ha a volte un'intestazione che non è risposta (colori del terminale, riga «> plan · modello» di OpenCode). */
export function pulisciUscitaProgramma(t: string): string {
  return t.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/^\s*> [\w-]+ · [^\n]*\n/, '')
}

async function* chatProgramma(p: Punto, o: Opzioni): AsyncGenerator<Evento> {
  if (!p.via) throw new Error('Serve l’app Mono sul Mac per usare questo programma.')
  const r = await fetch(`${p.via.ponte.replace(/\/+$/, '')}/mono/v1/programma`, {
    method: 'POST', headers: intestazioniVia(p.via), signal: o.segnale,
    body: JSON.stringify({ id: p.via.id, prompt: promptProgramma(o), ...(o.modello ? { modello: o.modello } : {}), ...(o.permessiProgramma ? { permessi: o.permessiProgramma } : {}) }),
  })
  if (!r.ok || !r.body) throw new Error(await erroreRisposta(r))
  const lettore = r.body.getReader()
  const dec = new TextDecoder()
  let testa = '', deciso = false   // la prima riga può essere un'intestazione: si guarda a flusso iniziato, poi tutto passa com'è
  for (;;) {
    const { done, value } = await lettore.read()
    if (done) break
    let v = dec.decode(value, { stream: true })
    if (!deciso) {
      testa += v
      if (!testa.includes('\n') && testa.length < 200) continue
      deciso = true; v = pulisciUscitaProgramma(testa); testa = ''
    }
    if (v) yield { t: 'testo', v }
  }
  if (!deciso && testa) { const v = pulisciUscitaProgramma(testa); if (v) yield { t: 'testo', v } }
}

function dataUrlAnthropic(du: string) {
  const m = /^data:([^;]+);base64,(.*)$/.exec(du)
  return { type: 'image', source: { type: 'base64', media_type: m?.[1] ?? 'image/png', data: m?.[2] ?? '' } }
}

type Delta = { content?: string; reasoning_content?: string; reasoning?: string; tool_calls?: { index?: number; function?: { name?: string } }[] }
const num = (x: unknown): number | undefined => (typeof x === 'number' && x >= 0 ? x : undefined)
/** Token veri nei messaggi del flusso: Anthropic (message_start / message_delta), Responses (response.completed), chat/completions (ultimo pezzo con `usage`). */
export function usoDa(j: Record<string, unknown>): Extract<Evento, { t: 'uso' }> | null {
  let u: Record<string, unknown> | undefined
  if (j.type === 'message_start') u = (j.message as { usage?: Record<string, unknown> } | undefined)?.usage
  else if (j.type === 'message_delta' || !j.type) u = j.usage as Record<string, unknown> | undefined
  else if (j.type === 'response.completed') u = (j.response as { usage?: Record<string, unknown> } | undefined)?.usage
  if (!u || typeof u !== 'object') return null
  const det = (u.input_tokens_details ?? u.prompt_tokens_details) as { cached_tokens?: unknown } | undefined
  const cacheLetta = num(u.cache_read_input_tokens) ?? num(det?.cached_tokens)
  const nuovi = num(u.input_tokens) ?? num(u.prompt_tokens)
  // Anthropic: input_tokens è solo la parte non in cache; per avere il totale si sommano lettura e scrittura della cache
  const dentro = nuovi === undefined ? undefined : j.type === 'message_start' || j.type === 'message_delta' ? nuovi + (cacheLetta ?? 0) + (num(u.cache_creation_input_tokens) ?? 0) : nuovi
  const fuori = num(u.output_tokens) ?? num(u.completion_tokens)
  if (dentro === undefined && fuori === undefined && cacheLetta === undefined) return null
  return { t: 'uso', ...(dentro !== undefined ? { dentro } : {}), ...(fuori !== undefined ? { fuori } : {}), ...(cacheLetta !== undefined ? { cache: cacheLetta } : {}) }
}

function* eventiOpenAI(j: Record<string, unknown>, visti: Set<number>): Generator<Evento> {
  const err = j.error as { message?: string } | undefined
  if (err) throw new Error(err.message || 'Errore del servizio.')
  const d = ((j.choices as { delta?: Delta }[] | undefined)?.[0]?.delta) ?? {}
  const rag = d.reasoning_content ?? d.reasoning
  if (rag) yield { t: 'ragiona', v: rag }
  for (const c of d.tool_calls ?? []) {
    const i = c.index ?? 0
    if (c.function?.name && !visti.has(i)) { visti.add(i); yield { t: 'strumento', nome: c.function.name } }
  }
  if (d.content) yield { t: 'testo', v: d.content }
}

function eventoResponses(j: Record<string, unknown>): Evento | 'fine' | null {
  const tipo = j.type
  if (tipo === 'response.output_text.delta' && typeof j.delta === 'string' && j.delta) return { t: 'testo', v: j.delta }
  if ((tipo === 'response.reasoning_summary_text.delta' || tipo === 'response.reasoning_text.delta') && typeof j.delta === 'string' && j.delta) return { t: 'ragiona', v: j.delta }
  if (tipo === 'response.output_item.added') {
    const it = j.item as { type?: string; name?: string } | undefined
    if (it?.type === 'function_call' && it.name) return { t: 'strumento', nome: it.name }
  }
  if (tipo === 'response.completed') return 'fine'
  if (tipo === 'response.failed' || tipo === 'error') {
    const e = (j.error ?? (j.response as { error?: unknown } | undefined)?.error) as { message?: string } | undefined
    throw new Error(e?.message || (typeof j.message === 'string' ? j.message : '') || 'Errore del servizio.')
  }
  return null
}

function eventoAnthropic(j: Record<string, unknown>): Evento | 'fine' | null {
  const tipo = j.type
  if (tipo === 'error') throw new Error((j.error as { message?: string } | undefined)?.message || 'Errore del servizio.')
  if (tipo === 'message_stop') return 'fine'
  if (tipo === 'content_block_start') {
    const b = j.content_block as { type?: string; name?: string } | undefined
    if (b?.type === 'tool_use' && b.name) return { t: 'strumento', nome: b.name }
  }
  if (tipo === 'content_block_delta') {
    const d = j.delta as { type?: string; text?: string; thinking?: string } | undefined
    if (d?.type === 'text_delta' && d.text) return { t: 'testo', v: d.text }
    if (d?.type === 'thinking_delta' && d.thinking) return { t: 'ragiona', v: d.thinking }
  }
  return null
}

// ───────── Login OpenRouter (OAuth PKCE) ─────────

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export async function coppiaPkce(): Promise<{ verificatore: string; sfida: string }> {
  const v = b64url(crypto.getRandomValues(new Uint8Array(32)))
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)))
  return { verificatore: v, sfida: b64url(h) }
}

export const urlLoginOpenRouter = (ritorno: string, sfida: string, stato: string) =>
  `https://openrouter.ai/auth?${new URLSearchParams({ callback_url: ritorno, code_challenge: sfida, code_challenge_method: 'S256', state: stato })}`

/** Il login può tornare solo a un indirizzo che OpenRouter accetta e che questa app serve: https oppure localhost. */
export function loginPossibile(origine: string): boolean {
  try { const u = new URL(origine); return u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1' } catch { return false }
}

export async function scambiaCodice(codice: string, verificatore: string): Promise<{ ok: true; chiave: string } | { ok: false; motivo: string }> {
  try {
    const r = await fetch('https://openrouter.ai/api/v1/auth/keys', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: codice, code_verifier: verificatore, code_challenge_method: 'S256' }),
    })
    if (!r.ok) return { ok: false, motivo: 'Il login è scaduto o già usato. Riprova.' }
    const j = (await r.json()) as { key?: string }
    return j.key ? { ok: true, chiave: j.key } : { ok: false, motivo: 'OpenRouter non ha restituito la chiave.' }
  } catch {
    return { ok: false, motivo: 'Impossibile raggiungere OpenRouter. Controlla la rete.' }
  }
}
