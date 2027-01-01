import { useEffect, useState, type ReactNode } from 'react'
import { Pulsante } from './Base.tsx'
import { inviaNativo, inGuscio } from '../nativo.ts'
import { suona } from '../lib/suoni.ts'

// La bolla del braccio robotico: stessa forma di quella dei MONOS (centro quadrato stondato, corona di spicchi, pannello sotto o sopra),
// ma con le opzioni di un operatore. I dati sul braccio non stanno in questa pagina: li conosce l'Ufficio 3D, che li manda a ogni quarto
// di secondo (`mono: 'braccio'`); le scelte tornano all'Ufficio (`mono: 'bolla'`) e il braccio le esegue davvero.

/** Ciò che l'Ufficio dice del braccio (vedi `statoBraccio()` in ufficio.html). */
export interface StatoBraccio {
  id: string
  nome: string
  /** Colore della tuta, esadecimale. */
  colore: string
  /** Cosa fa adesso: ronda, pausa, ferma, rientro o la fase del compito (vai, afferra, trasporta, posa, presenta). */
  fase: string
  /** Il gesto in corso, o null. */
  gesto: string | null
  /** Tenuto fermo da chi lo ha cliccato. */
  ferma: boolean
  /** Sta svolgendo un compito del motore: i gesti su richiesta aspettano. */
  occupato: boolean
  puo: { sposta: boolean; presenta: boolean }
  decisore: 'motore' | 'guidato'
  /** Nome del MONOS servito, se `decisore` è `guidato`. */
  servito?: string
}

