import { lazy, Suspense, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useStato, azioni, applicaTema, leggiStato } from './stato.ts'
import { SEZIONI, SEZIONI_TEL, type Sezione } from './lessico.ts'
import { Oggi } from './schermate/Oggi.tsx'
import { Chat } from './schermate/Chat.tsx'
import { Progetti } from './schermate/Progetti.tsx'
import { Libreria } from './schermate/Libreria.tsx'
const Studio = lazy(() => import('./schermate/Studio.tsx').then((m) => ({ default: m.Studio })))
import { Altro } from './schermate/Altro.tsx'
import { Inbox } from './schermate/Inbox.tsx'
import { useInbox } from './dati/useInbox.ts'
import { daFare } from './lib/inbox.ts'
const Impostazioni = lazy(() => import('./schermate/Impostazioni.tsx').then((m) => ({ default: m.Impostazioni })))
const ApprovaFoglio = lazy(() => import('./schermate/ApprovaFoglio.tsx').then((m) => ({ default: m.ApprovaFoglio })))
const EditorBraccio = lazy(() => import('./schermate/EditorBraccio.tsx').then((m) => ({ default: m.EditorBraccio })))
const VisoreStorie = lazy(() => import('./ui/VisoreStorie.tsx').then((m) => ({ default: m.VisoreStorie })))
const EditorMonos = lazy(() => import('./schermate/EditorMonos.tsx').then((m) => ({ default: m.EditorMonos })))
import { Logo, LogoM } from './ui/Logo.tsx'
import { AperturaLogo, aperturaDovuta } from './ui/Apertura.tsx'
import { avviaMusica, fermaMusica, sfumaMusica } from './lib/musica.ts'
import { avviaAscolto, fermaAscolto } from './lib/ritmoAscolto.ts'
import { inizialeNome, pulisciNome } from './lib/utente.ts'
const PrimoNome = lazy(() => import('./ui/PrimoNome.tsx').then((m) => ({ default: m.PrimoNome })))
import { PortaUfficio } from './ui/PortaUfficio.tsx'
import { Ricerca } from './ui/Ricerca.tsx'
import { Suggerimento } from './ui/Suggerimento.tsx'
import { TooltipProvider } from './ui/shadcn/tooltip.tsx'
const Toaster = lazy(() => import('./ui/shadcn/sonner.tsx').then((m) => ({ default: m.Toaster })))
import { Contesto } from './ui/Contesto.tsx'
import { AvatarStorie } from './ui/AvatarStorie.tsx'
import { IcoPiu, IcoOggi, IcoChat, IcoProgetti, IcoLibreria, IcoStudio, IcoApprova, IcoImpost, IcoAltro, IcoRiduci, IcoSuonoOn, IcoSuonoOff, IcoCampana, IcoPannello } from './ui/Icone.tsx'
import { suona } from './lib/suoni.ts'
import { loginInCorso, chiudiLogin, salvaChiave } from './lib/chiavi.ts'
import { salvaNelVault, ascoltaVault, vociVault } from './lib/vault.ts'
import { migraChiavi } from './lib/migraVault.ts'
import { scambiaCodice } from './lib/provider.ts'
import { normalizza as normalizzaMonos } from './monos.ts'

const ICONE: Record<Sezione, () => ReactNode> = {
  oggi: IcoOggi, chat: IcoChat, progetti: IcoProgetti, libreria: IcoLibreria, studio: IcoStudio, approvazioni: IcoApprova, impostazioni: IcoImpost, altro: IcoAltro,
}

function Voce({ id, nome, attiva, badge, verticale, ridotta = false }: { id: Sezione; nome: string; attiva: boolean; badge: number; verticale: boolean; ridotta?: boolean }) {
  const Ico = ICONE[id]
  return (
    <button type="button" aria-current={attiva ? 'page' : undefined} onClick={() => { suona('tocco'); azioni.vai(id) }}
      aria-label={ridotta ? nome : undefined} title={ridotta ? nome : undefined}
      className={`relative flex min-h-11 cursor-pointer items-center rounded-s font-semibold transition-colors ${verticale ? `gap-3 py-2 text-corpo ${ridotta ? 'justify-center px-0' : 'px-3'}` : 'flex-1 flex-col justify-center gap-0.5 py-1.5 text-nota'} ${attiva ? 'vetro-piano bg-vetro-2 text-testo' : 'text-testo-2 hover:bg-vetro'}`}>
      <Ico />
      {!ridotta && <span>{nome}</span>}
      {id === 'approvazioni' && badge > 0 && (
        <span aria-label={`${badge} in attesa`} className={`rounded-capsula bg-lilla px-1.5 text-nota font-bold text-su-primario ${verticale ? (ridotta ? 'absolute right-1 top-0.5' : 'ml-auto') : 'absolute right-[22%] top-0.5'}`}>{badge}</span>
      )}
    </button>
  )
}

