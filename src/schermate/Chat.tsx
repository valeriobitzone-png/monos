import { compattaStoria } from '../lib/compattaStoria.ts'
import { conCapsula } from '../lib/capsulaSessione.ts'
import { instrada } from '../lib/instradaModello.ts'
import { useEffect, useRef, useState } from 'react'
import { useStato, azioni, chiaveChat } from '../stato.ts'
import type { Messaggio } from '../lib/hermes.ts'
import { chatPunto } from '../lib/provider.ts'
import { connessione, etichettaCollegamento } from '../lib/collega.ts'
import { chiaveDi } from '../lib/chiavi.ts'
import { ETICHETTE_STATO } from '../nucleo/registro.ts'
import { Pulsante, Vuoto, Errore, Pillola, fa } from '../ui/Base.tsx'
import { Titolo } from '../ui/Titolo.tsx'
import { AvatarStorie } from '../ui/AvatarStorie.tsx'
import { EmojiPiccola, FoglioReazione } from '../ui/Emoji.tsx'
import { registraUso } from '../lib/uso.ts'
import { testoMissioni } from '../monos.ts'
import { sistemaMonos } from '../lib/utente.ts'
import { leggi as leggiMemoria, perPrompt as memoriaPerPrompt } from '../lib/memoriaProgetto.ts'
import { REGOLA_EMOJI, estraiReazione, reazioneValida, perIlModello } from '../emoji.ts'
import { testoSu } from '../lib/colore.ts'
import { Scelta } from '../ui/Scelta.tsx'
import { MemoriaProgetto } from './MemoriaProgetto.tsx'
import { haCodice, regoleCodice } from '../lib/metodiCodice.ts'
import { Entra } from '../ui/effetti/Entra.tsx'
import { IcoIndietro, IcoPiu, IcoFaccia } from '../ui/Icone.tsx'
import { Compositore } from '../ui/Compositore.tsx'
import { parla, tace, haVoce } from '../lib/allegati.ts'
import { suona } from '../lib/suoni.ts'
import type { Monos } from '../monos.ts'
import { nomeDaId } from '../lib/ufficio.ts'
import { Message, MessageContent, MessageGroup } from '../ui/shadcn/message.tsx'
import { Bubble, BubbleContent } from '../ui/shadcn/bubble.tsx'
import { Marker, MarkerContent } from '../ui/shadcn/marker.tsx'
import { Trace, TraceLine, TraceIcon, TraceTitle, TraceDescription, TraceCollapsible, TraceCollapsibleTrigger, TraceCollapsibleContent } from '../ui/shadcn/trace.tsx'
import { Passi, nessunPasso, type PassiRisposta } from '../ui/Passi.tsx'
import { TestoMessaggio } from '../ui/TestoMessaggio.tsx'
import { IconActivity as ActivityIcon } from '@tabler/icons-react'

/** Apre l'editor del MONOS direttamente sulla scheda dell'intelligenza (dove si collega). */
export function apriCollegamento(id: string) {
  try { sessionStorage.setItem('mono.editor.scheda', 'intelligenza') } catch { /* archivio non disponibile */ }
  azioni.apriEditor(id)
}

