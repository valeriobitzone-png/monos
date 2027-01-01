// Scena del Tavolo 3D: un tavolo circolare e, sopra, il modello proiettato. Nessun personaggio: il tavolo è il protagonista.
// Legge lo stato di tavolo.ts e lo disegna; non decide nulla. three.js si carica solo quando si apre il Laboratorio.
import type * as T from 'three'
import { bordiAperti, centro, discendenti, opacita, pianoSezione, unisci, visibile, STATO_INIZIALE, type Misure, type Parte, type Scatola, type StatoTavolo, type Vec3 } from './tavolo.ts'
import type { MeshDati } from './analisi.ts'

export interface Modello { nome: string; parti: Parte[]; misure: Misure; reale: boolean }
interface Voce { oggetto: T.Object3D; mesh: T.Mesh[]; base: Vec3; bs: Vec3 }

const MAX_TRI_CONTROLLO = 400_000
const ALTEZZA = 1.25       // quota del modello sopra il tavolo
const LATO = 1.3           // il modello si porta a questa dimensione massima

export class ScenaTavolo {
  private THREE!: typeof T
  private renderer!: T.WebGLRenderer
  private scena!: T.Scene
  private camera!: T.PerspectiveCamera
  private controlli!: { update(): boolean; dispose(): void; target: T.Vector3; enableDamping: boolean; autoRotate: boolean; addEventListener(t: string, f: () => void): void }
  private perno!: T.Group
  private anelli: T.Mesh[] = []
  private voci = new Map<string, Voce>()
  private ipotesi = new Map<string, T.Mesh>()
  private piano!: T.Plane
  private radiceObj?: T.Object3D
  private modelloGr?: T.Group
  private vr = false
  private scatolaNorm: Scatola = { min: [0, 0, 0], max: [0, 0, 0] }
  private scatolaFilo?: T.Group
  private gruppoStampa?: T.Group
  private raf = 0
  private t0 = 0
  private osserva?: ResizeObserver
  private accento = '#d5dae2'
  private giu: { x: number; y: number } | null = null
  private ultimo: { stato: StatoTavolo; parti: Parte[] } | null = null
  private morta = false
  /** Fattore fra le unità del modello e quelle del tavolo (il file originale può avere un'altra scala). */
  scala = 1

  private constructor(private host: HTMLElement, private ridotto: boolean, private alTocco: (id: string | null, aggiungi: boolean) => void) {}

  static async crea(host: HTMLElement, o: { ridotto: boolean; alTocco: (id: string | null, aggiungi: boolean) => void }): Promise<ScenaTavolo> {
    const s = new ScenaTavolo(host, o.ridotto, o.alTocco)
    await s.avvia()
    return s
  }

  private async avvia() {
    const THREE = (this.THREE = await import('three'))
    const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js')
    const c = getComputedStyle(document.documentElement).getPropertyValue('--t-accento').trim()
    if (c) this.accento = c
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    this.renderer.localClippingEnabled = true
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none'
    this.host.appendChild(this.renderer.domElement)

    this.scena = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.05, 60)
    this.camera.position.set(3.4, 3.1, 4.7)
    this.scena.add(new THREE.HemisphereLight(0xffffff, 0x8fa0c8, 1.15))
    const sole = new THREE.DirectionalLight(0xffffff, 1.6); sole.position.set(3, 5, 2); this.scena.add(sole)
    const luce2 = new THREE.DirectionalLight(0xbfd8ff, 0.6); luce2.position.set(-3, 2, -3); this.scena.add(luce2)

    // base olografica: solo cerchi di luce sul piano, nessun tavolo e nessun cono (Valerio, 6 nov). Il bagliore sta solo sulle linee luminose.
    const col = new THREE.Color(this.accento)
    const disco = new THREE.Mesh(new THREE.CircleGeometry(2.1, 96), new THREE.MeshBasicMaterial({ map: this.texAlone(col), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    disco.rotation.x = -Math.PI / 2; disco.position.y = 0.001; this.scena.add(disco)
    for (const [r, w, op] of [[1.9, 0.03, 0.95], [1.35, 0.018, 0.6], [0.75, 0.018, 0.45]] as const) {
      const a = new THREE.Mesh(new THREE.RingGeometry(r - w, r, 160), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }))
      a.rotation.x = -Math.PI / 2; a.position.y = 0.002; this.scena.add(a); this.anelli.push(a)
      // alone morbido attorno alla linea: disco con gradiente radiale che picca sul raggio dell'anello
      const R = r + w * 6
      const h = new THREE.Mesh(new THREE.CircleGeometry(R, 160), new THREE.MeshBasicMaterial({ map: this.texAlloro(col, r / R), transparent: true, opacity: op * 0.6, depthWrite: false, blending: THREE.AdditiveBlending }))
      h.rotation.x = -Math.PI / 2; h.position.y = 0.0015; h.userData.alone = true; this.scena.add(h)
    }

    this.perno = new THREE.Group(); this.perno.position.y = ALTEZZA; this.scena.add(this.perno)
    this.piano = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0)

