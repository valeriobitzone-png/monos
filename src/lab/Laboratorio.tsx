import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useStato, azioni } from '../stato.ts'
import { Menu, Campo } from '../ui/Campo.tsx'
import { Scelta } from '../ui/Scelta.tsx'
import { Pulsante, Pillola, Errore } from '../ui/Base.tsx'
import { Schede } from '../ui/Schede.tsx'
import { useRiduci } from '../ui/effetti/useRiduci.ts'
import { suona } from '../lib/suoni.ts'
import { ScenaTavolo, type Modello } from './scena.ts'
import {
  STATO_INIZIALE, seleziona, isola, nascondi, impostaEsploso, impostaAsseEsploso, impostaTrasparenza, impostaSezione, albero, dimensioni, misura, ipotizzaParti, controlli,
  confronta, richiestaModifica, unisci, modifica, annullaModifiche, interpretaComando, eseguiComando, type Parte, type StatoTavolo, type Nodo, type Analisi,
} from './tavolo.ts'
import { sbalzi, spessore, controlloUv, stlBinario } from './analisi.ts'
import { Blocco } from './Blocco.tsx'
import { StampaPannello } from './StampaPannello.tsx'
import { useBanco } from './Banco.tsx'
import { locale, lingua } from '../i18n/lingua.ts'

