import { spintaRitmo } from '../lib/ritmoAscolto.ts'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useStato, azioni, chiaveChat, ascoltaEventi } from '../stato.ts'
import { creaAttore, type Attore, type Posa, type Postura } from '../monos3d.ts'
import { modoOverlay, leggiFinestre, ascoltaFinestre, tieniCattura, leggiContesto, passoNativo, inviaNativo, leggiVita, inviaAgisce, chiediSchermo } from '../nativo.ts'
import { chatPunto } from '../lib/provider.ts'
import { connessione } from '../lib/collega.ts'
import { chiaveDi } from '../lib/chiavi.ts'
import { Pulsante } from './Base.tsx'
import { IcoInvia } from './Icone.tsx'
import { useRiduci } from './effetti/useRiduci.ts'
import { suona } from '../lib/suoni.ts'
import type { Monos, Occhi } from '../monos.ts'
import { MotoreReazioni } from '../compagno/reazioni.ts'
import { rappresenta, comeReazione } from '../compagno/ponte.ts'
import { occupato, classifica } from '../compagno/contesto.ts'
import { cicloDaFatti, salutaAlRitorno, type CicloVita } from '../compagno/presenza.ts'
import { deveGuardare, segnaSguardo, statoIniziale, sistemaAffianca, interpretaAiuto, ricordaAiuto, type Aiuto } from '../compagno/affianca.ts'
import { ricorda, bloccoRicordo } from '../compagno/ricordo.ts'
import { interpreta, esegui, type Piano, type Passo } from '../compagno/macro.ts'
import { puoAgire } from '../compagno/sicurezza.ts'
import { sistemaMonos } from '../lib/utente.ts'
import { creaDipendenze, guardaESpiega } from '../compagno/mani.ts'
import { BollaMonos } from './BollaMonos.tsx'
import { eseguiCiclo, descriviAzione, type AzioneUso } from '../compagno/uso.ts'
import { chiaviDisponibili } from '../compagno/browser.ts'
import { useCompagno, leggiCompagno, leggiProfilo } from '../compagno/archivio.ts'


type Modo = 'riposo' | 'saluto' | 'cade' | 'trascinato' | 'salta'
/** Cosa fa quando nessuno gli chiede nulla. Lo decide `cicloDaFatti` (presenza.ts) da fatti misurati: agenti, tastiera e mouse, app in primo piano, musica, bordi. Nessun caso. */
type Ciclo = CicloVita
/** Una superficie su cui sedersi: un pannello di vetro della pagina o, nell'overlay nativo, una finestra vera del Mac. */
type Superficie = Pick<Element, 'isConnected' | 'getBoundingClientRect'>
interface Piatto { el: Superficie; l: number; r: number; t: number; b: number }
const finestreViste = new Map<string, Superficie & { id: string }>()
function superficieFinestra(id: string): Superficie & { id: string } {
  let f = finestreViste.get(id)
  if (!f) {
    f = { id, get isConnected() { return leggiFinestre().some((w) => w.id === id) }, getBoundingClientRect() { const w = leggiFinestre().find((x) => x.id === id); return new DOMRect(w?.l ?? 0, w?.t ?? 0, w ? w.r - w.l : 0, w ? w.b - w.t : 0) } }
    finestreViste.set(id, f)
  }
  return f
}
const D = 190          // lato del riquadro in pixel (il modello è alto ~145)
const PIEDI = 0.967    // i piedi stanno al 96,7 % dell'altezza del riquadro (inquadratura: da -0,07 a 2,03 m)
const G = 1800         // gravità, px/s²
/** Da seduto su una finestra o una barra il bacino sta sulla linea del bordo e le gambe PENDONO sotto il bordo, davanti alla finestra: il riquadro scende di questi pixel (altrimenti, coi piedi sul bordo, sembrerebbe seduto in aria). */
const PENDE = 24
/** Appeso al bordo alto dello schermo (sotto la barra dei menu): i piedi stanno a questa altezza, le mani arrivano al bordo. */
const APPESO_Y = 36 + 122

/** Compagno sul desktop, FUORI dall'app (overlay nativo): il MONOS dell'Ufficio siede sulle finestre vere del Mac, cade, urta i lati,
 *  si può afferrare e lanciare. Un clic apre un fumetto per parlargli. Dentro l'app non si mostra. */
export function Compagno({ nativo = false }: { nativo?: boolean } = {}) {
  const { monos, impostazioni } = useStato()
  const m = monos.find((x) => x.id === impostazioni.compagnoId) ?? monos[0]
  // Il compagno vive FUORI dall'app: lo mostra solo il guscio nativo (?overlay=compagno), a app chiusa. Nell'app non compare.
  if (!m || !nativo || !impostazioni.compagno) return null
  return <Corpo key={m.id} m={m} />
}

