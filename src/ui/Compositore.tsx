import { useEffect, useRef, useState } from 'react'
import { Pulsante } from './Base.tsx'
import { IcoInvia, IcoMic, IcoClip, IcoCamera, IcoPiu, IcoFaccia, IcoGalleria, IcoPlug, IcoSkill } from './Icone.tsx'
import { FoglioBasso, SelettoreEmoji } from './Emoji.tsx'
import { FasciaLavoro } from './effetti/FasciaLavoro.tsx'
import { InviaMetallo } from './effetti/InviaMetallo.tsx'
import { MiniaturaFoto } from './effetti/MiniaturaFoto.tsx'
import { Goccia, GocciaVoce } from './effetti/Goccia.tsx'
import { profiloDi } from '../dna/catalogo.ts'
import { azioni } from '../stato.ts'
import type { Monos } from '../monos.ts'
import { leggiAllegato, componi, haDettatura, nuovaDettatura, type Allegato } from '../lib/allegati.ts'
import { suona } from '../lib/suoni.ts'

/** Il campo di scrittura della chat: testo, file, foto, voce. Leggero: i comandi extra sono piccole icone accanto al campo. */
export function Compositore({ m, collegato, inCorso, bozza, onInvia, onFerma, onProblema }: {
  m: Monos; collegato: boolean; inCorso: boolean; bozza: string
  onInvia: (m: { testo: string; immagine?: string; dettato: boolean }) => void
  onFerma: () => void
  onProblema: (t: string) => void
}) {
  const [testo, setTesto] = useState('')
  const [allegati, setAllegati] = useState<Allegato[]>([])
  const [ascolta, setAscolta] = useState(false)
  const dettato = useRef(false)
  const rec = useRef<ReturnType<typeof nuovaDettatura>>(null)
  const file = useRef<HTMLInputElement>(null)
  const foto = useRef<HTMLInputElement>(null)
  const galleria = useRef<HTMLInputElement>(null)
  const [pannello, setPannello] = useState<null | 'piu' | 'connettori' | 'skill' | 'emoji'>(null)
  const campo = useRef<HTMLTextAreaElement>(null)
  const profilo = profiloDi(m.profilo)
  const skill = profilo?.capacita.filter((c) => c.tipo === 'skill') ?? []
  const connettori = profilo?.capacita.filter((c) => c.tipo === 'mcp' || c.tipo === 'tool') ?? []
  const voce = typeof window !== 'undefined' && haDettatura()

  useEffect(() => { if (bozza) setTesto(bozza) }, [bozza])
  useEffect(() => () => rec.current?.stop(), [])

  async function aggiungi(files: FileList | null) {
    if (!files?.length) return
    const ok: Allegato[] = []
    for (const f of Array.from(files)) { const r = await leggiAllegato(f); if (typeof r === 'string') onProblema(r); else ok.push(r) }
    if (ok.length) setAllegati((a) => [...a, ...ok].slice(0, 6))
    if (file.current) file.current.value = ''
    if (foto.current) foto.current.value = ''
    if (galleria.current) galleria.current.value = ''
  }

  /** Mette un pezzo di testo nel campo, dove sta il cursore. */
  function inserisci(pezzo: string) {
    const el = campo.current
    const a = el?.selectionStart ?? testo.length, b = el?.selectionEnd ?? testo.length
    dettato.current = false
    setTesto((t) => t.slice(0, a) + pezzo + t.slice(b))
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(a + pezzo.length, a + pezzo.length) })
  }

  function microfono() {
    if (ascolta) { rec.current?.stop(); return }
    const r = nuovaDettatura()
    if (!r) { onProblema('La dettatura non è disponibile in questo browser. Su telefono usa il microfono della tastiera.'); return }
    rec.current = r; dettato.current = true
    const prima = testo ? `${testo} ` : ''
    r.onresult = (e) => { let t = ''; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; setTesto(prima + t) }
    r.onerror = (e) => { setAscolta(false); onProblema(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Il microfono non è consentito. Si abilita nelle impostazioni del sistema.' : 'La dettatura si è fermata.') }
    r.onend = () => setAscolta(false)
    suona('tocco'); setAscolta(true)
    try { r.start() } catch { setAscolta(false) }
  }

  function invia() {
    const c = componi(testo, allegati)
    if (!c.testo || inCorso || !collegato) return
    rec.current?.stop()
    onInvia({ ...c, dettato: dettato.current })
    setTesto(''); setAllegati([]); dettato.current = false
  }

  const icona = 'flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-s text-testo-2 transition-colors hover:bg-vetro disabled:cursor-default disabled:opacity-50'
  return (
    <form onSubmit={(e) => { e.preventDefault(); invia() }} className="flex flex-col gap-2">
      {allegati.length > 0 && (
        <ul className="m-0 list-none p-0" aria-label="Allegati">
         <Goccia unite={allegati.length > 1}>
          {allegati.map((a, i) => (
            <GocciaVoce key={i}>
            <li className="vetro flex items-center gap-2 rounded-capsula py-1 pl-3 pr-1 text-base">
              {a.tipo === 'immagine' && <MiniaturaFoto src={a.contenuto} nome={a.nome} />}
              <span className="max-w-40 truncate">{a.nome}</span>
              <button type="button" aria-label={`Togli ${a.nome}`} onClick={() => setAllegati((x) => x.filter((_, j) => j !== i))} className="flex min-h-8 min-w-8 cursor-pointer items-center justify-center rounded-capsula text-testo-2 hover:bg-vetro-2">×</button>
            </li>
            </GocciaVoce>
          ))}
         </Goccia>
        </ul>
      )}
      <div className="flex items-end gap-1">
        <button type="button" className={icona} aria-label="Aggiungi: foto, file, connettori, skill" title="Aggiungi" aria-haspopup="dialog" disabled={!collegato} onClick={() => setPannello('piu')}><IcoPiu /></button>
        <input ref={file} type="file" multiple hidden accept="image/*,.txt,.md,.json,.csv,.html,.css,.js,.jsx,.ts,.tsx,.py,.swift,.sh,.sql,.yml,.yaml,.toml" onChange={(e) => void aggiungi(e.target.files)} />
        <input ref={foto} type="file" hidden accept="image/*" capture="environment" onChange={(e) => void aggiungi(e.target.files)} />
        <input ref={galleria} type="file" hidden accept="image/*" multiple onChange={(e) => void aggiungi(e.target.files)} />
        <label className="sr-only" htmlFor="messaggio">Messaggio</label>
        <FasciaLavoro lavora={inCorso}>
        <textarea id="messaggio" ref={campo} rows={1} value={testo} disabled={!collegato} onChange={(e) => { dettato.current = false; setTesto(e.target.value) }}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); invia() } }}
          placeholder={collegato ? 'Scrivi' : 'Collega questo MONOS'}
          className="block min-h-11 w-full min-w-0 resize-none rounded-s border border-bordo-forte bg-vetro-2 px-4 py-2.5 text-corpo disabled:text-testo-2" />
        </FasciaLavoro>
        <button type="button" className={icona} aria-label="Emoji e faccine dei MONOS" title="Emoji" disabled={!collegato} onClick={() => setPannello('emoji')}><IcoFaccia /></button>
        <button type="button" className={`${icona} ${ascolta ? 'bg-vetro-2 text-lilla' : ''}`} aria-label={ascolta ? 'Smetti di ascoltare' : 'Detta con il microfono'} aria-pressed={ascolta} title={voce ? (ascolta ? 'Ascolto…' : 'Detta') : 'Dettatura non disponibile qui'} disabled={!collegato} onClick={microfono}><IcoMic /></button>
        {inCorso
          ? <Pulsante type="button" onClick={onFerma}>Ferma</Pulsante>
          : (
            <InviaMetallo pronto={collegato && (!!testo.trim() || allegati.length > 0)}>
              <Pulsante type="submit" tono="primario" disabled={!collegato || (!testo.trim() && allegati.length === 0)} aria-label="Invia"><IcoInvia /></Pulsante>
            </InviaMetallo>
          )}
      </div>
      {pannello === 'piu' && (
        <FoglioBasso titolo="Aggiungi" onChiudi={() => setPannello(null)}>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {[
              { ico: <IcoCamera />, nome: 'Scatta una foto', f: () => { setPannello(null); foto.current?.click() } },
              { ico: <IcoGalleria />, nome: 'Scegli dalla galleria', f: () => { setPannello(null); galleria.current?.click() } },
              { ico: <IcoClip />, nome: 'Allega un file', f: () => { setPannello(null); file.current?.click() } },
              { ico: <IcoPlug />, nome: 'Connettori', f: () => setPannello('connettori') },
              { ico: <IcoSkill />, nome: 'Skill', f: () => setPannello('skill') },
            ].map((v) => (
              <li key={v.nome}><button type="button" onClick={v.f} className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-s bg-transparent px-3 text-left text-corpo hover:bg-vetro-2">{v.ico}{v.nome}</button></li>
            ))}
          </ul>
        </FoglioBasso>
      )}
      {(pannello === 'connettori' || pannello === 'skill') && (() => {
        const lista = pannello === 'skill' ? skill : connettori
        const nome = pannello === 'skill' ? 'Skill' : 'Connettori'
        return (
          <FoglioBasso titolo={`${nome} di ${m.nome}`} onChiudi={() => setPannello(null)}>
            {lista.length === 0 ? (
              <>
                <p className="m-0 text-base text-testo-2">{profilo ? `Il profilo ${profilo.nome} non ne indica.` : `${m.nome} non ha ancora un profilo.`} Si scelgono in Competenze.</p>
                <Pulsante type="button" tono="primario" onClick={() => { setPannello(null); azioni.apriEditor(m.id) }}>Apri Competenze</Pulsante>
              </>
            ) : (
              <>
                <p className="m-0 text-base text-testo-2">Li chiedi al MONOS nel messaggio: funziona solo se li ha davvero.</p>
                <ul className="m-0 flex list-none flex-col gap-1 p-0">
                  {lista.map((c) => (
                    <li key={c.id}><button type="button" className="flex min-h-12 w-full cursor-pointer flex-col items-start justify-center rounded-s bg-transparent px-3 text-left hover:bg-vetro-2"
                      onClick={() => { inserisci(pannello === 'skill' ? `Usa la skill «${c.nome}»: ` : `Usa il connettore «${c.nome}»: `); setPannello(null) }}>
                      <span className="text-corpo font-semibold">{c.nome}</span>{c.nota && <span className="text-nota text-testo-2">{c.nota}</span>}
                    </button></li>
                  ))}
                </ul>
              </>
            )}
          </FoglioBasso>
        )
      })()}
      {pannello === 'emoji' && (
        <FoglioBasso titolo="Emoji" onChiudi={() => setPannello(null)}>
          <SelettoreEmoji onScegli={(e) => inserisci(e)} />
        </FoglioBasso>
      )}
    </form>
  )
}