type Spicchio = 'stato' | 'gesti' | 'compiti' | 'servizio' | 'configura'
const SPICCHI: { id: Spicchio; nome: string; ico: ReactNode }[] = [
  { id: 'stato', nome: 'Stato', ico: <><circle cx="12" cy="12" r="8" /><path d="M12 7v5l3 2" /></> },
  { id: 'gesti', nome: 'Gesti', ico: <path d="M7 11V6a1.5 1.5 0 013 0v5m0-2V4.5a1.5 1.5 0 013 0V10m0-3a1.5 1.5 0 013 0v6c0 4-2 7-6 7s-6-2-7-6l-.6-2a1.4 1.4 0 012.4-1.3L7 13" /> },
  { id: 'compiti', nome: 'Compiti', ico: <><path d="M4 7h16M4 12h16M4 17h10" /><path d="M18 15l1.6 1.6L22 14" /></> },
  { id: 'servizio', nome: 'Servizio', ico: <><circle cx="9" cy="8" r="3" /><path d="M3 19c0-3 2.5-5 6-5s6 2 6 5M17 10l2 2 3-3" /></> },
  { id: 'configura', nome: 'Configura', ico: <><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" /></> },
]

/** I gesti che il modello del braccio sa fare, con il nome che si legge. */
const GESTI: { id: string; nome: string }[] = [
  { id: 'Saluto', nome: 'Saluta' }, { id: 'Indicare', nome: 'Indica' }, { id: 'Lavoro_scrivendo', nome: 'Scrive' },
  { id: 'Afferra', nome: 'Afferra' }, { id: 'Pensiero', nome: 'Pensa' }, { id: 'Ascolto', nome: 'Ascolta' },
  { id: 'Si_annuisce', nome: 'Sì' }, { id: 'No_scuote', nome: 'No' }, { id: 'Esultanza', nome: 'Esulta' },
]
const NOMI_FASE: Record<string, string> = {
  ronda: 'Ronda l’area', pausa: 'Si è fermato: c’è un MONOS vicino', rientro: 'Rientra', vai: 'Va a prendere un pezzo', afferra: 'Afferra un pezzo',
  trasporta: 'Porta un pezzo', posa: 'Posa un pezzo', presenta: 'Presenta un oggetto',
}
/** Il colore è scuro? Serve a scegliere se l'icona sopra la tuta è chiara o scura. */
const scuro = (hex: string): boolean => { const n = parseInt(hex.slice(1), 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 140 }
const nomeFase = (s: StatoBraccio) => (s.fase === 'ferma' ? (s.ferma ? 'Tenuto fermo' : 'Si ferma mentre lo guardi') : NOMI_FASE[s.fase] ?? s.fase)

/** Dice all'Ufficio che ospita la bolla cosa è stato scelto. */
function alOspite(msg: Record<string, unknown>) { try { if (window.parent !== window) window.parent.postMessage({ mono: 'bolla', ...msg }, '*') } catch { /* nessun ospite */ } }

/** Apre l'editor dell'operatore nell'app: da un'altra finestra passa da un segnale condiviso e dal guscio. */
function apriConfigurazioneBraccio(id: string) {
  try { localStorage.setItem('mono.apri.braccio', JSON.stringify({ id, ts: Date.now() })) } catch { /* archivio non disponibile */ }
  if (inGuscio()) inviaNativo({ t: 'apri' })
}

export function BollaBraccio({ b, onChiudi, compatta = true }: { b: StatoBraccio; onChiudi: () => void; compatta?: boolean }) {
  const [aperto, setAperto] = useState<Spicchio | null>(null)
  const [ventaglio, setVentaglio] = useState(false)
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onChiudi() }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [onChiudi])
  const Ro = compatta ? 120 : 148, Rs = compatta ? 46 : 56, Ri = Rs + 13, Rm = (Ri + Ro) / 2
  const scegli = (s: Spicchio) => {
    suona('tocco')
    if (s === 'configura') { apriConfigurazioneBraccio(b.id); return }
    setAperto(aperto === s ? null : s)
  }
  const alterna = () => { suona('tocco'); if (ventaglio) setAperto(null); setVentaglio((v) => !v) }

  const GIRO = 360 / SPICCHI.length, V = 1.2
  const punto = (r: number, gradi: number) => { const a = gradi * Math.PI / 180; return [Ro + Math.cos(a) * r, Ro + Math.sin(a) * r] as const }
  const settore = (i: number) => {
    const da = -90 - GIRO / 2 + i * GIRO + V, a = da + GIRO - 2 * V, pts: string[] = []
    for (let k = 0; k <= 10; k++) { const [x, y] = punto(Ro - 1, da + (a - da) * k / 10); pts.push(`${x.toFixed(1)}px ${y.toFixed(1)}px`) }
    for (let k = 10; k >= 0; k--) { const [x, y] = punto(Ri, da + (a - da) * k / 10); pts.push(`${x.toFixed(1)}px ${y.toFixed(1)}px`) }
    return `polygon(${pts.join(',')})`
  }

  const gruppo = (
    <div className="relative shrink-0 self-center" style={{ width: Ro * 2, height: Ro * 2 }} role="group" aria-label={`Bolla di ${b.nome}`}>
      {ventaglio && (
        <div className="ventaglio vetro absolute inset-0 rounded-pieno">
          <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" viewBox={`0 0 ${Ro * 2} ${Ro * 2}`} fill="none" strokeWidth="1.4" style={{ stroke: 'color-mix(in srgb, var(--color-testo) 20%, transparent)' }}>
            {SPICCHI.map((_, i) => { const g = -90 - GIRO / 2 + i * GIRO, [x1, y1] = punto(Ri, g), [x2, y2] = punto(Ro, g); return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} /> })}
            <circle cx={Ro} cy={Ro} r={Ri} />
          </svg>
          {SPICCHI.map((sp, i) => {
            const attivo = aperto === sp.id, [cx, cy] = punto(Rm, -90 + i * GIRO)
            return (
              <button key={sp.id} type="button" aria-label={sp.nome} aria-pressed={attivo} onClick={() => scegli(sp.id)} title={sp.nome}
                style={{ clipPath: settore(i), animationDelay: `${i * 45}ms` }}
                className={`settore absolute inset-0 size-full cursor-pointer border-0 p-0 transition-colors ${attivo ? 'bg-accento/14' : 'bg-transparent hover:bg-accento/10 focus-visible:bg-accento/14'}`}>
                <span className="pointer-events-none absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5 text-testo" style={{ left: cx, top: cy }}>
                  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{sp.ico}</svg>
                  <span className="text-nota font-semibold">{sp.nome}</span>
                </span>
              </button>
            )
          })}
        </div>
      )}
      <button type="button" aria-expanded={ventaglio} aria-label={ventaglio ? `Chiudi le opzioni di ${b.nome}` : `Apri le opzioni di ${b.nome}`} onClick={alterna}
        className="vetro absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[26px] transition-transform hover:scale-[1.03]" style={{ width: Rs * 2, height: Rs * 2 }}>
        <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-pieno border border-bordo-forte" style={{ backgroundColor: b.colore }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" className={scuro(b.colore) ? 'text-white' : 'text-testo'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="6" cy="19" r="2" /><path d="M6 17l4-7 5 3 3-6" /><circle cx="18" cy="7" r="1.6" /><path d="M19.6 8.6l1.4 1.4M16.4 8.6L15 10" />
          </svg>
        </span>
        <span className="max-w-[92px] truncate text-base font-semibold">{b.nome}</span>
        <span className="max-w-[92px] truncate text-nota text-testo-2" role="status">{b.ferma ? 'Fermo' : b.occupato ? 'Al lavoro' : b.gesto ? 'Gesto' : 'Libero'}</span>
      </button>
      <button type="button" aria-label="Chiudi" onClick={onChiudi} className="vetro-piano absolute right-0 top-0 flex size-9 cursor-pointer items-center justify-center rounded-pieno text-testo-2 hover:bg-vetro-2">
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  )

  const Riga = ({ ok, testo }: { ok: boolean; testo: string }) => (
    <p className="m-0 flex items-center gap-2 text-base">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={ok ? 'text-testo' : 'text-testo-2'}>{ok ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <path d="M6 12h12" />}</svg>
      <span className={ok ? '' : 'text-testo-2'}>{testo}</span><span className="sr-only">{ok ? 'permesso' : 'non permesso'}</span>
    </p>
  )

  const pannello = aperto && (
    <div role="region" aria-label={SPICCHI.find((x) => x.id === aperto)?.nome} data-nativo-interattivo
      className="vetro vetro-denso entra flex shrink-0 flex-col self-center overflow-hidden rounded-[32px]"
      style={{ width: 'min(320px, 100%)', minHeight: 180, maxHeight: 'max(260px, calc(100vh - 400px))' }}>
      <div className="flex min-h-0 w-full flex-col gap-2 overflow-y-auto break-words p-4 [overflow-wrap:anywhere]">
        {aperto === 'stato' && (
          <div className="flex flex-col gap-2">
            <p className="m-0 text-base font-semibold">{nomeFase(b)}</p>
            {b.gesto && <p className="m-0 text-nota text-testo-2">Gesto: <span className="font-semibold">{GESTI.find((g) => g.id === b.gesto)?.nome ?? b.gesto}</span></p>}
            <p className="m-0 text-nota text-testo-2">{b.occupato ? 'Sta eseguendo un compito del motore: lo finisce prima di fare altro.' : b.ferma ? 'Resta dov’è finché non lo riprendi. Se gli arriva un compito dal motore lo esegue comunque.' : 'Senza compiti pattuglia l’area e si ferma se un MONOS gli è vicino.'}</p>
            <Pulsante tono={b.ferma ? 'primario' : undefined} onClick={() => { suona('tocco'); alOspite({ t: 'ferma', id: b.id, on: !b.ferma }) }}>{b.ferma ? 'Riprendi la ronda' : 'Tienilo fermo'}</Pulsante>
          </div>
        )}
        {aperto === 'gesti' && (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Gesti">
              {GESTI.map((g) => (
                <button key={g.id} type="button" disabled={b.occupato} aria-pressed={b.gesto === g.id} onClick={() => { suona('tocco'); alOspite({ t: 'gesto', id: b.id, g: g.id }) }}
                  className={`min-h-11 cursor-pointer rounded-capsula border border-bordo-forte px-2 text-base transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${b.gesto === g.id ? 'bg-accento/14' : 'bg-vetro-2 hover:bg-accento/10 focus-visible:bg-accento/14'}`}>{g.nome}</button>
              ))}
            </div>
            <p className="m-0 text-nota text-testo-2">{b.occupato ? 'Sta lavorando: i gesti aspettano che finisca.' : 'Un gesto su tua richiesta: il braccio lo fa e torna a ciò che faceva. Non è un lavoro.'}</p>
          </div>
        )}
        {aperto === 'compiti' && (
          <div className="flex flex-col gap-2">
            <Riga ok={b.puo.sposta} testo="Sposta pezzi sul tavolo" />
            <Riga ok={b.puo.presenta} testo="Presenta un oggetto" />
            <p className="m-0 text-nota text-testo-2">I permessi si cambiano in Configura.</p>
          </div>
        )}
        {aperto === 'servizio' && (
          <div className="flex flex-col gap-2">
            <p className="m-0 text-base font-semibold">{b.decisore === 'guidato' ? <>Al servizio di <span translate="no">{b.servito ?? 'un MONOS'}</span></> : 'Decide il motore di MONO'}</p>
            <p className="m-0 text-nota text-testo-2">{b.decisore === 'guidato' ? 'Ha la precedenza sui passaggi e sui pezzi di quel MONOS.' : 'Sceglie da solo il braccio libero più vicino al lavoro. Un operatore non usa un provider.'}</p>
          </div>
        )}
      </div>
    </div>
  )

  return (
    <div role="dialog" aria-label={b.nome} data-nativo-interattivo className="pointer-events-auto flex flex-col-reverse items-center gap-1">
      {gruppo}
      {pannello}
    </div>
  )
}

/** La pagina della sola bolla del braccio (`?overlay=braccio&id=…`): quella che l'Ufficio 3D incorpora quando si clicca un braccio. */
export function BollaBraccioPagina() {
  const id = new URLSearchParams(location.search).get('id')
  const [b, setB] = useState<StatoBraccio | null>(null)
  useEffect(() => {
    const f = (e: MessageEvent) => {
      const d = e.data as { mono?: string; t?: string; stato?: StatoBraccio } | null
      if (!d || d.mono !== 'braccio' || d.t !== 'stato' || !d.stato || d.stato.id !== id) return
      setB(d.stato)
    }
    window.addEventListener('message', f)
    alOspite({ t: 'pronto', id })   // l'Ufficio risponde subito con i dati, senza aspettare il prossimo giro
    return () => window.removeEventListener('message', f)
  }, [id])
  if (!b) return <p className="m-4 text-base">Un attimo…</p>
  return (
    <div className="flex min-h-dvh items-end justify-center p-2">
      <BollaBraccio b={b} onChiudi={() => alOspite({ t: 'chiudi' })} />
    </div>
  )
}