function Corpo({ m }: { m: Monos }) {
  const { collegamento, impostazioni, chiave, conversazioni, agenti } = useStato()
  const riduci = useRiduci()
  const radice = useRef<HTMLDivElement>(null)
  const tela = useRef<HTMLCanvasElement>(null)
  const col = useRef<{ tuta: string; forma?: Monos['forma'] }>({ tuta: m.tuta, forma: m.forma })
  col.current = { tuta: m.tuta, forma: m.forma }
  const ridRef = useRef(riduci); ridRef.current = riduci
  const s = useRef({
    x: Math.max(200, window.innerWidth - 140), y: -20, vx: 0, vy: 0, dir: 1 as 1 | -1, modo: 'cade' as Modo, ciclo: 'aspetta' as Ciclo, salto: null as null | { x0: number; y0: number; x1: number; y1: number; t0: number; dur: number; el: Superficie },
    base: null as Superficie | null, fino: 0, motivo: '', inattivoPrima: 0, appVista: '', appDa: 0, ultimoSalto: 0, occhi: 'naturale' as Occhi, occhiFino: 0, forza: null as Posa | null, ultimo: 0, ultimoDisegno: 0, hang: 0, bolla: false,
  })
  const piatti = useRef<Piatto[]>([])
  const [bolla, setBolla] = useState(false)
  const [testo, setTesto] = useState('')
  const [risposta, setRisposta] = useState('')
  const [inCorso, setInCorso] = useState(false)
  const [sotto, setSotto] = useState(false)
  const stop = useRef<AbortController | null>(null)
  s.current.bolla = bolla
  // competenze desktop: presenza (Quiet/Normale/Vivace), mini, arresto, contesto
  const cmp = useCompagno()
  const cmpRef = useRef(cmp); cmpRef.current = cmp
  const agentiRef = useRef(agenti); agentiRef.current = agenti
  const motore = useRef(new MotoreReazioni())
  const [etichetta, setEtichetta] = useState<{ chi: string; testo: string } | null>(null)
  const [piano, setPiano] = useState<Piano | null>(null)
  const fermaMacro = useRef(false)
  const [passiUso, setPassiUso] = useState<string[]>([])
  const [domandaConferma, setDomandaConferma] = useState<{ testo: string; ok: (v: boolean) => void } | null>(null)

  const att = useRef<Attore | null>(null)
  useEffect(() => {
    let vivo = true
    void creaAttore(col.current).then((a) => { if (vivo) att.current = a }).catch(() => { /* modello non caricato: nessun compagno */ })
    return () => { vivo = false; att.current = null }
  }, [])
  useEffect(() => { void att.current?.imposta(col.current) }, [m.tuta, m.forma])

  useEffect(() => {
    const st = s.current
    const rilevaPiatti = () => {
      const l: Piatto[] = []
      if (modoOverlay === 'compagno') {
        for (const w of leggiFinestre()) { if (w.r - w.l >= 120 && w.b >= 0 && w.t <= window.innerHeight) l.push({ el: superficieFinestra(w.id), l: w.l, r: w.r, t: w.t, b: w.b }) }
        piatti.current = l; return
      }
      document.querySelectorAll('.vetro').forEach((el) => {
        if (radice.current?.contains(el)) return
        const r = el.getBoundingClientRect()
        if (r.width < 120 || r.height < 36 || r.bottom < 0 || r.top > window.innerHeight) return
        l.push({ el, l: r.left, r: r.right, t: r.top, b: r.bottom })
      })
      piatti.current = l
    }
    rilevaPiatti()
    const ogni = window.setInterval(rilevaPiatti, modoOverlay === 'compagno' ? 1000 : 300)
    const fuoriFinestre = modoOverlay === 'compagno' ? ascoltaFinestre(rilevaPiatti) : () => {}
    window.addEventListener('resize', rilevaPiatti); window.addEventListener('scroll', rilevaPiatti, true)

    const pavimento = () => window.innerHeight - 6
    const occhi = (o: Occhi, ms: number) => { st.occhi = o; st.occhiFino = performance.now() + ms }
    /** Il bordo alto della finestra dell'app in primo piano, se c'è e non è quello dove sta già. */
    const postoDavanti = (app: string): { x: number; y: number; el: Superficie } | null => {
      if (!app) return null
      const w = leggiFinestre().find((f) => f.app === app)
      const p = w && piatti.current.find((q) => (q.el as { id?: string }).id === w.id)
      if (!p || p.el === st.base || p.t < 36 || p.t > window.innerHeight - 80 || p.r - p.l < 160) return null
      return { x: p.l + (p.r - p.l) * 0.82, y: p.t, el: p.el }
    }
    const sceglie = (adesso: number) => {
      const c = cmpRef.current, ctx = leggiContesto(), v = leggiVita(), ag = Object.values(agentiRef.current)
      const app = ctx?.app ?? ''
      if (app !== st.appVista) { st.appVista = app; st.appDa = adesso }
      const inattivo = v?.inattivoMs ?? 0
      st.modo = 'riposo'; st.fino = adesso + 1500
      // torni dopo una pausa vera: ti saluta
      if (salutaAlRitorno(st.inattivoPrima, inattivo) && c.livello !== 'quiet' && !c.mini) { st.inattivoPrima = inattivo; st.modo = 'saluto'; occhi('felice', 1400); st.fino = adesso + 1600; st.motivo = 'Sei tornato'; return }
      st.inattivoPrima = inattivo
      const scelta = cicloDaFatti({
        agentiAttivi: ag.filter((a) => a.stato === 'lavora' || a.stato === 'pensa' || a.stato === 'revisione').length,
        agentiInAttesa: ag.filter((a) => a.stato === 'attende').length,
        inattivoMs: inattivo, stessaAppMs: app ? adesso - st.appDa : 0, musica: v?.musica === true,
        haBase: !!st.base, haPosti: piatti.current.some((p) => p.t >= 36 && p.t <= window.innerHeight - 80),
      }, c.livello, c.mini)
      // ti segue: se lavori in un'altra finestra da qualche secondo, salta sul suo bordo (mai a piedi, mai mentre dorme o a presenza minima)
      if ((scelta.ciclo === 'aspetta' || scelta.ciclo === 'siede') && c.livello !== 'quiet' && !c.mini && adesso - st.appDa > 6000 && adesso - st.ultimoSalto > 40_000) {
        const q = postoDavanti(app)
        if (q) {
          st.ultimoSalto = adesso
          const dist = Math.hypot(q.x - st.x, q.y - st.y)
          st.salto = { x0: st.x, y0: st.y, x1: q.x, y1: q.y, t0: adesso, dur: 600 + Math.min(500, dist * 0.8), el: q.el }
          st.modo = 'salta'; st.dir = q.x >= st.x ? 1 : -1; st.base = null; st.motivo = 'Ti segue nella finestra dove lavori'; occhi('felice', 900); return
        }
      }
      if (scelta.ciclo !== st.ciclo) {
        if (scelta.ciclo === 'dorme') occhi('blink', 3_600_000)                       // occhi chiusi finché dorme
        else if (st.ciclo === 'dorme') occhi('sorpreso', 700)                         // si sveglia
        else if (scelta.ciclo === 'annoiato') occhi('infastidito', 3_600_000)
        else if (scelta.ciclo === 'attento' || scelta.ciclo === 'guarda') occhi('curioso', 3_600_000)
        else if (scelta.ciclo === 'ascolta') occhi('felice', 3_600_000)
        else occhi('naturale', 0)
        if (scelta.ciclo === 'guarda' || scelta.ciclo === 'annoiato' || scelta.ciclo === 'dorme') st.dir = st.x > window.innerWidth / 2 ? -1 : 1   // rivolto verso il centro dello schermo
      }
      if (st.ciclo === 'appeso' && scelta.ciclo !== 'appeso' && !st.base) { st.modo = 'cade'; st.vy = 0 }   // si stacca dal bordo e cade sul primo appoggio
      st.ciclo = scelta.ciclo; st.motivo = scelta.motivo
    }
    if (/[?&]prova=1/.test(location.search)) (window as unknown as Record<string, unknown>).__monosAttore = () => att.current
    ;(window as unknown as Record<string, unknown>).__monosVita = () => ({ ciclo: st.ciclo, modo: st.modo, motivo: st.motivo, x: Math.round(st.x), y: Math.round(st.y) })
    if (/[?&]prova=1/.test(location.search)) (window as unknown as Record<string, unknown>).__monosCiclo = (c: Ciclo, dir: 1 | -1 = 1) => { st.modo = 'riposo'; st.ciclo = c; st.dir = dir; st.fino = performance.now() + 60000; if (c !== 'appeso') return; st.base = null }
    let prossimoBlink = performance.now() + 3000
    let id = 0
    const passo = (adesso: number) => {
      id = requestAnimationFrame(passo)
      const dt = Math.min(0.05, (adesso - (st.ultimo || adesso)) / 1000); st.ultimo = adesso
      const fermo = ridRef.current
      const cv = tela.current, rad = radice.current
      if (!cv || !rad) return

      if (st.modo === 'cade') {
        const y0 = st.y
        st.vy += G * dt; st.y += st.vy * dt; st.x += st.vx * dt
        if (st.x < 30 || st.x > window.innerWidth - 30) { st.x = Math.max(30, Math.min(window.innerWidth - 30, st.x)); st.vx *= -0.4 }
        let atterra: { y: number; el: Superficie | null } | null = null
        for (const p of piatti.current) {
          if (st.x >= p.l + 8 && st.x <= p.r - 8 && p.t >= y0 - 2 && p.t <= st.y + 1 && (!atterra || p.t < atterra.y)) atterra = { y: p.t, el: p.el }
        }
        if (!atterra && st.y >= pavimento()) atterra = { y: pavimento(), el: null }
        if (atterra) {
          if (st.vy > 650) occhi('sorpreso', 700)
          st.y = atterra.y; st.base = atterra.el; st.vy = 0; st.vx = 0; st.modo = 'riposo'; st.fino = adesso + 600
        }
      } else if (st.modo !== 'trascinato') {
        // seguire la superficie: se si muove, il MONOS la segue; se sparisce, cade
        if (st.base) {
          const r = st.base.isConnected ? st.base.getBoundingClientRect() : null
          if (!r || r.width < 100 || st.x < r.left + 4 || st.x > r.right - 4) { st.base = null; st.modo = 'cade'; st.vy = 0 }
          else st.y = r.top
        } else if (st.ciclo === 'appeso' && st.modo === 'riposo') { st.y += (APPESO_Y - st.y) * Math.min(1, dt * 5); if (Math.abs(st.y - APPESO_Y) < 0.5) st.y = APPESO_Y }   // sale al bordo alto
        else st.y = pavimento()
        if (st.bolla && st.modo === 'saluto') { st.modo = 'riposo'; st.ciclo = 'aspetta'; st.fino = adesso + 600 }
        if (st.modo === 'salta' && st.salto) {
          // salto ad arco da una superficie all'altra
          const j = st.salto, u = Math.min(1, (adesso - j.t0) / j.dur)
          if (!j.el.isConnected) { st.salto = null; st.base = null; st.modo = 'cade'; st.vy = 0 }
          else {
            const r = j.el.getBoundingClientRect(), y1 = r.top
            st.x = j.x0 + (j.x1 - j.x0) * u
            st.y = j.y0 + (y1 - j.y0) * u - 4 * Math.min(140, 50 + Math.abs(j.x1 - j.x0) * 0.2) * u * (1 - u)
            if (u >= 1) { st.salto = null; st.base = j.el; st.y = y1; st.modo = 'riposo'; st.ciclo = 'aspetta'; st.fino = adesso + 4000; occhi('naturale', 0) }
          }
        } else if (st.modo !== 'cade') {
          if (adesso > st.fino) (fermo ? (st.modo = 'riposo', st.fino = adesso + 4000) : sceglie(adesso))
        }
      }

      if (adesso > prossimoBlink && st.occhi === 'naturale') { occhi('blink', 130); prossimoBlink = adesso + 2800 + Math.random() * 3500 }
      if (adesso > st.occhiFino && st.occhi !== 'naturale' && !(bollaAperta.current && st.occhi === 'ascolto')) st.occhi = bollaAperta.current ? 'ascolto' : 'naturale'

      // postura e posa: di base IN PIEDI (sui bordi di finestre e barre); siede solo nel ciclo «siede» e solo su un bordo vero, si sdraia da annoiato
      const inAscolto = st.bolla
      let postura: Postura = 'in_piedi', posa: Posa = 'riposo'
      if (st.forza || inAscolto || st.modo === 'saluto' || st.modo === 'cade' || st.modo === 'trascinato' || st.modo === 'salta') {
        postura = 'in_piedi'
        posa = st.forza ?? (inAscolto ? 'ascolto' : st.modo === 'saluto' ? 'saluto' : 'esulta')
      } else if (st.ciclo === 'annoiato' || st.ciclo === 'dorme') { postura = 'sdraiato'; posa = 'riposo' }
      else if (st.ciclo === 'appeso' && !st.base) { postura = 'appeso'; posa = 'riposo' }
      else if (st.ciclo === 'ascolta') { postura = st.base ? 'seduto' : 'in_piedi'; posa = 'ascolto' }
      else if (st.ciclo === 'attento') { postura = 'in_piedi'; posa = 'riposo' }
      else if (st.ciclo === 'guarda') { posa = 'pensa' }
      else if (st.ciclo === 'siede' && st.base) { postura = 'seduto'; posa = 'braccia' }
      else { posa = 'braccia' }
      const a = att.current
      if (a && adesso - st.ultimoDisegno >= 33) {
        const dtA = Math.min(0.1, (adesso - st.ultimoDisegno) / 1000); st.ultimoDisegno = adesso
        // di solito di tre quarti; da sdraiato di profilo
        // sdraiato: sempre di profilo secco; in piedi e attento: di fronte all'utente
        const bersaglio = postura === 'sdraiato' ? st.dir * (Math.PI / 2)
          : (st.ciclo === 'attento' || postura === 'appeso') && st.modo === 'riposo' ? 0
          : st.dir * (st.modo === 'salta' ? 1.05 : 0.55)
        a.yaw += (bersaglio - a.yaw) * Math.min(1, dt * 8)
        a.latoSdraiato = st.dir; a.postura(postura); a.posa(posa); a.occhi(st.occhi); a.avanza(st.ciclo === 'dorme' && st.modo === 'riposo' ? dtA * 0.45 : dtA, fermo)   // nel sonno il respiro rallenta
        const dpr = Math.min(2, window.devicePixelRatio || 1), px = Math.round(D * dpr)
        if (cv.width !== px) { cv.width = px; cv.height = px }
        a.disegna(cv.getContext('2d')!, px, px, 'corpo')
      }
      // seduto su una superficie: bacino sul bordo, gambe che pendono sotto; sul pavimento (nessuna superficie) il bordo non c'è e resta com'è
      const pende = st.base && postura === 'seduto' && st.modo === 'riposo' ? PENDE : 0
      st.hang += (pende - st.hang) * Math.min(1, dt * 6); if (Math.abs(st.hang - pende) < 0.3) st.hang = pende
      rad.style.transform = `translate(${Math.round(st.x - D / 2)}px, ${Math.round(st.y - D * PIEDI + st.hang - (fermo || st.modo !== 'riposo' ? 0 : spintaRitmo() * 7))}px)`
    }
    id = requestAnimationFrame(passo)
    return () => { cancelAnimationFrame(id); clearInterval(ogni); fuoriFinestre(); window.removeEventListener('resize', rilevaPiatti); window.removeEventListener('scroll', rilevaPiatti, true) }
  }, [])

  const bollaAperta = useRef(false); bollaAperta.current = bolla
  useEffect(() => { s.current.occhi = bolla ? 'ascolto' : 'naturale'; s.current.occhiFino = 0 }, [bolla])
  useEffect(() => () => stop.current?.abort(), [])
  // lo stato vero del suo MONOS si vede negli occhi: al lavoro = curioso, fermo = infastidito, finito = un attimo felice. Mai animazioni continue.
  const stAgente = agenti[m.id]?.stato
  const precedente = useRef(stAgente)
  useEffect(() => {
    const e = s.current, ora = performance.now()
    if (bollaAperta.current) { precedente.current = stAgente; return }
    if (stAgente === 'lavora') { e.occhi = 'curioso'; e.occhiFino = ora + 60_000 }
    else if (stAgente === 'errore') { e.occhi = 'infastidito'; e.occhiFino = ora + 60_000 }
    else if (precedente.current === 'lavora') { e.occhi = 'felice'; e.occhiFino = ora + 1800 }
    else if (precedente.current === 'errore') { e.occhi = 'naturale'; e.occhiFino = 0 }
    precedente.current = stAgente
  }, [stAgente])
  useEffect(() => {
    if (!bolla) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setBolla(false) }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [bolla])

  // reazioni agli eventi VERI degli agenti: il motore decide se tacere, fare un gesto o dire una frase breve
  const monosRef = useRef<Monos[]>([]); const { monos: tuttiMonos } = useStato(); monosRef.current = tuttiMonos
  useEffect(() => ascoltaEventi((nuovi) => {
    const elenco = monosRef.current.map((x) => ({ id: x.id, nome: x.nome }))
    for (const e of nuovi) {
      const r = rappresenta(e, elenco)
      if (!r) continue
      const d = motore.current.decidi(comeReazione(r, Date.now()), { livello: cmpRef.current.livello, occupato: occupato(leggiContesto()), utenteAttivo: bollaAperta.current })
      if (d.azione === 'tacere') continue
      const st = s.current, ora = performance.now()
      if (r.monosId === m.id) {
        st.occhi = r.occhi; st.occhiFino = ora + (r.categoria === 'agente.fine' ? 1800 : 3000)
        st.forza = r.posa; window.setTimeout(() => { if (s.current.forza === r.posa) s.current.forza = null }, 1600)
      }
      if ((d.azione === 'suggerire' || d.azione === 'chiedere') && d.testo) {
        const chi = monosRef.current.find((x) => x.id === r.monosId)?.nome ?? ''
        setEtichetta({ chi, testo: d.testo }); suona(d.azione === 'chiedere' ? 'consenso' : 'tocco')
        window.setTimeout(() => setEtichetta((x) => (x && x.testo === d.testo ? null : x)), d.azione === 'chiedere' ? 12_000 : 6_000)
      }
    }
  }), [m.id])

  // macro: «macro: apri Safari e vai su mono.it» → piano da confermare → esecuzione interrompibile; il guscio ricontrolla ogni passo
  async function eseguiPiano(p: Piano) {
    const sic = () => leggiCompagno().sicurezza
    const prova = puoAgire(sic(), { tipo: 'desktop_passo', origine: 'utente' }, impostazioni.permessi)
    if (!prova.ok) { setRisposta(prova.motivo); return }
    fermaMacro.current = false; setInCorso(true); setRisposta(''); inviaAgisce(true)
    azioni.statoAgente(m.id, 'lavora', `macro · ${p.passi.length} ${p.passi.length === 1 ? 'passo' : 'passi'}`)   // stato vero: lo vede anche l'Ufficio
    let finale: 'finito' | 'errore' | 'libero' = 'finito', nota = 'Macro fatta'
    try {
      const r = await esegui(p, async (x: Passo) => {
        if (x.tipo === 'attendi') { await new Promise((ok) => setTimeout(ok, x.ms)); return }
        const o = await passoNativo(x as unknown as Record<string, unknown>)
        if (!o.ok) { fermaMacro.current = true; throw new Error(o.errore ?? 'Il Mac non l\u2019ha eseguito.') }
      }, () => fermaMacro.current || sic().fermato)
      if (r.interrotto) { finale = 'libero'; nota = '' }
      setRisposta(r.interrotto ? `Interrotta dopo ${r.fatti} ${r.fatti === 1 ? 'passo' : 'passi'}.` : `Fatto: ${r.fatti} ${r.fatti === 1 ? 'passo' : 'passi'}.`)
    } catch (e) { finale = 'errore'; nota = (e as Error).message.slice(0, 80); setRisposta((e as Error).message) }
    finally { inviaAgisce(false); setInCorso(false); setPiano(null); azioni.statoAgente(m.id, finale, nota || undefined) }
  }

  // chiede al modello collegato SENZA scrivere nella chat: serve a uso del computer, browser e aiuto sullo schermo
  async function chiediModello(sistema: string, domanda: string, immagine?: string): Promise<string> {
    const c = connRef.current
    if (!c.pronto) throw new Error(c.motivo)
    let acc = ''
    const ac = new AbortController(); stop.current = ac
    try { for await (const e of chatPunto(c.punto, { modello: c.modello, storia: [{ ruolo: 'utente', testo: domanda }], segnale: ac.signal, sistema, immagine })) { if (e.t === 'testo') acc += e.v } }
    finally { stop.current = null }
    return acc
  }
  const baseMani = () => ({
    chiedi: chiediModello,
    conferma: (a: AzioneUso) => new Promise<boolean>((ok) => setDomandaConferma({ testo: descriviAzione(a), ok: (v) => { setDomandaConferma(null); ok(v) } })),
    deveFermarsi: () => fermaMacro.current || leggiCompagno().sicurezza.fermato,
    passo: (d: string) => setPassiUso((l) => [...l, d].slice(-8)),
    contesto: () => leggiContesto(), profilo: leggiProfilo,
  })
  /** «usa: …» (schermo, mouse, tastiera) e «browser: …» (browser del compagno): un passo alla volta, interrompibile, con consenso per i passi delicati. */
  async function usaComputer(modo: 'schermo' | 'browser', compito: string) {
    const prova = puoAgire(leggiCompagno().sicurezza, { tipo: 'desktop_passo', origine: 'utente' }, impostazioni.permessi)
    if (!prova.ok) { setRisposta(prova.motivo); return }
    fermaMacro.current = false; setInCorso(true); setRisposta(''); setPassiUso([]); inviaAgisce(true)
    azioni.statoAgente(m.id, 'lavora', `${modo === 'schermo' ? 'usa il computer' : 'usa il browser'}: ${compito.slice(0, 50)}`)
    let finale: 'finito' | 'errore' | 'libero' = 'finito', nota = ''
    try {
      const r = await eseguiCiclo(creaDipendenze(modo, compito, chiaviDisponibili(leggiProfilo()), baseMani()))
      if (r.esito === 'interrotto') finale = 'libero'; else if (r.esito === 'fine') nota = r.messaggio.slice(0, 80); else { finale = 'errore'; nota = r.messaggio.slice(0, 80) }
      setRisposta(r.messaggio)
    } catch (e) { finale = 'errore'; nota = (e as Error).message.slice(0, 80); setRisposta((e as Error).message) }
    finally { inviaAgisce(false); setInCorso(false); setDomandaConferma(null); azioni.statoAgente(m.id, finale, nota || undefined) }
  }
  /** Aiuto sullo schermo: una schermata su richiesta, risposta a parole (consigli di gioco, risposte, spiegazioni). */
  async function guarda(domanda: string) {
    const prova = puoAgire(leggiCompagno().sicurezza, { tipo: 'lettura', origine: 'utente' })
    if (!prova.ok) { setRisposta(prova.motivo); return }
    if (!connRef.current.pronto) { setRisposta(connRef.current.motivo); return }
    setInCorso(true); setRisposta(''); setPassiUso([]); setBolla(false)   // il fumetto non deve coprire ciò che guarda
    await new Promise((ok) => setTimeout(ok, 350))
    try { const t = await guardaESpiega(domanda, { chiedi: chiediModello, contesto: () => leggiContesto() }); setRisposta(t); setBolla(true) }
    catch (e) { setRisposta((e as Error).message); setBolla(true) }
    finally { setInCorso(false) }
  }

  // ── Affiancamento: se acceso, guarda lo schermo da solo quando cambi app o resti a lungo nella stessa, e ti avvisa se vede un errore o un blocco.
  // Decide `deveGuardare` (affianca.ts). Ogni sguardo è UNA schermata al modello collegato; la risposta passa dal motore delle reazioni come ogni altra.
  const aff = useRef(statoIniziale())
  const guardando = useRef(false)
  const [aiuto, setAiuto] = useState<Aiuto | null>(null)
  const inCorsoRef = useRef(false); inCorsoRef.current = inCorso
  useEffect(() => {
    if (!cmp.affianca || modoOverlay !== 'compagno') return
    const giro = async () => {
      if (guardando.current) return
      const ctx = leggiContesto(), c = leggiCompagno(), ora = Date.now()
      const att = classifica(ctx ?? { app: '' })
      const d = deveGuardare(aff.current, {
        acceso: c.affianca, fermato: c.sicurezza.fermato, collegato: connRef.current.pronto, livello: c.livello,
        app: ctx?.app ?? '', bundle: ctx?.bundle, attivita: att, occupato: occupato(ctx), inattivoMs: leggiVita()?.inattivoMs ?? 0,
        impegnato: bollaAperta.current || inCorsoRef.current,
      }, ora)
      ;(window as unknown as Record<string, unknown>).__monosAffianca = { ...d, sguardi: aff.current.sguardi.length }
      if (!d.guarda) return
      guardando.current = true; segnaSguardo(aff.current, ora)
      s.current.occhi = 'curioso'; s.current.occhiFino = performance.now() + 4000
      try {
        const sc = await chiediSchermo()
        if (!sc.immagine) return
        const t = await chiediModello(sistemaAffianca(att, ctx?.app ?? '', aff.current.ultimiAiuti), 'Guarda la schermata e decidi se un aiuto serve adesso.', sc.immagine)
        const a = interpretaAiuto(t, aff.current.ultimiAiuti)
        if (!a || bollaAperta.current || inCorsoRef.current) return
        const dec = motore.current.decidi({ categoria: 'schermo.aiuto', ts: Date.now(), chiave: ctx?.app ?? '', testo: a.aiuto }, { livello: c.livello, occupato: occupato(leggiContesto()), utenteAttivo: false })
        if (dec.azione !== 'suggerire') return
        ricordaAiuto(aff.current, a.aiuto); setAiuto(a)
        setEtichetta({ chi: '', testo: a.aiuto }); suona('tocco')
        s.current.forza = 'saluto'; window.setTimeout(() => { if (s.current.forza === 'saluto') s.current.forza = null }, 1400)
        window.setTimeout(() => setEtichetta((x) => (x && x.testo === a.aiuto ? null : x)), 14_000)
      } catch { /* schermata o modello non disponibili: si riprova al prossimo giro, senza dire nulla */ }
      finally { guardando.current = false }
    }
    const id = window.setInterval(() => void giro(), 2000)
    return () => clearInterval(id)
  }, [cmp.affianca])
  /** Hai toccato l'avviso: si apre il fumetto con ciò che ha visto e, se c'è, la proposta di farlo lui (che passa dal consenso come ogni azione). */
  const apriAiuto = () => { if (!aiuto) return; setRisposta(aiuto.aiuto); setEtichetta(null); setSotto(s.current.y < 300); setBolla(true) }

  // afferrare e lanciare; un tocco senza spostamento apre il fumetto
  const drag = useRef<{ dx: number; dy: number; mosso: boolean; px: number; py: number; t: number; vx: number; vy: number } | null>(null)
  const giu = (e: React.PointerEvent) => {
    const st = s.current
    tieniCattura(true)
    drag.current = { dx: st.x - e.clientX, dy: st.y - e.clientY, mosso: false, px: e.clientX, py: e.clientY, t: performance.now(), vx: 0, vy: 0 }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const muovi = (e: React.PointerEvent) => {
    const d = drag.current, st = s.current
    if (!d) return
    if (!d.mosso && Math.hypot(e.clientX - d.px, e.clientY - d.py) < 6) return
    if (!d.mosso) { d.mosso = true; st.modo = 'trascinato'; st.base = null; st.occhi = 'sorpreso'; st.occhiFino = performance.now() + 60_000; setBolla(false) }
    const n = performance.now(), k = Math.max(1, n - d.t)
    d.vx = ((e.clientX - d.px) / k) * 1000; d.vy = ((e.clientY - d.py) / k) * 1000; d.px = e.clientX; d.py = e.clientY; d.t = n
    st.x = e.clientX + d.dx; st.y = e.clientY + d.dy
  }
  const su = () => {
    const d = drag.current, st = s.current
    drag.current = null; tieniCattura(false)
    if (!d) return
    if (d.mosso) { st.modo = 'cade'; st.vx = Math.max(-900, Math.min(900, d.vx)); st.vy = Math.max(-900, Math.min(900, d.vy)); st.occhiFino = performance.now() + 500 }
    else { suona('tocco'); setSotto(st.y < 300); setBolla((b) => !b); st.modo = 'saluto'; st.fino = performance.now() + 900 }
  }

  const conn = connessione(m, { url: impostazioni.url, chiave, collegato: collegamento.stato === 'collegato', modelli: collegamento.modelli }, chiaveDi(m.id))
  const collegato = conn.pronto
  const connRef = useRef(conn); connRef.current = conn
  async function invia() {
    const t = testo.trim()
    if (!t || inCorso) return
    const uso = t.match(/^(usa|browser)\s*:\s*(.+)$/i)
    if (uso) { setTesto(''); void usaComputer(uso[1].toLowerCase() === 'usa' ? 'schermo' : 'browser', uso[2].trim()); return }
    const mac = t.match(/^macro\s*:\s*(.+)$/i)
    if (mac) {
      const p = interpreta(mac[1]); setTesto(''); setRisposta('')
      setPiano(p.passi.length || p.rifiutati.length ? p : null)
      if (!p.passi.length) setRisposta(p.rifiutati.length ? 'Non posso eseguire nessun passo di questa macro.' : 'Nessun passo riconosciuto.')
      return
    }
    if (!conn.pronto) { setRisposta(conn.motivo); return }
    const k = chiaveChat(m.id, null)
    const storia = [...(conversazioni[k] ?? []), { ruolo: 'utente' as const, testo: t }]
    azioni.aggiungiMessaggio(k, 'utente', t)
    azioni.statoAgente(m.id, 'lavora', 'sta rispondendo')
    let esito: 'libero' | 'errore' = 'libero'
    setTesto(''); setRisposta(''); setInCorso(true); s.current.forza = 'parla'
    const ac = new AbortController(); stop.current = ac
    let acc = ''
    try {
      // ricordo: brani pertinenti dalle ALTRE conversazioni (quella in corso è già nella storia), come dati con la loro origine
      const altre = Object.fromEntries(Object.entries(conversazioni).filter(([c]) => c !== k))
      const brani = ricorda(t, { conversazioni: altre, nomeDi: (c) => { const [id, prog] = c.split('|'); const chi = monosRef.current.find((x) => x.id === id)?.nome ?? 'un MONOS'; return prog ? `chat di progetto con ${chi}` : `chat con ${chi}` } })
      for await (const e of chatPunto(conn.punto, { modello: conn.modello, storia, segnale: ac.signal, sistema: sistemaMonos(m, impostazioni.nomeUtente) + bloccoRicordo(brani) })) { if (e.t === 'testo') { acc += e.v; setRisposta(acc) } }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') { esito = 'errore'; setRisposta((e as Error).message || 'Nessuna risposta.'); s.current.occhi = 'infastidito'; s.current.occhiFino = performance.now() + 1500; suona('errore') }
    } finally {
      s.current.forza = null; setInCorso(false); stop.current = null
      azioni.aggiungiMessaggio(k, 'monos', acc)
      azioni.statoAgente(m.id, esito, esito === 'errore' ? 'nessuna risposta' : undefined)
    }
  }

  return (
    <div ref={radice} className="pointer-events-none fixed left-0 top-0 z-30" style={{ width: D, height: D, willChange: 'transform' }}>
      <canvas ref={tela} data-nativo-interattivo aria-hidden="true" width={256} height={256} onPointerDown={giu} onPointerMove={muovi} onPointerUp={su} onPointerCancel={su}
        style={cmp.mini ? { transform: 'scale(0.62)', transformOrigin: `50% ${PIEDI * 100}%` } : undefined}
        className="pointer-events-auto absolute inset-0 size-full cursor-grab touch-none select-none active:cursor-grabbing" />
      {etichetta && !bolla && (
        <button type="button" data-nativo-interattivo onClick={() => { if (aiuto && etichetta.testo === aiuto.aiuto) { apriAiuto(); return } inviaNativo({ t: 'apri' }); setEtichetta(null) }}
          className="vetro pointer-events-auto absolute bottom-full left-1/2 mb-1 flex min-h-11 w-56 -translate-x-1/2 flex-col items-start rounded-m px-3 py-2 text-left">
          {etichetta.chi && <span className="text-base font-semibold">{etichetta.chi}</span>}
          <span className="text-base text-testo-2" role="status">{etichetta.testo}</span>
        </button>
      )}
      <button type="button" aria-label={`Parla con ${m.nome}`} onClick={() => { setSotto(s.current.y < 300); setBolla((b) => !b) }}
        className="pointer-events-auto absolute bottom-0 left-1/2 size-px -translate-x-1/2 opacity-0 focus-visible:size-11 focus-visible:opacity-100" />
      {bolla && (
        <div className={`absolute left-1/2 -translate-x-1/2 ${sotto ? 'top-full -mt-3' : 'bottom-full -mb-3'}`}>
          <BollaMonos m={m} sotto={sotto} iniziale={null} affianca={cmp.affianca && !cmp.sicurezza.fermato} onChiudi={() => setBolla(false)} missione={<>
          {!collegato && (
            <>
              <p className="m-0 text-base text-testo-2">{conn.pronto ? '' : conn.motivo}</p>
              <Pulsante tono="primario" onClick={() => { setBolla(false); azioni.vai('chat'); azioni.apriChat(m.id) }}>Collega {m.nome}</Pulsante>
            </>
          )}
          {aiuto?.azione && risposta === aiuto.aiuto && !inCorso && (
            <div className="flex flex-wrap gap-2">
              <Pulsante tono="primario" onClick={() => { const z = aiuto.azione!; setAiuto(null); void usaComputer('schermo', z) }}>Fallo tu</Pulsante>
              <Pulsante onClick={() => { setAiuto(null); setRisposta('') }}>No, grazie</Pulsante>
              <p className="m-0 w-full text-base text-testo-2">Proposta: {aiuto.azione}</p>
            </div>
          )}
          {cmp.sicurezza.fermato && <p className="m-0 text-base text-errore" role="status">Arresto attivo: non faccio nulla sul desktop finché non riprendi (Impostazioni o menu).</p>}
          {(risposta || inCorso) && <p className="m-0 max-h-40 overflow-y-auto whitespace-pre-wrap text-base" aria-live="polite">{risposta || <span className="testo-lucido">Scrive…</span>}</p>}
          {piano && (
            <div className="flex flex-col gap-2 border-t border-linea pt-2">
              {piano.descrizione.length > 0 && <ol className="m-0 flex list-decimal flex-col gap-1 pl-5 text-base">{piano.descrizione.map((d, i) => <li key={i}>{d}</li>)}</ol>}
              {piano.rifiutati.map((r, i) => <p key={i} className="m-0 text-base text-testo-2">Non faccio: «{r.frase}». {r.motivo}</p>)}
              <div className="flex gap-2">
                {inCorso ? <Pulsante onClick={() => { fermaMacro.current = true }}>Interrompi</Pulsante>
                  : <>{piano.passi.length > 0 && <Pulsante tono="primario" onClick={() => void eseguiPiano(piano)}>Esegui</Pulsante>}<Pulsante onClick={() => setPiano(null)}>Annulla</Pulsante></>}
              </div>
            </div>
          )}
          {passiUso.length > 0 && <ol className="m-0 flex list-decimal flex-col gap-1 pl-5 text-base text-testo-2" aria-label="Passi fatti">{passiUso.map((d, i) => <li key={i}>{d}</li>)}</ol>}
          {domandaConferma && (
            <div role="alertdialog" aria-label="Consenso" className="flex flex-col gap-2 border-t border-linea pt-2">
              <p className="m-0 text-base font-semibold">Passo delicato: {domandaConferma.testo}</p>
              <div className="flex gap-2"><Pulsante tono="primario" onClick={() => domandaConferma.ok(true)}>Consenti</Pulsante><Pulsante onClick={() => domandaConferma.ok(false)}>Non ora</Pulsante></div>
            </div>
          )}
          {inCorso && !piano && <Pulsante onClick={() => { fermaMacro.current = true; stop.current?.abort() }}>Interrompi</Pulsante>}
          <p className="m-0 text-base text-testo-2">«Guarda» manda la schermata al modello; «usa:» e «browser:» chiedono conferma.</p>
          <form className="flex flex-wrap justify-center gap-2" onSubmit={(e) => { e.preventDefault(); void invia() }}>
            <label className="sr-only" htmlFor="compagno-testo">Messaggio</label>
            <Pulsante type="button" disabled={inCorso || !collegato} onClick={() => { const d = testo.trim(); setTesto(''); void guarda(d) }} aria-label="Guarda lo schermo (la schermata va al modello collegato)">Guarda</Pulsante>
            <input id="compagno-testo" autoFocus value={testo} onChange={(e) => setTesto(e.target.value)} autoComplete="off" placeholder="Scrivi · usa: · browser: · macro:"
              className="order-first min-h-11 w-full min-w-0 rounded-s border border-bordo-forte bg-vetro-2 px-3 text-base" />
            {inCorso ? null : <Pulsante type="submit" tono="primario" disabled={!testo.trim() || inCorso} aria-label="Invia"><IcoInvia /></Pulsante>}
          </form>
          </>} />
        </div>
      )}
    </div>
  )
}
