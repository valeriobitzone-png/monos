import { useStato, azioni } from '../stato.ts'
import { useInbox } from '../dati/useInbox.ts'
import { useStudio, studio } from '../dati/studioStato.ts'
import { daFare } from '../lib/inbox.ts'
import { nomeDaId } from '../lib/ufficio.ts'
import { Avatar } from './Avatar.tsx'
import { Pillola, fa } from './Base.tsx'
import { suona } from '../lib/suoni.ts'

function Blocco({ titolo, children }: { titolo: string; children: React.ReactNode }) {
  return <section className="flex flex-col gap-2"><h2 className="m-0 text-base font-semibold text-testo-2">{titolo}</h2>{children}</section>
}

/** Colonna di contesto (desktop, a scelta): chi sta lavorando, cosa aspetta te, da dove riprendere. Solo fatti. */
export function Contesto() {
  const { monos, chat, agenti, adesso } = useStato()
  const { lista } = useStudio()
  const attesa = daFare(useInbox())
  const attivo = monos.find((m) => m.id === chat?.monosId)
  const nome = (id: string) => monos.find((m) => m.id === id)?.nome ?? nomeDaId(id)
  const lavorano = Object.entries(agenti).filter(([, a]) => a.stato === 'lavora')
  const ultimo = lista[0]
  return (
    <aside className="vetro hidden w-72 shrink-0 flex-col gap-5 overflow-y-auto rounded-m p-4 xl:flex" aria-label="Contesto">
      <Blocco titolo="MONOS attivo">
        {attivo
          ? <div className="flex items-center gap-3"><Avatar m={attivo} dim={44} /><span className="flex min-w-0 flex-col"><span className="truncate text-corpo font-semibold">{attivo.nome}</span><span className="text-base text-testo-2">{agenti[attivo.id]?.stato === 'lavora' ? 'Sta rispondendo' : agenti[attivo.id]?.stato === 'errore' ? 'Fermo' : 'Disponibile'}</span></span></div>
          : <p className="m-0 text-base text-testo-2">Apri una chat per vederlo qui.</p>}
      </Blocco>
      <Blocco titolo="In esecuzione">
        {lavorano.length === 0 ? <p className="m-0 text-base text-testo-2">Niente in corso.</p>
          : <ul className="m-0 flex list-none flex-col gap-2 p-0">{lavorano.map(([id, a]) => <li key={id} className="flex flex-col gap-0.5"><span className="text-corpo font-semibold">{nome(id)}</span><span className="text-base text-testo-2">{a.compito || 'Al lavoro'}</span></li>)}</ul>}
      </Blocco>
      <Blocco titolo="Da esaminare">
        <button type="button" onClick={() => { suona('tocco'); azioni.vai('approvazioni') }} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-s text-left transition-colors hover:bg-vetro-2">
          {attesa > 0 ? <Pillola segno="attesa">{attesa} da te</Pillola> : <span className="text-base text-testo-2">Niente aspetta te.</span>}
        </button>
      </Blocco>
      <Blocco titolo="Studio">
        {ultimo
          ? <button type="button" onClick={() => { suona('tocco'); azioni.vai('studio'); studio.apri(ultimo.id) }} className="flex min-h-11 cursor-pointer flex-col items-start justify-center rounded-s text-left transition-colors hover:bg-vetro-2">
              <span className="text-corpo font-semibold">{ultimo.nome}</span><span className="text-base text-testo-2">Riprendi · {fa(ultimo.aggiornato, adesso)}</span>
            </button>
          : <p className="m-0 text-base text-testo-2">Nessun file ancora.</p>}
      </Blocco>
    </aside>
  )
}