    this.controlli = new OrbitControls(this.camera, this.renderer.domElement) as unknown as ScenaTavolo['controlli']
    this.controlli.target.set(0, 1.0, 0)
    this.controlli.enableDamping = !this.ridotto
    ;(this.controlli as unknown as { minDistance: number; maxDistance: number; maxPolarAngle: number }).minDistance = 1.2
    ;(this.controlli as unknown as { maxDistance: number }).maxDistance = 18
    ;(this.controlli as unknown as { maxPolarAngle: number }).maxPolarAngle = Math.PI * 0.52

    const el = this.renderer.domElement
    el.addEventListener('pointerdown', (e) => { this.giu = { x: e.clientX, y: e.clientY } })
    el.addEventListener('pointerup', (e) => {
      const g = this.giu; this.giu = null
      if (g && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 5) this.tocca(e)
    })
    this.osserva = new ResizeObserver(() => this.ridimensiona()); this.osserva.observe(this.host); this.ridimensiona()
    this.t0 = performance.now()
    const ciclo = () => { if (this.morta) return; this.raf = requestAnimationFrame(ciclo); this.fotogramma() }
    ciclo()
  }

  /** Disco di luce del piano olografico: pieno al centro leggerissimo, più intenso verso il bordo. */
  private texAlone(c: T.Color): T.Texture {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256
    const g = cv.getContext('2d')!, r = Math.round(c.r * 255), gg = Math.round(c.g * 255), b = Math.round(c.b * 255)
    const q = g.createRadialGradient(128, 128, 0, 128, 128, 128); q.addColorStop(0, `rgba(${r},${gg},${b},0.10)`); q.addColorStop(0.8, `rgba(${r},${gg},${b},0.16)`); q.addColorStop(1, `rgba(${r},${gg},${b},0)`)
    g.fillStyle = q; g.fillRect(0, 0, 256, 256)
    const t = new this.THREE.CanvasTexture(cv); t.colorSpace = this.THREE.SRGBColorSpace; return t
  }
  /** Gradiente radiale che picca (luce piena) sul raggio relativo `p` e svanisce ai due lati: l'alone di una linea circolare. */
  private texAlloro(c: T.Color, p: number): T.Texture {
    const cv = document.createElement('canvas'); cv.width = cv.height = 512
    const g = cv.getContext('2d')!, r = Math.round(c.r * 255), gg = Math.round(c.g * 255), b = Math.round(c.b * 255)
    const q = g.createRadialGradient(256, 256, 0, 256, 256, 256)
    const stop = (x: number, a: number) => q.addColorStop(Math.min(1, Math.max(0, x)), `rgba(${r},${gg},${b},${a})`)
    stop(0, 0); stop(p - 0.075, 0); stop(p - 0.012, 0.55); stop(p, 0.9); stop(p + 0.012, 0.55); stop(Math.min(0.999, p + 0.075), 0); stop(1, 0)
    g.fillStyle = q; g.fillRect(0, 0, 512, 512)
    const t = new this.THREE.CanvasTexture(cv); t.colorSpace = this.THREE.SRGBColorSpace; return t
  }
  /** Spigoli luminosi della scatola d'ingombro: un filo sottile pieno + un alone più largo e tenue (bagliore solo sulle linee luminose). */
  private filoLuminoso(min: Vec3, max: Vec3): T.Group {
    const THREE = this.THREE, g = new THREE.Group(), col = new THREE.Color(this.accento)
    const sottile = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending })
    const alone = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending })
    const grande = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) || 1
    const rf = Math.max(0.004, grande * 0.004), ra = rf * 4.5
    const cx = [min[0], max[0]], cy = [min[1], max[1]], cz = [min[2], max[2]]
    const spigolo = (a: Vec3, b: Vec3) => {
      const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length()
      for (const [rr, mat] of [[rf, sottile], [ra, alone]] as const) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, L, 8, 1, true), mat)
        m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()); g.add(m)
      }
    }
    for (const y of cy) for (const z of cz) spigolo([cx[0], y, z], [cx[1], y, z])
    for (const x of cx) for (const z of cz) spigolo([x, cy[0], z], [x, cy[1], z])
    for (const x of cx) for (const y of cy) spigolo([x, y, cz[0]], [x, y, cz[1]])
    g.userData.materiali = [sottile, alone]
    return g
  }

  private ridimensiona() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight)
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix()
  }

  private fotogramma() {
    const t = (performance.now() - this.t0) / 1000
    if (!this.ridotto) {
      this.perno.position.y = ALTEZZA + Math.sin(t * 1.1) * 0.025
      this.anelli.forEach((a, i) => { (a.material as T.MeshBasicMaterial).opacity = [0.9, 0.55, 0.4][i] * (0.8 + 0.2 * Math.sin(t * 1.6 + i)) })
    }
    this.aggiornaPiano()
    this.controlli.update()
    this.renderer.render(this.scena, this.camera)
  }

  private aggiornaPiano() {
    const z = this.ultimo?.stato.sezione
    if (!z || !z.attiva) return
    const i = z.asse === 'x' ? 0 : z.asse === 'y' ? 1 : 2
    const n = new this.THREE.Vector3(0, 0, 0); n.setComponent(i, -1)
    const p = pianoSezione(this.scatolaNorm, z) + this.perno.position.getComponent(i)
    this.piano.normal.copy(n); this.piano.constant = p
  }

  /** Quale parte sta sotto un punto dello schermo (x, y in 0–1 sulla vista). Usato dalle mani: stessa regola del tocco. */
  trovaDa(x: number, y: number): string | null {
    const THREE = this.THREE
    const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(x * 2 - 1, -(y * 2 - 1)), this.camera)
    const bersagli: T.Object3D[] = []
    for (const v of this.voci.values()) for (const m of v.mesh) if (m.visible) bersagli.push(m)
    const hit = rc.intersectObjects(bersagli, false)[0]
    if (!hit) return null
    for (const [id, v] of this.voci) if (v.mesh.includes(hit.object as T.Mesh)) return id
    return null
  }

  private tocca(e: PointerEvent) {
    const THREE = this.THREE, r = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    const rc = new THREE.Raycaster(); rc.setFromCamera(ndc, this.camera)
    const bersagli: T.Object3D[] = []
    for (const v of this.voci.values()) for (const m of v.mesh) if (m.visible) bersagli.push(m)
    const hit = rc.intersectObjects(bersagli, false).find((h) => {
      const z = this.ultimo?.stato.sezione
      if (!z?.attiva) return true
      return this.piano.distanceToPoint(h.point) >= 0 ? false : true   // un punto già tagliato non si tocca
    })
    const aggiungi = e.shiftKey || e.metaKey || e.ctrlKey
    if (!hit) { this.alTocco(null, false); return }
    for (const [id, v] of this.voci) if (v.mesh.includes(hit.object as T.Mesh) && v.oggetto === hit.object) { this.alTocco(id, aggiungi); return }
    for (const [id, v] of this.voci) if (v.mesh.includes(hit.object as T.Mesh)) { this.alTocco(id, aggiungi); return }
  }

  // ---- modelli ----
  private svuota() {
    for (const v of this.voci.values()) v.mesh.forEach((m) => { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()) })
    this.voci.clear(); this.ipotesi.forEach((m) => { m.geometry.dispose(); (m.material as T.Material).dispose() }); this.ipotesi.clear()
    this.perno.clear(); this.scatolaFilo = undefined; this.gruppoStampa = undefined; this.gruppoScomposto = undefined; this.scomposte = []
  }

  /** Mette un modello sul tavolo: lo centra, lo porta a una dimensione leggibile, ne ricava parti e misure vere. */
  private monta(radice: T.Object3D, nome: string, reale: boolean): Modello {
    const THREE = this.THREE
    this.svuota(); this.ultimo = null
    radice.updateMatrixWorld(true)
    const b0 = new THREE.Box3().setFromObject(radice), d0 = b0.getSize(new THREE.Vector3())
    const grande = Math.max(d0.x, d0.y, d0.z) || 1
    this.scala = LATO / grande
    const c0 = b0.getCenter(new THREE.Vector3())
    const modello = new THREE.Group(); modello.add(radice)
    modello.scale.setScalar(this.scala); modello.position.set(-c0.x * this.scala, -c0.y * this.scala, -c0.z * this.scala)
    this.perno.add(modello); this.perno.updateMatrixWorld(true); modello.updateMatrixWorld(true)
    this.radiceObj = radice; this.modelloGr = modello

    // ogni nodo che contiene almeno una mesh è una parte; le mesh si clonano per non toccare gli originali
    const parti: Parte[] = []
    const idDi = (o: T.Object3D) => `n${o.id}`
    const haMesh = (o: T.Object3D): boolean => { let s = false; o.traverse((x) => { if ((x as T.Mesh).isMesh) s = true }); return s }
    let nTot = 0, matTot = new Set<string>(), sommaAperti = 0, calcolati = 0
    const visita = (o: T.Object3D, gen: string | null) => {
      const mesh: T.Mesh[] = []
      const m = o as T.Mesh
      if (m.isMesh) {
        m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone()
        mesh.push(m)
      }
      const parte = haMesh(o)
      const id = idDi(o)
      if (parte) {
        const bx = new THREE.Box3().setFromObject(o)
        const lo = (v: T.Vector3): Vec3 => { const p = v.clone().sub(modello.position).divideScalar(this.scala); return [p.x, p.y, p.z] }
        let tri = 0; const mats = new Set<string>(); let aperti: number | undefined
        o.traverse((x) => {
          const mm = x as T.Mesh; if (!mm.isMesh) return
          const g = mm.geometry, pos = g.getAttribute('position'); if (!pos) return
          const n = g.index ? g.index.count / 3 : pos.count / 3; tri += n
          ;(Array.isArray(mm.material) ? mm.material : [mm.material]).forEach((q) => { mats.add(q.uuid); matTot.add(q.uuid) })
        })
        if (m.isMesh && tri <= MAX_TRI_CONTROLLO) {
          const g = m.geometry; aperti = bordiAperti(g.getAttribute('position').array as ArrayLike<number>, g.index ? (g.index.array as ArrayLike<number>) : undefined)
          sommaAperti += aperti; calcolati++
        }
        if (m.isMesh) nTot += tri
        parti.push({ id, nome: o.name || (m.isMesh ? 'Mesh' : 'Gruppo'), genitore: gen, scatola: { min: lo(bx.min), max: lo(bx.max) }, triangoli: Math.round(tri), materiali: mats.size, bordiAperti: aperti })
        this.voci.set(id, { oggetto: o, mesh, base: [o.position.x, o.position.y, o.position.z], bs: [o.scale.x, o.scale.y, o.scale.z] })
      }
      for (const f of o.children) visita(f, parte ? id : gen)
    }
    // il contenitore del file (la scena glTF) non è una parte: si parte dai suoi figli, salvo che sia lui stesso una mesh
    if ((radice as T.Mesh).isMesh) visita(radice, null); else for (const f of radice.children) visita(f, null)
    // un nodo-gruppo che avvolge una sola mesh non è una parte a sé: si lascia, ma il nome vuoto prende quello del figlio
    for (const p of parti) if (/^(Mesh|Gruppo|Scene|Sketchfab_Scene)$/.test(p.nome)) { const f = parti.find((x) => x.genitore === p.id); if (f && parti.filter((x) => x.genitore === p.id).length === 1 && p.nome !== 'Mesh') p.nome = `${f.nome} (gruppo)` }
    const radici = parti.filter((p) => p.genitore === null)
    const scatola = unisci(radici.map((p) => p.scatola))
    const bn = new THREE.Box3().setFromObject(modello)   // nello spazio del perno (il perno sta a quota ALTEZZA)
    this.scatolaNorm = { min: [bn.min.x, bn.min.y - ALTEZZA, bn.min.z], max: [bn.max.x, bn.max.y - ALTEZZA, bn.max.z] }
    this.scatolaFilo = this.filoLuminoso(this.scatolaNorm.min, this.scatolaNorm.max)
    this.perno.add(this.scatolaFilo)
    return { nome, parti, reale, misure: { parti: parti.length, triangoli: Math.round(nTot), materiali: matTot.size, scatola, bordiAperti: calcolati ? sommaAperti : undefined } }
  }

  caricaProva(): Modello {
    const THREE = this.THREE
    const g = new THREE.Group(); g.name = 'Riduttore (prova)'; g.scale.setScalar(0.05)   // 12 cm di ingombro, come un oggetto da banco
    const mat = (c: number, m = 0.4, r = 0.45) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r })
    const add = (geo: T.BufferGeometry, nome: string, c: number, x: number, y: number, z: number, rot?: [number, number, number]) => {
      const m = new THREE.Mesh(geo, mat(c)); m.name = nome; m.position.set(x, y, z); if (rot) m.rotation.set(...rot); g.add(m); return m
    }
    add(new THREE.BoxGeometry(2.4, 0.3, 1.5), 'Base', 0x7b8aa8, 0, 0, 0)
    add(new THREE.CylinderGeometry(0.12, 0.12, 2.2, 32), 'Albero', 0xc9d2e3, 0, 0.55, 0, [0, 0, Math.PI / 2])
    add(new THREE.CylinderGeometry(0.55, 0.55, 0.28, 40), 'Ingranaggio A', 0xe2a64a, -0.6, 0.55, 0, [Math.PI / 2, 0, 0])
    add(new THREE.CylinderGeometry(0.35, 0.35, 0.28, 32), 'Ingranaggio B', 0x4aa0e2, 0.45, 0.55, 0, [Math.PI / 2, 0, 0])
    add(new THREE.BoxGeometry(2.2, 0.12, 1.3), 'Coperchio', 0xaab6cf, 0, 1.45, 0)
    for (const [i, [x, z]] of ([[-1, -0.55], [1, -0.55], [-1, 0.55], [1, 0.55]] as const).entries()) add(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 16), `Vite ${i + 1}`, 0x3b4a66, x, 1.58, z)
    return this.monta(g, 'Riduttore (oggetto di prova)', false)
  }

  /** Una mesh in millimetri con Z in alto (CAD) diventa un modello del tavolo (metri, Y in alto). */
  caricaMesh(vertici: ArrayLike<number>, indici: ArrayLike<number>, nome: string): Modello {
    const THREE = this.THREE
    const n = Math.floor(vertici.length / 3), pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { pos[i * 3] = vertici[i * 3]! * 0.001; pos[i * 3 + 1] = vertici[i * 3 + 2]! * 0.001; pos[i * 3 + 2] = -vertici[i * 3 + 1]! * 0.001 }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(Array.from(indici)); g.computeVertexNormals()
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xaab6cf, metalness: 0.5, roughness: 0.4 })); m.name = nome
    const grp = new THREE.Group(); grp.name = nome; grp.add(m)
    return this.monta(grp, nome, true)
  }

  async caricaGlb(buf: ArrayBuffer, nome: string): Promise<Modello> {
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
    const gltf = await new Promise<{ scene: T.Group }>((ok, no) => new GLTFLoader().parse(buf, '', (x) => ok(x as unknown as { scene: T.Group }), (e) => no(e)))
    return this.monta(gltf.scene, nome, true)
  }

  // ---- scomposizione vera: le parti restano dove stanno nel modello e si allontanano lungo i piani di taglio ----
  private gruppoScomposto?: T.Group
  private scomposte: { m: T.Mesh; dir: Vec3 }[] = []
  private pulisciScomposto() {
    if (this.gruppoScomposto) {
      this.gruppoScomposto.traverse((o) => { const m = o as T.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as T.Material).dispose() } })
      this.gruppoScomposto.parent?.remove(this.gruppoScomposto); this.gruppoScomposto = undefined
    }
    this.scomposte = []
  }
  /** Mostra le parti tagliate al loro posto (mm, Z in alto) e le allontana: `dir` dice da che parte di ogni taglio sta ciascuna (-1, 0, +1 per asse). Senza argomenti ritorna al modello intero. */
  mostraScomposto(parti?: { nome: string; sede: { pos: ArrayLike<number>; idx: ArrayLike<number> }; dir: Vec3; tassello?: boolean }[], distanzaMm = 0) {
    const THREE = this.THREE
    this.pulisciScomposto()
    if (this.gruppoStampa) this.mostraParti()
    if (this.modelloGr) this.modelloGr.visible = !parti
    if (this.scatolaFilo) this.scatolaFilo.visible = !parti
    if (!parti || !this.modelloGr) { this.adattaEsploso(undefined, 1); return }
    const fuori = new THREE.Group()   // stessa posizione e scala del modello: i millimetri tornano nelle sue unità
    fuori.position.copy(this.modelloGr.position); fuori.scale.copy(this.modelloGr.scale); fuori.quaternion.copy(this.modelloGr.quaternion)
    const dentro = new THREE.Group(); dentro.rotation.x = -Math.PI / 2; dentro.scale.setScalar(1 / 1000); fuori.add(dentro)
    const tinte = [0xe2a64a, 0x7fb2e8, 0x6fd08c, 0xe27a9a, 0xb48cf0, 0x5fd0d0, 0xe0d060]
    parti.forEach((q, i) => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(q.sede.pos as ArrayLike<number>), 3))
      g.setIndex(Array.from(q.sede.idx as ArrayLike<number>)); g.computeVertexNormals()
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: q.tassello ? 0xf2f2f2 : tinte[i % tinte.length], metalness: 0.12, roughness: 0.5, emissive: q.tassello ? 0x555555 : 0x000000 }))
      m.name = q.nome
      m.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 35), new THREE.LineBasicMaterial({ color: this.accento, transparent: true, opacity: 0.4 })))
      dentro.add(m); this.scomposte.push({ m, dir: q.dir })
    })
    this.gruppoScomposto = fuori; this.perno.add(fuori)
    this.distanzaScomposto(distanzaMm)
  }
  /** Cambia di quanto si allontanano le parti (mm) e allontana la camera di conseguenza. */
  distanzaScomposto(mm: number) {
    for (const { m, dir } of this.scomposte) m.position.set(dir[0] * mm, dir[1] * mm, dir[2] * mm)
    const grande = Math.max(...[0, 1, 2].map((i) => this.scatolaNorm.max[i] - this.scatolaNorm.min[i])) || 1
    const mmModello = grande / (this.scala / 1000)   // mm che corrispondono all'ingombro massimo
    this.adattaEsploso(undefined, 1 + (mm * 1.6) / Math.max(1, mmModello))
  }

  // ---- parti da stampare sul piatto ----
  /** Mostra le parti della scomposizione stese sul piatto (mm, Z in alto nel file → Y in alto nella scena); il modello intero si nasconde. Senza argomenti torna al modello. */
  mostraParti(parti?: { nome: string; geo: { pos: ArrayLike<number>; idx: ArrayLike<number> }; x: number; y: number; tassello?: boolean }[], piatto?: { x: number; y: number }) {
    const THREE = this.THREE
    this.pulisciScomposto(); this.adattaEsploso(undefined, 1)
    if (this.gruppoStampa) {
      this.gruppoStampa.traverse((o) => { const m = o as T.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as T.Material).dispose() } })
      this.perno.remove(this.gruppoStampa); this.gruppoStampa = undefined
    }
    if (this.modelloGr) this.modelloGr.visible = !parti
    if (this.scatolaFilo) this.scatolaFilo.visible = !parti
    if (!parti || !piatto) return
    const k = Math.min(this.scala / 1000, (LATO * 1.45) / Math.max(piatto.x, piatto.y))   // unità di scena per mm
    const gr = new THREE.Group()
    gr.rotation.x = -Math.PI / 2   // mm: X destra, Y avanti, Z su → scena
    gr.scale.setScalar(k)
    gr.position.set(-(piatto.x * k) / 2, -LATO * 0.5, (piatto.y * k) / 2)
    // il piatto: un rettangolo luminoso con il contorno, sotto le parti
    const lastra = new THREE.Mesh(new THREE.PlaneGeometry(piatto.x, piatto.y), new THREE.MeshBasicMaterial({ color: this.accento, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending }))
    lastra.position.set(piatto.x / 2, piatto.y / 2, -0.05); gr.add(lastra)
    const bordo = new THREE.LineSegments(new THREE.EdgesGeometry(lastra.geometry), new THREE.LineBasicMaterial({ color: this.accento, transparent: true, opacity: 0.85 })); bordo.position.copy(lastra.position); gr.add(bordo)
    const tinte = [0xe2a64a, 0x4aa0e2, 0x6fd08c, 0xe27a9a, 0xb48cf0, 0x5fd0d0, 0xe0d060]
    parti.forEach((q, i) => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(q.geo.pos as ArrayLike<number>), 3))
      g.setIndex(Array.from(q.geo.idx as ArrayLike<number>)); g.computeVertexNormals()
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: q.tassello ? 0xdddddd : tinte[i % tinte.length], metalness: 0.15, roughness: 0.5 }))
      m.position.set(q.x, q.y, 0); m.name = q.nome
      m.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 35), new THREE.LineBasicMaterial({ color: this.accento, transparent: true, opacity: 0.35 })))
      gr.add(m)
    })
    this.gruppoStampa = gr; this.perno.add(gr)
  }

  // ---- inquadratura che segue l'allargamento (esploso o scomposizione) ----
  private fattoreCam = 1
  private esplosoCam = 0
  private extraCam = 1
  /** Allontana la camera in proporzione all'allargamento, senza togliere lo zoom scelto dall'utente: si applica solo la differenza. */
  private adattaEsploso(e?: number, extra?: number) {
    if (e !== undefined) this.esplosoCam = e
    if (extra !== undefined) this.extraCam = extra
    const f = (1 + 1.25 * this.esplosoCam) * this.extraCam
    if (Math.abs(f - this.fattoreCam) < 1e-4) return
    const r = f / this.fattoreCam; this.fattoreCam = f
    const t = this.controlli.target, p = this.camera.position
    p.set(t.x + (p.x - t.x) * r, t.y + (p.y - t.y) * r, t.z + (p.z - t.z) * r)
  }

  // ---- stato → immagine ----
  applica(stato: StatoTavolo, parti: Parte[]) {
    this.ultimo = { stato, parti }
    const THREE = this.THREE
    const scelte = new Set<string>(stato.selezione); for (const s of stato.selezione) discendenti(parti, s).forEach((d) => scelte.add(d))
    const z = stato.sezione, piani = z.attiva ? [this.piano] : []
    const cen = centro(unisci(parti.filter((p) => this.voci.has(p.id) && p.genitore === null).map((p) => p.scatola)))
    const base = new THREE.Vector3(...cen)
    // esploso VERO: ogni parte foglia si allarga dal centro, asse per asse, fino a ~1,7 volte l'ingombro del modello, così ogni pezzo si vede da solo.
    // Le parti al centro (un albero dentro un involucro) vanno in alto o di lato, a ventaglio, per non restare nascoste.
    const foglie = parti.filter((p) => this.voci.has(p.id) && !parti.some((x) => x.genitore === p.id))
    const dims = [0, 1, 2].map((i) => this.scatolaNorm.max[i] - this.scatolaNorm.min[i])
    const mag = Math.max(...dims) * 1.7
    const radici0 = unisci(parti.filter((p) => this.voci.has(p.id) && p.genitore === null).map((p) => p.scatola))
    const meta = [0, 1, 2].map((i) => Math.max(1e-6, (radici0.max[i] - radici0.min[i]) / 2))
    for (const [id, v] of this.voci) {
      const vis = visibile(parti, stato, id)
      v.mesh.forEach((m) => { m.visible = vis })
      const sel = scelte.has(id), op = sel ? 1 : opacita(stato, id)
      v.mesh.forEach((m) => {
        ;(Array.isArray(m.material) ? m.material : [m.material]).forEach((q) => {
          const mm = q as T.MeshStandardMaterial
          mm.transparent = op < 1; mm.opacity = op; mm.depthWrite = op >= 0.99
          mm.clippingPlanes = piani; mm.clipShadows = true; mm.side = z.attiva ? THREE.DoubleSide : THREE.FrontSide
          if (mm.emissive) { mm.emissive.set(sel ? this.accento : 0x000000); mm.emissiveIntensity = sel ? 0.45 : 0 }
          mm.needsUpdate = true
        })
      })
    }
    // modifiche vere (spostamento e scala) su ogni parte; poi l'esploso si somma sulle foglie
    for (const [id, v] of this.voci) {
      const m = stato.modifiche[id]
      v.oggetto.position.set(v.base[0] + (m?.sposta[0] ?? 0), v.base[1] + (m?.sposta[1] ?? 0), v.base[2] + (m?.sposta[2] ?? 0))
      const k = m?.scala ?? 1; v.oggetto.scale.set(v.bs[0] * k, v.bs[1] * k, v.bs[2] * k)
    }
    this.perno.updateMatrixWorld(true)
    foglie.forEach((p, i) => {
      const v = this.voci.get(p.id)!, c = new THREE.Vector3(...centro(p.scatola)).sub(base)
      const n = [c.x / meta[0], c.y / meta[1], c.z / meta[2]].map((x) => Math.sign(x) * Math.min(1, Math.abs(x)) ** 0.55)
      let dir = new THREE.Vector3(n[0], n[1], n[2])
      if (dir.length() < 0.35) { const a = i * 2.399; dir = new THREE.Vector3(Math.cos(a) * 0.55, 0.7, Math.sin(a) * 0.55) }
      const asse = stato.asseEsploso
      if (asse && asse !== 'tutti') {
        // un solo asse: ogni parte va avanti o indietro secondo il lato in cui sta (le parti al centro si alternano)
        const k = asse === 'x' ? 0 : asse === 'y' ? 1 : 2, lato = Math.abs(n[k]) > 0.12 ? Math.sign(n[k]) : (i % 2 ? 1 : -1)
        dir = new THREE.Vector3(k === 0 ? lato : 0, k === 1 ? lato : 0, k === 2 ? lato : 0)
      }
      const parent = v.oggetto.parent
      const off = dir.multiplyScalar((mag * stato.esploso) / this.scala)
      // dallo spazio del modello a quello locale del nodo (compresa rotazione/scala del genitore)
      // (rotazione e scala del genitore rispetto al modello, senza traslazione)
      if (parent && this.modelloGr) {
        const rel = new THREE.Matrix4().copy(this.modelloGr.matrixWorld).invert().multiply(parent.matrixWorld)
        const inv = rel.invert(); inv.setPosition(0, 0, 0); off.applyMatrix4(inv)
      }
      v.oggetto.position.add(off)
    })
    this.adattaEsploso(stato.esploso)
    // zone ipotizzate: si vedono solo se scelte, come lastre trasparenti, mai come geometria del file
    for (const p of parti.filter((x) => x.ipotizzata)) {
      let m = this.ipotesi.get(p.id)
      if (!m) {
        const d = [0, 1, 2].map((i) => (p.scatola.max[i] - p.scatola.min[i]) * this.scala)
        m = new THREE.Mesh(new THREE.BoxGeometry(d[0], d[1], d[2]), new THREE.MeshBasicMaterial({ color: this.accento, transparent: true, opacity: 0.22, depthWrite: false, wireframe: false }))
        const c = centro(p.scatola); m.position.set(...(c.map((x) => x * this.scala) as Vec3)); this.perno.add(m)
        const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: this.accento })); m.add(e)
        this.ipotesi.set(p.id, m)
      }
      m.visible = scelte.has(p.id) || stato.isolata === p.id
    }
    if (this.scatolaFilo) this.scatolaFilo.visible = !this.gruppoStampa && !this.gruppoScomposto
  }

  /** Geometria nelle unità del file (con le modifiche applicate e senza esploso se `senzaEsploso`): per analisi ed esportazione. */
  meshDati(): MeshDati[] {
    const THREE = this.THREE, out: MeshDati[] = []
    if (!this.modelloGr) return out
    this.perno.updateMatrixWorld(true)
    const inv = new THREE.Matrix4().copy(this.modelloGr.matrixWorld).invert(), v = new THREE.Vector3()
    for (const vo of this.voci.values()) for (const m of vo.mesh) {
      const pos = m.geometry.getAttribute('position'); if (!pos) continue
      const mat = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)
      const a = new Float32Array(pos.count * 3)
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(mat); a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z }
      const uv = m.geometry.getAttribute('uv')
      out.push({ pos: a, indice: m.geometry.index ? (m.geometry.index.array as ArrayLike<number>) : undefined, uv: uv ? (uv.array as ArrayLike<number>) : undefined })
    }
    return out
  }

  /** Scatole aggiornate delle parti reali (dopo spostamenti o scale). */
  rimisura(parti: Parte[]): Parte[] {
    const THREE = this.THREE
    if (!this.modelloGr) return parti
    this.perno.updateMatrixWorld(true)
    return parti.map((p) => {
      const v = this.voci.get(p.id); if (!v) return p
      const b = new THREE.Box3().setFromObject(v.oggetto)
      const lo = this.modelloGr!.worldToLocal(b.min.clone()), hi = this.modelloGr!.worldToLocal(b.max.clone())
      return { ...p, scatola: { min: [lo.x, lo.y, lo.z] as Vec3, max: [hi.x, hi.y, hi.z] as Vec3 } }
    })
  }

  /** Esporta il modello com'è ora (modifiche comprese; niente esploso, sezione, evidenziazioni) in un .glb. */
  async esportaGlb(parti: Parte[], stato: StatoTavolo): Promise<Uint8Array> {
    const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js')
    if (!this.radiceObj) throw new Error('Nessun modello sul tavolo.')
    const pulito: StatoTavolo = { ...STATO_INIZIALE, modifiche: stato.modifiche, nascoste: stato.nascoste }
    this.applica(pulito, parti)
    const radice = this.radiceObj
    // l'esportatore salva solo ciò che è visibile: le parti nascoste dall'utente restano fuori, per scelta
    const buf = await new GLTFExporter().parseAsync(radice, { binary: true, onlyVisible: true }) as ArrayBuffer
    this.applica(stato, parti)
    return new Uint8Array(buf)
  }

  /** Visore con mani (WebXR): pizzico per afferrare e spostare, due mani per ruotare e scalare. SCRITTO MA NON PROVATO su un Quest. */
  async entraInVr(): Promise<string> {
    const xr = (navigator as Navigator & { xr?: { isSessionSupported(m: string): Promise<boolean>; requestSession(m: string, o: unknown): Promise<XRSession> } }).xr
    if (!xr) return 'Questo browser non supporta WebXR.'
    const modo = (await xr.isSessionSupported('immersive-ar')) ? 'immersive-ar' : (await xr.isSessionSupported('immersive-vr')) ? 'immersive-vr' : null
    if (!modo) return 'Nessun visore disponibile: serve un Quest 3 (o un altro visore WebXR con tracciamento delle mani).'
    const THREE = this.THREE
    const sessione = await xr.requestSession(modo, { optionalFeatures: ['hand-tracking', 'local-floor'] })
    this.renderer.xr.enabled = true
    await this.renderer.xr.setSession(sessione as unknown as XRSession)
    this.vr = true
    const prima = { s: this.scena.scale.x, p: this.scena.position.clone() }
    this.scena.scale.setScalar(0.22); this.scena.position.set(0, 0, -0.9)
    const mani = [0, 1].map((i) => this.renderer.xr.getHand(i))
    mani.forEach((h) => this.scena.add(h))
    const punta = (h: T.Object3D, n: string) => (h as unknown as { joints?: Record<string, T.Object3D> }).joints?.[n]
    const pizzica = (h: T.Object3D) => { const a = punta(h, 'thumb-tip'), b = punta(h, 'index-finger-tip'); return !!a && !!b && a.getWorldPosition(new THREE.Vector3()).distanceTo(b.getWorldPosition(new THREE.Vector3())) < 0.025 }
    const posMano = (h: T.Object3D) => punta(h, 'index-finger-tip')?.getWorldPosition(new THREE.Vector3())
    let ultimo: { p: T.Vector3; q: T.Vector3 | null } | null = null
    this.renderer.setAnimationLoop(() => {
      const st = mani.filter(pizzica)
      if (st.length === 1) {
        const p = posMano(st[0]); if (p && ultimo?.p) this.perno.position.add(p.clone().sub(ultimo.p).divideScalar(this.scena.scale.x)); ultimo = p ? { p, q: null } : null
      } else if (st.length === 2) {
        const a = posMano(st[0]), b = posMano(st[1])
        if (a && b) { const v = b.clone().sub(a); if (ultimo?.q) { const k = v.length() / Math.max(1e-4, ultimo.q.length()); this.perno.scale.multiplyScalar(Math.max(0.5, Math.min(2, k))); const ang = Math.atan2(v.x, v.z) - Math.atan2(ultimo.q.x, ultimo.q.z); this.perno.rotation.y += ang } ultimo = { p: a, q: v } }
      } else ultimo = null
      this.renderer.render(this.scena, this.camera)
    })
    sessione.addEventListener('end', () => {
      this.vr = false; this.renderer.setAnimationLoop(null); this.renderer.xr.enabled = false
      this.scena.scale.setScalar(prima.s); this.scena.position.copy(prima.p); mani.forEach((h) => this.scena.remove(h))
      this.perno.scale.setScalar(1); this.perno.rotation.set(0, 0, 0); this.perno.position.set(0, ALTEZZA, 0)
      this.t0 = performance.now(); const ciclo = () => { if (this.morta || this.vr) return; this.raf = requestAnimationFrame(ciclo); this.fotogramma() }; ciclo()
    })
    cancelAnimationFrame(this.raf)
    return `Sessione ${modo === 'immersive-ar' ? 'a realtà mista' : 'VR'} avviata. Pizzica per afferrare, due mani per ruotare e scalare.`
  }

  /** Inquadra il modello da una direzione. */
  vista(v: 'iso' | 'fronte' | 'alto' | 'lato') {
    const p: Record<string, Vec3> = { iso: [3.4, 3.1, 4.7], fronte: [0, 1.6, 5.2], alto: [0, 6.5, 0.01], lato: [5.2, 1.6, 0] }
    const f = this.fattoreCam
    this.controlli.target.set(0, 1.0, 0)
    this.camera.position.set(p[v][0] * f, 1.0 + (p[v][1] - 1.0) * f, p[v][2] * f); this.controlli.update()
  }

  istantanea(): string { this.renderer.render(this.scena, this.camera); return this.renderer.domElement.toDataURL('image/png') }

  dispose() {
    this.morta = true; cancelAnimationFrame(this.raf); this.osserva?.disconnect(); this.controlli?.dispose()
    this.svuota(); this.renderer?.dispose(); this.renderer?.domElement.remove()
  }
}
