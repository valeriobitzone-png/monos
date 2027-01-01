import { OCCHI, PRESET, presetDi, type Monos, type Occhi } from './monos.ts'

// Emoji della chat: quelle canoniche di Unicode (le stesse di WhatsApp) e il pack con le facce dei MONOS.
// Per le reazioni e per i messaggi, un MONOS può usarle come una persona; l'utente anche, sui messaggi del MONOS.

export const RAPIDE = ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const

export const CATEGORIE_EMOJI: { id: string; nome: string; icona: string; lista: string[] }[] = [
  { id: 'facce', nome: 'Facce', icona: '😀', lista: ['😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '🥲', '☺️', '😊', '😇', '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗', '😙', '😚', '😋', '😛', '😝', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🥸', '🤩', '🥳', '😏', '😒', '😞', '😔', '😟', '😕', '🙁', '☹️', '😣', '😖', '😫', '😩', '🥺', '😢', '😭', '😤', '😠', '😡', '🤬', '🤯', '😳', '🥵', '🥶', '😱', '😨', '😰', '😥', '😓', '🤗', '🤔', '🫡', '🤭', '🤫', '🫢', '🤥', '😶', '😐', '😑', '😬', '🙄', '😯', '😦', '😧', '😮', '😲', '🥱', '😴', '🤤', '😪', '😵', '🤐', '🥴', '🤢', '🤮', '🤧', '😷', '🤒', '🤕'] },
  { id: 'gesti', nome: 'Gesti', icona: '👍', lista: ['👍', '👎', '👌', '🤌', '✌️', '🤞', '🫰', '🤟', '🤘', '🤙', '👈', '👉', '👆', '👇', '☝️', '✋', '🤚', '🖐️', '🖖', '👋', '🤝', '👏', '🙌', '🫶', '👐', '🤲', '🙏', '✍️', '💪', '🦾', '🧠', '👀', '👁️', '🫂'] },
  { id: 'cuori', nome: 'Cuori', icona: '❤️', lista: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔', '❤️‍🔥', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💯', '💢', '💥', '💫', '💦', '💨', '💤'] },
  { id: 'lavoro', nome: 'Lavoro', icona: '💻', lista: ['💻', '🖥️', '⌨️', '🖱️', '📱', '☎️', '📞', '💾', '📁', '📂', '📄', '📝', '📌', '📎', '🔗', '📊', '📈', '📉', '🗓️', '⏰', '⏳', '✅', '☑️', '✔️', '❌', '❎', '⚠️', '🚧', '🔒', '🔓', '🔑', '🛠️', '🔧', '⚙️', '🧪', '🔍', '💡', '🚀', '🎯', '🏁', '🧩', '📦'] },
  { id: 'natura', nome: 'Natura', icona: '🌿', lista: ['🌞', '🌝', '🌙', '⭐', '🌟', '✨', '⚡', '🔥', '🌈', '☀️', '⛅', '☁️', '🌧️', '⛈️', '❄️', '🌊', '🌱', '🌿', '🍀', '🌸', '🌹', '🌻', '🌳', '🐶', '🐱', '🦊', '🐼', '🦁', '🐸', '🐧', '🦄', '🐝', '🦋'] },
  { id: 'cibo', nome: 'Cibo', icona: '☕', lista: ['☕', '🍵', '🍺', '🍷', '🥂', '🍕', '🍔', '🍟', '🌮', '🍝', '🍣', '🥗', '🍎', '🍌', '🍓', '🍉', '🍰', '🎂', '🍫', '🍪', '🍿'] },
  { id: 'feste', nome: 'Feste', icona: '🎉', lista: ['🎉', '🎊', '🎁', '🎈', '🏆', '🥇', '🎶', '🎵', '🎮', '⚽', '🏀', '🎬', '📷', '🎨'] },
]

// ---- Faccine dei MONOS: una per ogni espressione degli occhi, nel colore del MONOS (o in quello scelto per il pack) ----
const CH_PACK = 'mono.emoji.colori.v1'

