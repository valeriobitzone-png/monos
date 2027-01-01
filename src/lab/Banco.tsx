import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Campo } from '../ui/Campo.tsx'
import { Pulsante, Pillola } from '../ui/Base.tsx'
import { suona } from '../lib/suoni.ts'
import { connettoreNativo, base64Byte, inGuscio, type StatoCognitive } from '../nativo.ts'
import { Blocco } from './Blocco.tsx'
import { modifica, annullaModifiche, seleziona, impostaEsploso, type Parte, type StatoTavolo } from './tavolo.ts'
import type { Modello, ScenaTavolo } from './scena.ts'
import { Hub } from '../banco/hub.ts'
import { fetchVault } from '../banco/fetchVault.ts'
import { ponteMac, vaultHa, salvaNelVault, aggiornaVault, ascoltaVault } from '../lib/vault.ts'
import { Gateway, meshy, validaUscita, type Fetch, type Task } from '../banco/gateway.ts'
import { STAFFA_BASE, leggiParametri, type ParametriStaffa, type Motore, costruisciStaffa, misure, aMesh, esportaStep, esportaStl, type MisureCad } from '../banco/cad.ts'
import { creaDocumento, applica, statoCorrente, type Documento, type ParteDoc, IDENTITA } from '../banco/documento.ts'
import { MotoreSpaziale } from '../banco/spaziale.ts'
import { RiconoscitoreMani } from '../banco/mani.ts'

type Voce = { k: keyof ParametriStaffa; nome: string; passo: number }
const CAMPI: Voce[] = [
  { k: 'lunghezza', nome: 'Lunghezza (mm)', passo: 1 }, { k: 'larghezza', nome: 'Larghezza (mm)', passo: 1 }, { k: 'spessore', nome: 'Spessore (mm)', passo: 0.5 },
  { k: 'foroDiametro', nome: 'Foro (mm) — M4 = 4,5', passo: 0.1 }, { k: 'margine', nome: 'Foro dal bordo (mm)', passo: 0.5 },
]

function scarica(nome: string, byte: BlobPart, tipo: string) {
  const u = URL.createObjectURL(new Blob([byte], { type: tipo })); const a = document.createElement('a'); a.href = u; a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(u), 2000)
}
const fetchBrowser: Fetch = async (url, init) => { const r = await fetch(url, init as RequestInit); return { ok: r.ok, status: r.status, json: () => r.json() } }
/** Un messaggio di esito: ogni frase sta nel suo nodo di testo, così il traduttore la trova da sola nel dizionario. */
function Esito({ testo }: { testo: string }) {
  return <p role="status" className="m-0 text-base text-testo-2">{testo.split(/(?<=[.!?…])\s+/).map((f, i) => <span key={i}>{i ? ' ' : ''}{f}</span>)}</p>
}
const daBase64 = (b: string) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0))

async function motoreCad(): Promise<Motore> {
  const { avviaMotore } = await import('../banco/cad.ts')
  return avviaMotore(async () => {
    // OpenCascade (LGPL-2.1) si scarica solo ora, come file separato e non modificato
    const [mod, wasm] = await Promise.all([import('replicad-opencascadejs'), import('replicad-opencascadejs/wasm?url')])
    return mod.default({ locateFile: () => (wasm as { default: string }).default })
  })
}

interface Props { scena: ScenaTavolo | null; parti: Parte[]; stato: StatoTavolo; aggiorna: (f: (s: StatoTavolo) => StatoTavolo) => void; esplodiA: (v: number) => void; alModello: (m: Modello) => void; alErrore: (t: string) => void }