const MAX_BYTE = 60_000_000
interface SR { lang: string; interimResults: boolean; maxAlternatives: number; start(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: (() => void) | null; onend: (() => void) | null }

function Riga({ n, sel, nascosta, isolata, alSeleziona, alIsola, alNascondi }: { n: Nodo; sel: string[]; nascosta: string[]; isolata: string | null; alSeleziona: (id: string, aggiungi: boolean) => void; alIsola: (id: string) => void; alNascondi: (id: string) => void }) {
  const p = n.parte, scelta = sel.includes(p.id), nasc = nascosta.includes(p.id)
  return (
    <li>
      <div className={`flex items-center gap-1 rounded-s ${scelta ? 'bg-vetro-2' : ''}`} style={{ paddingLeft: n.livello * 12 }}>
        <button type="button" aria-pressed={scelta} onClick={(e) => alSeleziona(p.id, e.shiftKey || e.metaKey || e.ctrlKey)}
          className={`min-h-11 min-w-0 flex-1 cursor-pointer truncate rounded-s px-2 text-left text-base hover:bg-vetro ${nasc ? 'text-testo-2 line-through' : ''} ${scelta ? 'font-semibold' : ''}`}>
          {p.nome}{p.ipotizzata ? ' ·ipotesi' : ''}
        </button>
        <button type="button" aria-pressed={isolata === p.id} aria-label={`Isola ${p.nome}`} onClick={() => alIsola(p.id)} className="min-h-11 min-w-11 cursor-pointer rounded-s text-nota text-accento hover:bg-vetro">Isola</button>
        <button type="button" aria-pressed={nasc} aria-label={`${nasc ? 'Mostra' : 'Nascondi'} ${p.nome}`} onClick={() => alNascondi(p.id)} className="min-h-11 min-w-11 cursor-pointer rounded-s text-nota text-accento hover:bg-vetro">{nasc ? 'Mostra' : 'Nascondi'}</button>
      </div>
      {n.figli.length > 0 && <ul className="m-0 list-none p-0">{n.figli.map((f) => <Riga key={f.parte.id} n={f} sel={sel} nascosta={nascosta} isolata={isolata} alSeleziona={alSeleziona} alIsola={alIsola} alNascondi={alNascondi} />)}</ul>}
    </li>
  )
}

function Cursore({ nome, v, min, max, passo, alCambia, testo }: { nome: string; v: number; min: number; max: number; passo: number; alCambia: (n: number) => void; testo?: string }) {
  return (
    <label className="flex flex-col gap-1 text-base">
      <span className="flex justify-between"><span>{nome}</span><span className="text-testo-2">{testo ?? `${Math.round(v * 100)}%`}</span></span>
      <input type="range" min={min} max={max} step={passo} value={v} onChange={(e) => alCambia(Number(e.target.value))} className="min-h-11 w-full cursor-pointer accent-[var(--t-accento)]" />
    </label>
  )
}

/** Il Laboratorio: un tavolo circolare che proietta il modello 3D. Niente personaggi: lo si guarda, lo si seziona, lo si scompone, lo si chiede a un MONOS. */
export function Laboratorio() {
  const { monos, bracci } = useStato()
  const riduci = useRiduci()
  const host = useRef<HTMLDivElement>(null)
  const scena = useRef<ScenaTavolo | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const [pronta, setPronta] = useState(false)
  const [errore, setErrore] = useState('')
  const [modello, setModello] = useState<Modello | null>(null)
  const [precedente, setPrecedente] = useState<Modello | null>(null)
  const [stato, setStato] = useState<StatoTavolo>(STATO_INIZIALE)
  const [ip, setIp] = useState<Parte[]>([])
  const [chiBraccio, setChiBraccio] = useState('')
  const [intero, setIntero] = useState(false)
  const [nonCapito, setNonCapito] = useState('')
  const quadro = useRef<HTMLDivElement>(null)
  const [analisi, setAnalisi] = useState<Analisi | undefined>(undefined)
  const [occupato, setOccupato] = useState('')
  const [comando, setComando] = useState('')
  const [esitoComando, setEsitoComando] = useState('')
  const [ascolta, setAscolta] = useState(false)
  const [esitoVr, setEsitoVr] = useState('')
  const [scheda, setScheda] = useState<'vista' | 'stampa' | 'strumenti'>('vista')

  const parti = useMemo(() => (modello ? [...modello.parti, ...ip] : []), [modello, ip])
  const aggiorna = useCallback((f: (s: StatoTavolo) => StatoTavolo) => setStato(f), [])

  useEffect(() => {
    let vivo = true, s: ScenaTavolo | null = null
    const el = host.current; if (!el) return
    ScenaTavolo.crea(el, { ridotto: riduci, alTocco: (id, agg) => setStato((x) => seleziona(x, id, agg)) })
      .then((x) => { if (!vivo) { x.dispose(); return } s = x; scena.current = x; setModello(x.caricaProva()); setPronta(true) })
      .catch(() => setErrore('Questo dispositivo non riesce a disegnare in 3D qui. Il Laboratorio ha bisogno di WebGL.'))
    return () => { vivo = false; s?.dispose(); scena.current = null }
  }, [riduci])

  useEffect(() => { if (pronta) scena.current?.applica(stato, parti) }, [pronta, stato, parti])

  // dopo uno spostamento o una scala le scatole delle parti si rimisurano sul modello vero
  useEffect(() => {
    if (!pronta || !scena.current) return
    setModello((m) => {
      if (!m) return m
      const parti2 = scena.current!.rimisura(m.parti)
      const radici = parti2.filter((p) => p.genitore === null)
      return { ...m, parti: parti2, misure: { ...m.misure, scatola: unisci(radici.map((p) => p.scatola)) } }
    })
    setAnalisi(undefined)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stato.modifiche, pronta])

  // l'esploso si apre e si chiude con un movimento morbido (con «meno movimento» salta subito)
  const anim = useRef(0)
  function esplodiA(fine: number) {
    cancelAnimationFrame(anim.current)
    const inizio = stato.esploso
    if (riduci || Math.abs(fine - inizio) < 0.01) { aggiorna((x) => impostaEsploso(x, fine)); return }
    const t0 = performance.now(), durata = 700
    const passo = (t: number) => {
      const u = Math.min(1, (t - t0) / durata), e = 1 - (1 - u) ** 3
      aggiorna((x) => impostaEsploso(x, inizio + (fine - inizio) * e))
      if (u < 1) anim.current = requestAnimationFrame(passo)
    }
    anim.current = requestAnimationFrame(passo)
  }
  useEffect(() => () => cancelAnimationFrame(anim.current), [])

  // schermo intero: il modello occupa tutto, con comandi grandi (utile con le mani o il visore). Se il browser non lo concede, copre comunque la finestra.
  useEffect(() => {
    const cambia = () => { if (!document.fullscreenElement) setIntero(false) }
    document.addEventListener('fullscreenchange', cambia)
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setIntero(false) }
    window.addEventListener('keydown', esc)
    return () => { document.removeEventListener('fullscreenchange', cambia); window.removeEventListener('keydown', esc) }
  }, [])
  function alternaIntero() {
    const dentro = !intero
    setIntero(dentro)
    if (dentro) void quadro.current?.requestFullscreen?.().catch(() => { /* resta a tutta finestra */ })
    else if (document.fullscreenElement) void document.exitFullscreen().catch(() => { /* già uscito */ })
  }

