import { useMemo, useState } from 'react'
import { Menu, Campo } from '../ui/Campo.tsx'
import { Pulsante, Pillola } from '../ui/Base.tsx'
import { Scelta } from '../ui/Scelta.tsx'
import { suona } from '../lib/suoni.ts'
import { stampaNativo, inGuscio } from '../nativo.ts'
import type { ScenaTavolo } from './scena.ts'
import { OPZIONI, PIATTI, ingombro, type Vec3, pianificaTagli, entraNelPiatto, scomponi, disponi, esporta3mf, alMinimo, type Asse, type Opzioni, type PianoTaglio, type Scomposizione, type TipoConnettore } from './stampa.ts'
import { Blocco } from './Blocco.tsx'
import { locale } from '../i18n/lingua.ts'

/** Unisce le mesh del tavolo in una sola e la porta in millimetri con Z in alto (nel file Y è l'alto): (x, y, z) → (x, −z, y). */
function inMillimetri(mesh: { pos: ArrayLike<number>; indice?: ArrayLike<number> }[]): { pos: Float32Array; idx: Uint32Array } {
  let nv = 0, nt = 0
  for (const m of mesh) { nv += m.pos.length / 3; nt += m.indice ? m.indice.length : m.pos.length / 3 }
  const pos = new Float32Array(nv * 3), idx = new Uint32Array(nt)
  let v = 0, t = 0
  for (const m of mesh) {
    const n = m.pos.length / 3
    for (let i = 0; i < n; i++) { pos[(v + i) * 3] = m.pos[i * 3] * 1000; pos[(v + i) * 3 + 1] = -m.pos[i * 3 + 2] * 1000; pos[(v + i) * 3 + 2] = m.pos[i * 3 + 1] * 1000 }
    if (m.indice) for (let i = 0; i < m.indice.length; i++) idx[t++] = m.indice[i] + v; else for (let i = 0; i < n; i++) idx[t++] = v + i
    v += n
  }
  return { pos, idx }
}

const nomeAsse = (a: Asse) => (a === 'x' ? 'X (larghezza)' : a === 'y' ? 'Y (profondità)' : 'Z (altezza)')