/** Il banco dello Studio: CAD parametrico, programmi del Mac, generazione 3D a chiave propria, controllo con le mani. Non è una sezione a parte: restituisce i blocchi per Vista, Strumenti e Stampa. */
export function useBanco({ scena, parti, stato, aggiorna, esplodiA, alModello, alErrore }: Props): { vista: ReactNode; strumenti: ReactNode; stampa: ReactNode } {
  const hub = useRef(new Hub()).current
  const [, rifai] = useState(0)
  const rinfresca = () => rifai((n) => n + 1)

  // ── CAD ──
  const [p, setP] = useState<ParametriStaffa>(STAFFA_BASE)
  const [esito, setEsito] = useState('')
  const [mis, setMis] = useState<MisureCad | null>(null)
  const forma = useRef<ReturnType<typeof costruisciStaffa> | null>(null)
  const motore = useRef<Motore | null>(null)
  const [lavoro, setLavoro] = useState('')
  async function creaStaffa() {
    const r = leggiParametri(p)
    if (!r.ok) { setEsito(r.errori.join('. ')); return }
    setLavoro('cad'); setEsito('Carico il motore CAD (la prima volta richiede qualche secondo)…')
    try {
      motore.current ??= await motoreCad()
      forma.current = costruisciStaffa(motore.current, r.parametri)
      const ms = misure(motore.current, forma.current); setMis(ms)
      const mesh = aMesh(forma.current)
      if (scena) alModello(scena.caricaMesh(mesh.vertici, mesh.indici, 'Staffa'))
      setEsito('Staffa creata. Le misure sono calcolate dal motore, non stimate.'); suona('consenso')
    } catch (e) { setEsito(''); alErrore(`CAD non riuscito: ${(e as Error).message}`) }
    setLavoro('')
  }
  async function scaricaStep() { if (forma.current) scarica('staffa.step', await esportaStep(forma.current), 'model/step') }
  async function scaricaStl() { if (forma.current) scarica('staffa.stl', (await esportaStl(forma.current)) as BlobPart, 'model/stl') }

  // ── collegamenti al Mac ──
  const [rilevati, setRilevati] = useState(false)
  async function controllaMac() {
    setLavoro('mac')
    const r = await connettoreNativo({ op: 'scopri' }, 40_000)
    if (!r.ok || !r.strumenti) { alErrore(r.errore ?? 'Nessuna risposta dal Mac.') } else {
      for (const s of r.strumenti) hub.rileva(s.id, { trovato: s.stato === 'installato', percorso: s.percorso, versione: s.versione })
      setRilevati(true)
    }
    setLavoro(''); rinfresca()
  }
  // ── Cognitive Core su AMBRO (sola lettura: Monos lo legge, non lo comanda) ──
  const [core, setCore] = useState<StatoCognitive | null>(null)
  const [coreErr, setCoreErr] = useState('')
  async function leggiCore(conRapporto = false) {
    const r = await connettoreNativo({ op: 'cognitive', rapporto: conRapporto }, 20_000)
    if (!r.ok) { setCoreErr(r.errore ?? 'Nessuna risposta dal Mac.'); hub.provaEseguita('ambro', { ok: false, errore: r.errore ?? 'Nessuna risposta dal Mac.' }); rinfresca(); return }
    setCoreErr(''); setCore((prima) => ({ ...r, rapporto: r.rapporto ?? prima?.rapporto }))
    hub.rileva('ambro', { trovato: !!r.montato && r.stato !== 'core-non-trovato' })
    if (r.montato && r.stato !== 'core-non-trovato') hub.provaEseguita('ambro', { ok: true })
    rinfresca()
  }
  useEffect(() => {
    if (!inGuscio()) return
    void leggiCore()
    const t = setInterval(() => { void leggiCore() }, 60_000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // ── prova dei programmi con un pezzo vero: ogni passo dice cosa ha misurato, nessuno dice «ok» senza averlo fatto ──
  const [provaLog, setProvaLog] = useState<string[]>([])
  const PERMESSI_LAVORO: [string, string][] = [['blender', 'converti'], ['godot', 'importa'], ['freecad', 'step'], ['openscad', 'renderizza']]
  const lavoroPermesso = PERMESSI_LAVORO.every(([c, o]) => hub.puo(c, o, { tipo: 'utente', id: 'io' }).ok)
  function permettiLavoro(si: boolean) { for (const [c, o] of PERMESSI_LAVORO) hub.concedi(c, o, { tipo: 'utente', id: 'io' }, si); rinfresca() }
  async function provaProgrammi() {
    if (!forma.current) { setProvaLog(['Crea prima la staffa: la prova usa un pezzo vero.']); return }
    setLavoro('prova'); const log: string[] = []; const dire = (t: string) => { log.push(t); setProvaLog([...log]) }
    const io = { tipo: 'utente' as const, id: 'io' }
    const f = forma.current
    // 1) FreeCAD: rilegge il file STEP e confronta il volume con quello del motore CAD
    const step = await esportaStep(f)
    const fc = await hub.usa('freecad', 'step', io, async () => { const x = await connettoreNativo({ op: 'freecad-step', b64: base64Byte(new TextEncoder().encode(step)) }, 150_000); if (!x.ok) throw new Error(x.errore ?? 'Nessuna risposta dal Mac.'); return x })
    if (fc.ok && typeof fc.valore.volume === 'number' && mis) {
      const diff = Math.abs(fc.valore.volume - mis.volume) / mis.volume * 100
      const bene = diff < 1 && fc.valore.valido === true
      hub.provaEseguita('freecad', { ok: bene, versione: hub.stato('freecad').versione, errore: bene ? undefined : 'volume diverso' })
      dire(`FreeCAD: volume ${fc.valore.volume.toFixed(1)} mm³ contro ${mis.volume.toFixed(1)} del motore (differenza ${diff.toFixed(2)} %), ${fc.valore.valido ? 'forma valida' : 'forma non valida'}.`)
    } else if (!fc.ok) { hub.provaEseguita('freecad', { ok: false, errore: fc.motivo }); dire(fc.motivo) }
    // 2) Blender: STL → GLB; poi Godot importa quel GLB e conta i triangoli
    const stl = await esportaStl(f)
    const bl = await hub.usa('blender', 'converti', io, async () => { const x = await connettoreNativo({ op: 'converti', nome: 'staffa', formatoIn: 'stl', formatoOut: 'glb', b64: base64Byte(stl) }); if (!x.ok) throw new Error(x.errore ?? 'Blender non ha risposto.'); return x })
    if (bl.ok && bl.valore.b64 && bl.valore.info) {
      hub.provaEseguita('blender', { ok: true, versione: hub.stato('blender').versione })
      dire(`Blender ${bl.valore.blender}: ${bl.valore.info.triangoli} triangoli, ${bl.valore.info.chiusa ? 'mesh chiusa' : `${bl.valore.info.bordiAperti} bordi aperti`}.`)
      const go = await hub.usa('godot', 'importa', io, async () => { const x = await connettoreNativo({ op: 'godot-importa', b64: bl.valore.b64! }, 200_000); if (!x.ok) throw new Error(x.errore ?? 'Nessuna risposta dal Mac.'); return x })
      if (go.ok) {
        const uguali = go.valore.triangoli === bl.valore.info.triangoli
        hub.provaEseguita('godot', { ok: uguali, versione: hub.stato('godot').versione, errore: uguali ? undefined : 'triangoli diversi' })
        dire(`Godot ${(go.valore.godot ?? '').split('.').slice(0, 3).join('.')}: importato, ${go.valore.mesh} mesh e ${go.valore.triangoli} triangoli${uguali ? ', gli stessi di Blender' : ', diversi da quelli di Blender'}.`)
      } else { hub.provaEseguita('godot', { ok: false, errore: go.motivo }); dire(go.motivo) }
    } else if (!bl.ok) { hub.provaEseguita('blender', { ok: false, errore: bl.motivo }); dire(bl.motivo) }
    // 3) OpenSCAD: compila un sorgente fisso e controlla che esca una mesh
    const sc = await hub.usa('openscad', 'renderizza', io, async () => { const x = await connettoreNativo({ op: 'openscad', sorgente: 'difference(){ cube([40,20,5]); translate([10,10,-1]) cylinder(r=3,h=10,$fn=48); }' }, 150_000); if (!x.ok) throw new Error(x.errore ?? 'Nessuna risposta dal Mac.'); return x })
    if (sc.ok) { hub.provaEseguita('openscad', { ok: !!sc.valore.byte, versione: hub.stato('openscad').versione }); dire(`OpenSCAD: mesh prodotta da codice, ${sc.valore.byte} byte.`) } else { hub.provaEseguita('openscad', { ok: false, errore: sc.motivo }); dire(sc.motivo) }
    setLavoro(''); rinfresca()
  }
  const [esitoBlender, setEsitoBlender] = useState('')
  async function provaBlender() {
    if (!forma.current) { setEsitoBlender('Crea prima la staffa: la prova usa un pezzo vero.'); return }
    setLavoro('blender'); setEsitoBlender('Blender lavora…')
    const stl = await esportaStl(forma.current)
    const r = await hub.usa('blender', 'converti', { tipo: 'utente', id: 'io' }, async () => {
      const x = await connettoreNativo({ op: 'converti', nome: 'staffa', formatoIn: 'stl', formatoOut: 'glb', b64: base64Byte(stl) })
      if (!x.ok) throw new Error(x.errore ?? 'Blender non ha risposto.')
      return x
    })
    if (r.ok && r.valore.info) {
      hub.provaEseguita('blender', { ok: true, versione: hub.stato('blender').versione })
      const i = r.valore.info
      setEsitoBlender(`Blender ${r.valore.blender}: ${i.triangoli} triangoli, ingombro ${i.ingombro.join('×')} mm, ${i.chiusa ? 'mesh chiusa' : `${i.bordiAperti} bordi aperti`}. File .glb prodotto.`)
      if (r.valore.b64 && scena) { try { alModello(await scena.caricaGlb(daBase64(r.valore.b64).buffer as ArrayBuffer, 'Staffa (da Blender)')) } catch { /* resta il risultato in testo */ } }
    } else { if (!r.ok) hub.provaEseguita('blender', { ok: false, errore: r.motivo }); setEsitoBlender(r.ok ? 'Nessuna misura dalla conversione.' : r.motivo) }
    setLavoro(''); rinfresca()
  }

  // ── generazione 3D (Meshy, chiave propria) ──
  const [chiave, setChiave] = useState('')
  const [prompt, setPrompt] = useState('')
  const [conferma, setConferma] = useState(false)
  const [gen, setGen] = useState('')
  // La chiave Meshy sta nel Portachiavi del Mac (Vault): la pagina non la vede. Senza app Mac resta il campo, solo in memoria.
  const [, vRif] = useState(0)
  useEffect(() => { void aggiornaVault(); return ascoltaVault(() => vRif((n) => n + 1)) }, [])
  const ponte = ponteMac()
  const inVault = !!ponte && vaultHa('meshy')
  const gw = useMemo(() => {
    const g = new Gateway({
      fetch: inVault && ponte ? fetchVault(ponte, 'meshy', 'https://api.meshy.ai') : fetchBrowser,
      chiave: () => (inVault ? 'nel-portachiavi' : (chiave.trim() || null)),
    }, [meshy])
    // dopo un riavvio (o un cambio di chiave) un task già avviato non riparte: stessi dati = stesso task, niente crediti spesi due volte
    try { g.importa(JSON.parse(localStorage.getItem('mono.gateway.task.v1') ?? 'null')) } catch { /* archivio non disponibile o rovinato */ }
    return g
  }, [chiave, inVault, ponte?.base]) // eslint-disable-line react-hooks/exhaustive-deps
  const ricordaTask = () => { try { localStorage.setItem('mono.gateway.task.v1', JSON.stringify(gw.esporta())) } catch { /* archivio non disponibile */ } }
  const [saldo, setSaldo] = useState<number | null>(null)
  const [foto, setFoto] = useState<File | null>(null)
  async function salvaChiaveMeshy() {
    if (!chiave.trim()) return
    const r = await salvaNelVault('meshy', 'meshy', chiave.trim(), { etichetta: 'Meshy' })
    setGen(r.ok ? 'Chiave nel Portachiavi del Mac. Non resta in questa pagina.' : r.motivo)
    if (r.ok) setChiave('')
  }
  async function controllaSaldo(): Promise<number | null> {
    try { const v = await gw.verifica('meshy'); setSaldo(v.saldo); setGen(v.saldo === null ? 'Chiave valida, saldo non indicato dal servizio.' : `Chiave valida. Crediti disponibili: ${v.saldo}.`); return v.saldo }
    catch (e) { setGen((e as Error).message); return null }
  }
  async function scaricaModello(url: string): Promise<ArrayBuffer> {
    try { const r = await fetch(url); if (r.ok) return await r.arrayBuffer() } catch { /* CORS o rete: si prova dall'app Mac */ }
    const x = await connettoreNativo({ op: 'scarica', url }, 120_000)
    if (!x.ok || !x.b64) throw new Error(x.errore ?? 'Scarico non riuscito.')
    return daBase64(x.b64).buffer as ArrayBuffer
  }
  const fileADataUri = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error('Foto non leggibile.')); r.readAsDataURL(f) })
  async function genera(daFoto = false) {
    setLavoro('gen'); setGen('')
    try {
      if (daFoto && !foto) { setGen('Scegli prima una foto.'); setLavoro(''); return }
      const contenuto = daFoto ? await fileADataUri(foto!) : prompt
      const richiesta = { tipo: daFoto ? 'immagine' as const : 'testo' as const, contenuto, formati: ['glb' as const] }
      const prima = conferma ? await controllaSaldo() : null
      if (conferma && prima !== null && prima <= 0) { setGen('Crediti esauriti: non parte nulla. Si consuma solo quello che c\'è nel tuo account.'); setLavoro(''); return }
      const r = await gw.genera('meshy', richiesta, conferma)
      ricordaTask()
      if (!r.avviata) { setGen(`${r.motivo} Costo: ${r.stima.crediti === 'sconosciuto' ? 'non pubblicato dal servizio (si misura dal saldo prima e dopo)' : r.stima.crediti + ' crediti'}.`); setLavoro(''); return }
      setGen(r.daCache ? 'Già generato con lo stesso input: nessun credito speso.' : 'Generazione avviata…')
      const t: Task = await gw.attendi('meshy', r.task, { controlli: 90, ogniMs: 4000 })
      const v = validaUscita(t, 'glb')
      if (!v.ok) { setGen(t.errore ?? v.avvisi.join(' ')); setLavoro(''); return }
      const dopo = r.daCache ? null : await controllaSaldo().catch(() => null)
      const speso = prima !== null && dopo !== null ? ` Crediti usati: ${prima - dopo}.` : ''
      setGen(`Pronto.${speso} ${v.avvisi.join(' ')} Dimensioni non misurate dal servizio: sono stimate dal modello.`)
      const buf = await scaricaModello(t.uscite.glb!)
      if (scena) alModello(await scena.caricaGlb(buf, daFoto ? 'Generato da foto' : 'Generato da testo'))
    } catch (e) { setGen((e as Error).message) }
    setLavoro('')
  }

  // ── mani ──
  const video = useRef<HTMLVideoElement>(null)
  const cam = useRef<{ ferma(): void } | null>(null)
  const [mani, setMani] = useState('spenta')
  const [nomeCamera, setNomeCamera] = useState('')
  const doc = useRef<{ d: Documento; m: MotoreSpaziale } | null>(null)
  const rec = useRef<RiconoscitoreMani | null>(null)
  const aggiornaRef = useRef(aggiorna); aggiornaRef.current = aggiorna
  const esplodiRef = useRef(esplodiA); esplodiRef.current = esplodiA

  function sincronizza() {
    const e = doc.current?.m; if (!e) return
    aggiornaRef.current((s) => {
      let n = seleziona({ ...s, selezione: [] }, null)
      for (const id of e.vista.selezione) n = seleziona(n, id, true)
      n = annullaModifiche(n)
      const d = statoCorrente(e.doc)
      for (const pa of d.parti) {
        const a = e.anteprima && e.anteprima.id === pa.id ? e.anteprima : null
        const pos = [pa.trasf.pos[0] + (a?.sposta[0] ?? 0), pa.trasf.pos[1] + (a?.sposta[1] ?? 0), pa.trasf.pos[2] + (a?.sposta[2] ?? 0)] as [number, number, number]
        const sc = pa.trasf.scala[0] * (a?.scala ?? 1)
        if (pos.some((v) => Math.abs(v) > 1e-9) || Math.abs(sc - 1) > 1e-9) n = modifica(n, pa.id, { sposta: [pos[0] / 1000, pos[1] / 1000, pos[2] / 1000], scala: sc })
      }
      return n
    })
  }

  async function accendiMani() {
    if (cam.current) { cam.current.ferma(); cam.current = null; setMani('spenta'); return }
    if (!scena || !video.current) return
    let d = creaDocumento('Tavolo', 'utente', Date.now())
    for (const pa of parti) { const pd: ParteDoc = { id: pa.id, nome: pa.nome, genitore: pa.genitore, sorgente: null, trasf: { ...IDENTITA } }; d = applica(d, { tipo: 'aggiungi-parte', parte: pd }) }
    const m = new MotoreSpaziale(d, 'utente')
    doc.current = { d, m }
    rec.current = new RiconoscitoreMani({ trova: (x, y) => scena.trovaDa(x, y), contesto: () => ({ esploso: m.vista.esploso, inMano: !!m.anteprima }), ampiezza: 200 })
    setMani('avvio…')
    const { avviaWebcam } = await import('../banco/webcam.ts')
    const a = await avviaWebcam({
      video: video.current, modelloUrl: '/mediapipe/hand_landmarker.task', wasmUrl: '/mediapipe/wasm', alCamera: setNomeCamera, alErrore: (t) => { setMani('spenta'); alErrore(t) },
      alFotogramma: (f) => {
        const r = rec.current!.aggiorna(f)
        let cambiato = false
        for (const x of r.azioni) { const e = m.esegui(x.azione, x.strumento); if (e.ok) cambiato = true }
        if (cambiato) { sincronizza(); esplodiRef.current(m.vista.esploso) }
        setMani(`${r.stato.modo === 'due-mani' ? 'due mani' : r.stato.modo} · ${Object.entries(r.stato.pose).map(([l, q]) => `${l === 'Left' ? 'sx' : 'dx'} ${q === 'pinch' ? 'pizzico' : q}`).join(' · ') || 'nessuna mano'}`)
      },
    })
    if (a) { cam.current = a; suona('tocco') } else setMani('spenta')
  }
  useEffect(() => () => { cam.current?.ferma() }, [])
  void impostaEsploso

  const elenco = hub.elenco()
  const seg = (s: string) => (s === 'verificato' ? 'fatto' : s === 'rilevato' || s === 'da-riverificare' ? 'attesa' : s === 'errore' ? 'errore' : 'esempio') as 'fatto' | 'attesa' | 'errore' | 'esempio'
  const nomeStato: Record<string, string> = { 'non-rilevato': 'non trovato', rilevato: 'trovato, non provato', verificato: 'provato', 'da-riverificare': 'versione cambiata', errore: 'errore', disattivato: 'disattivato' }

  return {
    vista: (
      <>
        <Blocco titolo="Controllo con le mani" chiuso nota="La camera si accende solo se la permetti; le immagini non vengono salvate né inviate. Pizzico e tieni per afferrare, due pugni che si aprono per esplodere, scorrere la mano aperta per annullare.">
        <video ref={video} className={cam.current ? 'aspect-video w-full -scale-x-100 rounded-s bg-black' : 'sr-only'} playsInline muted aria-label="Anteprima della camera" />
        <Pulsante tono={cam.current ? 'secondario' : 'primario'} disabled={!scena} onClick={accendiMani}>{cam.current ? 'Spegni la camera' : 'Accendi la camera'}</Pulsante>
        <p role="status" className="m-0 text-base text-testo-2">{`Mani: ${mani}${nomeCamera && cam.current ? ` · camera: ${nomeCamera}` : ''}`}</p>
        <p className="m-0 text-nota text-testo-2">Spostare una parte con le mani resta un'anteprima finché non rilasci; un tremolio o una mano che esce dall'inquadratura non cambia nulla.</p>
      </Blocco>
      </>
    ),
    strumenti: (
      <>
        <Blocco titolo="Pezzo da CAD" nota="Staffa piana con fori; per stamparla vai in Stampa. Il motore (OpenCascade, licenza LGPL) si carica solo quando premi «Crea».">
        <div className="grid grid-cols-2 gap-2">
          {CAMPI.map((c) => (
            <label key={c.k} className="flex flex-col gap-1 text-nota text-testo-2">{c.nome}
              <Campo type="number" inputMode="decimal" step={c.passo} value={p[c.k]} onChange={(e) => setP({ ...p, [c.k]: Number(e.target.value) })} />
            </label>
          ))}
          <label className="flex flex-col gap-1 text-nota text-testo-2">Fori
            <select className="min-h-11 rounded-s border border-bordo-forte bg-vetro-2 px-3 text-corpo" value={p.numeroFori} onChange={(e) => setP({ ...p, numeroFori: Number(e.target.value) === 2 ? 2 : 4 })}><option value={4}>4</option><option value={2}>2</option></select>
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <Pulsante tono="primario" disabled={!scena || !!lavoro} onClick={creaStaffa}>Crea</Pulsante>
        </div>
        {esito && <Esito testo={esito} />}
        {mis && <p className="m-0 text-base">{`Ingombro ${mis.ingombro.map((v) => v.toFixed(1)).join(' × ')} mm · volume ${(mis.volume / 1000).toFixed(2)} cm³ · ${mis.fori} ${mis.fori === 1 ? 'foro' : 'fori'}`}</p>}
      </Blocco>

        <Blocco titolo="Genera da testo o foto (Meshy)" chiuso nota="Ogni generazione consuma crediti del tuo account Meshy e non oltre quelli che ci sono. Prima di ogni generazione si controlla il saldo e dopo si misura quanto è stato usato.">
        {inVault
          ? <p className="m-0 text-base"><Pillola segno="fatto">Chiave nel Portachiavi</Pillola></p>
          : (
            <>
              <label className="flex flex-col gap-1 text-nota text-testo-2">Chiave Meshy<Campo type="password" autoComplete="off" value={chiave} onChange={(e) => setChiave(e.target.value)} /></label>
              {ponte && <Pulsante disabled={!chiave.trim()} onClick={salvaChiaveMeshy}>Metti la chiave nel Portachiavi del Mac</Pulsante>}
              {!ponte && <p className="m-0 text-nota text-testo-2">Senza l'app Mac la chiave resta solo in questa pagina e non viene salvata.</p>}
            </>
          )}
        <Pulsante disabled={(!inVault && !chiave.trim()) || !!lavoro} onClick={() => { setLavoro('saldo'); void controllaSaldo().finally(() => setLavoro('')) }}>Controlla saldo crediti</Pulsante>
        {saldo !== null && <p className="m-0 text-base">Crediti disponibili: {saldo}</p>}
        <label className="flex flex-col gap-1 text-nota text-testo-2">Descrizione<Campo value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="una staffa a L con due fori" /></label>
        <label className="flex flex-col gap-1 text-nota text-testo-2">Oppure una foto dell'oggetto<input type="file" accept="image/png,image/jpeg" className="min-h-11 text-base" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} /></label>
        <label className="flex items-center gap-2 text-base"><input type="checkbox" className="size-5 accent-[var(--t-accento)]" checked={conferma} onChange={(e) => setConferma(e.target.checked)} />Confermo di spendere crediti</label>
        <div className="flex flex-wrap gap-2">
          <Pulsante disabled={(!inVault && !chiave.trim()) || !prompt.trim() || !!lavoro} onClick={() => { void genera(false) }}>Genera da testo</Pulsante>
          <Pulsante disabled={(!inVault && !chiave.trim()) || !foto || !!lavoro} onClick={() => { void genera(true) }}>Genera da foto</Pulsante>
        </div>
        {gen && <Esito testo={gen} />}
      </Blocco>

        <Blocco titolo="Programmi sul Mac" nota={inGuscio() ? 'Monos non installa nulla: rileva quello che c\'è e lancia solo operazioni in elenco.' : 'Serve l\'app Mac per vedere i programmi installati.'}>
        <Pulsante disabled={!inGuscio() || !!lavoro} onClick={controllaMac}>Controlla il Mac</Pulsante>
        {rilevati && (
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {elenco.filter((c) => c.operazioni.length || c.id !== 'meshy').filter((c) => c.id !== 'ambro').map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 text-base"><span>{c.nome}{c.versione ? ` · ${c.versione}` : ''}</span><Pillola segno={seg(c.stato)}>{nomeStato[c.stato]}</Pillola></li>
            ))}
          </ul>
        )}
        {rilevati && hub.proposteInstallazione().length > 0 && (
          <details className="text-base"><summary className="min-h-11 cursor-pointer py-2">Come installare i mancanti (lo fai tu)</summary>
            <ul className="m-0 flex list-none flex-col gap-1 p-0 pt-1 text-nota text-testo-2">
              {hub.proposteInstallazione().map((x) => <li key={x.id}><b>{x.nome}</b> — <code>{x.comando}</code>{x.attenzione ? ` · ${x.attenzione}` : ''}</li>)}
            </ul>
          </details>
        )}
        {hub.stato('blender').stato !== 'non-rilevato' && (
          <>
            <label className="flex items-center gap-2 text-base"><input type="checkbox" className="size-5 accent-[var(--t-accento)]" checked={lavoroPermesso} onChange={(e) => permettiLavoro(e.target.checked)} />Permetti a Blender, Godot, FreeCAD e OpenSCAD di lavorare su copie temporanee</label>
            <div className="flex flex-wrap gap-2">
              <Pulsante disabled={!!lavoro || !hub.puo('blender', 'converti', { tipo: 'utente', id: 'io' }).ok} onClick={provaBlender}>Prova Blender con la staffa</Pulsante>
              <Pulsante disabled={!!lavoro || !lavoroPermesso} onClick={provaProgrammi}>Prova tutti i programmi con la staffa</Pulsante>
            </div>
            {provaLog.length > 0 && <ul className="m-0 flex list-none flex-col gap-1 p-0 text-nota text-testo-2">{provaLog.map((r, i) => <li key={i}>{r}</li>)}</ul>}
          </>
        )}
        {esitoBlender && <Esito testo={esitoBlender} />}
      </Blocco>

        <Blocco titolo="Cognitive Core (AMBRO)" nota={inGuscio() ? 'Gira da solo sull\'SSD AMBRO a cicli di ricerca. Monos lo legge soltanto: non lo avvia, non lo ferma, non scrive nulla.' : 'Serve l\'app Mac: il Cognitive Core sta sull\'SSD collegato al Mac.'}>
        <div className="flex flex-wrap items-center gap-2">
          <Pillola segno={!core ? 'esempio' : core.stato === 'in-corso' ? 'viva' : 'attesa'}>{!core ? 'Non letto' : core.stato === 'in-corso' ? 'In corso' : core.stato === 'volume-non-montato' ? 'SSD non collegato' : core.stato === 'core-non-trovato' ? 'Core non trovato' : core.stato === 'nessun-ciclo' ? 'Nessun ciclo' : 'Fermo o in ritardo'}</Pillola>
          <Pulsante disabled={!inGuscio()} onClick={() => { void leggiCore(true) }}>Leggi ultimo rapporto</Pulsante>
        </div>
        {coreErr && <Esito testo={coreErr} />}
        {core?.messaggio && <Esito testo={core.messaggio} />}
        {core?.ultimo_ciclo && (
          <p className="m-0 text-base">{`Ultimo ciclo ${core.ultimo_ciclo} · ${core.cicli} cicli${core.battito?.eta_s !== undefined ? ` · ultimo battito ${Math.max(1, Math.round(core.battito.eta_s / 60))} min fa` : ''}${core.errori ? ` · ${core.errori} ${core.errori === 1 ? 'errore' : 'errori'}` : ''}`}</p>
        )}
        {core?.compiti && core.compiti.length > 0 && (
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-nota text-testo-2">
            {core.compiti.map((c) => <li key={c.compito}><b>{c.compito}</b> — {c.verdetto}</li>)}
          </ul>
        )}
        {core?.rapporto && <details className="text-base"><summary className="min-h-11 cursor-pointer py-2">Rapporto del ciclo</summary><pre className="m-0 whitespace-pre-wrap text-nota text-testo-2">{core.rapporto}</pre></details>}
      </Blocco>
      </>
    ),
    stampa: (
      <Blocco titolo="Dal CAD alla stampa" nota={forma.current ? 'La staffa creata in Strumenti, con le misure calcolate dal motore.' : 'Crea prima un pezzo da CAD in Strumenti.'}>
        {mis && <p className="m-0 text-base">{`Ingombro ${mis.ingombro.map((v) => v.toFixed(1)).join(' × ')} mm · volume ${(mis.volume / 1000).toFixed(2)} cm³ · ${mis.fori} ${mis.fori === 1 ? 'foro' : 'fori'}`}</p>}
        <div className="flex flex-wrap gap-2">
          <Pulsante disabled={!forma.current || !!lavoro} onClick={scaricaStl}>.stl per lo slicer</Pulsante>
          <Pulsante disabled={!forma.current || !!lavoro} onClick={scaricaStep}>.step per il CAD</Pulsante>
        </div>
      </Blocco>
    ),
  }
}
