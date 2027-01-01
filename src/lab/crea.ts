/**
 * Creare un modello da testo o da foto. Qui ci sono SOLO i costruttori delle richieste e il testo da portare in chat:
 * la chiave del servizio non vive nel Workspace e nessuna chiamata parte da sola. Mai provati con una chiave vera.
 */
export type Servizio = 'meshy' | 'tripo' | 'codice'

export interface RichiestaHttp { url: string; metodo: 'POST'; intestazioni: Record<string, string>; corpo: Record<string, unknown> }

const pulisci = (t: string) => t.replace(/\s+/g, ' ').trim().slice(0, 600)

/** Meshy, passo 1: l'anteprima (forma senza texture). La texture è un secondo passo che parte dall'id dell'anteprima. */
export function richiestaMeshy(prompt: string): RichiestaHttp | null {
  const p = pulisci(prompt); if (p.length < 3) return null
  return { url: 'https://api.meshy.ai/openapi/v2/text-to-3d', metodo: 'POST', intestazioni: { 'Content-Type': 'application/json', Authorization: 'Bearer <LA_TUA_CHIAVE>' }, corpo: { mode: 'preview', prompt: p, should_remesh: true, target_formats: ['glb', 'stl', '3mf'] } }
}

export function richiestaTripo(prompt: string): RichiestaHttp | null {
  const p = pulisci(prompt); if (p.length < 3) return null
  return { url: 'https://api.tripo3d.ai/v2/openapi/task', metodo: 'POST', intestazioni: { 'Content-Type': 'application/json', Authorization: 'Bearer <LA_TUA_CHIAVE>' }, corpo: { type: 'text_to_model', prompt: p } }
}

/** Testo per un MONOS in chat: costruire l'oggetto da codice con misure esatte e produrre un .glb da aprire nel Laboratorio. */
export function richiestaCodice(descrizione: string, ingombroMm?: [number, number, number]): string | null {
  const d = pulisci(descrizione); if (d.length < 3) return null
  const misure = ingombroMm ? ` Ingombro massimo ${ingombroMm.map((x) => Math.round(x)).join(' × ')} mm.` : ''
  return [
    `Costruisci da codice (build123d, Python) questo oggetto: ${d}.${misure}`,
    'Usa misure in millimetri e dai un nome a ogni parte, così il Laboratorio le distingue.',
    'Il risultato deve essere un solido chiuso, esportato come .glb (un file) e anche come .step.',
    'Dimmi le misure principali che hai scelto e dove hai salvato i file.',
  ].join(' ')
}

/** Le mesh dei generatori sono quasi sempre aperte o con parti incrociate: prima di scomporle servono riparazione e controllo. */
export const AVVISO_GENERATORI = 'Le mesh generate da un servizio spesso non sono chiuse: apri il file nel Laboratorio, guarda i bordi aperti e, se ce ne sono, falla riparare prima di scomporre.'