/** Scomposizione per la stampa: tagli, connettori, parti sul piatto della X2D, pacchetto 3MF e apertura in Bambu Studio. */
export function StampaPannello({ scena, nome, aperti, alErrore }: { scena: ScenaTavolo | null; nome: string; aperti?: number; alErrore: (t: string) => void }) {
  const [opz, setOpz] = useState<Opzioni>(OPZIONI)
  const [tagli, setTagli] = useState<PianoTaglio[] | null>(null)
  const [ris, setRis] = useState<Scomposizione | null>(null)
  const [occupato, setOccupato] = useState('')
  const [esito, setEsito] = useState('')
  const [nuovoAsse, setNuovoAsse] = useState<Asse>('z')
  const [nuovaPos, setNuovaPos] = useState<number | null>(null)
  const [vista, setVista] = useState<'scomposta' | 'piatto'>('scomposta')
  const [dist, setDist] = useState(40)
  const [distMax, setDistMax] = useState(120)

  const geo = useMemo(() => {
    if (!scena) return null
    const mesh = scena.meshDati(); if (!mesh.length) return null
    const g = inMillimetri(mesh), im = ingombro(g.pos)
    return { g, im }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scena, nome])

  const entra = geo ? entraNelPiatto(geo.im.dim, opz) : true
  const piano = tagli ?? (geo ? pianificaTagli(geo.im.min, geo.im.dim, opz) : [])

  function cambia(p: Partial<Opzioni>) { setOpz((o) => ({ ...o, ...p })); setRis(null); setTagli(null); scena?.mostraScomposto() }

  /** Da che parte di ogni taglio sta un pezzo (-1, 0, +1 per asse): in quella direzione si allontana. */
  function direzione(sede: { pos: ArrayLike<number> }, tg: PianoTaglio[]): Vec3 {
    const im = ingombro(sede.pos), d: Vec3 = [0, 0, 0]
    for (const t of tg) {
      const k = t.asse === 'x' ? 0 : t.asse === 'y' ? 1 : 2, c = (im.min[k] + im.max[k]) / 2, dd = c - t.pos
      d[k] += Math.abs(dd) < 0.01 ? 0 : Math.sign(dd)
    }
    return d
  }
  function mostra(r: Scomposizione, v: 'scomposta' | 'piatto', d: number) {
    if (!scena) return
    if (v === 'scomposta') {
      scena.mostraScomposto([...r.parti.map((p) => ({ nome: p.nome, sede: p.sede, dir: direzione(p.sede, r.tagli) })), ...r.tasselli.map((t) => ({ nome: t.nome, sede: t.sede, dir: direzione(t.sede, r.tagli), tassello: true }))], d)
      return
    }
    const tutte = [...r.parti.map((p) => ({ nome: p.nome, geo: p.geo, dim: p.dim, t: false })), ...r.tasselli.map((t) => { const a = alMinimo(t.geo); return { nome: t.nome, geo: a, dim: a.dim, t: true } })]
    const pos = disponi(tutte.map((x) => x.dim), opz)
    scena.mostraParti(tutte.map((x, i) => ({ nome: x.nome, geo: { pos: x.geo.pos, idx: x.geo.idx }, x: pos?.[i]?.[0] ?? opz.piatto.x + 10 + i * 5, y: pos?.[i]?.[1] ?? opz.margine, tassello: x.t })), opz.piatto)
  }

  async function esegui() {
    if (!geo) return
    setOccupato('Taglio il modello…'); setEsito(''); await new Promise((r) => setTimeout(r, 30))
    try {
      const wasm = (await import('manifold-3d/manifold.wasm?url')).default as string
      const r = await scomponi(geo.g, piano, opz, wasm)
      const grande = Math.max(...(geo?.im.dim ?? [100]))
      const mx = Math.max(60, Math.round(grande * 0.9)), d0 = Math.round(Math.max(20, grande * 0.3))
      setRis(r); setVista('scomposta'); setDistMax(mx); setDist(d0); mostra(r, 'scomposta', d0); suona('consenso')
    } catch (e) { alErrore((e as Error).message || 'Scomposizione non riuscita.') }
    setOccupato('')
  }

  function pacchetto() {
    if (!ris) return null
    const elenco = [...ris.parti.map((p) => ({ nome: p.nome, geo: p.geo, dim: p.dim })), ...ris.tasselli.map((t) => { const a = alMinimo(t.geo); return { nome: t.nome, geo: a, dim: a.dim } })]
    return esporta3mf(elenco, opz)
  }
  const base = nome.replace(/[^\w.-]+/g, '_') || 'modello'

  function scarica() {
    const p = pacchetto(); if (!p) return
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([p.dati as BlobPart], { type: 'model/3mf' })); a.download = `${base}_stampa.3mf`; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    setEsito(p.unPiatto ? 'File scaricato: apri il .3mf in Bambu Studio.' : 'File scaricato. Le parti non stanno tutte su un piatto: Bambu Studio le divide in più piatti.')
  }
  async function inBambu() {
    const p = pacchetto(); if (!p) return
    setOccupato('Apro Bambu Studio…')
    const r = await stampaNativo(`${base}_stampa`, p.dati)
    setOccupato('')
    setEsito(r.ok ? (r.aperto ? 'Aperto in Bambu Studio. Da lì scegli profilo, supporti e invia alla stampante.' : (r.errore ?? 'File salvato.')) : (r.errore ?? 'Non riesco ad aprire Bambu Studio.'))
    if (r.ok) suona('consenso')
  }

  const q = geo?.im.dim
  const k = nuovoAsse === 'x' ? 0 : nuovoAsse === 'y' ? 1 : 2
  const meta = geo ? Math.round((geo.im.min[k] + geo.im.dim[k] / 2) * 10) / 10 : 0
  const posVal = nuovaPos ?? meta
  const dentro = !!geo && posVal > geo.im.min[k] + 0.5 && posVal < geo.im.max[k] - 0.5
  return (
    <>
      <Blocco titolo="Scomponi per la stampa">
        {q ? (
          <p className="m-0 text-base">
            Il modello misura <strong>{q.map((d) => d.toFixed(0)).join(' × ')} mm</strong> <Pillola segno={entra ? 'fatto' : 'attesa'}>{entra ? 'Entra nel piatto' : 'Va scomposto'}</Pillola>
          </p>
        ) : <p className="m-0 text-base text-testo-2">Nessun modello sul tavolo.</p>}
        <Menu className="w-full min-w-0" etichetta="Stampante" valore={opz.piatto.nome} onCambia={(n) => cambia({ piatto: PIATTI.find((p) => p.nome === n) ?? PIATTI[0] })} opzioni={PIATTI.map((p) => ({ id: p.nome, nome: `${p.nome.replace('Bambu Lab ', '')} · ${p.x}×${p.y}×${p.z}` }))} />
        {aperti ? <p className="m-0 text-base" role="alert">Il modello ha {aperti.toLocaleString(locale())} bordi aperti: il taglio chiede un solido chiuso e si rifiuta. Fallo riparare prima (Strumenti → Controlla).</p> : null}
        <div className="flex flex-wrap gap-2">
          <Pulsante tono="primario" onClick={() => void esegui()} disabled={!geo || !!occupato}>{ris ? 'Scomponi di nuovo' : 'Scomponi'}</Pulsante>
          {ris && <Pulsante tono="testo" onClick={() => { setRis(null); scena?.mostraScomposto() }}>Torna intero</Pulsante>}
        </div>
        {occupato && <p className="m-0 text-base text-testo-2" role="status">{occupato}</p>}
        {piano.length === 0 && geo && !ris && <p className="m-0 text-nota text-testo-2">Entra già nel piatto: non serve tagliare. Se vuoi, aggiungi un taglio in «Tagli e connettori».</p>}
      </Blocco>

      {ris && (
        <Blocco titolo={`${ris.parti.length === 1 ? '1 parte' : `${ris.parti.length} parti`}${ris.tasselli.length ? ` + ${ris.tasselli.length} tasselli` : ''}`}>
          <Scelta<'scomposta' | 'piatto'> etichetta="Come vederle" valore={vista} onCambia={(v) => { setVista(v); mostra(ris, v, dist) }}
            opzioni={[{ id: 'scomposta', nome: 'Scomposto' }, { id: 'piatto', nome: 'Sul piatto' }]} />
          {vista === 'scomposta' && (
            <label className="flex flex-col gap-1 text-base">
              <span className="flex justify-between"><span>Distanza fra le parti</span><span className="text-testo-2">{dist} mm</span></span>
              <input type="range" min={0} max={distMax} step={1} value={dist} onChange={(e) => { const d = Number(e.target.value); setDist(d); scena?.distanzaScomposto(d) }} className="min-h-11 w-full cursor-pointer accent-[var(--t-accento)]" />
            </label>
          )}
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-nota text-testo-2">
            {ris.parti.map((p) => <li key={p.nome}>{p.nome}: {p.dim.map((d) => d.toFixed(0)).join(' × ')} mm · {(p.volumeMm3 / 1000).toFixed(1)} cm³</li>)}
          </ul>
          {ris.avvisi.length > 0 && <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-base" role="status">{ris.avvisi.map((a) => <li key={a}><strong>Attenzione:</strong> {a}</li>)}</ul>}
          <div className="flex flex-wrap gap-2">
            <Pulsante tono="primario" onClick={() => void inBambu()} disabled={!inGuscio() || !!occupato} title={inGuscio() ? undefined : 'Serve l’app Mac'}>Apri in Bambu Studio</Pulsante>
            <Pulsante onClick={scarica}>Scarica .3mf</Pulsante>
          </div>
          {!inGuscio() && <p className="m-0 text-nota text-testo-2">L’apertura diretta in Bambu Studio funziona nell’app Mac. Da qui scarichi il file.</p>}
        </Blocco>
      )}
      {esito && <p className="m-0 text-base" role="status" aria-live="polite">{esito}</p>}

      <Blocco chiuso titolo="Tagli e connettori" nota="Il perno e la sede hanno un gioco: 0,2 mm va bene per un FDM. Su forme organiche guarda l’incastro nell’anteprima.">
        {piano.length === 0 ? <p className="m-0 text-base text-testo-2">{geo ? 'Nessun taglio necessario.' : 'Apri un modello.'}</p> : (
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {piano.map((t, i) => (
              <li key={`${t.asse}${t.pos}${i}`} className="flex items-center justify-between gap-2 text-base">
                <span>Asse {t.asse.toUpperCase()} a {t.pos.toFixed(1)} mm</span>
                <Pulsante tono="testo" onClick={() => { setTagli(piano.filter((_, j) => j !== i)); setRis(null); scena?.mostraScomposto() }}>Togli</Pulsante>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <Menu etichetta="Nuovo taglio" valore={nuovoAsse} onCambia={(a) => { setNuovoAsse(a as Asse); setNuovaPos(null) }} opzioni={(['x', 'y', 'z'] as const).map((a) => ({ id: a, nome: nomeAsse(a) }))} />
          <label className="flex flex-col gap-1 text-nota text-testo-2">Posizione (mm)
            <Campo type="number" step={1} value={posVal} onChange={(e) => setNuovaPos(Number(e.target.value) || 0)} aria-invalid={!dentro} />
          </label>
          <Pulsante onClick={() => { setTagli([...piano, { asse: nuovoAsse, pos: posVal }]); setRis(null); scena?.mostraScomposto() }} disabled={!geo || !dentro}>Aggiungi</Pulsante>
          {tagli && <Pulsante tono="testo" onClick={() => { setTagli(null); setRis(null); scena?.mostraScomposto() }}>Automatici</Pulsante>}
        </div>
        {geo && !dentro && <p className="m-0 text-nota text-testo-2" role="status">Il taglio deve cadere dentro il modello: da {geo.im.min[k].toFixed(1)} a {geo.im.max[k].toFixed(1)} mm su questo asse.</p>}
        <Menu className="w-full min-w-0" etichetta="Connettore" valore={opz.connettore} onCambia={(c) => cambia({ connettore: c as TipoConnettore })} opzioni={[{ id: 'spina', nome: 'Spina (perno sul pezzo)' }, { id: 'tassello', nome: 'Tassello (pezzo separato)' }, { id: 'nessuno', nome: 'Nessuno (incollo)' }]} />
        {opz.connettore !== 'nessuno' && (
          <div className="grid grid-cols-2 gap-2">
            {([['Diametro (mm)', 'diametro', 3, 20, 0.5], ['Lunghezza (mm)', 'lunghezza', 4, 30, 0.5], ['Gioco (mm)', 'gioco', 0.05, 0.6, 0.05], ['Per taglio', 'numero', 1, 6, 1]] as const).map(([et, kk, min, max, passo]) => (
              <label key={kk} className="flex flex-col gap-1 text-nota text-testo-2">{et}
                <Campo type="number" min={min} max={max} step={passo} value={opz[kk]} onChange={(e) => cambia({ [kk]: Math.min(max, Math.max(min, Number(e.target.value) || min)) } as Partial<Opzioni>)} />
              </label>
            ))}
          </div>
        )}
      </Blocco>
    </>
  )
}
