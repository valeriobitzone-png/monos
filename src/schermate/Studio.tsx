import { useEffect, useRef, useState } from 'react'
import { useStato, azioni } from '../stato.ts'
import { Campo, Menu } from '../ui/Campo.tsx'
import { useStudio, studio } from '../dati/studioStato.ts'
import { tipoDaNome, richiestaPer, MAX_BYTE, type Artefatto } from '../lib/studio.ts'
import { Titolo } from '../ui/Titolo.tsx'
import { Pulsante, Vuoto, Errore, fa } from '../ui/Base.tsx'
import { IcoPiu, IcoIndietro, IcoCanvas } from '../ui/Icone.tsx'
import { suona } from '../lib/suoni.ts'
import { Laboratorio } from '../lab/Laboratorio.tsx'
import { Componenti } from '../atlas/Componenti.tsx'


function leggiFile(f: File): Promise<{ nome: string; tipo: Artefatto['tipo']; contenuto: string } | string> {
  return new Promise((ok) => {
    if (f.size > MAX_BYTE) { ok(`«${f.name}» è troppo grande (massimo ${Math.round(MAX_BYTE / 1_000_000 * 10) / 10} MB).`); return }
    const tipo = tipoDaNome(f.name, f.type)
    const r = new FileReader()
    r.onerror = () => ok(`Non riesco a leggere «${f.name}».`)
    r.onload = () => ok({ nome: f.name, tipo, contenuto: String(r.result ?? '') })
    if (tipo === 'immagine') r.readAsDataURL(f); else r.readAsText(f)
  })
}

