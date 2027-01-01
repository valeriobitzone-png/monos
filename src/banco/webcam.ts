/**
 * Webcam → mani. Carica MediaPipe Hand Landmarker (Apache-2.0) SOLO quando l'utente accende la camera.
 * Il modello `hand_landmarker.task` non è nel codice: va presente come file (vedi EXTERNAL_COMPONENTS). Se manca, lo dice.
 * I fotogrammi non lasciano il dispositivo e non vengono salvati.
 *
 * NON provato con una webcam vera in questa sessione: i test usano mani sintetiche (src/banco/mani.test.ts).
 */
import type { FotogrammaMani, Mano } from './mani.ts'

export interface OpzioniWebcam { video: HTMLVideoElement; modelloUrl: string; wasmUrl: string; alFotogramma: (f: FotogrammaMani) => void; alErrore: (t: string) => void
  /** Camera da preferire per nome (default: EMEET). Se manca, resta quella di sistema. */
  preferisci?: RegExp
  /** Dice quale camera è in uso (nome del dispositivo). */
  alCamera?: (nome: string) => void }

export interface DispositivoVideo { deviceId: string; label: string }
/** Sceglie la camera: la prima il cui nome corrisponde alla preferenza; altrimenti nessuna (resta quella di sistema). Funzione pura. */
export function scegliCamera(dispositivi: DispositivoVideo[], preferenza: RegExp): DispositivoVideo | null {
  return dispositivi.find((d) => d.deviceId && preferenza.test(d.label)) ?? null
}
export interface WebcamAttiva { ferma(): void }

export async function avviaWebcam(o: OpzioniWebcam): Promise<WebcamAttiva | null> {
  if (!navigator.mediaDevices?.getUserMedia) { o.alErrore('Questo browser non offre l\'accesso alla webcam.'); return null }
  // il modello deve esserci prima di chiedere la camera: niente permesso inutile
  try { const r = await fetch(o.modelloUrl, { method: 'HEAD' }); if (!r.ok) throw new Error(String(r.status)) }
  catch { o.alErrore('Manca il file del modello delle mani (hand_landmarker.task). Senza quello la camera non parte.'); return null }
  let flusso: MediaStream
  try { flusso = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false }) }
  catch { o.alErrore('Camera non concessa. Si accende solo se la permetti.'); return null }
  // i nomi delle camere si vedono solo dopo il permesso: se c'è una EMEET e non è quella aperta, si passa a quella
  try {
    const tutte = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput').map((d) => ({ deviceId: d.deviceId, label: d.label }))
    const voluta = scegliCamera(tutte, o.preferisci ?? /emeet/i)
    const aperta = flusso.getVideoTracks()[0]?.getSettings().deviceId
    if (voluta && voluta.deviceId !== aperta) {
      const nuovo = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: voluta.deviceId }, width: 640, height: 480 }, audio: false })
      flusso.getTracks().forEach((t) => t.stop()); flusso = nuovo
    }
    o.alCamera?.(flusso.getVideoTracks()[0]?.label || 'camera di sistema')
  } catch { o.alCamera?.(flusso.getVideoTracks()[0]?.label || 'camera di sistema') }
  let vivo = true
  const ferma = () => { vivo = false; flusso.getTracks().forEach((t) => t.stop()); o.video.srcObject = null }
  try {
    const { HandLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision')
    const fileset = await FilesetResolver.forVisionTasks(o.wasmUrl)
    const hl = await HandLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: o.modelloUrl }, runningMode: 'VIDEO', numHands: 2 })
    o.video.srcObject = flusso; o.video.muted = true
    await o.video.play()
    let ultimoT = -1
    const giro = () => {
      if (!vivo) { hl.close(); return }
      if (o.video.readyState >= 2 && o.video.currentTime !== ultimoT) {
        ultimoT = o.video.currentTime
        const t = performance.now()
        const r = hl.detectForVideo(o.video, t)
        const mani: Mano[] = r.landmarks.map((l, i) => ({
          lato: (r.handedness[i]?.[0]?.categoryName === 'Left' ? 'Left' : 'Right') as Mano['lato'],
          // vista a specchio: la mano destra dell'utente appare a destra
          punti: l.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z })),
        }))
        o.alFotogramma({ t, mani })
      }
      requestAnimationFrame(giro)
    }
    requestAnimationFrame(giro)
  } catch (e) { ferma(); o.alErrore(`Il riconoscimento delle mani non parte: ${(e as Error).message}`); return null }
  return { ferma }
}