  function scarica(nome: string, byte: BlobPart, tipo: string) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([byte], { type: tipo })); a.download = nome; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  }
  const base = () => (modello?.nome ?? 'modello').replace(/[^\w.-]+/g, '_')

  async function analizza() {
    if (!scena.current || !modello) return
    setOccupato('Analizzo la geometria…'); await new Promise((r) => setTimeout(r, 30))
    try {
      const mesh = scena.current.meshDati()
      const a: Analisi = { sbalzi: sbalzi(mesh, 45), spessore: spessore(mesh, 300), uv: controlloUv(mesh) }
      setOccupato('Genero i LOD con meshoptimizer…')
      const glb = await scena.current.esportaGlb(parti, stato)
      const { ottimizzaGlb } = await import('./ottimizza.ts')
      const lod = []
      for (const r of [0.5, 0.25, 0.1]) { const o = await ottimizzaGlb(glb, r); lod.push({ rapporto: r, prima: o.trianglesPrima, dopo: o.trianglesDopo }) }
      setAnalisi({ ...a, lod }); suona('consenso')
    } catch (e) { setErrore(`Analisi non riuscita: ${(e as Error).message}`) }
    setOccupato('')
  }
  async function esportaGlb(rapporto: number) {
    if (!scena.current || !modello) return
    setOccupato('Preparo il .glb…')
    try {
      let byte = await scena.current.esportaGlb(parti, stato)
      if (rapporto < 1) { const { ottimizzaGlb } = await import('./ottimizza.ts'); byte = (await ottimizzaGlb(byte, rapporto)).byte }
      scarica(`${base()}${rapporto < 1 ? `_lod${Math.round(rapporto * 100)}` : ''}.glb`, byte as BlobPart, 'model/gltf-binary'); suona('consenso')
    } catch (e) { setErrore(`Esportazione non riuscita: ${(e as Error).message}`) }
    setOccupato('')
  }
  function esportaStl() {
    if (!scena.current) return
    const mesh = scena.current.meshDati()
    if (!mesh.length) return
    scarica(`${base()}.stl`, stlBinario(mesh, 1000) as BlobPart, 'model/stl'); suona('consenso')
  }
  function esegui(t: string) {
    const c = interpretaComando(t, parti)
    if (!c) { setNonCapito(t); setEsitoComando(`Non ho capito «${t.trim()}». Prova: «isola ${parti.find((p) => !p.ipotizzata)?.nome.toLowerCase() ?? 'una parte'}», «esplodi al 60%», «sezione asse z», «guarda dall’alto», «ricomponi».`); return }
    const r = eseguiComando(stato, c)
    setStato(r.stato); if (r.vista) scena.current?.vista(r.vista)
    setNonCapito(''); setEsitoComando(r.frase); setComando(''); suona('tocco')
  }
  function dettatura() {
    const SR = (window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition
    if (!SR) { setEsitoComando('Questo browser non ha il riconoscimento vocale: scrivi il comando.'); return }
    const r = new SR(); r.lang = locale(); r.interimResults = false; r.maxAlternatives = 1
    r.onresult = (e) => { const t = e.results[0]?.[0]?.transcript ?? ''; setComando(t); esegui(t) }
    r.onerror = () => setEsitoComando('Non ho sentito nulla o il microfono non è permesso.')
    r.onend = () => setAscolta(false)
    setAscolta(true); r.start()
  }
  async function vr() { try { setEsitoVr(await scena.current!.entraInVr()) } catch (e) { setEsitoVr(`Visore non avviato: ${(e as Error).message}`) } }

  async function carica(f: File | undefined) {
    if (!f || !scena.current) return
    if (f.size > MAX_BYTE) { setErrore(`«${f.name}» è troppo grande (massimo ${Math.round(MAX_BYTE / 1_000_000)} MB).`); return }
    if (!/\.glb$/i.test(f.name)) { setErrore('Per ora il Laboratorio apre file .glb (un solo file). Un .gltf con file esterni va prima impacchettato in .glb.'); return }
    try {
      const m = await scena.current.caricaGlb(await f.arrayBuffer(), f.name.replace(/\.glb$/i, ''))
      setErrore(''); setPrecedente(modello); setIp([]); setStato(STATO_INIZIALE); setAnalisi(undefined); setModello(m); suona('consenso')
    } catch { setErrore(`Non riesco a leggere «${f.name}»: il file non è un .glb valido.`) }
    if (file.current) file.current.value = ''
  }

  const banco = useBanco({
    scena: scena.current, parti, stato, aggiorna, esplodiA, alErrore: setErrore,
    alModello: (m) => { setErrore(''); setPrecedente(modello); setIp([]); setStato(STATO_INIZIALE); setAnalisi(undefined); setModello(m); suona('consenso') },
  })

  const radice = modello?.parti.find((p) => p.genitore === null)
  const meshUnica = !!modello && modello.parti.filter((p) => p.genitore === null).length === 1 && modello.parti.length === 1
  const sel = parti.filter((p) => stato.selezione.includes(p.id))
  const quotaSel = sel.length ? dimensioni(unisci(sel.map((p) => p.scatola))) : null
  const tutto = modello ? dimensioni(modello.misure.scatola) : null
  const misureM = modello ? { ...modello.misure, analisi } : null
  const vStampa = misureM ? controlli('stampa', misureM) : []
  const vGioco = misureM ? controlli('gioco', misureM) : []
  const daGuardare = [...vStampa, ...vGioco].filter((c) => c.esito === 'attenzione').length
  const unaParte = sel.length === 1 && !sel[0].ipotizzata ? sel[0] : null
  const mod = unaParte ? stato.modifiche[unaParte.id] : undefined
  const haXr = typeof navigator !== 'undefined' && 'xr' in navigator
  const diff = modello && precedente ? confronta(precedente.parti, modello.parti) : null
  const braccio = bracci.find((b) => b.id === chiBraccio) ?? bracci[0]


  const apri = stato.esploso > 0.5
  const segno = (e: string) => (e === 'ok' ? 'fatto' : e === 'attenzione' ? 'attesa' : 'esempio') as 'fatto' | 'attesa' | 'esempio'
  const Elenco = ({ voci }: { voci: typeof vStampa }) => (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {voci.map((c) => (
        <li key={c.id} className="flex flex-col gap-0.5 text-base"><span className="flex items-center gap-2"><Pillola segno={segno(c.esito)}>{c.nome}</Pillola></span><span className="text-nota text-testo-2">{c.dettaglio}</span></li>
      ))}
    </ul>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
      <input ref={file} type="file" accept=".glb,model/gltf-binary" className="sr-only" aria-label="Apri un file .glb" onChange={(e) => carica(e.target.files?.[0])} />
      <div className="flex min-h-0 min-w-0 flex-[2] flex-col gap-3">
        <div ref={quadro} className={intero ? 'fixed inset-0 z-50 flex flex-col overflow-hidden bg-fondo' : 'vetro flex h-[clamp(480px,calc(100dvh-20rem),760px)] shrink-0 flex-col overflow-hidden rounded-m'}>
          <div className="flex flex-wrap items-center justify-between gap-2 p-2">
            <div className="flex min-w-0 flex-wrap gap-2">
              {modello && <span className="vetro-piano max-w-full truncate rounded-capsula px-3 py-1 text-nota font-semibold">{modello.nome}{tutto ? ` · ${tutto.map((v) => misura(v)).join(' × ')}` : ''}</span>}
              {quotaSel && <span className="vetro-piano rounded-capsula px-3 py-1 text-nota">Selezione {quotaSel.map((v) => misura(v)).join(' × ')}</span>}
            </div>
            <div className="flex gap-1">
              {!intero && <Pulsante onClick={() => file.current?.click()}>Apri .glb</Pulsante>}
              <Pulsante tono={intero ? 'primario' : 'secondario'} aria-pressed={intero} onClick={alternaIntero}>{intero ? 'Esci dallo schermo intero' : 'Schermo intero'}</Pulsante>
            </div>
          </div>
          <div className="relative min-h-0 flex-1">
            <div ref={host} className="absolute inset-0" role="img" aria-label={modello ? `Modello 3D ${modello.nome}` : 'Tavolo 3D'} />
            {!pronta && !errore && <p className="absolute inset-0 m-0 grid place-items-center text-base text-testo-2">Accendo il tavolo…</p>}
            {occupato && <p role="status" className="vetro-piano absolute left-1/2 top-3 m-0 -translate-x-1/2 rounded-capsula px-4 py-2 text-base">{occupato}</p>}
          </div>
          {intero && (
            <div className="grid gap-x-6 px-4 sm:grid-cols-2">
              <Cursore nome="Apertura" v={stato.esploso} min={0} max={1} passo={0.01} alCambia={(v) => { cancelAnimationFrame(anim.current); aggiorna((x) => impostaEsploso(x, v)) }} />
              <Scelta etichetta="Direzione dell'esploso" valore={stato.asseEsploso ?? 'tutti'} opzioni={[{ id: 'tutti', nome: 'Auto' }, { id: 'x', nome: 'X' }, { id: 'y', nome: 'Y' }, { id: 'z', nome: 'Z' }]} onCambia={(a) => aggiorna((x) => impostaAsseEsploso(x, a))} className="[&_button]:min-w-12 [&_button]:px-3" />
              <Cursore nome="Trasparenza" v={stato.trasparenza} min={0} max={0.95} passo={0.01} alCambia={(v) => aggiorna((x) => impostaTrasparenza(x, v))} />
            </div>
          )}
          <div data-toolbar className="flex flex-wrap items-center justify-between gap-2 p-2">
            <div className="flex flex-wrap gap-1" role="group" aria-label="Punto di vista">
              {([['iso', 'Iso'], ['fronte', 'Fronte'], ['alto', 'Alto'], ['lato', 'Lato']] as const).map(([v, n]) => (
                <Pulsante key={v} tono="secondario" className="px-3" onClick={() => scena.current?.vista(v)}>{n}</Pulsante>
              ))}
            </div>
            <Pulsante tono="primario" disabled={!pronta} aria-pressed={apri} onClick={() => esplodiA(apri ? 0 : 1)}>{apri ? 'Ricomponi' : 'Esplodi'}</Pulsante>
          </div>
        </div>
        {errore && <Errore titolo="Qualcosa non è andato" testo={errore} azione={<Pulsante tono="testo" onClick={() => setErrore('')}>Chiudi</Pulsante>} />}

        <section className="vetro flex flex-col gap-2 rounded-m p-3" aria-label="Chiedi al braccio">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="m-0 text-corpo font-semibold">Chiedi al braccio</h3>
            {bracci.length > 1 && <Menu valore={braccio?.id ?? ''} opzioni={bracci.map((b) => ({ id: b.id, nome: b.nome }))} onCambia={setChiBraccio} etichetta="Quale braccio" />}
          </div>
          <p className="m-0 text-nota text-testo-2">{braccio ? `${braccio.nome}: ` : ''}decide il motore di MONO; esegue sul tavolo. Per cambiare la forma del modello serve un MONOS.</p>
          <div className="flex flex-wrap gap-2">
            {['Esplodi', 'Ricomponi', 'Guarda dall’alto', 'Sezione asse z'].map((i) => <Pulsante key={i} tono="secondario" onClick={() => esegui(i)}>{i}</Pulsante>)}
          </div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (comando.trim()) esegui(comando) }}>
            <Campo value={comando} onChange={(e) => setComando(e.target.value)} placeholder="isola il coperchio, esplodi al 60%…" aria-label="Cosa deve fare il braccio" className="min-w-0 flex-1" />
            <Pulsante type="button" aria-pressed={ascolta} onClick={dettatura} aria-label="Detta il comando">{ascolta ? 'Ascolto…' : 'Voce'}</Pulsante>
          </form>
          {esitoComando && <p role="status" className="m-0 text-base text-testo-2">{esitoComando}</p>}
          {nonCapito && monos.length > 0 && (
            <Pulsante tono="secondario" className="w-fit" onClick={() => { azioni.chatConBozza(monos[0].id, richiestaModifica(modello?.nome ?? 'modello', parti, stato.selezione, nonCapito)); setNonCapito('') }}>Chiedilo a {monos[0].nome}</Pulsante>
          )}
        </section>
      </div>

      <aside className="flex min-h-0 w-full flex-col gap-3 overflow-y-auto lg:w-[380px] lg:shrink-0" aria-label="Strumenti del tavolo">
        <Schede valore={scheda} piena onCambia={setScheda} etichetta="Sezione dello Studio" opzioni={[{ id: 'vista', nome: 'Vista' }, { id: 'stampa', nome: 'Stampa' }, { id: 'strumenti', nome: 'Strumenti' }]} />

        {scheda === 'vista' && (
          <>
            <Blocco titolo="Esplosione">
              <Cursore nome="Apertura" v={stato.esploso} min={0} max={1} passo={0.01} alCambia={(v) => { cancelAnimationFrame(anim.current); aggiorna((x) => impostaEsploso(x, v)) }} />
              <Cursore nome="Trasparenza" v={stato.trasparenza} min={0} max={0.95} passo={0.01} alCambia={(v) => aggiorna((x) => impostaTrasparenza(x, v))} />
            </Blocco>
            <Blocco titolo="Parti">
              {meshUnica && radice && <Pulsante onClick={() => { setIp(ipotizzaParti(radice)); suona('tocco') }}>Ipotizza le parti</Pulsante>}
              <ul className="m-0 flex max-h-72 list-none flex-col gap-0.5 overflow-y-auto p-0">
                {albero(parti).map((n) => (
                  <Riga key={n.parte.id} n={n} sel={stato.selezione} nascosta={stato.nascoste} isolata={stato.isolata}
                    alSeleziona={(id, agg) => aggiorna((x) => seleziona(x, id, agg))} alIsola={(id) => aggiorna((x) => isola(x, id))} alNascondi={(id) => aggiorna((x) => nascondi(x, id))} />
                ))}
              </ul>
            </Blocco>
            {unaParte && (
              <Blocco titolo={`Sposta e scala · ${unaParte.nome}`} chiuso>
                {([0, 1, 2] as const).map((k) => (
                  <Cursore key={k} nome={['Destra', 'Alto', 'Avanti'][k]} v={mod?.sposta[k] ?? 0} min={-1} max={1} passo={0.01} testo={`${((mod?.sposta[k] ?? 0) * 100).toFixed(0)} cm`}
                    alCambia={(v) => { const sp = [...(mod?.sposta ?? [0, 0, 0])] as [number, number, number]; sp[k] = v; aggiorna((x) => modifica(x, unaParte.id, { sposta: sp })) }} />
                ))}
                <Cursore nome="Scala" v={mod?.scala ?? 1} min={0.25} max={3} passo={0.01} testo={`${Math.round((mod?.scala ?? 1) * 100)}%`} alCambia={(v) => aggiorna((x) => modifica(x, unaParte.id, { scala: v }))} />
                <Pulsante tono="testo" onClick={() => aggiorna(annullaModifiche)}>Annulla le modifiche</Pulsante>
              </Blocco>
            )}
            <Blocco titolo="Sezione" chiuso>
              <label className="flex items-center gap-2 text-base"><input type="checkbox" className="size-5 accent-[var(--t-accento)]" checked={stato.sezione.attiva} onChange={(e) => aggiorna((x) => impostaSezione(x, { attiva: e.target.checked }))} />Taglia con un piano</label>
              {stato.sezione.attiva && (
                <>
                  <Menu valore={stato.sezione.asse} opzioni={[{ id: 'x', nome: 'Asse X' }, { id: 'y', nome: 'Asse Y (alto)' }, { id: 'z', nome: 'Asse Z' }]} onCambia={(a) => aggiorna((x) => impostaSezione(x, { asse: a }))} etichetta="Asse della sezione" />
                  <Cursore nome="Posizione" v={stato.sezione.pos} min={-1} max={1} passo={0.01} testo={`${Math.round(stato.sezione.pos * 100)}%`} alCambia={(v) => aggiorna((x) => impostaSezione(x, { pos: v }))} />
                </>
              )}
            </Blocco>
            {banco.vista}
          </>
        )}

        {scheda === 'stampa' && (
          <>
            <StampaPannello scena={scena.current} nome={modello?.nome ?? ''} aperti={modello?.misure.bordiAperti} alErrore={setErrore} />
            {banco.stampa}
          </>
        )}


        {scheda === 'strumenti' && (
          <>
            <Blocco titolo="Controlla il modello">
              <Pulsante tono="primario" disabled={!modello || !!occupato} onClick={analizza}>Controlla</Pulsante>
              {analisi ? (
                <p className="m-0 flex items-center gap-2 text-base"><Pillola segno={daGuardare ? 'attesa' : 'fatto'}>{daGuardare ? `${daGuardare} da guardare` : 'Tutto a posto'}</Pillola></p>
              ) : <p className="m-0 text-nota text-testo-2">Misura spessori, sbalzi, UV e versioni leggere.</p>}
              {analisi && (
                <details className="text-base"><summary className="min-h-11 cursor-pointer py-2">Dettagli</summary>
                  <div className="flex flex-col gap-3 pt-1">
                    <div><h4 className="m-0 text-base font-semibold">Per la stampa</h4><Elenco voci={vStampa} /></div>
                    <div><h4 className="m-0 text-base font-semibold">Per il gioco</h4><Elenco voci={vGioco} /></div>
                  </div>
                </details>
              )}
            </Blocco>
            <Blocco titolo="Esporta">
              <div className="flex flex-wrap gap-2">
                <Pulsante disabled={!modello || !!occupato} onClick={() => esportaGlb(1)}>.glb</Pulsante>
                <Pulsante disabled={!modello || !!occupato} onClick={() => esportaGlb(0.5)}>.glb leggero</Pulsante>
                <Pulsante disabled={!modello} onClick={esportaStl}>.stl</Pulsante>
              </div>
            </Blocco>
            {haXr && (
              <Blocco titolo="Visore">
                <Pulsante onClick={vr}>Entra nel visore</Pulsante>
                {esitoVr && <p role="status" className="m-0 text-base text-testo-2">{esitoVr}</p>}
              </Blocco>
            )}
            {diff && (
              <Blocco titolo="Cosa è cambiato" nota={`${diff.uguali} parti uguali al modello precedente`} chiuso>
                {diff.aggiunte.length > 0 && <p className="m-0 text-base">Nuove: {diff.aggiunte.join(', ')}</p>}
                {diff.rimosse.length > 0 && <p className="m-0 text-base">Tolte: {diff.rimosse.join(', ')}</p>}
                {diff.cambiate.map((c) => <p key={c.nome} className="m-0 text-base">{c.nome}: {c.cosa}</p>)}
              </Blocco>
            )}
            {banco.strumenti}
          </>
        )}
      </aside>
    </div>
  )
}
