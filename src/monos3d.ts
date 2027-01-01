// MONOS dal vivo: lo stesso modello dell'Ufficio 3D (ufficio/monos_glass.glb: stessa geometria, stessi materiali satinati, stesse animazioni, stessi occhi),
// disegnato con three.js su un'unica scena e copiato nei canvas 2D di avatar e compagno. Niente sprite: ogni fotogramma è il modello vero.
import type * as T from 'three'
import { presetDi, type Occhi } from './monos.ts'
import { MonosEyes, formaDa, type Animazioni, type Forma, type FormaOcchi } from './lib/occhiMonos.ts'

/** Un MONOS si distingue solo per la tuta (uno degli 11 preset). La visiera è sempre quella nera dell'Ufficio. */
export interface Colori { tuta: string; forma?: FormaOcchi }
export type Posa = 'riposo' | 'parla' | 'saluto' | 'cammina' | 'ascolto' | 'pensa' | 'spalle' | 'lavora' | 'esulta' | 'braccia'
/** Il modello non ha clip per sedersi o sdraiarsi: la postura si piega a mano sullo scheletro, dopo l'animazione. */
export type Postura = 'in_piedi' | 'seduto' | 'sdraiato' | 'appeso'
export type Taglio = 'corpo' | 'testa' | 'visiera'

/** Clip dell'Ufficio per ogni posa del compagno. */
const CLIP: Record<Posa, string> = {
  riposo: 'Idle_respiro', parla: 'Gesti_parlando', saluto: 'Saluto', cammina: 'Walking', ascolto: 'Ascolto',
  pensa: 'Pensiero', spalle: 'No_scuote', lavora: 'Lavoro_scrivendo', esulta: 'Esultanza', braccia: 'Braccia_incrociate',
}
/** Stati degli occhi dell'editor → clip del motore occhi dell'Ufficio, all'istante in cui lo stato è «a regime». */
const OCCHI_CLIP: Record<Occhi, [string, number]> = {
  naturale: ['rest', 0], felice: ['felice', 0.8], arrabbiato: ['concentrato', 0.8], sorpreso: ['sorpresa', 0.5],
  infastidito: ['assonnato', 1.7], curioso: ['pensiero', 1.0], blink: ['blink', 0.095], ascolto: ['pulsazione', 0.9],
}
/** Pelle «satin liquid-glass»: la stessa ricetta dell'Ufficio, da `public/monos/pelle.json` (una sola fonte per 2D e 3D). */
export interface Pelle {
  roughness: number; clearcoat: number; clearcoatRoughness: number; sheen: number; sheenRoughness: number; sheenMix: number
  ior: number; env: number; emissive: number; halo: number; rim: { strength: number; power: number; whiten: number }
  trasparenza?: { quanto: number; spessore: number; distanza: number; speculare: number; iridescenza: number; schiarisci: number }
}

interface Scena {
  THREE: typeof T
  renderer: T.WebGLRenderer
  scene: T.Scene
  gltf: { scene: T.Group; animations: T.AnimationClip[]; parser: { json: { materials: { name: string }[] }; getDependency: (t: string, i: number) => Promise<T.Material> } }
  clone: (o: T.Object3D) => T.Object3D
  forma: Forma
  anim: Animazioni
  pelle: Pelle | null
}

let scenaP: Promise<Scena> | null = null
const BASE = () => import.meta.env.BASE_URL

