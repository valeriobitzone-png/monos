// Disegna un widget `monos.inline-ui.v1`. Solo componenti della lista chiusa, SVG nostro, nessuna libreria di grafici, nessun HTML da fuori.
import { appiattisci, CHIAVE_PIN } from './scena.ts'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Carta, Pillola, Pulsante } from '../../ui/Base.tsx'
import { dominio, leggiWidget, type Dato, type Nodo, type Widget } from './schema.ts'
import { annulla, eseguiAzione, impronta, modifica, nuovo, ripeti, ripristina, serializza, type Origine, type Stato } from './stato.ts'
import { interpreta } from './comandi.ts'

const CHIAVE = 'monos.widget.v1.'
const fmt = (n: number) => new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 }).format(n)

function Barre({ n }: { n: Nodo }) {
  const dati = (n.props?.dati ?? []) as Dato[]
  const unita = String(n.props?.unita ?? '')
  const max = dominio(dati, n.props?.max as number | undefined)
  const riga = 28, sx = 112, larg = 320
  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${larg} ${dati.length * riga + 4}`} role="img" aria-label={`Grafico a barre: ${dati.map((d) => `${d.etichetta} ${fmt(d.valore)}`).join(', ')}${unita ? ` ${unita}` : ''}`} className="block w-full">
        {dati.map((d, i) => {
          const w = Math.max(2, Math.min(larg - sx - 44, ((larg - sx - 44) * d.valore) / max))
          return (
            <g key={i} transform={`translate(0 ${i * riga + 2})`}>
              <text x="0" y="16" className="fill-testo-2" fontSize="11">{d.etichetta.length > 16 ? `${d.etichetta.slice(0, 15)}…` : d.etichetta}</text>
              <rect x={sx} y="4" width={w} height="16" rx="4" className="fill-accento" style={{ transition: 'width 160ms ease-out' }} />
              <text x={sx + w + 6} y="16" className="fill-testo" fontSize="11" fontWeight="600">{fmt(d.valore)}</text>
            </g>
          )
        })}
      </svg>
      <table className="sr-only"><caption>Valori del grafico</caption><thead><tr><th>Voce</th><th>Valore{unita ? ` (${unita})` : ''}</th></tr></thead>
        <tbody>{dati.map((d, i) => <tr key={i}><td>{d.etichetta}</td><td>{fmt(d.valore)}</td></tr>)}</tbody></table>
      {n.id && <p className="m-0 mt-1 text-nota text-testo-2">{unita || 'valori'} · prova a dire «allunga la barra {dati[0]?.etichetta ?? ''} di 10%»</p>}
    </figure>
  )
}

function Linea({ n }: { n: Nodo }) {
  const dati = (n.props?.dati ?? []) as Dato[]
  const unita = String(n.props?.unita ?? '')
  const L = 320, A = 120, pad = 22
  const mx = Math.max(...dati.map((d) => d.valore), 1), mn = Math.min(...dati.map((d) => d.valore), 0)
  const x = (i: number) => pad + (dati.length < 2 ? 0 : (i * (L - 2 * pad)) / (dati.length - 1))
  const y = (v: number) => A - pad - ((v - mn) / (mx - mn || 1)) * (A - 2 * pad)
  const d = dati.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.valore).toFixed(1)}`).join(' ')
  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label={`Grafico a linea: ${dati.map((p) => `${p.etichetta} ${fmt(p.valore)}`).join(', ')}${unita ? ` ${unita}` : ''}`} className="block w-full">
        <line x1={pad} x2={L - pad} y1={A - pad} y2={A - pad} className="stroke-linea" />
        <path d={d} fill="none" className="stroke-accento" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {dati.map((p, i) => <g key={i}><circle cx={x(i)} cy={y(p.valore)} r="3.5" className="fill-accento" /><text x={x(i)} y={A - 6} textAnchor="middle" className="fill-testo-2" fontSize="10">{p.etichetta.length > 8 ? `${p.etichetta.slice(0, 7)}…` : p.etichetta}</text></g>)}
      </svg>
      <table className="sr-only"><caption>Valori del grafico</caption><thead><tr><th>Voce</th><th>Valore{unita ? ` (${unita})` : ''}</th></tr></thead>
        <tbody>{dati.map((p, i) => <tr key={i}><td>{p.etichetta}</td><td>{fmt(p.valore)}</td></tr>)}</tbody></table>
    </figure>
  )
}

