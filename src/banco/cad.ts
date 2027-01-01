/**
 * CAD parametrico locale (replicad su OpenCascade, WASM).
 *
 * Licenze: replicad è MIT; replicad-opencascadejs (OpenCascade compilato in WASM) è LGPL-2.1 — NON è MIT.
 * Si carica solo su richiesta, senza modifiche, come file separato (vedi LICENSE_AUDIT).
 *
 * Sicurezza: il testo dell'utente o di un modello linguistico NON diventa codice. Un modello può solo proporre un
 * oggetto JSON con i parametri di una famiglia di pezzi nota; `leggiParametri` accetta solo chiavi conosciute,
 * numeri finiti e dentro limiti fisici. Niente eval, niente script generati.
 */

export type Famiglia = 'staffa'

export interface ParametriStaffa {
  lunghezza: number      // mm
  larghezza: number      // mm
  spessore: number       // mm
  numeroFori: 2 | 4
  foroDiametro: number   // mm — M4 passante medio: 4,5
  margine: number        // mm dal bordo al centro del foro
}

export const STAFFA_BASE: ParametriStaffa = { lunghezza: 80, larghezza: 30, spessore: 5, numeroFori: 4, foroDiametro: 4.5, margine: 8 }

export const LIMITI_STAFFA: Record<Exclude<keyof ParametriStaffa, 'numeroFori'>, [number, number]> = {
  lunghezza: [10, 500], larghezza: [8, 300], spessore: [0.8, 40], foroDiametro: [1, 40], margine: [2, 100],
}

export class ErroreCad extends Error {}

/** Controlla che il pezzo sia fisicamente sensato (fori dentro la piastra, parete minima). */
export function validaStaffa(p: ParametriStaffa): string[] {
  const e: string[] = []
  for (const k of Object.keys(LIMITI_STAFFA) as (keyof typeof LIMITI_STAFFA)[]) {
    const [lo, hi] = LIMITI_STAFFA[k]
    if (!Number.isFinite(p[k]) || p[k] < lo || p[k] > hi) e.push(`${k} deve stare tra ${lo} e ${hi} mm`)
  }
  if (p.numeroFori !== 2 && p.numeroFori !== 4) e.push('numeroFori deve essere 2 o 4')
  if (e.length) return e
  const r = p.foroDiametro / 2
  if (p.margine - r < 1) e.push(`il foro è troppo vicino al bordo: servono almeno 1 mm di parete (margine ≥ ${(r + 1).toFixed(1)} mm)`)
  if (p.numeroFori === 4 && (2 * p.margine + p.foroDiametro >= p.larghezza)) e.push('quattro fori non entrano in questa larghezza')
  if (2 * p.margine + p.foroDiametro >= p.lunghezza) e.push('i fori non entrano in questa lunghezza')
  return e
}

/** Accetta soltanto un oggetto con chiavi note (anche parziale, sopra STAFFA_BASE o la staffa corrente). */
export function leggiParametri(grezzo: unknown, base: ParametriStaffa = STAFFA_BASE): { ok: true; parametri: ParametriStaffa } | { ok: false; errori: string[] } {
  if (typeof grezzo !== 'object' || grezzo === null || Array.isArray(grezzo)) return { ok: false, errori: ['serve un oggetto JSON con i parametri'] }
  const ammesse = new Set<string>(['lunghezza', 'larghezza', 'spessore', 'numeroFori', 'foroDiametro', 'margine'])
  const errori: string[] = []
  const p: Record<string, unknown> = { ...base }
  for (const [k, v] of Object.entries(grezzo as Record<string, unknown>)) {
    if (!ammesse.has(k)) { errori.push(`parametro sconosciuto: ${k}`); continue }
    if (typeof v !== 'number' || !Number.isFinite(v)) { errori.push(`${k} deve essere un numero`); continue }
    p[k] = v
  }
  if (errori.length) return { ok: false, errori }
  const fin = p as unknown as ParametriStaffa
  const val = validaStaffa(fin)
  return val.length ? { ok: false, errori: val } : { ok: true, parametri: fin }
}

/** Il prompt da dare a un modello linguistico: restituisce SOLO JSON dei parametri. Non viene mai eseguito codice. */
export function richiestaParametri(testo: string): string {
  return `Estrai i parametri di una staffa piana da questa richiesta. Rispondi SOLO con un oggetto JSON con queste chiavi numeriche (mm): lunghezza, larghezza, spessore, numeroFori (2 o 4), foroDiametro (M4 passante = 4.5), margine. Ometti le chiavi non dette. Niente testo, niente codice.\nRichiesta: ${testo}`
}

// ───────────── geometria (richiede il motore WASM) ─────────────

type Replicad = typeof import('replicad')
export interface Motore { R: Replicad }

/** Carica OpenCascade. `caricaOC` è iniettato: Node e browser lo trovano in modi diversi. */
export async function avviaMotore(caricaOC: () => Promise<unknown>): Promise<Motore> {
  const R = await import('replicad')
  const OC = await caricaOC()
  R.setOC(OC as never)
  return { R }
}

export function costruisciStaffa(m: Motore, p: ParametriStaffa) {
  const e = validaStaffa(p)
  if (e.length) throw new ErroreCad(e.join('; '))
  const { makeBaseBox, makeCylinder } = m.R
  // makeBaseBox è centrato in x/y: si porta l'angolo all'origine così le quote dei fori sono dal bordo
  let s = makeBaseBox(p.lunghezza, p.larghezza, p.spessore).translate([p.lunghezza / 2, p.larghezza / 2, 0])
  const xs = [p.margine, p.lunghezza - p.margine]
  const ys = p.numeroFori === 4 ? [p.margine, p.larghezza - p.margine] : [p.larghezza / 2]
  for (const x of xs) for (const y of ys) {
    const foro = makeCylinder(p.foroDiametro / 2, p.spessore * 3, [x, y, -p.spessore], [0, 0, 1])
    s = s.cut(foro)
  }
  return s
}

export interface MisureCad { volume: number; ingombro: [number, number, number]; fori: number }
export function misure(m: Motore, forma: ReturnType<typeof costruisciStaffa>): MisureCad {
  const bb = forma.boundingBox
  const [dx, dy, dz] = [bb.bounds[1][0] - bb.bounds[0][0], bb.bounds[1][1] - bb.bounds[0][1], bb.bounds[1][2] - bb.bounds[0][2]]
  const cilindrici = forma.faces.filter((f) => f.geomType === 'CYLINDRE').length
  return { volume: m.R.measureVolume(forma), ingombro: [dx, dy, dz], fori: cilindrici }
}

export interface MeshCad { vertici: Float32Array; indici: Uint32Array }
export function aMesh(forma: ReturnType<typeof costruisciStaffa>, tolleranza = 0.05): MeshCad {
  const mesh = forma.mesh({ tolerance: tolleranza, angularTolerance: 0.1 })
  return { vertici: Float32Array.from(mesh.vertices), indici: Uint32Array.from(mesh.triangles) }
}

export async function esportaStep(forma: ReturnType<typeof costruisciStaffa>): Promise<string> { return forma.blobSTEP().text() }
export async function esportaStl(forma: ReturnType<typeof costruisciStaffa>): Promise<Uint8Array> { return new Uint8Array(await forma.blobSTL({ binary: true }).arrayBuffer()) }