function scena(): Promise<Scena> {
  if (scenaP) return scenaP
  scenaP = (async () => {
    const [THREE, { GLTFLoader }, { RoomEnvironment }, SkeletonUtils, { MeshoptDecoder }, forma, anim, pelle] = await Promise.all([
      import('three'), import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/environments/RoomEnvironment.js'),
      import('three/examples/jsm/utils/SkeletonUtils.js'), import('three/examples/jsm/libs/meshopt_decoder.module.js'),
      fetch(`${BASE()}monos/eyes_shape.json`).then((r) => r.json() as Promise<Forma>), fetch(`${BASE()}monos/eyes_animations.json`).then((r) => r.json() as Promise<Animazioni>),
      fetch(`${BASE()}monos/pelle.json`).then((r) => r.json() as Promise<Pelle>).catch(() => null),
    ])
    const canvas = document.createElement('canvas')
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true })
    renderer.setClearColor(0x000000, 0); renderer.toneMapping = THREE.NeutralToneMapping
    const scene = new THREE.Scene()
    scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture
    // luci dell'Ufficio (ufficio.html): chiave 1.6, controluce 0.9, emisferica 0.55, ambiente 1.0
    const key = new THREE.DirectionalLight(0xffffff, 1.3); key.position.set(5, 8, 10); scene.add(key)
    const back = new THREE.DirectionalLight(0xcfe0ff, 0.9); back.position.set(-8, 6, -10); scene.add(back)
    scene.add(new THREE.HemisphereLight(0xffffff, 0xc9c7e0, 0.55)); scene.environmentIntensity = 1.0
    // un solo file per app 2D e Ufficio (prima erano due copie uguali), compresso con meshopt: scripts/comprimi_modelli.mjs
    const gltf = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${BASE()}ufficio/monos_glass.glb`)) as unknown as Scena['gltf']
    return { THREE, renderer, scene, gltf, clone: (o) => SkeletonUtils.clone(o), forma, anim, pelle }
  })()
  scenaP.catch(() => { scenaP = null })
  return scenaP
}

/** Colore di base della perla di MONOS: con le luci della scena rende come il riferimento di Valerio (≈ #D6D3E0 a luce media, lilla-grigio, non bianco puro). */
export const PERLA = '#A4A1AA'

/** Corpo: il materiale del preset così com'è nel GLB dell'Ufficio, più la luce di bordo. Visiera: il materiale nero intatto, con gli occhi. */
function ritocca(S: Scena, base: T.Material, tipo: 'corpo' | 'visiera', colore?: string): T.MeshPhysicalMaterial {
  const { THREE, pelle: P } = S
  const m = (base as T.MeshPhysicalMaterial).clone()
  if (tipo === 'corpo' && colore) m.color.set(colore)   // il bianco di MONOS è una perla lilla-grigia (riferimento di Valerio), non il bianco puro del materiale
  if (tipo === 'corpo' && P) {
    m.roughness = P.roughness; m.clearcoat = P.clearcoat; m.clearcoatRoughness = P.clearcoatRoughness
    m.sheen = P.sheen; m.sheenRoughness = P.sheenRoughness; m.sheenColor = m.color.clone().lerp(new THREE.Color(1, 1, 1), P.sheenMix)
    m.ior = P.ior; m.transmission = 0; m.envMapIntensity = P.env; m.emissive = m.color.clone(); m.emissiveIntensity = P.emissive
  }
  if (tipo === 'corpo' && colore && P) { m.envMapIntensity = P.env * 0.5; m.sheen = P.sheen * 0.5 }
  // vetro liquido come nell'Ufficio 3D (ufficio/principale.js, pelle()): stessa trasparenza, stessa tinta piena ai bordi, stessa iridescenza
  const V = P?.trasparenza
  if (tipo === 'corpo' && V) {
    const tinta = m.color.clone(); m.color.lerp(new THREE.Color(1, 1, 1), V.schiarisci)
    m.transmission = V.quanto; m.thickness = V.spessore; m.attenuationColor = tinta; m.attenuationDistance = V.distanza
    m.specularIntensity = V.speculare; m.iridescence = V.iridescenza; m.iridescenceIOR = 1.3; m.iridescenceThicknessMinimum = 120; m.iridescenceThicknessMaximum = 360
    m.userData.tinta = tinta
    // il canvas 2D è trasparente: la trasmissione non vede la pagina dietro, quindi il vetro si fonde con essa per opacità
    m.transparent = true; m.opacity = 1 - 0.22 * V.quanto
  }   // la perla ha ombre morbide e luci misurate: con l'ambiente pieno si schiarisce fino al bianco
  if (tipo === 'corpo') {
    const R = P?.rim ?? { strength: 1.0, power: 2.4, whiten: 0.5 }
    const rc = ((m.userData.tinta as T.Color | undefined) ?? m.color).clone().lerp(new THREE.Color(1, 1, 1), R.whiten)
    m.onBeforeCompile = (sh) => {
      sh.uniforms.rimColor = { value: rc }; sh.uniforms.rimK = { value: new THREE.Vector2(R.strength, R.power) }
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 rimColor;uniform vec2 rimK;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{float fr=pow(1.0-clamp(dot(normalize(normal),normalize(vViewPosition)),0.0,1.0),rimK.y);totalEmissiveRadiance+=rimColor*fr*rimK.x;}')
    }
    m.customProgramCacheKey = () => `rim${rc.getHexString()}${R.strength}${R.power}`
  }
  m.needsUpdate = true
  return m
}

/** Un MONOS vivo: modello, scheletro, animazioni e occhi propri. */
export class Attore {
  private mixer: T.AnimationMixer
  private azioni = new Map<string, T.AnimationAction>()
  private corrente: T.AnimationAction | null = null
  private posaCorrente: Posa | null = null
  private occhiCorrente: Occhi | null = null
  private tex: T.CanvasTexture
  private eyes: MonosEyes
  private corpi: T.Mesh[] = []
  private visiera: T.Mesh | null = null
  private baseVisor: T.Material | null = null
  /** Rotazione attuale attorno alla verticale, in radianti (0 = di fronte). */
  yaw = 0
  /** Postura voluta e quanto ci si è arrivati (0 = in piedi, 1 = seduto; sdraiato a parte), per passare dall'una all'altra con dolcezza. */
  private postVoluta: Postura = 'in_piedi'
  private kSeduto = 0
  private kSdraiato = 0
  private kAppeso = 0
  private braccia: (T.Object3D | null)[][] | null = null
  private ossa: Record<'ul' | 'ur' | 'll' | 'lr' | 'sp', T.Object3D | null> | null = null
  pronto = false
  private chiave = ''
  private formaCorrente: FormaOcchi = 'nostri'
  private tinta = '#E6E3EE'
  private mioS: T.Material | null = null
  private mioV: T.Material | null = null
  constructor(private S: Scena, private inst: T.Object3D, c: Colori) {
    const { THREE, gltf } = S
    this.eyes = new MonosEyes(S.forma, S.anim, 1024)
    this.tex = new THREE.CanvasTexture(this.eyes.canvas); this.tex.channel = 1; this.tex.flipY = false; this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8
    this.mixer = new THREE.AnimationMixer(inst)
    for (const clip of gltf.animations) this.azioni.set(clip.name, this.mixer.clipAction(clip))
    inst.traverse((o) => {
      const mesh = o as T.Mesh
      if (!mesh.isMesh) return
      mesh.frustumCulled = false
      const n = (mesh.material as T.Material).name || ''
      if (n.startsWith('body_skin')) this.corpi.push(mesh); else if (n === 'visor_black') this.visiera = mesh
    })
    void this.imposta(c, true).then(() => { this.pronto = true })
  }

  /** Colore del MONOS: il materiale del preset (pelle del corpo). La visiera resta nera. */
  async imposta(c: Colori, forza = false): Promise<void> {
    const id = presetDi(c.tuta).id
    const fo = c.forma ?? 'nostri'
    if (fo !== this.formaCorrente) { this.formaCorrente = fo; this.eyes.cambiaForma(formaDa(this.S.forma, fo)); this.tex.needsUpdate = true }
    if (!forza && id === this.chiave) return
    this.chiave = id; this.tinta = presetDi(c.tuta).hex
    const { gltf } = this.S
    const idx = (n: string) => gltf.parser.json.materials.findIndex((m) => m.name === n)
    const [bs, bv] = await Promise.all([
      gltf.parser.getDependency('material', Math.max(0, idx(`body_skin_${id}`))),
      this.baseVisor ? Promise.resolve(this.baseVisor) : gltf.parser.getDependency('material', idx('visor_black')),
    ])
    if (this.chiave !== id) return // nel frattempo ne è stato scelto un altro
    this.baseVisor = bv
    const s = ritocca(this.S, bs, 'corpo', id === 'pearl_white' ? PERLA : undefined)
    this.mioS?.dispose(); this.mioS = s
    for (const m of this.corpi) m.material = s
    if (!this.mioV) {
      const v = ritocca(this.S, bv, 'visiera'); v.emissiveMap = this.tex
      this.mioV = v; if (this.visiera) this.visiera.material = v
    }
  }

  posa(p: Posa, dissolvenza = 0.3): void {
    if (p === this.posaCorrente) return
    const a = this.azioni.get(CLIP[p]); if (!a) return
    a.reset(); a.setLoop(this.S.THREE.LoopRepeat, Infinity); a.enabled = true; a.play()
    if (this.corrente && this.corrente !== a) this.corrente.crossFadeTo(a, dissolvenza, false)
    this.corrente = a; this.posaCorrente = p
  }
  occhi(o: Occhi): void {
    if (o === this.occhiCorrente) return
    this.occhiCorrente = o
    const [clip, t] = OCCHI_CLIP[o]
    this.eyes.stato(clip, t); this.tex.needsUpdate = true
  }
  /** Fa avanzare l'animazione (se `fermo`, resta sul primo fotogramma: movimento ridotto). */
  avanza(dt: number, fermo = false): void {
    if (!fermo) this.mixer.update(dt); else if (this.corrente) { this.mixer.setTime(0) }
    this.applicaPostura(fermo ? 1 : dt)
  }
  postura(p: Postura): void { this.postVoluta = p }
  /** Siede o si sdraia: cosce in avanti, stinchi giù, bacino abbassato; da sdraiato, tutto il corpo ruota nel piano dello schermo. */
  private applicaPostura(dt: number): void {
    const vS = this.postVoluta === 'seduto' ? 1 : 0, vL = this.postVoluta === 'sdraiato' ? 1 : 0
    const k = Math.min(1, dt * 6)
    this.kSeduto += (vS - this.kSeduto) * k; this.kSdraiato += (vL - this.kSdraiato) * k
    if (Math.abs(this.kSeduto - vS) < 0.002) this.kSeduto = vS
    if (Math.abs(this.kSdraiato - vL) < 0.002) this.kSdraiato = vL
    const { THREE } = this.S, inst = this.inst
    inst.rotation.order = 'ZYX'
    inst.rotation.y = this.yaw
    const vA = this.postVoluta === 'appeso' ? 1 : 0
    this.kAppeso += (vA - this.kAppeso) * k; if (Math.abs(this.kAppeso - vA) < 0.002) this.kAppeso = vA
    inst.rotation.z = this.kSdraiato * (Math.PI / 2) * (this.latoSdraiato)
    inst.position.set(this.kSdraiato * 0.8 * this.latoSdraiato, this.kSeduto * -0.22 + this.kSdraiato * 0.32 - this.kAppeso * 0.1, 0)   // appeso: il corpo scende nel riquadro, le mani arrivano al bordo
    // appeso: le braccia salgono sopra la testa (ruotano attorno all'asse che guarda lo schermo) e il corpo dondola appena
    if (this.kAppeso > 0.001) {
      if (!this.braccia) { const o = (n: string) => inst.getObjectByName(n) ?? inst.getObjectByName(n.replace(':', '')) ?? null; this.braccia = ['Left', 'Right'].map((l) => [o(`mixamorig:${l}Arm`), o(`mixamorig:${l}ForeArm`), o(`mixamorig:${l}Hand`)]) }
      const yawQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.yaw, 0))
      this.braccia.forEach(([braccio, avambraccio, mano], i) => {
        // braccio e avambraccio puntano in alto, appena aperti verso l'esterno: qualunque sia la posa di partenza della clip
        const su = new THREE.Vector3(i === 0 ? 0.8 : -0.8, 1, 0).normalize().applyQuaternion(yawQ)
        inst.updateMatrixWorld(true); this.puntaMondo(braccio, avambraccio, su, this.kAppeso)
        inst.updateMatrixWorld(true); this.puntaMondo(avambraccio, mano, su, this.kAppeso)
      })
      if (dt < 1) { this.tDondolo += dt; inst.rotation.z += this.kAppeso * 0.05 * Math.sin(this.tDondolo * 1.6) }
      inst.updateMatrixWorld(true)
    }
    if (this.kSeduto <= 0.001) return
    if (!this.ossa) {
      const o = (n: string) => inst.getObjectByName(n) ?? inst.getObjectByName(n.replace(':', '')) ?? null   // il caricatore toglie i due punti dai nomi
      this.ossa = { ul: o('mixamorig:LeftUpLeg'), ur: o('mixamorig:RightUpLeg'), ll: o('mixamorig:LeftLeg'), lr: o('mixamorig:RightLeg'), sp: o('mixamorig:Spine') }
    }
    const asse = new THREE.Vector3(1, 0, 0).applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.yaw, 0)))
    const cosce = this.kSeduto * (Math.PI / 2), stinchi = this.kSeduto * (Math.PI / 2)
    inst.updateMatrixWorld(true)
    for (const [osso, ang] of [[this.ossa.ul, -cosce], [this.ossa.ur, -cosce]] as const) this.giraMondo(osso, asse, ang)
    inst.updateMatrixWorld(true)
    for (const [osso, ang] of [[this.ossa.ll, stinchi], [this.ossa.lr, stinchi]] as const) this.giraMondo(osso, asse, ang)
    inst.updateMatrixWorld(true)
  }
  latoSdraiato = 1
  private tDondolo = 0
  /** Ruota un osso attorno a un asse del mondo, senza toccare la sua posizione. */
  /** Orienta l'osso `o` in modo che il segmento fino a `figlio` punti verso `verso` (direzione nel mondo), per la frazione `k`. */
  private puntaMondo(o: T.Object3D | null, figlio: T.Object3D | null, verso: T.Vector3, k: number): void {
    if (!o || !figlio || !o.parent || k <= 0) return
    const { THREE } = this.S
    const ora = figlio.getWorldPosition(new THREE.Vector3()).sub(o.getWorldPosition(new THREE.Vector3()))
    if (ora.lengthSq() < 1e-8) return
    const r = new THREE.Quaternion().slerpQuaternions(new THREE.Quaternion(), new THREE.Quaternion().setFromUnitVectors(ora.normalize(), verso), Math.min(1, k))
    const qm = o.getWorldQuaternion(new THREE.Quaternion())
    const qp = o.parent.getWorldQuaternion(new THREE.Quaternion()).invert()
    o.quaternion.copy(qp.multiply(r.multiply(qm)))
  }
  private giraMondo(o: T.Object3D | null, asse: T.Vector3, ang: number): void {
    if (!o || Math.abs(ang) < 1e-4 || !o.parent) return
    const { THREE } = this.S
    const qm = o.getWorldQuaternion(new THREE.Quaternion())
    const r = new THREE.Quaternion().setFromAxisAngle(asse, ang)
    const qp = o.parent.getWorldQuaternion(new THREE.Quaternion()).invert()
    o.quaternion.copy(qp.multiply(r.multiply(qm)))
  }
  /** Si porta in posa all'istante `t` (per i ritratti). */
  poniA(p: Posa, t: number): void { this.posa(p, 0); this.mixer.setTime(t) }

  /** Disegna il MONOS nel canvas 2D `ctx` (di `w`×`h` pixel). */
  disegna(ctx: CanvasRenderingContext2D, w: number, h: number, taglio: Taglio = 'corpo'): void {
    const { THREE, renderer, scene } = this.S
    this.inst.rotation.y = this.yaw
    this.inst.updateMatrixWorld(true)
    let cx = 0, cy = 0.98, mezzo = 1.05
    if (taglio === 'testa') { cy = 1.36; mezzo = 0.46 }
    if (taglio === 'visiera' && this.visiera) {
      const b = new THREE.Box3().setFromObject(this.visiera); const c = b.getCenter(new THREE.Vector3()), d = b.getSize(new THREE.Vector3())
      cx = c.x; cy = c.y; mezzo = Math.max(d.x * 0.56 * (h / w), d.y * 0.6)
    }
    const mx = mezzo * (w / h)
    const cam = new THREE.OrthographicCamera(-mx, mx, mezzo, -mezzo, 0.01, 50)
    cam.position.set(cx, cy, 8); cam.lookAt(cx, cy, 0)
    if (taglio === 'visiera') for (const o of this.corpi) o.visible = false
    this.inst.visible = true
    if (renderer.domElement.width !== w || renderer.domElement.height !== h) renderer.setSize(w, h, false)
    scene.add(this.inst); renderer.render(scene, cam); scene.remove(this.inst)
    for (const o of this.corpi) o.visible = true
    ctx.clearRect(0, 0, w, h)
    const halo = this.S.pelle?.halo ?? 0
    if (halo > 0) {   // alone luminoso del colore della pelle attorno alla sagoma (come nel riferimento)
      const k = this.tinta, r = parseInt(k.slice(1, 3), 16), g = parseInt(k.slice(3, 5), 16), b = parseInt(k.slice(5, 7), 16)
      ctx.save(); ctx.shadowColor = `rgba(${r},${g},${b},${halo})`; ctx.shadowBlur = Math.max(4, w * 0.06); ctx.drawImage(renderer.domElement, 0, 0, w, h); ctx.restore()
    }
    ctx.drawImage(renderer.domElement, 0, 0, w, h)
  }
}

export async function creaAttore(c: Colori): Promise<Attore> {
  const S = await scena()
  const a = new Attore(S, S.clone(S.gltf.scene), c)
  while (!a.pronto) await new Promise((r) => setTimeout(r, 10))
  return a
}

// ---- ritratti: istantanee della testa o della visiera, per avatar ----
const attoriRitratto = new Map<string, Promise<Attore>>()
const ritratti = new Map<string, HTMLCanvasElement>()
let coda: Promise<unknown> = Promise.resolve()

export function ritrattoPronto(c: Colori, occhi: Occhi, taglio: Taglio, px: number): HTMLCanvasElement | undefined {
  return ritratti.get(`${presetDi(c.tuta).id}|${c.forma ?? 'nostri'}|${occhi}|${taglio}|${px}`)
}

/** Istantanea di MONOS (testa di fronte o sola visiera) con gli occhi nello stato scelto. Una alla volta, in coda. */
export function ritratto(c: Colori, occhi: Occhi, taglio: 'testa' | 'visiera', px = 192): Promise<HTMLCanvasElement> {
  const chiave = `${presetDi(c.tuta).id}|${c.forma ?? 'nostri'}|${occhi}|${taglio}|${px}`
  const g = ritratti.get(chiave)
  if (g) return Promise.resolve(g)
  const p = coda.then(async () => {
    const dopo = ritratti.get(chiave); if (dopo) return dopo
    const ck = `${presetDi(c.tuta).id}|${c.forma ?? 'nostri'}`
    let ap = attoriRitratto.get(ck)
    if (!ap) { ap = creaAttore(c); attoriRitratto.set(ck, ap); if (attoriRitratto.size > 12) attoriRitratto.delete(attoriRitratto.keys().next().value as string) }
    const a = await ap
    a.yaw = 0; a.poniA('riposo', 0.25); a.occhi(occhi)
    const larg = taglio === 'visiera' ? px * 2 : px, alt = px
    const cv = document.createElement('canvas'); cv.width = larg; cv.height = alt
    a.disegna(cv.getContext('2d')!, larg, alt, taglio)
    if (ritratti.size > 300) ritratti.delete(ritratti.keys().next().value as string)
    ritratti.set(chiave, cv)
    return cv
  })
  coda = p.catch(() => undefined)
  return p
}

/** Il nero della visiera così come appare nel rendering (campionato tra gli occhi). */
export const NERO_VISIERA = '#0b0c0f'
export async function neroVisiera(c: Colori): Promise<string> {
  try {
    const cv = await ritratto(c, 'naturale', 'visiera', 160)
    const d = cv.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, cv.width, cv.height).data
    const px: number[][] = []
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 250 && d[i] + d[i + 1] + d[i + 2] < 330) px.push([d[i], d[i + 1], d[i + 2]])
    if (px.length < 50) return NERO_VISIERA
    px.sort((x, y) => x[0] + x[1] + x[2] - (y[0] + y[1] + y[2]))
    // il nero «di fondo» della visiera: la fascia tra il 15 % e il 45 % più scuro, senza riflessi né bagliore degli occhi
    const fascia = px.slice(Math.floor(px.length * 0.15), Math.floor(px.length * 0.45))
    const m = [0, 1, 2].map((k) => Math.round(fascia.reduce((t, x) => t + x[k], 0) / fascia.length))
    return `rgb(${m[0]} ${m[1]} ${m[2]})`
  } catch { return NERO_VISIERA }
}
