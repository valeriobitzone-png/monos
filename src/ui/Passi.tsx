import { IconBrain as BrainIcon, IconTool as WrenchIcon, IconAlertCircle as AlertCircleIcon } from '@tabler/icons-react'
import { Orbe, èRicerca } from './effetti/Orbe.tsx'
import { Trace, TraceLine, TraceIcon, TraceTitle, TraceDescription, TraceCollapsible, TraceCollapsibleTrigger, TraceCollapsibleContent } from './shadcn/trace.tsx'
import { locale } from '../i18n/lingua.ts'

export interface PassiRisposta { ragiona: string; strumenti: string[] }
export const nessunPasso: PassiRisposta = { ragiona: '', strumenti: [] }

/** Ciò che il modello ha DAVVERO fatto mentre rispondeva: il ragionamento, se il servizio lo manda, e gli strumenti che ha chiamato. Niente passi inventati. */
export function Passi({ passi, inCorso, attesa }: { passi: PassiRisposta; inCorso: boolean; attesa: boolean }) {
  const ragionando = inCorso && !!passi.ragiona && !attesa
  if (!passi.ragiona && passi.strumenti.length === 0 && !(inCorso && attesa)) return null
  return (
    <Trace aria-label="Cosa sta facendo">
      {inCorso && attesa && !passi.ragiona && passi.strumenti.length === 0 && (
        <TraceLine status="running"><TraceIcon><Orbe stato="attesa" /></TraceIcon><TraceTitle>Aspetto il modello</TraceTitle></TraceLine>
      )}
      {passi.ragiona && (
        <TraceCollapsible defaultOpen={false}>
          <TraceCollapsibleTrigger>
            <TraceLine status={ragionando ? 'running' : undefined}>
              <TraceIcon>{ragionando ? <Orbe stato="ragiona" /> : <BrainIcon />}</TraceIcon>
              <TraceTitle>{ragionando ? 'Ragiona' : 'Ha ragionato'}</TraceTitle>
              <TraceDescription>{passi.ragiona.length.toLocaleString(locale())} caratteri</TraceDescription>
            </TraceLine>
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent><p translate="no" className="m-0 whitespace-pre-wrap text-base">{passi.ragiona}</p></TraceCollapsibleContent>
        </TraceCollapsible>
      )}
      {passi.strumenti.map((s, i) => {
        const adesso = inCorso && i === passi.strumenti.length - 1 && attesa
        return (
        <TraceLine key={`${s}-${i}`} status={adesso ? 'running' : undefined}>
          <TraceIcon>{adesso ? <Orbe stato={èRicerca(s) ? 'cerca' : 'strumento'} /> : <WrenchIcon />}</TraceIcon><TraceTitle>Usa {s}</TraceTitle>
        </TraceLine>
        )
      })}
    </Trace>
  )
}

export function Interrotto({ testo }: { testo: string }) {
  return <Trace><TraceLine status="error"><TraceIcon><AlertCircleIcon /></TraceIcon><TraceTitle>{testo}</TraceTitle></TraceLine></Trace>
}
