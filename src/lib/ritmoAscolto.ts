// Ascolto del ritmo: porta lo spettro del microfono al rilevatore. Parte SOLO se chi usa l'app l'ha acceso nelle Impostazioni
// (e il browser o il Mac chiedono comunque il permesso). Il suono non viene mai riprodotto, registrato, salvato o inviato:
// il flusso entra in un analizzatore non collegato all'uscita, passano solo numeri di banda e se ne tiene l'ultimo stato.
import { RilevatoreRitmo, type StatoRitmo } from './ritmo.ts'

export type EsitoAscolto = { ok: true } | { ok: false; motivo: 'non_supportato' | 'negato' | 'errore' }
declare global { interface Window { __ritmo?: StatoRitmo } }

let attivo: { ferma: () => void } | null = null
/** Ultima volontà: se mentre il dispositivo rispondeva è arrivato uno stop (e nessun nuovo avvio), il flusso appena ottenuto si chiude subito. */
let voluto = false
let inAttesa: Promise<EsitoAscolto> | null = null
export const inAscolto = (): boolean => attivo !== null
/** La spinta del colpo 0..1 in questo istante (0 se non si ascolta). */
export const spintaRitmo = (): number => (attivo ? window.__ritmo?.p ?? 0 : 0)

export function avviaAscolto(): Promise<EsitoAscolto> {
  voluto = true
  if (attivo) return Promise.resolve({ ok: true })
  if (inAttesa) return inAttesa
  inAttesa = apri().finally(() => { inAttesa = null })
  return inAttesa
}
async function apri(): Promise<EsitoAscolto> {
  const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined
  const AC = typeof window !== 'undefined' ? window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext : undefined
  if (!md?.getUserMedia || !AC) return { ok: false, motivo: 'non_supportato' }
  let flusso: MediaStream
  try { flusso = await md.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false }) }
  catch (e) { return { ok: false, motivo: (e as DOMException)?.name === 'NotAllowedError' || (e as DOMException)?.name === 'SecurityError' ? 'negato' : 'errore' } }
  if (!voluto) { for (const t of flusso.getTracks()) t.stop(); return { ok: true } }   // è arrivato uno stop mentre si aspettava il permesso
  try {
    const ctx = new AC(), src = ctx.createMediaStreamSource(flusso), an = ctx.createAnalyser()
    an.fftSize = 512; an.smoothingTimeConstant = 0.2
    src.connect(an)            // NON si collega a ctx.destination: niente eco, niente riproduzione
    const dati = new Uint8Array(an.frequencyBinCount), ril = new RilevatoreRitmo()
    let id = 0, vivo = true
    const giro = () => { if (!vivo) return; an.getByteFrequencyData(dati); window.__ritmo = ril.alimenta(dati, performance.now() / 1000); id = requestAnimationFrame(giro) }
    id = requestAnimationFrame(giro)
    attivo = { ferma: () => { vivo = false; cancelAnimationFrame(id); for (const t of flusso.getTracks()) t.stop(); void ctx.close(); delete window.__ritmo; attivo = null } }
    return { ok: true }
  } catch { for (const t of flusso.getTracks()) t.stop(); return { ok: false, motivo: 'errore' } }
}
export function fermaAscolto(): void { voluto = false; attivo?.ferma() }