/** «Chat» nella barra: si apre a cascata con i MONOS sotto, ognuno con la sua immagine profilo. */
function VoceChat({ attiva, ridotta }: { attiva: boolean; ridotta: boolean }) {
  const { monos, chat } = useStato()
  return (
    <div className="flex flex-col">
      <Voce id="chat" nome="Chat" attiva={attiva} badge={0} verticale ridotta={ridotta} />
      <div className="cascata" data-aperta={attiva && !ridotta} hidden={ridotta}>
        <div>
          <ul className="m-0 flex list-none flex-col gap-0.5 py-1 pl-4 pr-0" aria-label="MONOS">
            {monos.map((m, i) => (
              <li key={m.id} className={attiva ? 'entra' : ''} style={{ animationDelay: `${i * 50}ms` }}>
                <div onClick={() => { suona('tocco'); azioni.apriChat(m.id) }} className={`flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-s pl-2 transition-colors ${chat?.monosId === m.id ? 'vetro-piano bg-vetro-2 text-testo' : 'text-testo-2 hover:bg-vetro'}`}>
                  <AvatarStorie m={m} dim={28} tabIndex={attiva ? 0 : -1} />
                  <button type="button" tabIndex={attiva ? 0 : -1} aria-current={chat?.monosId === m.id ? 'true' : undefined}
                    onClick={() => { suona('tocco'); azioni.apriChat(m.id) }}
                    className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center rounded-s bg-transparent pr-2 text-left text-base font-semibold text-inherit">
                    <span className="truncate">{m.nome}</span>
                  </button>
                </div>
              </li>
            ))}
            <li>
              <button type="button" tabIndex={attiva ? 0 : -1} onClick={() => azioni.apriEditor('nuovo')}
                className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-s px-2 text-left text-base font-semibold text-testo-2 transition-colors hover:bg-vetro">
                <span className="flex size-7 items-center justify-center"><IcoPiu /></span>Nuovo
              </button>
            </li>
          </ul>
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const { sezione, impostazioni, collegamento, editor, editorBraccio, visoreStorie, richiestaAperta, monos: elencoMonos } = useStato()
  useSyncExternalStore(ascoltaVault, vociVault)   // i pannelli che dipendono dal Vault si aggiornano quando cambia
  useEffect(() => { void migraChiavi(elencoMonos) }, [elencoMonos.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const [apertura, setApertura] = useState(aperturaDovuta)
  // dopo il logo, la prima volta: il MONOS bianco chiede come ti chiami, poi si crea il primo MONOS
  const [faseNome, setFaseNome] = useState(false)
  // il motivo suona sotto la scritta MONO e sfuma appena finisce la scena del logo; dopo resta solo se il sottofondo è acceso (di base no). Non nelle prove automatiche.
  useEffect(() => {
    if (navigator.webdriver || !impostazioni.suoni) { fermaMusica(); return }
    if (apertura) { avviaMusica(impostazioni.volume, 0.7); return }
    if (impostazioni.sottofondo) avviaMusica(impostazioni.volume); else sfumaMusica(1.8)
  }, [apertura, impostazioni.suoni, impostazioni.sottofondo, impostazioni.volume])
  // ritmo della musica intorno: solo se acceso da te; se il permesso è negato si spegne da solo. Mai nelle prove automatiche.
  useEffect(() => {
    if (navigator.webdriver || !impostazioni.ritmo) { fermaAscolto(); return }
    let vivo = true
    void avviaAscolto().then((r) => { if (vivo && !r.ok) azioni.impostazioni({ ritmo: false }) })
    return () => { vivo = false; fermaAscolto() }
  }, [impostazioni.ritmo]) // eslint-disable-line react-hooks/exhaustive-deps
  const inbox = useInbox()
  const attesa = daFare(inbox)

  // ritorno dal login con OpenRouter: si prende la chiave, si salva il MONOS che l'utente stava collegando e si riapre l'editor
  useEffect(() => {
    const l = loginInCorso(location.search)
    if (!l) return
    history.replaceState(null, '', location.pathname)
    chiudiLogin()
    void scambiaCodice(l.codice, l.verificatore).then((r) => {
      if (!r.ok) { void import('sonner').then(({ toast }) => toast.error(r.motivo)); return }
      const [m] = normalizzaMonos([{ ...l.m, id: l.id, collegamento: 'api', servizio: 'openrouter', nome: (l.m.nome as string)?.trim() || 'Nuovo MONOS' }])
      if (!m) return
      azioni.salvaMonos(m)
      void salvaNelVault(m.id, 'openrouter', r.chiave, { etichetta: 'OpenRouter' }).then((v) => { if (!v.ok) salvaChiave(m.id, r.chiave, true) })
      try { sessionStorage.setItem('mono.editor.scheda', 'intelligenza') } catch { /* archivio non disponibile */ }
      azioni.vai('chat'); azioni.apriEditor(m.id)
      void import('sonner').then(({ toast }) => toast.success('OpenRouter collegato. Scegli il modello e salva.'))
    })
  }, [])
  // la bolla di un MONOS, aperta fuori da questa finestra (compagno sul desktop, Ufficio 3D), chiede di aprire la chat o l'editor
  useEffect(() => {
    const k = (e: StorageEvent) => {
      if (!e.newValue || (e.key !== 'mono.apri.chat' && e.key !== 'mono.apri.editor' && e.key !== 'mono.apri.progetto' && e.key !== 'mono.apri.braccio')) return
      try {
        const d = JSON.parse(e.newValue) as { id?: string; bozza?: string; ts?: number }
        if (!d.id || !d.ts || Date.now() - d.ts > 10_000) return
        if (e.key === 'mono.apri.chat') azioni.chatConBozza(d.id, d.bozza ?? ''); else if (e.key === 'mono.apri.progetto') azioni.apriProgetto(d.id); else if (e.key === 'mono.apri.braccio') azioni.apriEditorBraccio(d.id); else azioni.apriEditor(d.id)
      } catch { /* segnale non valido */ }
    }
    window.addEventListener('storage', k); return () => window.removeEventListener('storage', k)
  }, [])
  useEffect(() => { const t = setInterval(() => azioni.aggiornaOra(), 30_000); return () => clearInterval(t) }, [])
  useEffect(() => { document.documentElement.dataset.riduciMovimento = String(impostazioni.riduciMovimento) }, [impostazioni.riduciMovimento])
  useEffect(() => {
    if (impostazioni.tema !== 'auto') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const f = () => applicaTema('auto')
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [impostazioni.tema])

  const schermate: Record<Sezione, ReactNode> = {
    oggi: <Oggi />, chat: <Chat />, progetti: <Progetti />, libreria: <Libreria />, studio: <Studio />,
    approvazioni: <Inbox />, impostazioni: <Impostazioni />, altro: <Altro />,
  }
  const ridotta = impostazioni.barraRidotta
  const AudioIco = impostazioni.suoni ? IcoSuonoOn : IcoSuonoOff
  // sul telefono la barra in basso non ha tutte le voci: Studio, Inbox e Impostazioni stanno sotto «Altro»
  const attivaTel = (id: Sezione) => sezione === id || (id === 'altro' && ['studio', 'approvazioni', 'impostazioni'].includes(sezione))

  return (
    <TooltipProvider delayDuration={400}>
    <div className="flex h-full flex-col lg:flex-row lg:gap-4 lg:p-4">
      <aside className={`vetro barra hidden shrink-0 flex-col gap-1 rounded-m lg:flex ${ridotta ? 'w-[88px] p-3' : 'w-60 p-4'}`} aria-label="Navigazione">
        <div className={`mb-4 flex items-center pt-1 ${ridotta ? 'flex-col justify-center gap-1' : 'justify-between gap-2 pl-3'}`}>
          {!ridotta ? <Logo altezza={34} /> : <LogoM lato={36} />}
          <button type="button" aria-label={ridotta ? 'Allarga la barra' : 'Riduci la barra'} aria-expanded={!ridotta} title={ridotta ? 'Allarga la barra' : 'Riduci la barra'}
            onClick={() => { suona('tocco'); azioni.impostazioni({ barraRidotta: !ridotta }) }}
            className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-s text-testo-2 transition-colors hover:bg-vetro">
            <span className={ridotta ? 'rotate-180' : ''}><IcoRiduci /></span>
          </button>
        </div>
        <nav className="flex flex-col gap-1" aria-label="Sezioni">
          {SEZIONI.map((s) => s.id === 'chat'
            ? <VoceChat key={s.id} attiva={sezione === 'chat'} ridotta={ridotta} />
            : <Voce key={s.id} id={s.id} nome={s.nome} attiva={sezione === s.id} badge={attesa} verticale ridotta={ridotta} />)}
        </nav>
        <div className="mt-auto flex flex-col gap-2 pt-3">
          {pulisciNome(impostazioni.nomeUtente) && (
            <button type="button" onClick={() => { suona('tocco'); azioni.vai('impostazioni') }} title="Il tuo nome: cambialo nelle Impostazioni" aria-label={`${pulisciNome(impostazioni.nomeUtente)}, apri le impostazioni`}
              className={`flex min-h-11 cursor-pointer items-center rounded-s text-left transition-colors hover:bg-vetro ${ridotta ? 'justify-center' : 'gap-3 px-3'}`}>
              <span aria-hidden="true" className="vetro-piano flex size-8 shrink-0 items-center justify-center rounded-pieno text-base font-bold">{inizialeNome(impostazioni.nomeUtente)}</span>
              {!ridotta && <span className="min-w-0 truncate text-base font-semibold">{pulisciNome(impostazioni.nomeUtente)}</span>}
            </button>
          )}
          <PortaUfficio ridotta={ridotta} />
        </div>
      </aside>

      <div className="flex min-h-0 flex-1 flex-col">
        <header className="area-sicura-su flex items-center justify-between px-4 py-2 lg:justify-end lg:gap-1 lg:px-0 lg:pt-0">
          <Logo altezza={26} className="lg:hidden" />
          <div className="flex items-center gap-1">
            <span className="mr-2 hidden items-center gap-2 text-base text-testo-2 lg:flex" role="status">
              <span aria-hidden="true" className={`inline-block size-2 rounded-pieno ${collegamento.stato === 'collegato' ? 'bg-ok' : 'border border-testo-2'}`} />
              {collegamento.stato === 'collegato' ? 'Framework collegato' : 'Framework non collegato'}
            </span>
            <Ricerca />
            <Suggerimento testo="Inbox"><button type="button" aria-label={attesa > 0 ? `Inbox, ${attesa} da te` : 'Inbox'} onClick={() => { suona('tocco'); azioni.vai('approvazioni') }}
              className="relative flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-s text-testo-2 transition-colors hover:bg-vetro">
              <IcoCampana />
              {attesa > 0 && <span aria-hidden="true" className="absolute right-1.5 top-1.5 rounded-capsula bg-lilla px-1.5 text-nota font-bold leading-4 text-su-primario">{attesa}</span>}
            </button></Suggerimento>
            <Suggerimento testo="Contesto"><button type="button" aria-label={impostazioni.colonnaDestra ? 'Chiudi il contesto' : 'Apri il contesto'} aria-pressed={impostazioni.colonnaDestra}
              onClick={() => azioni.impostazioni({ colonnaDestra: !impostazioni.colonnaDestra })}
              className="hidden min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-s text-testo-2 transition-colors hover:bg-vetro xl:flex"><IcoPannello /></button></Suggerimento>
            <Suggerimento testo={impostazioni.suoni ? 'Spegni i suoni' : 'Accendi i suoni'}><button type="button" aria-label={impostazioni.suoni ? 'Spegni i suoni' : 'Accendi i suoni'} aria-pressed={impostazioni.suoni}
              onClick={() => azioni.impostazioni({ suoni: !impostazioni.suoni })}
              className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-s text-testo-2 transition-colors hover:bg-vetro">
              <AudioIco />
            </button></Suggerimento>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className={`mx-auto flex w-full max-w-5xl flex-col p-4 pb-6 lg:px-4 lg:py-2 ${sezione === 'chat' ? 'h-full' : 'min-h-full'}`}><Suspense fallback={null}>{schermate[sezione]}</Suspense></div>
        </main>

        <nav className="vetro area-sicura-giu flex gap-1 rounded-t-m px-2 pt-1 lg:hidden" aria-label="Sezioni">
          {SEZIONI_TEL.map((s) => <Voce key={s.id} id={s.id} nome={s.nome} attiva={attivaTel(s.id)} badge={0} verticale={false} />)}
        </nav>
      </div>

      {impostazioni.colonnaDestra && <Contesto />}

      <Suspense fallback={null}>
        {richiestaAperta && <ApprovaFoglio />}
        {editor !== null && <EditorMonos key={editor} />}
        {visoreStorie !== null && <VisoreStorie />}
        {editorBraccio !== null && <EditorBraccio key={editorBraccio} />}
      </Suspense>
      {apertura && <AperturaLogo onFine={() => {
        setApertura(false)
        const st = leggiStato()
        if (!pulisciNome(st.impostazioni.nomeUtente)) setFaseNome(true)
        else if (st.monos.length === 0) azioni.apriEditor('nuovo')
      }} />}
      {faseNome && <Suspense fallback={null}><PrimoNome onFine={() => { setFaseNome(false); if (leggiStato().monos.length === 0) azioni.apriEditor('nuovo') }} /></Suspense>}
      <Suspense fallback={null}><Toaster position="bottom-center" /></Suspense>
    </div>
    </TooltipProvider>
  )
}
