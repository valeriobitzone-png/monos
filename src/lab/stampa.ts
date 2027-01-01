// Scomposizione per la stampa 3D: taglia un modello in parti che entrano nel piatto, con connettori, e prepara il pacchetto per Bambu Studio.
// Lavora in millimetri. Le booleane sono di manifold-3d (Apache-2.0): il risultato è sempre chiuso (manifold), come vuole uno slicer.
// Qui si PIANIFICA e si fa la geometria; la stampa vera passa da Bambu Studio (profili, supporti, ordine di stampa, invio alla stampante).
import { zipSync, strToU8 } from 'fflate'

export type Vec3 = [number, number, number]
export type Asse = 'x' | 'y' | 'z'
export interface Piatto { nome: string; x: number; y: number; z: number }
/** Bambu Lab X2D, un solo ugello: 256 × 256 × 260 mm. Con i due ugelli il volume scende a 235,5 × 256 × 256 (si sceglie nelle opzioni). */
export const PIATTI: Piatto[] = [
  { nome: 'Bambu Lab X2D (un ugello)', x: 256, y: 256, z: 260 },
  { nome: 'Bambu Lab X2D (due ugelli)', x: 235.5, y: 256, z: 256 },
]
export type TipoConnettore = 'nessuno' | 'spina' | 'tassello'
export interface Opzioni {
  piatto: Piatto
  margine: number          // mm lasciati liberi ai bordi del piatto
  connettore: TipoConnettore
  diametro: number         // mm del perno/tassello
  lunghezza: number        // mm di perno per lato
  gioco: number            // mm di gioco radiale della sede (0,15–0,3 per un FDM)
  numero: number           // connettori per ogni taglio
}
export const OPZIONI: Opzioni = { piatto: PIATTI[0], margine: 4, connettore: 'spina', diametro: 6, lunghezza: 8, gioco: 0.2, numero: 3 }

export interface Geo { pos: Float32Array | number[]; idx: Uint32Array | number[] }
export interface PianoTaglio { asse: Asse; pos: number }   // pos in mm nelle coordinate del modello
/** `sede` = la stessa parte DOVE STA nel modello (millimetri, prima di girarla per la stampa): serve a mostrare la scomposizione vera. */
export interface Parte { nome: string; geo: { pos: Float32Array; idx: Uint32Array }; dim: Vec3; volumeMm3: number; faccia: string; sede: { pos: Float32Array; idx: Uint32Array } }
export interface Tassello { nome: string; geo: { pos: Float32Array; idx: Uint32Array }; dim: Vec3; sede: { pos: Float32Array; idx: Uint32Array }; asse: Asse }
export interface Scomposizione { parti: Parte[]; tasselli: Tassello[]; tagli: PianoTaglio[]; avvisi: string[]; connettori: number }

const I: Record<Asse, number> = { x: 0, y: 1, z: 2 }
export function ingombro(pos: ArrayLike<number>): { min: Vec3; max: Vec3; dim: Vec3 } {
  const mn: Vec3 = [Infinity, Infinity, Infinity], mx: Vec3 = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { const v = pos[i + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v }
  return { min: mn, max: mx, dim: [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]] }
}

/** Quante parti servono per asse perché ognuna entri nel piatto, e dove tagliare (tagli equidistanti, in mm). */
export function pianificaTagli(min: Vec3, dim: Vec3, o: Opzioni = OPZIONI): PianoTaglio[] {
  const lim: Vec3 = [o.piatto.x - 2 * o.margine, o.piatto.y - 2 * o.margine, o.piatto.z - 2 * o.margine]
  const out: PianoTaglio[] = []
  for (const a of ['x', 'y', 'z'] as const) {
    const k = I[a], n = Math.max(1, Math.ceil(dim[k] / lim[k] - 1e-9))
    for (let j = 1; j < n; j++) out.push({ asse: a, pos: min[k] + (dim[k] * j) / n })
  }
  return out
}
/** Il modello (in qualunque orientamento) entra nel piatto? Prova le sei permutazioni degli assi. */
export function entraNelPiatto(dim: Vec3, o: Opzioni = OPZIONI): boolean {
  const lim: Vec3 = [o.piatto.x - 2 * o.margine, o.piatto.y - 2 * o.margine, o.piatto.z - 2 * o.margine]
  const p: Vec3[] = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]
  return p.some(([a, b, c]) => dim[a] <= lim[0] && dim[b] <= lim[1] && dim[c] <= lim[2])
}

// ---------- manifold ----------
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type M = any
let _wasm: Promise<M> | null = null
/** Carica manifold-3d una volta sola. `urlWasm` serve nel browser (l'URL del file .wasm); in Node non serve. */
export function caricaManifold(urlWasm?: string): Promise<M> {
  if (!_wasm) _wasm = (async () => {
    const mod = (await import('manifold-3d')).default as (o?: unknown) => Promise<M>
    const w = await mod(urlWasm ? { locateFile: () => urlWasm } : undefined); w.setup(); return w
  })()
  return _wasm
}

