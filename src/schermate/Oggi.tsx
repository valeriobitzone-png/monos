import { useState } from 'react'
import { useStato, azioni } from '../stato.ts'
import { useInbox } from '../dati/useInbox.ts'
import { useStudio, studio } from '../dati/studioStato.ts'
import { daFare } from '../lib/inbox.ts'
import { Pillola, Vuoto, Pulsante, minutiA, fa } from '../ui/Base.tsx'
import { Titolo } from '../ui/Titolo.tsx'
import { Avatar } from '../ui/Avatar.tsx'
import { AvatarStorie } from '../ui/AvatarStorie.tsx'
import { Entra } from '../ui/effetti/Entra.tsx'
import { IcoInvia } from '../ui/Icone.tsx'
import { L } from '../lessico.ts'
import { suona } from '../lib/suoni.ts'
import { locale } from '../i18n/lingua.ts'
import { useLingua } from '../i18n/useLingua.ts'

function Blocco({ titolo, esempio, children }: { titolo: string; esempio?: boolean; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="m-0 text-titolo font-semibold">{titolo}</h2>
        {esempio && <Pillola segno="esempio">{L.esempio}</Pillola>}
      </div>
      {children}
    </section>
  )
}

/** Il briefing: una frase, solo con numeri veri. */
function frase(attesa: number, lavorano: number): string {
  if (!attesa && !lavorano) return 'Tutto tranquillo: niente aspetta te e nessun MONOS è al lavoro.'
  const a = attesa ? `${attesa} ${attesa === 1 ? 'cosa aspetta' : 'cose aspettano'} te` : 'Niente aspetta te'
  const l = lavorano ? `${lavorano} ${lavorano === 1 ? 'MONOS è' : 'MONOS sono'} al lavoro` : 'nessun MONOS è al lavoro'
  return `${a}, ${l}.`
}

