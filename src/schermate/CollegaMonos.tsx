import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { IconCheck as CheckIcon } from '@tabler/icons-react'
import { useStato, azioni } from '../stato.ts'
import { Pulsante, Pillola } from '../ui/Base.tsx'
import { Scelta } from '../ui/Scelta.tsx'
import { Campo } from '../ui/Campo.tsx'
import { Interruttore } from '../ui/Interruttore.tsx'
import { ScegliModello } from '../ui/ScegliModello.tsx'
import { suggeriti } from '../lib/modelliSuggeriti.ts'
import { CodeBlock, CodeBlockContent, CodeBlockCopyButton, CodeBlockHeader, CodeBlockTitle } from '../ui/shadcn/code-block.tsx'
import { COLLEGAMENTI, HARNESS, LOCALI, harnessConIndirizzo, type Monos, type Collegamento, type HarnessId, type LocaleId } from '../monos.ts'
import { SERVIZI, servizio, avvisoChiave, provaPunto, loginPossibile, coppiaPkce, urlLoginOpenRouter, elencoProgrammi, type ServizioId, type StatoProgramma } from '../lib/provider.ts'
import { ABBONAMENTI, abbonamento, passoProgramma, type AbbonamentoId } from '../lib/abbonamenti.ts'
import { puntoPerMonos, OPENCLAW_PREDEFINITO, LOCALE_PREDEFINITO } from '../lib/collega.ts'
import { normalizza } from '../lib/hermes.ts'
import { useServizi, HERMES_URL } from '../lib/serviziMac.ts'
import { ponteMac, vaultHa, vociVault, ascoltaVault, statoVault, aggiornaVault, salvaNelVault, eliminaDalVault, accediChatGPT, statoAccessoVault, viaProgramma } from '../lib/vault.ts'
import { suona } from '../lib/suoni.ts'

const CH_LOGIN = 'mono.login.v1'
type Bozza = Omit<Monos, 'id'>
type Esito = { ok: true; modelli: string[] } | { ok: false; motivo: string } | null

const SUGGERIMENTO_LOCALE: Record<LocaleId, string> = {
  ollama: 'Avvia Ollama (l’app, oppure «ollama serve» nel Terminale).',
  lmstudio: 'In LM Studio apri «Developer» e avvia il Local Server.',
  mlx: 'Nel Terminale: «mlx_lm.server --model <modello>» (serve il pacchetto mlx-lm).',
  llamacpp: 'Nel Terminale: «llama-server -m <file.gguf>».',
  vllm: 'Nel Terminale: «vllm serve <modello>» (porta 8000 di base).',
  jan: 'In Jan apri le impostazioni e attiva il Local API Server (porta 1337 di base).',
  localai: 'Avvia LocalAI (Docker o programma): risponde sulla porta 8080 di base.',
  llamafile: 'Avvia il file llamafile dal Terminale: il server parte da solo sulla porta 8080.',
  koboldcpp: 'Avvia KoboldCpp: l’API compatibile OpenAI è sulla porta 5001 di base, con «/v1».',
  altro: 'Qualunque server con API compatibile OpenAI.',
}
const COSTO: Record<Collegamento, string> = {
  nessuno: 'Senza collegamento questo MONOS non risponde.',
  locale: 'Gira sul tuo Mac: nessun costo, la conversazione non esce.',
  abbonamento: 'Usa il tuo abbonamento: consuma il piano, non i token a pagamento.',
  api: 'Chiave API: si paga a consumo, con il tuo conto presso il servizio.',
  harness: 'Un programma che ospita agenti e strumenti, collegato via API.',
}