function daMesh(w: M, g: Geo): M {
  const mesh = new w.Mesh({ numProp: 3, vertProperties: Float32Array.from(g.pos as ArrayLike<number>), triVerts: Uint32Array.from(g.idx as ArrayLike<number>) })
  mesh.merge()   // salda i vertici duplicati (gli STL/GLB spesso ripetono i vertici per le normali)
  return new w.Manifold(mesh)
}
function aGeo(m: M): { pos: Float32Array; idx: Uint32Array } { const x = m.getMesh(); return { pos: Float32Array.from(x.vertProperties), idx: Uint32Array.from(x.triVerts) } }
const normale = (a: Asse): Vec3 => (a === 'x' ? [1, 0, 0] : a === 'y' ? [0, 1, 0] : [0, 0, 1])
/** Cilindro lungo `asse`, con la base in `c` e lunghezza `l` verso `verso` (+1/-1). */
function cilindro(w: M, asse: Asse, c: Vec3, r: number, l: number, verso: 1 | -1): M {
  let cil = w.Manifold.cylinder(l, r, r, 32, false)   // lungo +Z, base a z=0
  if (asse === 'x') cil = cil.rotate([0, verso === 1 ? 90 : -90, 0])
  else if (asse === 'y') cil = cil.rotate([verso === 1 ? -90 : 90, 0, 0])
  else if (verso === -1) cil = cil.rotate([180, 0, 0])
  return cil.translate(c)
}

/** Punti sul piano di taglio dove un connettore ci sta tutto: scelti il più lontano possibile fra loro. */
function puntiConnettore(w: M, sotto: M, sopra: M, p: PianoTaglio, r: number, n: number): Vec3[] {
  const k = I[p.asse], u = (k + 1) % 3, v = (k + 2) % 3
  const bb = sotto.boundingBox(), mn = bb.min, mx = bb.max
  const cand: Vec3[] = []
  const N = 9
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const c: Vec3 = [0, 0, 0]; c[k] = p.pos
    c[u] = mn[u] + ((i + 0.5) / N) * (mx[u] - mn[u]); c[v] = mn[v] + ((j + 0.5) / N) * (mx[v] - mn[v])
    cand.push(c)
  }
  const ok: Vec3[] = []
  for (const c of cand) {
    // un disco appena sopra e appena sotto il piano: deve stare per intero in entrambe le metà
    const probe = (verso: 1 | -1, parte: M) => { const d = cilindro(w, p.asse, c, r * 1.15, 1.2, verso); const vol = d.volume(); const inn = d.intersect(parte).volume(); d.delete(); return vol > 0 && inn / vol > 0.995 }
    // la prova vera si fa sulla geometria nel piano: si sposta di 0,05 mm dentro ciascuna metà
    const cs: Vec3 = [...c]; cs[k] = p.pos - 0.05
    const cu: Vec3 = [...c]; cu[k] = p.pos + 0.05
    const d1 = cilindro(w, p.asse, cs, r * 1.15, 1.0, -1), d2 = cilindro(w, p.asse, cu, r * 1.15, 1.0, 1)
    const a = d1.intersect(sotto).volume() / Math.max(1e-9, d1.volume()), b = d2.intersect(sopra).volume() / Math.max(1e-9, d2.volume())
    d1.delete(); d2.delete(); void probe
    if (a > 0.995 && b > 0.995) ok.push(c)
  }
  if (!ok.length) return []
  const scelti: Vec3[] = []
  const bar: Vec3 = [0, 0, 0]; for (const c of ok) for (let t = 0; t < 3; t++) bar[t] += c[t] / ok.length
  scelti.push(ok.reduce((m, c) => (dist(c, bar) < dist(m, bar) ? c : m), ok[0]))
  while (scelti.length < n && scelti.length < ok.length) {
    scelti.push(ok.reduce((m, c) => (Math.min(...scelti.map((s) => dist(c, s))) > Math.min(...scelti.map((s) => dist(m, s))) ? c : m), ok[0]))
  }
  return scelti
}
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

interface Pezzo { m: M; nome: string; facce: { asse: Asse; verso: 1 | -1; spina: boolean }[] }