function Editor({ a, schermoIntero, onSchermo }: { a: Artefatto; schermoIntero: boolean; onSchermo: () => void }) {
  const { monos, adesso } = useStato()
  const [testo, setTesto] = useState(a.contenuto)
  const [versioni, setVersioni] = useState(false)
  const [chi, setChi] = useState(monos[0]?.id ?? '')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => { setTesto(a.contenuto) }, [a.id, a.contenuto])
  useEffect(() => () => clearTimeout(timer.current), [])
  function scrivi(v: string) {
    setTesto(v); clearTimeout(timer.current)
    timer.current = setTimeout(() => studio.scrivi(a.id, v), 700)
  }
  const destinatario = monos.find((m) => m.id === chi) ?? monos[0]

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Pulsante tono="testo" aria-label="Torna all’elenco" className="lg:hidden" onClick={() => studio.apri(null)}><IcoIndietro /></Pulsante>
        <Campo aria-label="Nome" className="min-w-0 flex-1 font-semibold" value={a.nome} maxLength={120} onChange={(e) => studio.rinomina(a.id, e.target.value)} />
        <Pulsante tono="testo" onClick={onSchermo} aria-pressed={schermoIntero}>{schermoIntero ? 'Esci' : 'Schermo intero'}</Pulsante>
      </div>

      {a.tipo === 'immagine'
        ? <div className="vetro flex min-h-0 flex-1 items-center justify-center overflow-auto rounded-m p-3"><img src={a.contenuto} alt={a.nome} className="max-h-full max-w-full rounded-s object-contain" /></div>
        : <textarea aria-label="Contenuto" value={testo} onChange={(e) => scrivi(e.target.value)} spellCheck={a.tipo === 'documento'}
            className={`min-h-64 flex-1 resize-none rounded-m border border-bordo-forte bg-vetro-2 p-4 text-corpo leading-relaxed ${a.tipo === 'codice' ? 'font-mono text-base' : ''}`} />}

      <div className="flex flex-wrap items-center gap-2">
        {monos.length === 0
          ? <Pulsante onClick={() => azioni.apriEditor('nuovo')}>Crea un MONOS per lavorarci insieme</Pulsante>
          : <>
              {monos.length > 1 && (
                <Menu etichetta="Chiedi a" valore={destinatario?.id ?? monos[0].id} onCambia={setChi} opzioni={monos.map((m) => ({ id: m.id, nome: m.nome }))} />
              )}
              <Pulsante tono="primario" onClick={() => { suona('tocco'); if (destinatario) azioni.chatConBozza(destinatario.id, richiestaPer({ ...a, contenuto: testo })) }}>
                Chiedi a {destinatario?.nome}
              </Pulsante>
            </>}
        {a.tipo !== 'immagine' && (
          <Pulsante tono="testo" onClick={() => setVersioni((v) => !v)} aria-expanded={versioni} disabled={a.versioni.length === 0}>
            Versioni{a.versioni.length ? ` · ${a.versioni.length}` : ''}
          </Pulsante>
        )}
        <span className="ml-auto text-nota text-testo-2">Salvato {fa(a.aggiornato, adesso)}</span>
      </div>

      {versioni && a.versioni.length > 0 && (
        <ul className="vetro m-0 flex list-none flex-col divide-y divide-linea rounded-m p-0">
          {a.versioni.map((v) => (
            <li key={v.quando} className="flex items-center gap-3 px-4 py-2">
              <span className="min-w-0 flex-1 truncate text-base text-testo-2">{fa(v.quando, adesso)} · {v.testo.slice(0, 60).replace(/\s+/g, ' ') || '(vuota)'}</span>
              <Pulsante tono="testo" onClick={() => { suona('tocco'); studio.torna(a.id, v.quando) }}>Ripristina</Pulsante>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function Studio() {
  const [vista, setVista] = useState<'lab' | 'doc' | 'atlas'>('lab')
  return (
    <div data-studio className="flex min-h-0 flex-1 flex-col gap-4">
      <Titolo sotto="Un tavolo che proietta il modello 3D. Lo guardi, lo scomponi, lo chiedi al braccio.">Studio</Titolo>
      <div className="flex gap-2" role="group" aria-label="Vista dello Studio">
        <Pulsante aria-pressed={vista === 'lab'} tono={vista === 'lab' ? 'primario' : 'secondario'} onClick={() => setVista('lab')}>Laboratorio 3D</Pulsante>
        <Pulsante aria-pressed={vista === 'doc'} tono={vista === 'doc' ? 'primario' : 'secondario'} onClick={() => setVista('doc')}>Documenti e file</Pulsante>
        <Pulsante aria-pressed={vista === 'atlas'} tono={vista === 'atlas' ? 'primario' : 'secondario'} onClick={() => setVista('atlas')}>Componenti</Pulsante>
      </div>
      {vista === 'lab' ? <Laboratorio /> : vista === 'doc' ? <Documenti /> : <Componenti />}
    </div>
  )
}

function Documenti() {
  const { lista, aperto, errore } = useStudio()
  const { adesso } = useStato()
  const [msg, setMsg] = useState('')
  const [intero, setIntero] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const a = lista.find((x) => x.id === aperto)

  useEffect(() => { if (!a) setIntero(false) }, [a])
  useEffect(() => {
    if (!intero) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setIntero(false) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [intero])

  async function importa(files: FileList | null) {
    if (!files?.length) return
    const problemi: string[] = []
    let ultimo = ''
    for (const f of Array.from(files)) {
      const r = await leggiFile(f)
      if (typeof r === 'string') problemi.push(r); else ultimo = studio.nuovo(r.nome, r.tipo, r.contenuto)
    }
    if (ultimo) suona('consenso')
    setMsg(problemi.join(' '))
    if (file.current) file.current.value = ''
  }

  const elenco = (
    <div className="flex min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Pulsante tono="primario" className="inline-flex items-center gap-1" onClick={() => { suona('tocco'); studio.nuovo('Nuovo documento', 'documento') }}><IcoPiu />Nuovo</Pulsante>
        <Pulsante onClick={() => file.current?.click()}>Importa</Pulsante>
        <input ref={file} type="file" multiple hidden accept="image/*,.txt,.md,.json,.csv,.html,.css,.js,.jsx,.ts,.tsx,.py,.swift,.sh,.sql,.yml,.yaml,.toml" onChange={(e) => void importa(e.target.files)} />
      </div>
      {lista.length === 0
        ? <Vuoto titolo="Ancora niente qui" testo="Crea un documento o importa un file: lo apri, lo modifichi e lo chiedi a un MONOS." />
        : (
          <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label="Artefatti">
            {lista.map((x) => (
              <li key={x.id} className="flex items-center gap-1">
                <button type="button" aria-current={x.id === aperto ? 'true' : undefined} onClick={() => { suona('tocco'); studio.apri(x.id) }}
                  className={`flex min-h-11 min-w-0 flex-1 cursor-pointer flex-col items-start justify-center rounded-s px-3 py-1.5 text-left transition-colors ${x.id === aperto ? 'vetro-piano bg-vetro-2' : 'hover:bg-vetro'}`}>
                  <span className="w-full truncate text-corpo font-semibold">{x.nome}</span>
                  <span className="text-nota text-testo-2">{x.tipo === 'immagine' ? 'Immagine' : x.tipo === 'codice' ? 'Codice' : 'Documento'} · {fa(x.aggiornato, adesso)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
    </div>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      {(errore || msg) && <Errore titolo="Attenzione" testo={errore || msg} azione={<Pulsante onClick={() => { studio.chiudiErrore(); setMsg('') }}>Chiudi</Pulsante>} />}
      <div className={intero ? 'vetro fixed inset-3 z-30 flex flex-col rounded-m p-4' : 'grid min-h-0 flex-1 gap-4 lg:grid-cols-[260px_1fr]'}>
        {!intero && <div className={a ? 'hidden lg:block' : ''}>{elenco}</div>}
        <div className={`min-h-0 flex-col ${intero ? 'flex flex-1' : a ? 'flex' : 'hidden lg:flex'}`}>
          {a
            ? <Editor key={a.id} a={a} schermoIntero={intero} onSchermo={() => setIntero((v) => !v)} />
            : <Vuoto titolo="Scegli un artefatto" testo="Aprilo dall’elenco per lavorarci." azione={<span className="text-testo-2"><IcoCanvas /></span>} />}
        </div>
      </div>
    </div>
  )
}
