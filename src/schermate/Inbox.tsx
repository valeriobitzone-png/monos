import { useState } from 'react'
import { useStato, azioni } from '../stato.ts'
import { useInbox } from '../dati/useInbox.ts'
import { CATEGORIE_INBOX, type CategoriaInbox, type VoceInbox } from '../lib/inbox.ts'
import { Pillola, Vuoto, minutiA } from '../ui/Base.tsx'
import { Titolo } from '../ui/Titolo.tsx'
import { Scelta } from '../ui/Scelta.tsx'
import { Entra } from '../ui/effetti/Entra.tsx'
import { L } from '../lessico.ts'
import { suona } from '../lib/suoni.ts'

type Filtro = 'tutto' | CategoriaInbox

function apri(v: VoceInbox) {
  suona('tocco')
  if (v.vai.tipo === 'richiesta') azioni.apriRichiesta(v.vai.id)
  else if (v.vai.tipo === 'chat') azioni.apriChat(v.vai.monosId)
  else azioni.vai('impostazioni')
}

export function Inbox() {
  const { adesso } = useStato()
  const voci = useInbox()
  const [filtro, setFiltro] = useState<Filtro>('tutto')
  const conta = (c: CategoriaInbox) => voci.filter((v) => v.categoria === c).length
  const mostrate = filtro === 'tutto' ? voci : voci.filter((v) => v.categoria === filtro)
  const cat = CATEGORIE_INBOX.find((c) => c.id === filtro)
  const nomeCat = (c: CategoriaInbox) => CATEGORIE_INBOX.find((x) => x.id === c)?.nome ?? c

  return (
    <div className="flex flex-col gap-6">
      <Titolo sotto="Tutto ciò che aspetta te, in un posto solo.">Inbox</Titolo>
      <div className="overflow-x-auto">
        <Scelta<Filtro> etichetta="Categoria" valore={filtro} onCambia={setFiltro}
          opzioni={[{ id: 'tutto', nome: `Tutto${voci.length ? ` · ${voci.length}` : ''}` }, ...CATEGORIE_INBOX.map((c) => ({ id: c.id, nome: conta(c.id) ? `${c.nome} · ${conta(c.id)}` : c.nome }))]} />
      </div>
      {mostrate.length === 0 ? (
        <Vuoto titolo={filtro === 'tutto' ? 'Tutto a posto' : `Niente in ${nomeCat(filtro)}`} testo={cat?.vuoto ?? 'Quando serve qualcosa da te, lo trovi qui.'} />
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {mostrate.map((v, i) => (
            <li key={v.id}>
              <Entra i={i}>
                <button type="button" onClick={() => apri(v)}
                  className="vetro flex w-full cursor-pointer flex-col items-start gap-1 rounded-m p-4 text-left transition-colors hover:bg-vetro-2">
                  <span className="flex flex-wrap items-center gap-2">
                    <Pillola segno={v.categoria === 'blocchi' || v.categoria === 'avvisi' ? 'attesa' : 'viva'}>{nomeCat(v.categoria)}</Pillola>
                    {v.esempio && <Pillola segno="esempio">{L.esempio}</Pillola>}
                  </span>
                  <span className="text-corpo font-semibold">{v.titolo}</span>
                  <span className="text-base text-testo-2">{v.dettaglio}</span>
                  {v.categoria === 'approvazioni' && v.quando && <span className="text-nota text-testo-2">{minutiA(v.quando, adesso)}</span>}
                </button>
              </Entra>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