function Elenco() {
  const { monos, chat: aperta } = useStato()
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-titolo font-semibold">MONOS</h2>
        <Pulsante onClick={() => azioni.apriEditor('nuovo')} className="inline-flex items-center gap-1"><IcoPiu />Nuovo</Pulsante>
      </div>
      {monos.length === 0 ? (
        <Vuoto titolo="Nessun MONOS" testo="Creane uno qui, o importa quelli del Mac in Impostazioni."
          azione={<Pulsante tono="primario" onClick={() => azioni.apriEditor('nuovo')}>Crea il primo</Pulsante>} />
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {monos.map((m, i) => (
            <li key={m.id}>
              <Entra i={i}>
                <div className={`vetro flex items-center gap-1 rounded-m pr-1 ${aperta?.monosId === m.id ? 'ring-2 ring-accento' : ''}`}>
                  <span className="pl-3"><AvatarStorie m={m} dim={48} /></span>
                  <button type="button" onClick={() => { suona('tocco'); azioni.apriChat(m.id) }}
                    className="flex min-h-16 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-m px-3 py-2 text-left">
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-corpo font-semibold">{m.nome}</span>
                      <span className="truncate text-base text-testo-2">{m.carattere} · {etichettaCollegamento(m, !!chiaveDi(m.id)).testo}</span>
                    </span>
                  </button>
                  <Pulsante tono="testo" aria-label={`Modifica ${m.nome}`} onClick={() => azioni.apriEditor(m.id)}>Modifica</Pulsante>
                </div>
              </Entra>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function SchedaStato({ monosId, nome }: { monosId: string; nome: string }) {
  const { agenti, adesso } = useStato()
  const a = agenti[monosId]
  if (!a || a.stato === 'libero') return null
  const lavora = a.stato === 'lavora'
  const fermo = a.stato === 'errore' || a.stato === 'bloccato'
  return (
    <div className="vetro rounded-m px-4 py-3" role="status">
      <Trace>
        <TraceCollapsible>
          <TraceCollapsibleTrigger>
            <TraceLine status={fermo ? 'error' : 'running'}>
              <TraceIcon><ActivityIcon /></TraceIcon>
              <TraceTitle>{ETICHETTE_STATO[a.stato]} · {nome}{a.compito ? ` · ${a.compito}` : ''}</TraceTitle>
              <TraceDescription>{fa(a.ts, adesso)}</TraceDescription>
            </TraceLine>
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent><p className="m-0 text-base">{lavora ? 'Sta lavorando adesso.' : a.stato === 'attende' ? 'Aspetta una tua decisione.' : fermo ? 'Si è fermato: nessuna risposta o errore.' : 'Stato dichiarato dal MONOS.'}</p></TraceCollapsibleContent>
        </TraceCollapsible>
      </Trace>
    </div>
  )
}

/** Mentre la risposta arriva, «[reazione: …]» a metà non si mostra. */
const visibile = (t: string): string => (/^\s*\[reaz[^\]]*$/i.test(t) ? '' : estraiReazione(t).resto)

export function Conversazione({ m, progettoId }: { m: Monos; progettoId: string | null }) {
  const { collegamento, impostazioni, chiave, conversazioni, bozza } = useStato()
  const k = chiaveChat(m.id, progettoId)
  const [messaggi, setMessaggi] = useState<Messaggio[]>(conversazioni[k] ?? [])
  const [inCorso, setInCorso] = useState(false)
  const [errore, setErrore] = useState('')
  const [parlando, setParlando] = useState(false)
  const stop = useRef<AbortController | null>(null)
  const fine = useRef<HTMLDivElement>(null)
  // aperta la chat, ciò che c'è (messaggi e novità) è visto: sparisce dall'Inbox su tutti i dispositivi
  const ultimoId = conversazioni[k]?.at(-1)?.id
  useEffect(() => { if (!document.hidden) azioni.segnaLetto(m.id, progettoId) }, [m.id, progettoId, ultimoId])
  const [passi, setPassi] = useState<PassiRisposta>(nessunPasso)
  const conn = connessione(m, { url: impostazioni.url, chiave, collegato: collegamento.stato === 'collegato', modelli: collegamento.modelli }, chiaveDi(m.id))
  const collegato = conn.pronto
  const modello = conn.pronto ? conn.modello : m.modello
  const etichetta = etichettaCollegamento(m, !!chiaveDi(m.id))
  const [testoIniziale, setTestoIniziale] = useState('')
  const [reagendo, setReagendo] = useState<string | null>(null)
  const [nota, setNota] = useState('')
  const { monos: tuttiMonos } = useStato()

  // un testo portato da fuori (es. dallo Studio) finisce nel campo, senza essere inviato
  useEffect(() => { if (bozza) setTestoIniziale(azioni.prendiBozza()) }, [bozza])
  // novità dagli altri dispositivi (o dal compagno): si mostrano quando non sto scrivendo io
  const filo = conversazioni[k]
  useEffect(() => { if (!inCorso) setMessaggi(filo ?? []) }, [filo, inCorso])
  useEffect(() => { { const l = fine.current?.parentElement; if (l) l.scrollTop = l.scrollHeight } }, [messaggi])
  useEffect(() => () => { stop.current?.abort(); tace() }, [])

  async function invia(c: { testo: string; immagine?: string; dettato: boolean }, confermaInvio = false) {
    if (inCorso || !conn.pronto) return
    suona('tocco'); tace(); setParlando(false)
    const storia: Messaggio[] = [...messaggi, { ruolo: 'utente', testo: c.testo }]
    setMessaggi([...storia, { ruolo: 'monos', testo: '' }])
    setErrore(''); setNota(''); setInCorso(true); setTestoIniziale(''); setPassi(nessunPasso)
    const ac = new AbortController()
    stop.current = ac
    const idUtente = azioni.aggiungiMessaggio(k, 'utente', c.testo)
    azioni.statoAgente(m.id, 'lavora', 'sta rispondendo')
    let acc = ''
    let p: PassiRisposta = nessunPasso
    let esito: 'libero' | 'errore' = 'libero'
    let fase: 'lavora' | 'pensa' = 'lavora'
    const strumentiVisti: string[] = []
    const memoria = progettoId ? memoriaPerPrompt(leggiMemoria(localStorage.getItem(`mono.memoria.progetto.v1.${progettoId}`), progettoId)) : ''
    const metodo = haCodice(c.testo) ? await regoleCodice().catch(() => '') : ''
    const sistema = [sistemaMonos(m, impostazioni.nomeUtente), memoria, metodo, testoMissioni(m), m.permessiProgramma?.connettori && !m.permessiProgramma.invii ? 'Per mail, messaggi ed eventi: prepara sempre una bozza (non inviare, non creare, non modificare a nome dell’utente), mostrala e chiedi conferma. Invia solo dopo il suo «Conferma e invia».' : '', REGOLA_EMOJI].filter(Boolean).join('\n\n')
    const intera = storia.map((x) => ({ ruolo: x.ruolo, testo: perIlModello(x.testo, tuttiMonos) }))
    // risparmio di token: i messaggi vecchi si accorciano, gli ultimi restano interi (spegnibile in Impostazioni)
    const perModello = impostazioni.risparmiaToken ? compattaStoria(conCapsula(intera)) : intera
    const carIn = sistema.length + perModello.reduce((n, x) => n + x.testo.length, 0)
    const carPrima = sistema.length + intera.reduce((n, x) => n + x.testo.length, 0)   // senza risparmio: serve a mostrare quanto si è tolto
    const veri: { tokIn?: number; tokOut?: number; tokCache?: number } = {}   // token dichiarati dal servizio, se li dice
    // il modello di ripiego entra solo se il principale fallisce prima di aver scritto qualcosa: a metà risposta non si cambia voce
    // instradamento automatico (opzione): solo tra i modelli che l'utente ha già; se non c'è di meglio resta quello del MONOS
    // con Claude Code (abbonamento) i modelli sono i suoi nomi brevi: leggero, medio e forte; il programma li accetta con --model
    const delProgramma = conn.punto.formato === 'programma' && conn.punto.via?.id === 'claude' ? ['haiku', 'sonnet', 'opus'] : []
    const disponibili = [m.ripiego, ...delProgramma, ...(m.collegamento === 'harness' && m.harness === 'hermes' ? collegamento.modelli : [])].filter((x): x is string => !!x)
    const via = impostazioni.instradaModelli ? instrada({ testo: c.testo, haImmagine: !!c.immagine, messaggiPrima: storia.length }, conn.modello, disponibili) : null
    const primo = via?.instradato ? via.modello : conn.modello
    const candidati = [primo, ...(primo !== conn.modello ? [conn.modello] : []), ...(m.ripiego && m.ripiego !== primo && m.ripiego !== conn.modello ? [m.ripiego] : [])]
    if (via?.instradato) setNota(`Instradata su «${primo}» (${via.motivo}).`)
    const t0 = performance.now()
    let ripiegato = false
    let usato = candidati[0]
    try {
      for (let ci = 0; ci < candidati.length; ci++) {
        try {
          for await (const e of chatPunto(conn.punto, { modello: candidati[ci], permessiProgramma: confermaInvio && m.permessiProgramma?.connettori ? { ...m.permessiProgramma, invii: true } : m.permessiProgramma, storia: perModello, segnale: ac.signal, immagine: c.immagine, sistema })) {
            if (e.t === 'uso') { if (e.dentro !== undefined) veri.tokIn = e.dentro; if (e.fuori !== undefined) veri.tokOut = e.fuori; if (e.cache !== undefined) veri.tokCache = e.cache; continue }
            // lo stato segue ciò che il modello fa davvero: ragiona → «pensa», scrive o usa uno strumento → «lavora»
            const nuova = e.t === 'ragiona' ? 'pensa' : 'lavora'
            if (nuova !== fase) { fase = nuova; azioni.statoAgente(m.id, fase, fase === 'pensa' ? 'sta ragionando' : 'sta rispondendo') }
            if (e.t === 'testo') { acc += e.v; setMessaggi([...storia, { ruolo: 'monos', testo: visibile(acc) }]) }
            else {
              if (e.t === 'strumento') { strumentiVisti.push(e.nome); azioni.strumento(m.id, e.nome, 'avvio') }
              p = e.t === 'ragiona' ? { ...p, ragiona: p.ragiona + e.v } : { ...p, strumenti: [...p.strumenti, e.nome] }; setPassi(p)
            }
          }
          ripiegato = ci > 0
          usato = candidati[ci]
          break
        } catch (err) {
          const ultimo = ci === candidati.length - 1
          if ((err as Error).name === 'AbortError' || acc || ultimo || strumentiVisti.length) throw err
          registraUso(m.id, { ok: false, ms: performance.now() - t0, carIn, carOut: 0, errore: (err as Error).message })
          setNota(`«${candidati[ci]}» non ha risposto: provo con «${candidati[ci + 1]}».`)
        }
      }
      if (ripiegato) setNota(`Risposta dal modello di ripiego «${usato}».`)
      if (!acc) setMessaggi(storia)
      registraUso(m.id, { ok: true, ms: performance.now() - t0, carIn, carOut: acc.length, ripiego: ripiegato, carPrima, ...veri })
    } catch (e) {
      if ((e as Error).name !== 'AbortError') { esito = 'errore'; setErrore((e as Error).message || 'Nessuna risposta.'); suona('errore'); registraUso(m.id, { ok: false, ms: performance.now() - t0, carIn, carOut: acc.length, errore: (e as Error).message }) }
    } finally {
      // il MONOS può reagire al tuo messaggio con un'emoji («[reazione: …]») e poi, se vuole, scrivere
      const { reazione, resto } = estraiReazione(acc)
      if (reazione && reazioneValida(reazione) && idUtente && esito === 'libero') azioni.reagisci(k, idUtente, 'monos', reazione.trim())
      acc = reazione && reazioneValida(reazione) ? resto : acc
      azioni.aggiungiMessaggio(k, 'monos', acc)
      // l'esito degli strumenti si dichiara solo ora che si sa com'è finita
      if (!ac.signal.aborted) for (const nome of strumentiVisti) azioni.strumento(m.id, nome, esito === 'errore' ? 'errore' : 'ok')
      azioni.statoAgente(m.id, esito, esito === 'errore' ? 'nessuna risposta' : undefined)
      setInCorso(false); stop.current = null
      // domanda dettata (o lettura attiva): risposta anche a voce, con il tasto per zittirla
      if (acc && esito === 'libero' && (c.dettato || impostazioni.parlaRisposte || m.voce?.parla) && (haVoce() || m.voce?.motore === 'monos')) { parla(acc, m.voce); setParlando(true) }
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <SchedaStato monosId={m.id} nome={m.nome} />
      <div className="sfuma-chat flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto py-9" aria-live="polite">
        {messaggi.length === 0 && (collegato
          ? <Vuoto titolo={`Scrivi a ${m.nome}`} />
          : m.collegamento === 'nessuno'
            ? <Vuoto titolo="Nessuna intelligenza collegata" testo="Scegli da dove pensa questo MONOS: un server locale, il tuo abbonamento, una chiave API o un harness."
                azione={<Pulsante tono="primario" onClick={() => apriCollegamento(m.id)}>Collega {m.nome}</Pulsante>} />
            : m.collegamento === 'harness' && m.harness === 'hermes'
              ? <Vuoto titolo="Framework non collegato" testo="Per scrivere serve il server Hermes. Nessuna risposta è inventata."
                  azione={<Pulsante tono="primario" onClick={() => azioni.vai('impostazioni')}>Collega il Mac</Pulsante>} />
              : <Vuoto titolo="Collegamento da completare" testo={conn.pronto ? '' : conn.motivo}
                  azione={<Pulsante tono="primario" onClick={() => apriCollegamento(m.id)}>Completa il collegamento</Pulsante>} />)}
        {collegato && messaggi.length > 0 && <Marker variant="separator"><MarkerContent>{etichetta.testo} · {modello}</MarkerContent></Marker>}
        <MessageGroup>
          {messaggi.map((x, i) => {
            const utente = x.ruolo === 'utente'
            const ultima = i === messaggi.length - 1
            const inArrivo = !utente && ultima && (inCorso || !!passi.ragiona || passi.strumenti.length > 0)
            const r = x.reazioni
            const chip = [r?.utente, r?.monos].filter((e): e is string => !!e)
            return (
              <Message key={x.id ?? i} align={utente ? 'end' : 'start'}>
                <MessageContent>
                  {inArrivo && <Passi passi={passi} inCorso={inCorso} attesa={!x.testo} />}
                  {(utente || x.testo) && (
                    <div className={`flex items-end gap-1 ${utente ? 'flex-row-reverse' : ''}`}>
                      <Bubble variant={utente ? 'default' : 'vetro'} align={utente ? 'end' : 'start'}>
                        <BubbleContent style={utente ? { background: m.tuta, color: testoSu(m.tuta) } : undefined}><TestoMessaggio testo={x.testo} /></BubbleContent>
                      </Bubble>
                      {!utente && x.id && x.testo && !inArrivo && (
                        <button type="button" aria-label="Reagisci al messaggio" title="Reagisci" onClick={() => setReagendo(x.id as string)}
                          className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-capsula bg-transparent text-testo-2 opacity-70 transition-opacity hover:bg-vetro-2 hover:opacity-100 focus-visible:opacity-100"><IcoFaccia /></button>
                      )}
                    </div>
                  )}
                  {!utente && ultima && !inCorso && x.testo && m.permessiProgramma?.connettori && !m.permessiProgramma.invii && /bozza/i.test(x.testo) && (
                    <div><Pulsante tono="primario" onClick={() => void invia({ testo: 'Sì, invia la bozza che hai preparato.', dettato: false }, true)}>Conferma e invia</Pulsante></div>
                  )}
                  {chip.length > 0 && (
                    <div className={`-mt-1 flex gap-1 px-2 ${utente ? 'justify-end' : ''}`} aria-label="Reazioni">
                      {chip.map((e, k) => (utente || !x.id
                        ? <span key={k} className="vetro rounded-capsula px-2 py-0.5 text-base">{<EmojiPiccola v={e} />}</span>
                        : <button key={k} type="button" aria-label={`Reazione ${e}: cambia`} onClick={() => setReagendo(x.id as string)} className="vetro min-h-8 cursor-pointer rounded-capsula px-2 py-0.5 text-base"><EmojiPiccola v={e} /></button>))}
                    </div>
                  )}
                </MessageContent>
              </Message>
            )
          })}
        </MessageGroup>
        <div ref={fine} />
      </div>
      {nota && <p className="m-0 text-base text-testo-2" role="status">{nota}</p>}
      {errore && <Errore titolo="Risposta interrotta" testo={errore} azione={<Pulsante onClick={() => setErrore('')}>Chiudi</Pulsante>} />}
      {parlando && <div><Pulsante tono="testo" onClick={() => { tace(); setParlando(false) }}>Zitto</Pulsante></div>}
      {reagendo && <FoglioReazione attuale={messaggi.find((x) => x.id === reagendo)?.reazioni?.utente} onChiudi={() => setReagendo(null)} onScegli={(e) => azioni.reagisci(k, reagendo, 'utente', e)} />}
      <Compositore m={m} collegato={collegato} inCorso={inCorso} bozza={testoIniziale} onInvia={(c) => void invia(c)} onFerma={() => stop.current?.abort()} onProblema={setErrore} />
    </div>
  )
}

/** Un agente dell'Ufficio 3D: si legge qui, si scrive dall'Ufficio (lì c'è il suo motore). */
function ConversazioneUfficio({ id }: { id: string }) {
  const { conversazioni } = useStato()
  const messaggi = conversazioni[chiaveChat(id, null)] ?? []
  const fine = useRef<HTMLDivElement>(null)
  const ultimoId = messaggi.at(-1)?.id
  useEffect(() => { if (!document.hidden) azioni.segnaLetto(id, null) }, [id, ultimoId])
  useEffect(() => { { const l = fine.current?.parentElement; if (l) l.scrollTop = l.scrollHeight } }, [messaggi.length])
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center gap-3">
        <Pulsante tono="testo" aria-label="Indietro" className="lg:hidden" onClick={() => azioni.apriChat(null)}><IcoIndietro /></Pulsante>
        <h2 className="m-0 min-w-0 flex-1 truncate text-titolo font-semibold">{nomeDaId(id)}</h2>
        <Pillola segno="viva">Dall’Ufficio · sola lettura</Pillola>
      </div>
      <div className="sfuma-chat flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto py-9" aria-live="polite">
        {messaggi.length === 0 && <Vuoto titolo="Nessun messaggio" testo="Qui compare ciò che scrivi a questo agente nell’Ufficio." />}
        <MessageGroup>
          {messaggi.map((x, i) => (
            <Message key={i} align={x.ruolo === 'utente' ? 'end' : 'start'}>
              <MessageContent>
                <Bubble variant={x.ruolo === 'utente' ? 'default' : 'vetro'} align={x.ruolo === 'utente' ? 'end' : 'start'}><BubbleContent><TestoMessaggio testo={x.testo} /></BubbleContent></Bubble>
              </MessageContent>
            </Message>
          ))}
        </MessageGroup>
        <div ref={fine} />
      </div>
      <p className="m-0 text-base text-testo-2">Per rispondere, entra nell’Ufficio dalla porta in basso a sinistra.</p>
    </div>
  )
}

export function Chat() {
  const { monos, chat: aperta, progetti, impostazioni } = useStato()
  const m = monos.find((x) => x.id === aperta?.monosId)
  const progettoId = aperta?.progettoId ?? null

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6">
      <Titolo>Chat</Titolo>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-6">
        <div className={m || aperta ? 'hidden' : 'flex flex-col gap-6 lg:hidden'}><Elenco /></div>
        <div className={`min-h-0 min-w-0 flex-col gap-3 ${m || aperta ? 'flex' : 'hidden lg:flex'}`}>
          {!m && aperta ? (
            <ConversazioneUfficio id={aperta.monosId} />
          ) : !m ? (
            <Vuoto titolo="Scegli un MONOS" testo="Li trovi sotto «Chat», nella barra a sinistra." />
          ) : (
            <>
              <div className="flex items-center gap-3">
                <Pulsante tono="testo" aria-label="Torna ai MONOS" className="lg:hidden" onClick={() => azioni.apriChat(null)}><IcoIndietro /></Pulsante>
                <AvatarStorie m={m} dim={44} />
                <h2 className="m-0 min-w-0 flex-1 truncate text-titolo font-semibold">{m.nome}</h2>
                <Pulsante tono="testo" onClick={() => azioni.apriEditor(m.id)}>Modifica</Pulsante>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Scelta<string> etichetta="Progetto della chat" valore={progettoId ?? '-'} onCambia={(v) => azioni.apriChat(m.id, v === '-' ? null : v)}
                  opzioni={[{ id: '-', nome: 'Generale' }, ...progetti.map((p) => ({ id: p.id, nome: p.nome }))]} />
              </div>
              {progettoId && <MemoriaProgetto key={progettoId} progettoId={progettoId} nome={progetti.find((p) => p.id === progettoId)?.nome ?? progettoId} utente={impostazioni.nomeUtente || 'Utente'} />}
              <Conversazione key={chiaveChat(m.id, progettoId)} m={m} progettoId={progettoId} />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