/** Taglia il modello sui piani dati, aggiunge i connettori, rimette ogni parte nel verso di stampa e controlla che entri nel piatto. */
export async function scomponi(geo: Geo, tagli: PianoTaglio[], o: Opzioni = OPZIONI, urlWasm?: string): Promise<Scomposizione> {
  const w = await caricaManifold(urlWasm)
  const avvisi: string[] = []
  let base: M
  try { base = daMesh(w, geo) } catch { throw new Error('La mesh non è chiusa (non è un solido): riparala prima, con il Riparatore o in Blender (Non-manifold → Riempi).') }
  if (base.isEmpty()) throw new Error('La mesh non è un solido chiuso: riparala prima, con il Riparatore o in Blender.')
  let pezzi: Pezzo[] = [{ m: base, nome: 'Parte', facce: [] }]
  let connettori = 0
  const tasselli: Tassello[] = []
  for (const p of tagli) {
    const nuovi: Pezzo[] = []
    for (const z of pezzi) {
      const bb = z.m.boundingBox(), k = I[p.asse]
      if (!(bb.min[k] < p.pos && bb.max[k] > p.pos)) { nuovi.push(z); continue }
      const [sopra, sotto] = z.m.splitByPlane(normale(p.asse), p.pos) as [M, M]
      if (sopra.isEmpty() || sotto.isEmpty()) { nuovi.push(z); continue }
      let A = sotto, B = sopra
      const fa: Pezzo['facce'][number] = { asse: p.asse, verso: 1, spina: false }, fb: Pezzo['facce'][number] = { asse: p.asse, verso: -1, spina: false }
      if (o.connettore !== 'nessuno') {
        const r = o.diametro / 2
        const punti = puntiConnettore(w, A, B, p, r, o.numero)
        if (punti.length < 1) avvisi.push(`Taglio ${p.asse.toUpperCase()} = ${p.pos.toFixed(1)} mm: la sezione è troppo piccola per un connettore da ${o.diametro} mm.`)
        for (const c of punti) {
          const sede = (verso: 1 | -1, lung: number) => cilindro(w, p.asse, c, r + o.gioco, lung + 0.4, verso)
          if (o.connettore === 'spina') {
            // perno sul lato di sotto (sporge verso l'alto), sede sul lato di sopra
            const perno = cilindro(w, p.asse, c, r, o.lunghezza, 1)
            const A2 = A.add(perno); const B2 = B.subtract(sede(1, o.lunghezza)); perno.delete(); A.delete(); B.delete(); A = A2; B = B2
            fa.spina = true
          } else {
            const A2 = A.subtract(sede(-1, o.lunghezza)); const B2 = B.subtract(sede(1, o.lunghezza)); A.delete(); B.delete(); A = A2; B = B2
            const t = w.Manifold.cylinder(o.lunghezza * 2 - 0.6, r, r, 32, false)
            const g = aGeo(t); t.delete()
            const lungT = o.lunghezza * 2 - 0.6, cT: Vec3 = [...c]; cT[I[p.asse]] = p.pos - lungT / 2
            const tIn = cilindro(w, p.asse, cT, r, lungT, 1), sedeGeo = aGeo(tIn); tIn.delete()
            tasselli.push({ nome: `Tassello ${tasselli.length + 1}`, geo: g, dim: [o.diametro, o.diametro, lungT], sede: sedeGeo, asse: p.asse })
          }
          connettori++
        }
      }
      nuovi.push({ m: A, nome: z.nome, facce: [...z.facce, fa] }, { m: B, nome: z.nome, facce: [...z.facce, fb] })
    }
    pezzi = nuovi
  }
  const parti: Parte[] = pezzi.map((z, i) => orienta(w, z, i + 1, o, avvisi))
  return { parti, tasselli, tagli, avvisi, connettori }
}

/** Rimette la parte nel verso di stampa: poggia sulla faccia di taglio piatta più grande; se ha solo facce con il perno, resta com'era. Poi la porta a z=0. */
function orienta(w: M, z: Pezzo, n: number, o: Opzioni, avvisi: string[]): Parte {
  let m = z.m
  const sede = aGeo(m)   // dove sta nel modello, prima di girarla
  const piatte = z.facce.filter((f) => !f.spina)
  let faccia = 'originale'
  if (piatte.length) {
    // la faccia che poggia sul piatto: la normale esterna (asse, verso) deve diventare -Z
    const f = piatte[0]
    const nrm = f.verso
    if (f.asse === 'z') { if (nrm === 1) m = m.rotate([180, 0, 0]) }
    else if (f.asse === 'x') m = m.rotate([0, nrm === 1 ? 90 : -90, 0])
    else m = m.rotate([nrm === 1 ? -90 : 90, 0, 0])
    faccia = `sul taglio ${f.asse.toUpperCase()}`
  }
  const bb = m.boundingBox()
  m = m.translate([-bb.min[0], -bb.min[1], -bb.min[2]])
  const g = aGeo(m), im = ingombro(g.pos)
  const lim: Vec3 = [o.piatto.x - 2 * o.margine, o.piatto.y - 2 * o.margine, o.piatto.z - 2 * o.margine]
  if (im.dim[0] > lim[0] + 1e-6 || im.dim[1] > lim[1] + 1e-6 || im.dim[2] > lim[2] + 1e-6) avvisi.push(`Parte ${n}: ${im.dim.map((d) => d.toFixed(0)).join(' × ')} mm non entra nel piatto (${o.piatto.x} × ${o.piatto.y} × ${o.piatto.z}): servono più tagli.`)
  return { nome: `Parte ${n}`, geo: g, dim: im.dim, volumeMm3: m.volume(), faccia, sede }
}

