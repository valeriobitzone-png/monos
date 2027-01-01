import { useState } from 'react'
import { useStato, azioni } from '../stato.ts'
import { Foglio } from '../ui/Foglio.tsx'
import { Pulsante } from '../ui/Base.tsx'
import { Scelta } from '../ui/Scelta.tsx'
import { Colori } from '../ui/Colori.tsx'
import { Campo } from '../ui/Campo.tsx'
import { Interruttore } from '../ui/Interruttore.tsx'
import { NUOVO_BRACCIO, DECISORI, nuovoIdBraccio, MAX_BRACCI, type Braccio, type DecisoreId } from '../bracci.ts'
import { suona } from '../lib/suoni.ts'
import { OPERATORE } from '../lessico.ts'

/** Editor di un operatore (braccio robotico) dell'Ufficio. Come per i MONOS: quel che salvi qui compare in Ufficio, uguale su desktop e telefono. */
export function EditorBraccio() {
  const { editorBraccio, bracci, monos } = useStato()
  const esistente = bracci.find((b) => b.id === editorBraccio)
  const [b, setB] = useState<Omit<Braccio, 'id'>>(() => (esistente ? { ...esistente } : { ...NUOVO_BRACCIO, puo: { ...NUOVO_BRACCIO.puo } }))
  const [conferma, setConferma] = useState(false)
  const [idBozza] = useState(() => esistente?.id ?? nuovoIdBraccio())
  if (editorBraccio === null) return null
  const pieno = !esistente && bracci.length >= MAX_BRACCI
  const imposta = <K extends keyof typeof b>(k: K, v: (typeof b)[K]) => setB((x) => ({ ...x, [k]: v }))
  const guidatoOk = b.decisore !== 'guidato' || (!!b.guidatoDa && monos.some((m) => m.id === b.guidatoDa))

  return (
    <Foglio titolo={esistente ? OPERATORE.modifica : OPERATORE.nuovo} onChiudi={() => azioni.apriEditorBraccio(null)}>
      <form className="flex flex-col gap-4" onSubmit={(e) => {
        e.preventDefault()
        if (!b.nome.trim() || !guidatoOk || pieno) return
        suona('consenso')
        azioni.salvaBraccio({ ...b, nome: b.nome.trim(), id: idBozza, guidatoDa: b.decisore === 'guidato' ? b.guidatoDa : undefined })
      }}>
        <div className="flex flex-col gap-1">
          <label htmlFor="nome-braccio" className="text-base font-semibold">Nome</label>
          <Campo id="nome-braccio" maxLength={24} value={b.nome} onChange={(e) => imposta('nome', e.target.value)} autoComplete="off" />
        </div>
        <Colori scelto={b.tuta} onScegli={(c) => imposta('tuta', c)} />
        <div className="flex flex-col gap-1">
          <p className="m-0 text-base font-semibold">Chi decide cosa fa</p>
          <Scelta<DecisoreId> etichetta="Decisore" valore={b.decisore} onCambia={(v) => setB((x) => ({ ...x, decisore: v, guidatoDa: v === 'guidato' ? (x.guidatoDa ?? monos[0]?.id) : undefined }))}
            opzioni={DECISORI.map((d) => ({ id: d.id, nome: d.nome }))} />
          <p className="m-0 text-nota text-testo-2">{DECISORI.find((d) => d.id === b.decisore)?.nota} Un operatore non usa un provider: decide il motore di MONO.</p>
        </div>
        {b.decisore === 'guidato' && (
          <div className="flex flex-col gap-1">
            <p className="m-0 text-base font-semibold">MONOS servito</p>
            {monos.length
              ? <Scelta<string> etichetta="MONOS servito" valore={b.guidatoDa ?? ''} onCambia={(v) => imposta('guidatoDa', v)} opzioni={monos.map((m) => ({ id: m.id, nome: m.nome }))} />
              : <p className="m-0 text-base text-errore" role="alert">Crea prima un MONOS da servire.</p>}
          </div>
        )}
        <div className="flex flex-col gap-2">
          <p className="m-0 text-base font-semibold">Cosa può fare</p>
          <Interruttore acceso={b.puo.sposta} onCambia={(v) => setB((x) => ({ ...x, puo: { ...x.puo, sposta: v } }))} etichetta="Spostare pezzi sul tavolo" descrizione="Prende un pezzo da un lato e lo posa dall'altro, per le consegne fra MONOS." />
          <Interruttore acceso={b.puo.presenta} onCambia={(v) => setB((x) => ({ ...x, puo: { ...x.puo, presenta: v } }))} etichetta="Presentare un oggetto" descrizione="Indica l'oggetto mentre si apre in esploso." />
        </div>
        {pieno && <p className="m-0 text-base text-errore" role="alert">Si possono avere al massimo {MAX_BRACCI} operatori.</p>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Pulsante type="button" className="sm:flex-1" onClick={() => azioni.apriEditorBraccio(null)}>Annulla</Pulsante>
          <Pulsante type="submit" tono="primario" className="sm:flex-1" disabled={!b.nome.trim() || !guidatoOk || pieno}>Salva</Pulsante>
        </div>
        {esistente && (conferma
          ? <Pulsante type="button" className="text-errore" onClick={() => { suona('rifiuto'); azioni.eliminaBraccio(esistente.id) }}>Elimina davvero</Pulsante>
          : <Pulsante type="button" tono="testo" className="text-errore" onClick={() => setConferma(true)}>Elimina</Pulsante>)}
      </form>
    </Foglio>
  )
}