function Flusso({ n }: { n: Nodo }) {
  const nodi = (n.props?.nodi ?? []) as { id: string; etichetta: string }[]
  const archi = (n.props?.archi ?? []) as { da: string; a: string }[]
  // Ordine dei passi: segue gli archi dal primo nodo; i nodi non raggiunti seguono in ordine di arrivo.
  const ordine: typeof nodi = []
  const visti = new Set<string>()
  let corrente: (typeof nodi)[number] | undefined = nodi.find((x) => !archi.some((a) => a.a === x.id)) ?? nodi[0]
  while (corrente && !visti.has(corrente.id)) {
    ordine.push(corrente); visti.add(corrente.id)
    const prossimo = archi.find((a) => a.da === corrente!.id)
    corrente = prossimo ? nodi.find((x) => x.id === prossimo.a) : undefined
  }
  for (const x of nodi) if (!visti.has(x.id)) ordine.push(x)
  return (
    <ol className="m-0 flex list-none flex-col p-0" aria-label={`Passi: ${ordine.map((x) => x.etichetta).join(', poi ')}`}>
      {ordine.map((x, i) => (
        <li key={x.id} className="flex items-stretch gap-3">
          <span className="flex flex-col items-center" aria-hidden="true">
            <span className="grid size-7 shrink-0 place-items-center rounded-pieno border border-bordo-forte bg-vetro-2 text-nota font-semibold">{i + 1}</span>
            {i < ordine.length - 1 && <span className="w-px flex-1 bg-bordo-forte" />}
          </span>
          <span className={`flex min-h-7 items-center text-base ${i < ordine.length - 1 ? 'pb-4' : ''}`}>{x.etichetta}</span>
        </li>
      ))}
    </ol>
  )
}

type Ctx = { stato: Stato; azione: (id: string, nodo: string, prop: string, valore: unknown, origine: Origine) => void; cursore: (nodo: string, v: number) => void }

function Disegna({ n, c }: { n: Nodo; c: Ctx }): ReactNode {
  const p = n.props ?? {}
  const figli = (n.figli ?? []).map((f, i) => <Disegna key={f.id ?? i} n={f} c={c} />)
  switch (n.componente) {
    case 'Carta': return <div className="flex flex-col gap-3">{p.titolo ? <p className="m-0 text-corpo font-semibold">{String(p.titolo)}</p> : null}{figli}</div>
    case 'Pila': return <div className={p.direzione === 'riga' ? 'flex flex-wrap items-center gap-2' : 'flex flex-col gap-2'}>{figli}</div>
    case 'Testo': return <p className={`m-0 text-base ${p.tono === 'secondario' ? 'text-testo-2' : p.tono === 'forte' ? 'font-semibold' : ''}`}>{String(p.testo ?? '')}</p>
    case 'Etichetta': return <Pillola segno={(p.segno as 'esempio') ?? 'esempio'}>{String(p.testo ?? '')}</Pillola>
    case 'Pulsante': return <Pulsante tono="secondario" aria-pressed={typeof p.premuto === 'boolean' ? p.premuto : undefined} onClick={() => n.id && c.azione(`clic-${n.id}-${c.stato.rev}`, n.id, 'premuto', !p.premuto, 'clic')}>{String(p.etichetta ?? '')}</Pulsante>
    case 'Tabella': {
      const col = (p.colonne ?? []) as string[]; const righe = (p.righe ?? []) as (string | number)[][]
      return <div className="tabella"><table><thead><tr>{col.map((x, i) => <th key={i}>{x}</th>)}</tr></thead><tbody>{righe.map((r, i) => <tr key={i}>{r.map((x, j) => <td key={j}>{typeof x === 'number' ? fmt(x) : x}</td>)}</tr>)}</tbody></table></div>
    }
    case 'GraficoBarre': return <Barre n={n} />
    case 'GraficoLinea': return <Linea n={n} />
    case 'Flusso': return <Flusso n={n} />
    case 'Cronologia': return <ol className="m-0 flex list-none flex-col gap-2 p-0">{((p.voci ?? []) as { quando: string; testo: string }[]).map((v, i) => <li key={i} className="flex gap-3 text-base"><span className="w-20 shrink-0 text-testo-2">{v.quando}</span><span>{v.testo}</span></li>)}</ol>
    case 'Selettore': {
      const opz = (p.opzioni ?? []) as string[]
      return (
        <div role="radiogroup" aria-label={String(p.etichetta ?? 'Scelta')} className="flex flex-wrap gap-2">
          {opz.map((o) => <Pulsante key={o} role="radio" aria-checked={p.valore === o} tono={p.valore === o ? 'primario' : 'secondario'} onClick={() => n.id && c.azione(`sel-${n.id}-${o}-${c.stato.rev}`, n.id, 'valore', o, 'clic')}>{o}</Pulsante>)}
        </div>
      )
    }
    case 'Cursore': {
      const min = Number(p.min ?? 0), max = Number(p.max ?? 100), v = Number(p.valore ?? min)
      return (
        <label className="flex flex-col gap-1 text-base">
          <span className="flex justify-between"><span>{String(p.etichetta ?? 'Valore')}</span><strong>{fmt(v)}</strong></span>
          <input type="range" min={min} max={max} step={Number(p.passo ?? 1)} value={v} onChange={(e) => n.id && c.cursore(n.id, Number(e.target.value))} className="h-11 w-full accent-[var(--color-accento)]" />
        </label>
      )
    }
    default: return null
  }
}