/** Un passo numerato: il numero è una forma, il titolo dice cosa fare. */
function Passo({ n, titolo, fatto, children }: { n: number; titolo: string; fatto?: boolean; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden="true" className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-pieno border text-base font-semibold ${fatto ? 'border-ok bg-ok-velo text-ok' : 'border-bordo-forte text-testo-2'}`}>{fatto ? <CheckIcon className="size-4" /> : n}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="m-0 text-corpo font-semibold">{titolo}</p>
        {children}
      </div>
    </li>
  )
}

/** Riga da incollare nel Terminale: si copia con un tocco, non la lancia nessuno al posto dell'utente. */
function Riga({ titolo, comando }: { titolo: string; comando: string }) {
  return (
    <CodeBlock>
      <CodeBlockHeader><CodeBlockTitle>{titolo}</CodeBlockTitle><CodeBlockCopyButton value={comando} /></CodeBlockHeader>
      <CodeBlockContent>{comando}</CodeBlockContent>
    </CodeBlock>
  )
}

const Link = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer"
    className="inline-flex min-h-11 items-center rounded-s px-1 text-corpo font-semibold text-accento underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">{children} ↗</a>
)

/** Collegamento guidato di UN MONOS alla sua intelligenza: Locale, Abbonamento, Chiave API o Harness. Le credenziali vanno nel Vault del Mac. */
export function CollegaMonos({ m, imposta, idBozza, chiave, setChiave, ricorda, setRicorda, onElenco }: {
  onElenco?: (e: string[]) => void
  m: Bozza; imposta: <K extends keyof Bozza>(k: K, v: Bozza[K]) => void; idBozza: string
  chiave: string; setChiave: (c: string) => void; ricorda: boolean; setRicorda: (v: boolean) => void
}) {
  const { collegamento, impostazioni, chiave: chiaveMac } = useStato()
  const serviziHermes = useServizi().servizi?.hermes
  useEffect(() => { if (serviziHermes?.attivo && !impostazioni.url.trim()) azioni.impostazioni({ url: HERMES_URL }) }, [serviziHermes?.attivo, impostazioni.url])
  useSyncExternalStore(ascoltaVault, vociVault)
  const [esito, setEsito] = useState<Esito>(null)
  const [inProva, setInProva] = useState(false)
  const [nota, setNota] = useState('')
  const [prog, setProg] = useState<StatoProgramma[] | null>(null)
  const [accesso, setAccesso] = useState<{ fase: 'idle' | 'attesa' | 'errore'; url?: string; motivo?: string }>({ fase: 'idle' })
  const ponte = ponteMac()
  const vault = statoVault()
  const usaVault = !!ponte && vault.raggiungibile
  const nelVault = vaultHa(idBozza)
  const s = servizio(m.servizio)
  const ab = abbonamento(m.abbonamento)
  const chiaveOk = !!chiave || nelVault

  useEffect(() => { if (ponte) void aggiornaVault() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // cambiando via, servizio o indirizzo l'esito di prima non vale più
  useEffect(() => { setEsito(null) }, [m.collegamento, m.servizio, m.abbonamento, m.harness, m.locale, m.urlApi, chiave])

  /** La voce nel Vault è legata a un servizio e a un indirizzo: se cambiano, si toglie e si rimette la credenziale. */
  const cambiaVia = useCallback((f: () => void) => {
    f()
    if (vaultHa(idBozza)) void eliminaDalVault(idBozza)
    setAccesso({ fase: 'idle' })
  }, [idBozza])

  // ───── programmi installati: si ricontrolla finché non sono pronti
  const programma = m.collegamento === 'abbonamento' && ab?.via === 'programma' ? ab : undefined
  const ricontrolla = useCallback(async () => {
    if (!ponte) return
    setProg(await elencoProgrammi(viaProgramma(ponte, '')))
  }, [ponte])
  const statoProg = programma ? prog?.find((x) => x.id === programma.id) : undefined
  const passo = programma ? passoProgramma(programma, !!ponte, statoProg) : null
  const progRef = useRef(passo?.fase)
  progRef.current = passo?.fase
  useEffect(() => {
    if (!programma || !ponte) return
    void ricontrolla()
    const t = setInterval(() => { if (progRef.current !== 'pronto') void ricontrolla() }, 4000)
    return () => clearInterval(t)
  }, [programma?.id, ponte?.base]) // eslint-disable-line react-hooks/exhaustive-deps

  // ───── accesso ChatGPT: si interroga l'app finché il login nel browser non è concluso
  useEffect(() => {
    if (accesso.fase !== 'attesa') return
    let vivo = true
    const t = setInterval(async () => {
      const r = await statoAccessoVault(idBozza)
      if (!vivo) return
      if (r.stato === 'ok') { setAccesso({ fase: 'idle' }); suona('consenso') }
      else if (r.stato === 'errore') setAccesso({ fase: 'errore', motivo: r.motivo || 'Accesso non riuscito. Riprova.' })
    }, 1500)
    const stop = setTimeout(() => { if (vivo) setAccesso({ fase: 'errore', motivo: 'Tempo scaduto: riprova.' }) }, 180_000)
    return () => { vivo = false; clearInterval(t); clearTimeout(stop) }
  }, [accesso.fase, idBozza])

  async function entraChatGPT() {
    setAccesso({ fase: 'attesa' })
    const r = await accediChatGPT(idBozza)
    if (!r.ok) { setAccesso({ fase: 'errore', motivo: r.motivo }); return }
    setAccesso({ fase: 'attesa', url: r.aperto ? undefined : r.url })
  }

  // ───── verifica: se c'è il Vault la chiave scritta ci entra prima, poi si prova attraverso il Vault (la chiave non resta in pagina)
  async function verifica() {
    setInProva(true)
    try {
      const harnessLibero = m.collegamento === 'harness' && harnessConIndirizzo(m.harness)
      if (usaVault && chiave && (m.collegamento === 'api' || harnessLibero)) {
        let base: string | undefined
        if (harnessLibero || s?.id === 'altro') {
          const n = normalizza(m.urlApi || (m.harness === 'openclaw' ? OPENCLAW_PREDEFINITO : ''))
          if (!n.ok) { setEsito({ ok: false, motivo: n.motivo }); return }
          base = n.base
        }
        const e = await salvaNelVault(idBozza, harnessLibero ? 'altro' : s!.id, chiave, { base, etichetta: harnessLibero ? 'Harness' : s!.nome })
        if (!e.ok) { setEsito({ ok: false, motivo: e.motivo }); return }
        setChiave('')
      }
      const r = puntoPerMonos({ ...m, id: idBozza }, { url: impostazioni.url, chiave: chiaveMac }, usaVault ? '' : chiave)
      if (!r.ok) { setEsito({ ok: false, motivo: r.motivo }); return }
      const e = await provaPunto(r.punto, r.punto.formato === 'programma' ? 20_000 : 8000)
      setEsito(e)
      suona(e.ok ? 'consenso' : 'errore')
      if (e.ok && e.modelli.length && (!m.modello || !e.modelli.includes(m.modello))) imposta('modello', e.modelli[0])
    } finally { setInProva(false) }
  }

  async function incolla() {
    try { setChiave((await navigator.clipboard.readText()).trim()); setNota('') } catch { setNota('Il browser non lascia leggere gli appunti: incolla nel campo con ⌘V.') }
  }

  async function entraOpenRouter() {
    const { verificatore, sfida } = await coppiaPkce()
    const stato = crypto.randomUUID()
    const ritorno = `${location.origin}${location.pathname}`
    try { sessionStorage.setItem(CH_LOGIN, JSON.stringify({ verificatore, stato, id: idBozza, m })) } catch { setNota('Il browser non consente di tenere il login in corso.'); return }
    location.assign(urlLoginOpenRouter(ritorno, sfida, stato))
  }

  const avviso = s ? avvisoChiave(s, chiave) : ''
  const modelloOk = !!m.modello
  const elencoModelli = esito?.ok ? esito.modelli : m.collegamento === 'harness' && m.harness === 'hermes' ? collegamento.modelli : []
  const harnessLibero = m.collegamento === 'harness' && harnessConIndirizzo(m.harness)

  let pronto = false
  if (m.collegamento === 'locale') pronto = modelloOk
  else if (m.collegamento === 'abbonamento') pronto = ab?.via === 'programma' ? passo?.fase === 'pronto' : nelVault && modelloOk
  else if (m.collegamento === 'api') pronto = !!s && chiaveOk && modelloOk
  else if (m.collegamento === 'harness') pronto = m.harness === 'hermes' ? collegamento.stato === 'collegato' : harnessLibero && modelloOk

  const idProgramma = programma?.id
  useEffect(() => { onElenco?.(elencoModelli) }, [elencoModelli.join('|')]) // eslint-disable-line react-hooks/exhaustive-deps
  const modello = (opz: { facoltativo?: boolean; segnaposto?: string } = {}) => (
    <ScegliModello etichetta="Modello" valore={m.modello} elenco={elencoModelli} suggeriti={suggeriti(elencoModelli, idProgramma)} onScegli={(v) => imposta('modello', v)} segnaposto={opz.segnaposto}
      base={opz.facoltativo ? { nome: 'Modello di base', spiega: m.collegamento === 'harness' ? 'Quello che l’harness usa da solo' : 'Quello che il programma sceglie da solo' } : undefined} />
  )
  const bottoneVerifica = (primario = false, etichetta = 'Verifica') => (
    <div className="vetro-piano flex flex-wrap items-center gap-3 rounded-m border border-bordo-forte p-3">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-corpo font-semibold">{inProva ? 'Provo il collegamento…' : esito?.ok ? 'Il collegamento funziona' : esito ? 'Non è riuscito' : 'Non ancora provato'}</span>
        <span className="text-nota text-testo-2">{esito?.ok ? (esito.modelli.length ? `${esito.modelli.length} modelli disponibili qui sotto.` : 'Il servizio non elenca i modelli: scegli tra i suggeriti o scrivi il nome.') : esito && !esito.ok ? esito.motivo : 'Una prova veloce, per sapere subito se tutto è a posto.'}</span>
      </div>
      <Pulsante type="button" tono={primario && !esito?.ok ? 'primario' : 'secondario'} onClick={() => void verifica()} disabled={inProva}>{inProva ? 'Provo…' : esito ? 'Riprova' : etichetta}</Pulsante>
    </div>
  )
  const erroreEsito = null as React.ReactNode
  const bannerVault = (m.collegamento === 'abbonamento' && ab?.via === 'accesso') || m.collegamento === 'api' || harnessLibero
    ? <p className="m-0 text-nota text-testo-2" role="note">
        {usaVault
          ? 'Le credenziali vanno nel Vault di Mono, nel Portachiavi del Mac. Gli agenti non le leggono: possono solo usarle.'
          : ponte ? 'L’app Mac non risponde: la chiave resta in questo browser finché non torna.' : 'Senza l’app Mac la chiave resta in questo browser. Con l’app va nel Portachiavi del Mac (Vault).'}
      </p>
    : null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="m-0 text-base font-semibold">Da dove pensa</p>
        {m.collegamento === 'nessuno' ? <Pillola segno="esempio">Non collegato</Pillola> : pronto ? <Pillola segno="fatto">Pronto</Pillola> : <Pillola segno="attesa">Da completare</Pillola>}
      </div>
      <Scelta<Collegamento> etichetta="Collegamento" valore={m.collegamento}
        onCambia={(v) => cambiaVia(() => { imposta('collegamento', v); imposta('modello', undefined) })}
        opzioni={COLLEGAMENTI.map((c) => ({ id: c.id, nome: c.nome }))} />
      <p className="m-0 text-base text-testo-2">{COSTO[m.collegamento]}</p>

      {/* ───── Locale ───── */}
      {m.collegamento === 'locale' && (
        <ol className="m-0 flex list-none flex-col gap-4 p-0">
          <Passo n={1} titolo="Che server usi" fatto={!!m.locale}>
            <Scelta<LocaleId> etichetta="Server locale" valore={m.locale ?? ('' as LocaleId)}
              onCambia={(v) => { imposta('locale', v); imposta('urlApi', LOCALI.find((l) => l.id === v)?.url || undefined); imposta('modello', undefined) }}
              opzioni={LOCALI.map((l) => ({ id: l.id, nome: l.nome }))} />
            {m.locale && <p className="m-0 text-nota text-testo-2">{SUGGERIMENTO_LOCALE[m.locale]}</p>}
          </Passo>
          <Passo n={2} titolo="Indirizzo e prova" fatto={esito?.ok}>
            <Campo aria-label="Indirizzo del server locale" autoComplete="off" spellCheck={false} value={m.urlApi ?? ''} placeholder={LOCALE_PREDEFINITO} onChange={(e) => imposta('urlApi', e.target.value || undefined)} />
            {bottoneVerifica()}
            {erroreEsito}
          </Passo>
          <Passo n={3} titolo="Modello" fatto={modelloOk}>{modello()}</Passo>
        </ol>
      )}

      {/* ───── Abbonamento ───── */}
      {m.collegamento === 'abbonamento' && (
        <ol className="m-0 flex list-none flex-col gap-4 p-0">
          <Passo n={1} titolo="Scegli l’abbonamento" fatto={!!ab}>
            <Scelta<AbbonamentoId> etichetta="Abbonamento" valore={m.abbonamento ?? ('' as AbbonamentoId)}
              onCambia={(v) => cambiaVia(() => { imposta('abbonamento', v); imposta('modello', undefined) })}
              opzioni={ABBONAMENTI.map((x) => ({ id: x.id, nome: x.nome }))} className="[&_button]:min-w-0" />
            {ab && <p className="m-0 text-nota text-testo-2">Piano: {ab.piano}.{ab.nota ? ` ${ab.nota}` : ''}</p>}
            {ab && !ab.provato && <p className="m-0 text-nota text-testo-2">Non ancora provato con un account vero.</p>}
          </Passo>

          {ab?.via === 'accesso' && (
            <>
              <Passo n={2} titolo={`Accedi con ${ab.nome}`} fatto={nelVault}>
                {!ponte && <p className="m-0 text-base text-errore" role="alert">Serve l’app Mono sul Mac: l’accesso passa da lì.</p>}
                {ponte && nelVault && <div className="flex flex-wrap items-center gap-2"><Pillola segno="fatto">Collegato</Pillola><span className="text-base text-testo-2">{vociVault().find((v) => v.id === idBozza)?.account ?? ''}</span>
                  <Pulsante type="button" tono="testo" onClick={() => { void eliminaDalVault(idBozza); setEsito(null) }}>Esci</Pulsante></div>}
                {ponte && !nelVault && (
                  <>
                    <div><Pulsante type="button" tono="primario" disabled={accesso.fase === 'attesa'} onClick={() => void entraChatGPT()}>{accesso.fase === 'attesa' ? 'Aspetto il login…' : `Accedi con ${ab.nome}`}</Pulsante></div>
                    <p className="m-0 text-nota text-testo-2">Si apre il browser, accedi a OpenAI e torni qui. Mono non vede la password.</p>
                    {accesso.url && <p className="m-0 text-nota"><Link href={accesso.url}>Se il browser non si è aperto, apri questa pagina</Link></p>}
                    {accesso.fase === 'errore' && <p className="m-0 text-base text-errore" role="alert">{accesso.motivo}</p>}
                  </>
                )}
              </Passo>
              {bannerVault}
              <Passo n={3} titolo="Prova e modello" fatto={nelVault && modelloOk}>
                {bottoneVerifica(true)}
                {erroreEsito}
                {modello()}
              </Passo>
            </>
          )}

          {programma && passo && (
            <>
              <Passo n={2} titolo={`Installa e collega ${programma.nome}`} fatto={passo.fase === 'pronto'}>
                <p className="m-0 text-nota text-testo-2">Questo MONOS usa il programma già sul tuo Mac, con il tuo account. Mono non lo installa e non vede il tuo login.</p>
                {passo.fase === 'senza-app' && <p className="m-0 text-base text-errore" role="alert">Serve l’app Mono sul Mac per lanciare il programma.</p>}
                {passo.fase === 'da-installare' && (
                  <>
                    <p className="m-0 text-base">Non lo trovo su questo Mac.</p>
                    {passo.installa ? <Riga titolo="Incolla nel Terminale" comando={passo.installa} /> : <p className="m-0 text-base text-testo-2">Installalo dalla pagina ufficiale.</p>}
                    <div><Link href={passo.pagina}>Pagina ufficiale</Link></div>
                    <p className="m-0 text-nota text-testo-2">Poi torna qui: ricontrollo da solo.</p>
                  </>
                )}
                {passo.fase === 'da-collegare' && (
                  <>
                    <p className="m-0 text-base">Installato, ma l’account non è collegato.</p>
                    <Riga titolo="Incolla nel Terminale e accedi" comando={passo.accedi} />
                    <p className="m-0 text-nota text-testo-2">Poi torna qui: ricontrollo da solo.</p>
                  </>
                )}
                {passo.fase === 'pronto' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Pillola segno="fatto">{passo.verificato ? 'Installato e collegato' : 'Installato'}</Pillola>
                    {!passo.verificato && <span className="text-nota text-testo-2">Non so dire se sei collegato: provalo con Verifica.</span>}
                  </div>
                )}
                {ponte && <div><Pulsante type="button" tono="testo" onClick={() => void ricontrolla()}>Ricontrolla</Pulsante></div>}
              </Passo>
              <Passo n={3} titolo="Prova e modello (facoltativo)" fatto={passo.fase === 'pronto' && !!esito?.ok}>
                {bottoneVerifica(true)}
                {erroreEsito}
                {modello({ facoltativo: true })}
                <p className="m-0 text-nota text-testo-2">Di base il programma risponde soltanto. Per fargli leggere file, usare il web o i connettori (mail, calendario) accendi i permessi in «Abilità».</p>
              </Passo>
            </>
          )}
        </ol>
      )}

      {/* ───── Chiave API ───── */}
      {m.collegamento === 'api' && (
        <ol className="m-0 flex list-none flex-col gap-4 p-0">
          <Passo n={1} titolo="Scegli il servizio" fatto={!!s}>
            <Scelta<ServizioId> etichetta="Servizio" valore={m.servizio ?? ('' as ServizioId)}
              onCambia={(v) => cambiaVia(() => { imposta('servizio', v); imposta('modello', undefined) })}
              opzioni={SERVIZI.map((x) => ({ id: x.id, nome: x.nome }))} className="[&_button]:min-w-0" />
            {s && <p className="m-0 text-nota text-testo-2">{s.nota}</p>}
          </Passo>
          {s && (
            <>
              <Passo n={2} titolo={s.oauth ? 'Entra o incolla la chiave' : 'Prendi la chiave e incollala'} fatto={chiaveOk}>
                {s.id === 'altro' && <Campo aria-label="Indirizzo del servizio" autoComplete="off" spellCheck={false} value={m.urlApi ?? ''} placeholder="https://api.esempio.com" onChange={(e) => cambiaVia(() => imposta('urlApi', e.target.value || undefined))} />}
                {s.oauth && loginPossibile(location.origin) && (
                  <div className="flex flex-col gap-1">
                    <Pulsante type="button" tono="primario" onClick={() => void entraOpenRouter()}>Entra con {s.nome}</Pulsante>
                    <p className="m-0 text-nota text-testo-2">Si apre il sito, accetti, e torni qui con la chiave già pronta. Si consuma il credito del tuo conto OpenRouter.</p>
                  </div>
                )}
                {s.paginaChiavi && <div><Link href={s.paginaChiavi}>Apri la pagina delle chiavi</Link></div>}
                {nelVault && !chiave
                  ? <div className="flex flex-wrap items-center gap-2"><Pillola segno="fatto">Chiave nel Vault</Pillola>
                      <Pulsante type="button" tono="testo" onClick={() => { void eliminaDalVault(idBozza); setEsito(null) }}>Cambia chiave</Pulsante></div>
                  : (
                    <div className="flex gap-2">
                      <Campo type="password" aria-label={`Chiave ${s.nome}`} autoComplete="off" spellCheck={false} value={chiave} placeholder="Incolla qui la chiave" onChange={(e) => { setChiave(e.target.value); setNota('') }} />
                      <Pulsante type="button" onClick={() => void incolla()}>Incolla</Pulsante>
                    </div>
                  )}
                {(avviso || nota) && <p className="m-0 text-nota text-testo-2" role="status">{nota || avviso}</p>}
                {bannerVault}
              </Passo>
              <Passo n={3} titolo="Verifica e scegli il modello" fatto={!!esito?.ok && modelloOk}>
                <div className="flex flex-wrap items-center gap-2">
                  <Pulsante type="button" tono="primario" onClick={() => void verifica()} disabled={inProva || !chiaveOk}>{inProva ? 'Verifico…' : 'Verifica'}</Pulsante>
                  {esito?.ok && <Pillola segno="fatto">Chiave accettata</Pillola>}
                  {esito && !esito.ok && <Pillola segno="errore">Non riuscito</Pillola>}
                </div>
                {erroreEsito}
                {(esito?.ok || modelloOk) && modello()}
              </Passo>
              {!usaVault && (
                <li className="list-none">
                  <Interruttore acceso={ricorda} onCambia={setRicorda} etichetta="Ricorda la chiave in questo browser"
                    descrizione="Resta solo su questo dispositivo: non viene esportata né sincronizzata. Spenta, vale finché chiudi la scheda." />
                </li>
              )}
            </>
          )}
        </ol>
      )}

      {/* ───── Harness ───── */}
      {m.collegamento === 'harness' && (
        <ol className="m-0 flex list-none flex-col gap-4 p-0">
          <Passo n={1} titolo="Scegli l’harness" fatto={!!m.harness}>
            <Scelta<HarnessId> etichetta="Harness" valore={m.harness ?? ('' as HarnessId)}
              onCambia={(v) => cambiaVia(() => { imposta('harness', v); imposta('modello', undefined); imposta('urlApi', undefined) })}
              opzioni={HARNESS.map((h) => ({ id: h.id, nome: h.nome }))} />
            <p className="m-0 text-nota text-testo-2">Gemini CLI e gli altri programmi di fornitori sono sotto «Abbonamento». Qui entra ciò che espone un’API compatibile OpenAI.</p>
          </Passo>
          {m.harness === 'hermes' && (
            <>
              <Passo n={2} titolo="Server Hermes del Mac" fatto={collegamento.stato === 'collegato'}>
                {collegamento.stato === 'collegato'
                  ? <p className="m-0 text-base text-testo-2">Collegato a {impostazioni.url}. I modelli sono quelli del tuo server.</p>
                  : <p className="m-0 text-base text-testo-2">{serviziHermes?.attivo ? 'Hermes è acceso su questo Mac: ho inserito io l’indirizzo. Manca solo la chiave, in Impostazioni → Collegamenti.' : (serviziHermes?.comando || serviziHermes?.cartella) ? 'Hermes è installato ma non è acceso: accendilo e riapri questa pagina.' : <>Non ho trovato Hermes su questo Mac. <a href="https://github.com/NousResearch/hermes-agent" target="_blank" rel="noreferrer" className="underline">Apri la pagina per installarlo</a>. Poi inserisci la chiave in Impostazioni → Collegamenti.</>}</p>}
              </Passo>
              <Passo n={3} titolo="Modello" fatto={modelloOk}>{modello({ facoltativo: true })}</Passo>
            </>
          )}
          {harnessLibero && (
            <>
              <Passo n={2} titolo="Indirizzo e chiave" fatto={chiaveOk || !!esito?.ok}>
                <Campo aria-label="Indirizzo dell’harness" autoComplete="off" spellCheck={false} value={m.urlApi ?? ''} placeholder={m.harness === 'openclaw' ? OPENCLAW_PREDEFINITO : 'http://127.0.0.1:porta'}
                  onChange={(e) => cambiaVia(() => imposta('urlApi', e.target.value || undefined))} />
                {m.harness === 'openclaw' && <p className="m-0 text-nota text-testo-2">Il gateway OpenClaw ascolta di base su {OPENCLAW_PREDEFINITO}. Serve l’API compatibile OpenAI attiva e il suo token.</p>}
                {m.harness === 'deepseek' && <p className="m-0 text-nota text-testo-2">Scrivi l’indirizzo dove hai avviato DeepSeek Harness. Meglio in una cartella di lavoro dedicata, come per ogni harness che scrive file.</p>}
                {nelVault && !chiave
                  ? <div className="flex flex-wrap items-center gap-2"><Pillola segno="fatto">Token nel Vault</Pillola>
                      <Pulsante type="button" tono="testo" onClick={() => { void eliminaDalVault(idBozza); setEsito(null) }}>Cambia token</Pulsante></div>
                  : <Campo type="password" aria-label="Token dell’harness" autoComplete="off" spellCheck={false} value={chiave} placeholder="Token (se serve)" onChange={(e) => setChiave(e.target.value)} />}
                {bannerVault}
              </Passo>
              <Passo n={3} titolo="Prova e modello" fatto={!!esito?.ok && modelloOk}>
                {bottoneVerifica(true)}
                {erroreEsito}
                {modello()}
              </Passo>
            </>
          )}
        </ol>
      )}
    </div>
  )
}
