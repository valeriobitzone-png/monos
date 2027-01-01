import { useStato, azioni } from '../stato.ts'
import { Foglio } from '../ui/Foglio.tsx'
import { Pulsante, Pillola, minutiA } from '../ui/Base.tsx'
import { IcoOrologio } from '../ui/Icone.tsx'
import { L } from '../lessico.ts'
import { suona } from '../lib/suoni.ts'

/** La scheda di approvazione: chi chiede, cosa, cosa cambia, scadenza, due pulsanti. */
export function ApprovaFoglio() {
  const { richieste, richiestaAperta, adesso } = useStato()
  const r = richieste.find((x) => x.id === richiestaAperta)
  if (!r) return null
  return (
    <Foglio titolo="Richiesta di consenso" onChiudi={() => azioni.apriRichiesta(null)}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Pillola segno="attesa">Aspetta te</Pillola>
          <Pillola segno="esempio">{L.esempio}</Pillola>
        </div>
        <div className="flex flex-col gap-1">
          <p className="m-0 text-base text-testo-2">{r.chi} chiede:</p>
          <h2 className="m-0 text-titolo font-semibold">{r.cosa}</h2>
        </div>
        <div className="grid gap-1 rounded-s vetro-piano p-3 text-base">
          <dl className="m-0 flex gap-2"><dt className="text-testo-2">Cosa cambia</dt><dd className="m-0 font-semibold">{r.cambia}</dd></dl>
          <div className="flex items-center gap-1.5 text-testo-2"><IcoOrologio /><span>{minutiA(r.scade, adesso)}</span></div>
          <p className="m-0 text-nota text-testo-2">{r.esito.motivo}</p>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Pulsante className="sm:flex-1" onClick={() => { suona('rifiuto'); azioni.decidi(r.id, false) }}>{L.rifiuta}</Pulsante>
          <Pulsante tono="primario" className="sm:flex-1" onClick={() => { suona('consenso'); azioni.decidi(r.id, true) }}>{L.consenti}</Pulsante>
        </div>
      </div>
    </Foglio>
  )
}
