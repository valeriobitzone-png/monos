import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useStato, azioni } from '../stato.ts'
import type { Monos } from '../monos.ts'
import { Avatar } from './Avatar.tsx'
import { Pulsante } from './Base.tsx'
import { inviaNativo, inGuscio } from '../nativo.ts'
import { suona } from '../lib/suoni.ts'
import { collabora } from '../lib/collabora.ts'
import { frameworkDi, nomeFramework } from '../dna/scanner.ts'
import { profiloPerId } from '../dna/profili.ts'
import { leggiControllo } from '../lib/controllo.ts'

export type Spicchio = 'parla' | 'osserva' | 'missione' | 'collabora' | 'configura'
const SPICCHI: { id: Spicchio; nome: string; ico: ReactNode }[] = [
  { id: 'parla', nome: 'Parla', ico: <path d="M4 5h16v11H9l-5 4z" /> },
  { id: 'osserva', nome: 'Osserva', ico: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></> },
  { id: 'missione', nome: 'Missione', ico: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /></> },
  { id: 'collabora', nome: 'Collabora', ico: <><circle cx="8" cy="9" r="3" /><circle cx="16" cy="9" r="3" /><path d="M3 19c0-3 2-5 5-5s5 2 5 5M11 19c0-3 2-5 5-5s5 2 5 5" /></> },
  { id: 'configura', nome: 'Configura', ico: <><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" /></> },
]
const NOMI_STATO: Record<string, string> = { libero: 'Libero', ascolta: 'Ascolta', pensa: 'Pensa', lavora: 'Lavora', revisione: 'Revisiona', bloccato: 'Bloccato', attende: 'Ti aspetta', finito: 'Finito', errore: 'Errore' }

/** Dice alla pagina che ospita la bolla (l'Ufficio 3D) cosa è stato scelto, così il mondo risponde: il tablet si apre, un collega si avvicina. */
function alOspite(msg: Record<string, unknown>) { try { if (window.parent !== window) window.parent.postMessage({ mono: 'bolla', ...msg }, '*') } catch { /* nessun ospite */ } }

/** Apre l'editor completo nell'app: da un'altra finestra (overlay, Ufficio) passa da un segnale condiviso e dal guscio. */
export function apriConfigurazione(id: string) {
  try { localStorage.setItem('mono.apri.editor', JSON.stringify({ id, ts: Date.now() })) } catch { /* archivio non disponibile */ }
  azioni.apriEditor(id)
  if (inGuscio()) inviaNativo({ t: 'apri' })
}

/**
 * La bolla del MONOS: la stessa nell'Ufficio 3D e sul desktop. Al centro il personaggio e il suo stato; attorno, bolle più piccole:
 * un clic su una apre il pannello inerente (a sua volta un quadrato dagli angoli stondati: i testi stanno tutti dentro e, se sono lunghi, scorrono). Predefinita l'interazione operativa; Configura apre l'editor solo su richiesta.
 */
export function BollaMonos({ m, onChiudi, missione, iniziale = null, sotto = false, compatta = false, affianca = false }: {
  m: Monos; onChiudi: () => void; missione?: ReactNode; iniziale?: Spicchio | null; sotto?: boolean; compatta?: boolean; affianca?: boolean
}) {
  const { agenti, monos, registro, conversazioni, storie } = useStato()
  const [aperto, setAperto] = useState<Spicchio | null>(iniziale)
  const [ventaglio, setVentaglio] = useState(iniziale !== null)
  const [testo, setTesto] = useState('')
  const [scelto, setScelto] = useState<string | null>(null)
  const [collab, setCollab] = useState<{ fase: 'corso' | 'ok' | 'errore'; testo: string } | null>(null)
  const [nota, setNota] = useState('')
  const stopCollab = useRef<AbortController | null>(null)
  useEffect(() => () => stopCollab.current?.abort(), [])
  const st = agenti[m.id]
  const ruolo = profiloPerId(m.profilo)?.ruolo
  const ctl = st && st.stato === 'ascolta' ? leggiControllo(st.compito) : null
  const altri = useMemo(() => monos.filter((x) => x.id !== m.id), [monos, m.id])
  const scegli = (s: Spicchio) => {
    suona('tocco')
    if (s === 'configura') { apriConfigurazione(m.id); return }
    const nuovo = aperto === s ? null : s
    setAperto(nuovo)
    if (nuovo === 'osserva') alOspite({ t: 'osserva', id: m.id })
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onChiudi() }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [onChiudi])
  // il centro è un quadrato dagli angoli stondati: Rs = mezzo lato; Ri (raggio interno della corona) lascia libero lo spigolo
  const Ro = compatta ? 120 : 148, Rs = compatta ? 46 : 56, Ri = Rs + 13, Rm = (Ri + Ro) / 2
  const ultimi = (conversazioni[`${m.id}|-`] ?? []).slice(-2)
  void registro
  const alterna = () => { suona('tocco'); if (ventaglio) setAperto(null); setVentaglio((v) => !v) }
  const lancia = async (x: Monos) => {
    const compito = testo.trim(); if (!compito || collab?.fase === 'corso') return
    suona('tocco'); alOspite({ t: 'collabora', da: m.id, a: x.id })
    const ac = new AbortController(); stopCollab.current = ac
    setCollab({ fase: 'corso', testo: `${m.nome} prepara, poi ${x.nome} rivede…` })
    const r = await collabora({ da: m, a: x, compito, segnale: ac.signal })
    stopCollab.current = null
    if (r.ok) { setCollab({ fase: 'ok', testo: (r.revisione ?? '').slice(0, 220) }); setTesto('') }
    else setCollab({ fase: 'errore', testo: r.errore ?? 'Non riuscito.' })
  }

  // un settore = uno spicchio di corona circolare (poligono per il clic), diviso dagli altri da una linea sottile
  const GIRO = 360 / SPICCHI.length, V = 1.2
  const punto = (r: number, gradi: number) => { const a = gradi * Math.PI / 180; return [Ro + Math.cos(a) * r, Ro + Math.sin(a) * r] as const }
  const settore = (i: number) => {
    const da = -90 - GIRO / 2 + i * GIRO + V, a = da + GIRO - 2 * V, pts: string[] = []
    for (let k = 0; k <= 10; k++) { const [x, y] = punto(Ro - 1, da + (a - da) * k / 10); pts.push(`${x.toFixed(1)}px ${y.toFixed(1)}px`) }
    for (let k = 10; k >= 0; k--) { const [x, y] = punto(Ri, da + (a - da) * k / 10); pts.push(`${x.toFixed(1)}px ${y.toFixed(1)}px`) }
    return `polygon(${pts.join(',')})`
  }

  const gruppo = (
    <div className="relative shrink-0 self-center" style={{ width: Ro * 2, height: Ro * 2 }} role="group" aria-label={`Bolla di ${m.nome}`}>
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
      <button type="button" aria-expanded={ventaglio} aria-label={ventaglio ? `Chiudi le opzioni di ${m.nome}` : `Apri le opzioni di ${m.nome}`} onClick={alterna}
        className="vetro absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[26px] transition-transform hover:scale-[1.03]" style={{ width: Rs * 2, height: Rs * 2, borderRadius: compatta ? 22 : 26 }}>
        <Avatar m={m} dim={compatta ? 34 : 40} />
        <span className="max-w-[92px] truncate text-base font-semibold">{m.nome}</span>
        {ruolo && !compatta && !affianca && <span className="max-w-[96px] truncate text-nota text-testo-2" title={ruolo}>{ruolo}</span>}
        <span className="max-w-[92px] truncate text-nota text-testo-2" role="status">{ctl ? 'Controllo tuo' : st ? NOMI_STATO[st.stato] ?? st.stato : 'Nessuno stato'}</span>
        {affianca && <span title="Ti affianco: guardo lo schermo quando cambi app" className="flex items-center gap-1 text-nota text-testo-2"><span aria-hidden="true" className="size-1.5 rounded-full bg-ok" />Ti affianco</span>}
      </button>
      <button type="button" aria-label="Chiudi" onClick={onChiudi} className="vetro-piano absolute right-0 top-0 flex size-9 cursor-pointer items-center justify-center rounded-pieno text-testo-2 hover:bg-vetro-2">
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  )

  const pannello = aperto && (
    <div role="region" aria-label={SPICCHI.find((x) => x.id === aperto)?.nome} data-nativo-interattivo
      className="vetro vetro-denso entra flex shrink-0 flex-col self-center overflow-hidden rounded-[32px]"
      style={{ width: 'min(320px, 100%)', minHeight: 220, maxHeight: 'max(260px, calc(100vh - 400px))' }}>
      <div className="flex min-h-0 w-full flex-col gap-2 overflow-y-auto break-words p-4 [overflow-wrap:anywhere]">
      {aperto === 'parla' && (
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); const d = testo.trim(); if (!d) return; azioni.chatConBozza(m.id, d); setTesto(''); apriChatApp(m.id, d) }}>
          {ultimi.map((x, i) => <p key={i} className="m-0 line-clamp-3 text-base text-testo-2">{x.testo}</p>)}
          <input autoFocus aria-label="Messaggio" value={testo} onChange={(e) => setTesto(e.target.value)} placeholder={`Scrivi a ${m.nome}`} autoComplete="off"
            className="min-h-11 rounded-capsula border border-bordo-forte bg-vetro-2 px-4 text-base" />
          <Pulsante type="submit" tono="primario" disabled={!testo.trim()}>Apri la chat</Pulsante>
        </form>
      )}
      {aperto === 'osserva' && (
        <div className="flex flex-col gap-1">
          <p className="m-0 text-base font-semibold">{ctl ? 'Hai il controllo' : st ? NOMI_STATO[st.stato] ?? st.stato : 'Nessuno stato dichiarato'}</p>
          <p className="m-0 text-nota text-testo-2">{ruolo ? `${ruolo} · ` : ''}{nomeFramework(frameworkDi(m))}{(m.missioni ?? []).find((x) => x.attiva) ? ` · Missione: ${(m.missioni ?? []).find((x) => x.attiva)?.testo.slice(0, 60) ?? ''}` : ''}</p>
          <p className="m-0 text-base text-testo-2">{ctl ? (ctl.compito ? `${m.nome} aspetta. Prima: ${ctl.compito}` : `${m.nome} aspetta che tu finisca.`) : st?.compito ? st.compito : 'Nessun compito in corso.'}</p>
          {ctl ? (
            <form className="flex flex-col gap-1.5" onSubmit={(e) => { e.preventDefault(); suona('tocco'); const d = azioni.restituisciControllo(m.id, nota); setNota(''); if (d) { azioni.chatConBozza(m.id, d); apriChatApp(m.id, d); alOspite({ t: 'controllo', id: m.id, di: 'agente' }) } }}>
              <input aria-label="Cosa hai cambiato" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Cosa hai cambiato? (facoltativo)" autoComplete="off"
                className="min-h-11 rounded-capsula border border-bordo-forte bg-vetro-2 px-4 text-base" />
              <Pulsante type="submit" tono="primario">Restituisci a {m.nome}</Pulsante>
            </form>
          ) : st && ['lavora', 'pensa', 'revisione', 'bloccato', 'attende'].includes(st.stato) && (
            <Pulsante onClick={() => { suona('tocco'); azioni.prendiControllo(m.id); alOspite({ t: 'controllo', id: m.id, di: 'utente' }) }}>Prendi il controllo</Pulsante>
          )}
          {(storie[m.id]?.length ?? 0) > 0
            ? <ul className="m-0 flex list-none flex-col gap-0.5 p-0" aria-label="Ultimi fatti">{storie[m.id].slice(-3).reverse().map((x) => <li key={x.id} className="text-nota text-testo-2">{x.titolo}{x.dettaglio ? ` · ${x.dettaglio}` : ''}</li>)}</ul>
            : <p className="m-0 text-nota text-testo-2">Nell’Ufficio 3D il suo tablet si apre e mostra il lavoro vero; senza lavoro non c’è niente da vedere.</p>}
        </div>
      )}
      {aperto === 'missione' && (missione ?? (
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); const d = testo.trim(); if (!d) return; azioni.chatConBozza(m.id, `Missione: ${d}`); setTesto(''); apriChatApp(m.id, `Missione: ${d}`) }}>
          <input autoFocus aria-label="Missione" value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Cosa deve fare?" autoComplete="off"
            className="min-h-11 rounded-capsula border border-bordo-forte bg-vetro-2 px-4 text-base" />
          <Pulsante type="submit" tono="primario" disabled={!testo.trim()}>Prepara la missione</Pulsante>
          <p className="m-0 text-nota text-testo-2">Il testo va nella chat: lo invii tu.</p>
        </form>
      ))}
      {aperto === 'collabora' && (
        <div className="flex flex-col gap-2">
          <p className="m-0 text-base text-testo-2">Chi vuoi coinvolgere?</p>
          {altri.length === 0 && <p className="m-0 text-base text-testo-2">Non c’è un altro MONOS.</p>}
          <div className="flex flex-wrap justify-center gap-2">
            {altri.map((x) => (
              <button key={x.id} type="button" aria-label={`Coinvolgi ${x.nome}`} aria-pressed={scelto === x.id} title={x.nome} onClick={() => { suona('tocco'); setScelto(x.id); setCollab(null) }}
                className={`${scelto === x.id ? 'vetro-piano ring-2 ring-accento' : 'vetro'} cursor-pointer rounded-pieno p-1 transition-transform hover:scale-105`}><Avatar m={x} dim={40} vivo={false} /></button>
            ))}
          </div>
          {scelto && (() => {
            const x = altri.find((y) => y.id === scelto); if (!x) return null
            return (
              <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void lancia(x) }}>
                <input aria-label={`Cosa fate insieme a ${x.nome}`} value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Cosa fate insieme?" autoComplete="off"
                  className="min-h-11 rounded-capsula border border-bordo-forte bg-vetro-2 px-4 text-base" />
                {collab?.fase === 'corso'
                  ? <Pulsante onClick={() => stopCollab.current?.abort()}>Interrompi</Pulsante>
                  : <Pulsante type="submit" tono="primario" disabled={!testo.trim()}>Chiedi a {x.nome}</Pulsante>}
              </form>
            )
          })()}
          {collab && <p role="status" className={`m-0 line-clamp-4 text-nota ${collab.fase === 'errore' ? 'text-errore' : 'text-testo-2'}`}>{collab.fase === 'ok' ? `${altri.find((y) => y.id === scelto)?.nome ?? 'Il collega'}: ${collab.testo}` : collab.testo}</p>}
          {collab?.fase === 'ok' && <Pulsante onClick={() => apriChatApp(m.id, '')}>Apri la chat</Pulsante>}
        </div>
      )}
      </div>
    </div>
  )

  return (
    <div role="dialog" aria-label={`${m.nome}`} data-nativo-interattivo className={`pointer-events-auto flex ${sotto ? 'flex-col' : 'flex-col-reverse'} items-center gap-1`}>
      {gruppo}
      {pannello}
    </div>
  )
}

/** Dopo aver preparato un messaggio: se la bolla è fuori dall'app (desktop, Ufficio), porta in primo piano l'app. */
function apriChatApp(id: string, bozza: string) {
  try { localStorage.setItem('mono.apri.chat', JSON.stringify({ id, bozza, ts: Date.now() })) } catch { /* archivio non disponibile */ }
  if (inGuscio()) inviaNativo({ t: 'apri' })
}

/** La pagina della sola bolla (`?overlay=bolla&id=…`): è quella che l'Ufficio 3D incorpora quando si clicca un MONOS. */
export function BollaPagina() {
  const { monos } = useStato()
  const id = new URLSearchParams(location.search).get('id')
  const m = monos.find((x) => x.id === id) ?? monos[0]
  if (!m) return <p className="m-4 text-base">Nessun MONOS.</p>
  return (
    <div className="flex min-h-dvh items-end justify-center p-2">
      <BollaMonos m={m} compatta iniziale={null} onChiudi={() => alOspite({ t: 'chiudi' })} />
    </div>
  )
}