export function Oggi() {
  const { monos, agenti, adesso, registro, progetti, storie } = useStato()
  const voci = useInbox()
  const { lista } = useStudio()
  useLingua()
  const [testo, setTesto] = useState('')
  const d = new Date(adesso).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })
  const attesa = daFare(voci)
  const lavorano = Object.values(agenti).filter((a) => a.stato === 'lavora').length
  const urgenti = voci.filter((v) => v.categoria === 'approvazioni' || v.categoria === 'blocchi').slice(0, 3)
  const fatte = registro.filter((g) => g.id.startsWith('reg-')).slice(0, 3)
  const ultimo = lista[0]
  const primo = monos[0]

  return (
    <div className="flex flex-col gap-8">
      <Titolo sotto={d.charAt(0).toUpperCase() + d.slice(1)}>Oggi</Titolo>
      <p className="m-0 -mt-4 text-corpo text-testo-2">{frase(attesa, lavorano)}</p>

      {monos.some((m) => storie[m.id]?.length) && (
        <ul aria-label="Storie" className="m-0 flex list-none gap-4 overflow-x-auto p-1">
          {monos.filter((m) => storie[m.id]?.length).map((m) => (
            <li key={m.id} className="flex shrink-0 flex-col items-center gap-1">
              <AvatarStorie m={m} dim={60} />
              <span className="max-w-16 truncate text-nota font-semibold">{m.nome}</span>
            </li>
          ))}
        </ul>
      )}

      {primo ? (
        <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); const t = testo.trim(); if (t) { suona('tocco'); azioni.chatConBozza(primo.id, t) } }}>
          <Avatar m={primo} dim={44} />
          <label className="sr-only" htmlFor="scrivi-oggi">Scrivi a {primo.nome}</label>
          <input id="scrivi-oggi" value={testo} onChange={(e) => setTesto(e.target.value)} placeholder={`Scrivi a ${primo.nome}`} autoComplete="off"
            className="min-h-11 flex-1 rounded-s border border-bordo-forte bg-vetro-2 px-4 text-corpo" />
          <Pulsante type="submit" tono="primario" disabled={!testo.trim()} aria-label="Apri la chat"><IcoInvia /></Pulsante>
        </form>
      ) : (
        <Vuoto titolo="Crea il tuo primo MONOS" testo="Poi gli scrivi da qui." azione={<Pulsante tono="primario" onClick={() => azioni.apriEditor('nuovo')}>Crea</Pulsante>} />
      )}

      {monos.length > 0 && (
        <Blocco titolo="I tuoi MONOS">
          <ul className="m-0 flex list-none flex-wrap gap-3 p-0">
            {monos.map((m, i) => {
              const st = agenti[m.id]?.stato
              return (
                <li key={m.id}>
                  <Entra i={i}>
                    <button type="button" onClick={() => { suona('tocco'); azioni.apriChat(m.id) }} className="vetro flex min-h-14 cursor-pointer items-center gap-3 rounded-m py-2 pl-2 pr-4 text-left transition-colors hover:bg-vetro-2">
                      <Avatar m={m} dim={40} />
                      <span className="flex flex-col"><span className="text-corpo font-semibold">{m.nome}</span><span className="text-nota text-testo-2">{st === 'lavora' ? 'Al lavoro' : st === 'errore' ? 'Fermo' : 'Disponibile'}</span></span>
                    </button>
                  </Entra>
                </li>
              )
            })}
          </ul>
        </Blocco>
      )}

      <Blocco titolo="Aspetta te" esempio={urgenti.some((v) => v.esempio)}>
        {urgenti.length === 0 ? <Vuoto titolo="Niente da fare" testo="Quando serve il tuo consenso o un MONOS si ferma, lo vedi qui." /> : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {urgenti.map((v, i) => (
              <li key={v.id}>
                <Entra i={i}>
                  <button type="button" onClick={() => { suona('tocco'); if (v.vai.tipo === 'richiesta') azioni.apriRichiesta(v.vai.id); else if (v.vai.tipo === 'chat') azioni.apriChat(v.vai.monosId) }}
                    className={`${i === 0 ? 'bordo-luce ' : ''}vetro flex w-full cursor-pointer flex-col items-start gap-1 rounded-m p-4 text-left transition-colors hover:bg-vetro-2`}>
                    <span className="text-corpo font-semibold">{v.titolo}</span>
                    <span className="text-base text-testo-2">{v.dettaglio}{v.categoria === 'approvazioni' && v.quando ? ` · ${minutiA(v.quando, adesso)}` : ''}</span>
                  </button>
                </Entra>
              </li>
            ))}
          </ul>
        )}
        {voci.length > urgenti.length && <div><Pulsante tono="testo" onClick={() => azioni.vai('approvazioni')}>Apri l’Inbox · {voci.length}</Pulsante></div>}
      </Blocco>

      <Blocco titolo="Riprendi">
        <div className="grid gap-3 sm:grid-cols-2">
          {ultimo
            ? <button type="button" onClick={() => { suona('tocco'); azioni.vai('studio'); studio.apri(ultimo.id) }} className="vetro flex min-h-16 cursor-pointer flex-col items-start justify-center gap-0.5 rounded-m p-4 text-left transition-colors hover:bg-vetro-2">
                <span className="text-nota text-testo-2">Ultimo file nello Studio</span><span className="text-corpo font-semibold">{ultimo.nome}</span><span className="text-base text-testo-2">Modificato {fa(ultimo.aggiornato, adesso)}</span>
              </button>
            : <button type="button" onClick={() => { suona('tocco'); azioni.vai('studio') }} className="vetro flex min-h-16 cursor-pointer flex-col items-start justify-center gap-0.5 rounded-m p-4 text-left transition-colors hover:bg-vetro-2">
                <span className="text-nota text-testo-2">Studio</span><span className="text-corpo font-semibold">Crea o importa un file</span>
              </button>}
          {progetti.length > 0
            ? <button type="button" onClick={() => { suona('tocco'); azioni.apriProgetto(progetti[progetti.length - 1].id) }} className="vetro flex min-h-16 cursor-pointer flex-col items-start justify-center gap-0.5 rounded-m p-4 text-left transition-colors hover:bg-vetro-2">
                <span className="text-nota text-testo-2">Ultimo progetto</span><span className="text-corpo font-semibold">{progetti[progetti.length - 1].nome}</span>
              </button>
            : <button type="button" onClick={() => { suona('tocco'); azioni.apriProgetto(null) }} className="vetro flex min-h-16 cursor-pointer flex-col items-start justify-center gap-0.5 rounded-m p-4 text-left transition-colors hover:bg-vetro-2">
                <span className="text-nota text-testo-2">Progetti</span><span className="text-corpo font-semibold">Crea il primo progetto</span>
              </button>}
        </div>
      </Blocco>

      {fatte.length > 0 && (
        <Blocco titolo={L.appenaFatto}>
          <ul className="vetro m-0 flex list-none flex-col divide-y divide-linea rounded-m p-0">
            {fatte.map((g) => <li key={g.id} className="flex flex-col gap-0.5 px-4 py-3"><span className="text-base">{g.testo}</span><span className="text-nota text-testo-2">{fa(g.quando, adesso)}</span></li>)}
          </ul>
        </Blocco>
      )}
    </div>
  )
}