/** Il testo di una faccina: `:m.<id>.<occhi>:`. Si scrive nei messaggi e nelle reazioni; ogni dispositivo la disegna da sé. */
export const gettone = (monosId: string, occhi: Occhi): string => `:m.${monosId}.${occhi}:`
const RE = /:m\.([A-Za-z0-9_-]{1,60})\.(naturale|felice|arrabbiato|sorpreso|infastidito|curioso|blink|ascolto):/g

export type Pezzo = { t: 'testo'; v: string } | { t: 'faccia'; id: string; occhi: Occhi }
/** Divide un testo in parole e faccine MONOS. */
export function spezzaEmoji(testo: string): Pezzo[] {
  const out: Pezzo[] = []
  let ultimo = 0
  for (const m of testo.matchAll(RE)) {
    const i = m.index ?? 0
    if (i > ultimo) out.push({ t: 'testo', v: testo.slice(ultimo, i) })
    out.push({ t: 'faccia', id: m[1], occhi: m[2] as Occhi })
    ultimo = i + m[0].length
  }
  if (ultimo < testo.length) out.push({ t: 'testo', v: testo.slice(ultimo) })
  return out
}
/** Solo faccine MONOS e spazi: nel messaggio si mostrano grandi, come le emoji sole in WhatsApp. */
export const soloFaccine = (testo: string): boolean => { const p = spezzaEmoji(testo); return p.length > 0 && p.every((x) => x.t === 'faccia' || !x.v.trim()) && p.length <= 5 }

/** Per il modello, una faccina è una parola: non deve leggere codici. */
export function perIlModello(testo: string, monos: Pick<Monos, 'id' | 'nome'>[]): string {
  return testo.replace(RE, (_, id: string, occhi: string) => `(faccina di ${monos.find((m) => m.id === id)?.nome ?? 'un MONOS'}, ${occhi})`)
}

export function coloriPack(): Record<string, string> {
  try { const j = JSON.parse(localStorage.getItem(CH_PACK) || '{}'); return j && typeof j === 'object' ? j : {} } catch { return {} }
}
export function scegliColorePack(monosId: string, hex: string | null) {
  const c = coloriPack()
  if (hex) c[monosId] = presetDi(hex).hex; else delete c[monosId]
  try { localStorage.setItem(CH_PACK, JSON.stringify(c)); window.dispatchEvent(new Event('mono-emoji')) } catch { /* archivio non disponibile */ }
}
/** Il colore con cui si disegna una faccina: quello scelto per il pack, altrimenti la tuta del MONOS. */
export const coloreFaccia = (m: Pick<Monos, 'id' | 'tuta'>, colori: Record<string, string> = coloriPack()): string => colori[m.id] ?? m.tuta

export const ESPRESSIONI = OCCHI.filter((o) => o !== 'blink')
export { PRESET }

// ---- Reazioni scritte dal MONOS: «[reazione: 👍]» all'inizio della risposta ----
export const REGOLA_EMOJI = 'Puoi usare le emoji come su WhatsApp, con misura, come farebbe una persona. Per reagire al messaggio di chi ti scrive senza altro testo, rispondi solo «[reazione: 👍]» con l’emoji che vuoi; puoi anche mettere la reazione all’inizio e poi scrivere la risposta.'
const RE_REAZ = /^\s*\[reazione:\s*([^\]\n]{1,16})\]\s*/i
export function estraiReazione(testo: string): { reazione: string | null; resto: string } {
  const m = RE_REAZ.exec(testo)
  if (!m) return { reazione: null, resto: testo }
  const e = m[1].trim()
  return { reazione: e || null, resto: testo.slice(m[0].length) }
}
/** Una reazione valida è un'emoji (o una faccina MONOS): niente testo libero. */
export const reazioneValida = (e: string): boolean => {
  const t = e.trim()
  if (!t || t.length > 24) return false
  return new RegExp(RE.source).test(t) && t.replace(new RegExp(RE.source, 'g'), '') === '' || /^\p{Extended_Pictographic}[\p{Extended_Pictographic}‍️\u{1F3FB}-\u{1F3FF}]*$/u.test(t)
}
