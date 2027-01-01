// Voce di Monos: sintesi vocale che gira sul Mac, senza iscrizione e senza che il testo esca dal computer.
// Motore: mlx-audio (MIT) con Qwen3-TTS (Apache-2.0, italiano tra le 10 lingue). Niente eSpeak: ha licenza GPL e non entra in Monos.
// Si parla con il suo server locale (API compatibile OpenAI, /v1/audio/speech). Le voci predefinite di Qwen3-TTS sono nate in altre lingue:
// in italiano reggono, ma la qualità va ascoltata con «Ascolta una prova». Se il server non risponde si ricade sulla voce del dispositivo.
export const VOCE_PORTA = 8791
export const VOCE_URL = `http://127.0.0.1:${VOCE_PORTA}`
export const VOCE_MODELLO = 'mlx-community/Qwen3-TTS-12Hz-0.6B-CustomVoice-8bit'
export const VOCI_MONOS: { id: string; nome: string }[] = [{ id: 'serena', nome: 'Serena · femminile' }, { id: 'vivian', nome: 'Vivian · femminile, vivace' }, { id: 'ono_anna', nome: 'Anna · femminile' }, { id: 'sohee', nome: 'Sohee · femminile' }, { id: 'aiden', nome: 'Aiden · maschile' }, { id: 'ryan', nome: 'Ryan · maschile, deciso' }, { id: 'uncle_fu', nome: 'Fu · maschile, maturo' }]
export const INSTALLA_VOCE = [
  'python3 -m venv ~/.monos/voce',
  '~/.monos/voce/bin/pip install mlx-audio',
  `~/.monos/voce/bin/mlx_audio.server --host 127.0.0.1 --port ${VOCE_PORTA}`,
].join('\n')

export interface RichiestaVoce { testo: string; voce: string; velocita: number }
/** Il corpo della richiesta: tutto ciò che il server deve sapere, e nient'altro. Il testo è limitato come nella voce del dispositivo. */
export function corpoRichiesta(r: RichiestaVoce): Record<string, unknown> {
  return { model: VOCE_MODELLO, input: r.testo.slice(0, 1500), voice: VOCI_MONOS.some((v) => v.id === r.voce) ? r.voce : 'serena', speed: Math.min(1.6, Math.max(0.6, r.velocita)), lang_code: 'it', language: 'Italian', response_format: 'wav' }
}

type Fetch = typeof fetch
/** Dove sta l'app Mac (indirizzo e codice). Dal telefono il motore NON è su 127.0.0.1: si passa sempre dal Mac. */
export interface PonteVoce { base: string; codice?: string }
const rotta = (p: PonteVoce, r: string) => `${p.base.replace(/\/+$/, '')}/mono/v1/${r}`
const intesta = (p: PonteVoce, json = false): Record<string, string> => ({ ...(json ? { 'Content-Type': 'application/json' } : {}), ...(p.codice ? { Authorization: `Bearer ${p.codice}` } : {}) })

/** Nell'app Mac il motore è dentro il pacchetto: si chiede all'app di avviarlo (una volta). `presente` = il pacchetto lo contiene. */
let avvio: Promise<{ presente: boolean }> | null = null
export function avviaPacchetto(ponte: PonteVoce | null, f: Fetch = fetch): Promise<{ presente: boolean }> {
  if (!ponte) return Promise.resolve({ presente: false })
  avvio ??= f(rotta(ponte, 'voce/avvia'), { method: 'POST', headers: intesta(ponte) }).then(async (r) => (r.ok ? { presente: ((await r.json()) as { presente?: boolean }).presente === true } : { presente: false })).catch(() => ({ presente: false }))
  return avvio
}
export const dimenticaAvvio = () => { avvio = null }
/** Il motore risponde? Con il Mac collegato lo chiede al Mac (che lo prova da sé); senza, prova l'indirizzo locale (sviluppo). Mai un errore verso chi chiama. */
export async function vocePronta(f: Fetch = fetch, ms = 2500, ponte: PonteVoce | null = null): Promise<boolean> {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms)
  try {
    if (ponte) { const r = await f(rotta(ponte, 'voce'), { headers: intesta(ponte), signal: ac.signal }); return r.ok && ((await r.json()) as { pronta?: boolean }).pronta === true }
    const r = await f(`${VOCE_URL}/v1/models`, { signal: ac.signal }); return r.ok
  } catch { return false } finally { clearTimeout(t) }
}
/** Con il pacchetto: avvia il motore e aspetta che risponda (il primo avvio carica il modello: fino a ~90 s). */
export async function voceAvviata(ponte: PonteVoce | null, f: Fetch = fetch, attesaMs = 90_000, passoMs = 2000): Promise<{ presente: boolean; pronta: boolean }> {
  const { presente } = await avviaPacchetto(ponte, f)
  if (await vocePronta(f, 2500, ponte)) return { presente, pronta: true }
  if (!presente) return { presente, pronta: false }
  const fine = Date.now() + attesaMs
  while (Date.now() < fine) { await new Promise((r) => setTimeout(r, passoMs)); if (await vocePronta(f, 2500, ponte)) return { presente, pronta: true } }
  return { presente, pronta: false }
}

let audio: HTMLAudioElement | null = null
let controllo: AbortController | null = null
export function taceMonos() {
  controllo?.abort(); controllo = null
  if (audio) { audio.pause(); URL.revokeObjectURL(audio.src); audio = null }
}
/** Genera e riproduce. Con il Mac collegato l'audio arriva dal Mac (anche sul telefono). Restituisce false se non c'è o non risponde: chi chiama passa alla voce del dispositivo. */
export async function parlaMonos(r: RichiestaVoce, f: Fetch = fetch, ponte: PonteVoce | null = null): Promise<boolean> {
  taceMonos()
  if (ponte) void avviaPacchetto(ponte, f)
  const ac = new AbortController(); controllo = ac
  try {
    const res = ponte
      ? await f(rotta(ponte, 'voce/parla'), { method: 'POST', headers: intesta(ponte, true), body: JSON.stringify({ testo: r.testo.slice(0, 1500), voce: r.voce, velocita: r.velocita }), signal: ac.signal })
      : await f(`${VOCE_URL}/v1/audio/speech`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpoRichiesta(r)), signal: ac.signal })
    if (!res.ok) return false
    const blob = await res.blob()
    if (ac.signal.aborted || blob.size < 100) return false
    const a = new Audio(URL.createObjectURL(blob)); audio = a
    await a.play()
    return true
  } catch { return false }
}