/** Widget dentro un messaggio: si comanda con click, a parole o con la voce; ogni cambio è una patch convalidata e si può annullare. */
export function WidgetInline({ json }: { json: string }) {
  const esito = useMemo(() => leggiWidget(json), [json])
  if (!esito.ok) return <Carta className="text-base" role="alert"><Pillola segno="errore">Widget non valido</Pillola><ul className="m-0 mt-2 pl-5">{esito.errori.slice(0, 4).map((e, i) => <li key={i}>{e}</li>)}</ul></Carta>
  return <WidgetVivo json={json} doc={esito.valore} />
}

function WidgetVivo({ json, doc }: { json: string; doc: Widget }) {
  const base = useMemo(() => impronta(json), [json])
  const [stato, setStato] = useState<Stato>(() => {
    try { return ripristina(localStorage.getItem(CHIAVE + doc.id), base) ?? nuovo(doc) } catch { return nuovo(doc) }
  })
  const [comando, setComando] = useState('')
  const [avviso, setAvviso] = useState('')
  const primo = useRef(true)
  useEffect(() => {
    if (primo.current) { primo.current = false; return }
    try { localStorage.setItem(CHIAVE + doc.id, serializza(stato, base)) } catch { /* l'archivio può mancare: il widget resta in memoria */ }
  }, [stato, base, doc.id])

  const azione = useCallback((id: string, nodo: string, prop: string, valore: unknown, origine: Origine) => {
    setStato((s) => eseguiAzione(s, { id, tipo: 'imposta', nodo, prop, valore: valore as string }, origine))
  }, [])
  const cursore = useCallback((nodo: string, v: number) => setStato((s) => modifica(s, [{ nodo, prop: 'valore', valore: v }], 'clic', `${nodo} = ${v}`)), [])

  function esegui(frase: string, origine: Origine) {
    const c = interpreta(stato.doc, frase)
    if (c.t === 'annulla') { setStato(annulla(stato)); setAvviso('Annullato'); return }
    if (c.t === 'ripeti') { setStato(ripeti(stato)); setAvviso('Ripetuto'); return }
    if (c.t === 'no') { setAvviso(c.motivo); return }
    const n = modifica(stato, c.patch, origine, c.descrizione)
    setStato(n)
    const r = n.ricevute.at(-1)!
    setAvviso(r.esito === 'applicata' ? c.descrizione : `Rifiutato: ${r.motivo ?? 'patch non valida'}`)
  }

  const demo = stato.doc.fonte === 'demo'
  return (
    <Carta className="not-typeset my-2 flex flex-col gap-3" aria-label={stato.doc.titolo ?? 'Widget'} data-widget={doc.id}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-base">{stato.doc.titolo ?? 'Widget'}</strong>
        {demo ? <Pillola segno="esempio">Dati d’esempio</Pillola> : <Pillola segno="viva">Dati dichiarati</Pillola>}
      </div>
      <Disegna n={stato.doc.radice} c={{ stato, azione, cursore }} />
      <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (comando.trim()) { esegui(comando, 'testo'); setComando('') } }}>
        <input value={comando} onChange={(e) => setComando(e.target.value)} placeholder="Comando, es. imposta soglia a 40" aria-label="Comando per il widget" className="min-h-11 min-w-0 flex-1 rounded-s border border-bordo-forte bg-vetro px-3 text-base text-testo" />
        <Pulsante type="submit" tono="primario">Applica</Pulsante>
        <Pulsante type="button" disabled={!stato.passato.length} onClick={() => esegui('annulla', 'clic')}>Annulla</Pulsante>
        <Pulsante type="button" disabled={!stato.futuro.length} onClick={() => esegui('ripeti', 'clic')}>Ripeti</Pulsante>
        <Pulsante type="button" onClick={() => { try { localStorage.setItem(CHIAVE_PIN, JSON.stringify(appiattisci(stato.doc, stato.rev))); setAvviso('Portato nel pannello WIDGET dell’Ufficio') } catch { setAvviso('Archivio non disponibile: non l’ho portato') } }}>Porta nell’Ufficio</Pulsante>
      </form>
      <p role="status" aria-live="polite" className="m-0 min-h-5 text-nota text-testo-2">{avviso || `Revisione ${stato.rev}`}</p>
    </Carta>
  )
}