// ---------- 3MF (uno per progetto, un oggetto per parte, già disposto sul piatto) ----------
/** Dispone le parti sul piatto a scaffali (prima i pezzi più grandi). Ritorna gli spostamenti X,Y per ciascuna, o null se non ci stanno tutte su un piatto. */
export function disponi(dim: Vec3[], o: Opzioni = OPZIONI, spazio = 6): ([number, number] | null)[] | null {
  const ordine = dim.map((d, i) => ({ d, i })).sort((a, b) => b.d[1] - a.d[1])
  const W = o.piatto.x - 2 * o.margine, H = o.piatto.y - 2 * o.margine
  const out: ([number, number] | null)[] = dim.map(() => null)
  let x = 0, y = 0, riga = 0
  for (const { d, i } of ordine) {
    if (x + d[0] > W + 1e-6) { x = 0; y += riga + spazio; riga = 0 }
    if (y + d[1] > H + 1e-6) return null
    out[i] = [o.margine + x, o.margine + y]; x += d[0] + spazio; riga = Math.max(riga, d[1])
  }
  return out
}

/** Pacchetto 3MF (standard 3MF Core, millimetri): Bambu Studio lo apre con un oggetto per parte. Le parti che non stanno su un piatto restano fuori dal piatto, in fila. */
export function esporta3mf(parti: { nome: string; geo: { pos: Float32Array | number[]; idx: Uint32Array | number[] }; dim: Vec3 }[], o: Opzioni = OPZIONI): { dati: Uint8Array; unPiatto: boolean } {
  const pos = disponi(parti.map((p) => p.dim), o)
  const unPiatto = pos !== null
  let fuori = o.margine
  const oggetti: string[] = [], build: string[] = []
  parti.forEach((p, i) => {
    const id = i + 1
    const v: string[] = [], t: string[] = []
    for (let k = 0; k < p.geo.pos.length; k += 3) v.push(`<vertex x="${(+p.geo.pos[k]).toFixed(4)}" y="${(+p.geo.pos[k + 1]).toFixed(4)}" z="${(+p.geo.pos[k + 2]).toFixed(4)}"/>`)
    for (let k = 0; k < p.geo.idx.length; k += 3) t.push(`<triangle v1="${p.geo.idx[k]}" v2="${p.geo.idx[k + 1]}" v3="${p.geo.idx[k + 2]}"/>`)
    oggetti.push(`<object id="${id}" name="${esc(p.nome)}" type="model"><mesh><vertices>${v.join('')}</vertices><triangles>${t.join('')}</triangles></mesh></object>`)
    let x: number, y: number
    if (pos && pos[i]) [x, y] = pos[i] as [number, number]
    else { x = o.piatto.x + 20 + fuori; y = o.margine; fuori += p.dim[0] + 6 }
    build.push(`<item objectid="${id}" transform="1 0 0 0 1 0 0 0 1 ${x.toFixed(3)} ${y.toFixed(3)} 0"/>`)
  })
  const modello = `<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="it-IT" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Title">Scomposizione per la stampa (MONOS Studio)</metadata><metadata name="Application">MONOS Studio</metadata><resources>${oggetti.join('')}</resources><build>${build.join('')}</build></model>`
  const tipi = `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`
  const rels = `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`
  const dati = zipSync({ '[Content_Types].xml': strToU8(tipi), '_rels/.rels': strToU8(rels), '3D/3dmodel.model': strToU8(modello) }, { level: 6 })
  return { dati, unPiatto }
}
const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!)

/** Porta il minimo di ogni asse a zero (i tasselli nascono centrati sull'origine): serve a disporli sul piatto. */
export function alMinimo(g: { pos: ArrayLike<number>; idx: ArrayLike<number> }): { pos: Float32Array; idx: Uint32Array; dim: Vec3 } {
  const im = ingombro(g.pos), pos = new Float32Array(g.pos.length)
  for (let i = 0; i < pos.length; i += 3) { pos[i] = g.pos[i] - im.min[0]; pos[i + 1] = g.pos[i + 1] - im.min[1]; pos[i + 2] = g.pos[i + 2] - im.min[2] }
  return { pos, idx: Uint32Array.from(g.idx as ArrayLike<number>), dim: im.dim }
}

/** Comando per aprire il pacchetto in Bambu Studio sul Mac (la stampa vera passa da lì). */
export const comandoBambu = (percorso: string) => `open -a BambuStudio "${percorso}"`
