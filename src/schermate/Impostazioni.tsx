import { useEffect, useState, type ReactNode } from 'react'
import { Schede } from '../ui/Schede.tsx'
import { useIsMobile } from '../hooks/use-mobile.ts'
import { DecisoriRuoli } from './DecisoriRuoli.tsx'
import { FrameworkMac } from './FrameworkMac.tsx'
import { useServizi, HERMES_URL } from '../lib/serviziMac.ts'
import { inGuscio, modoOverlay } from '../nativo.ts'
import { useStato, azioni } from '../stato.ts'
import { Carta, Pulsante, Pillola } from '../ui/Base.tsx'
import { Titolo } from '../ui/Titolo.tsx'
import { Scelta } from '../ui/Scelta.tsx'
import { Campo } from '../ui/Campo.tsx'
import { Slider } from '../ui/shadcn/slider.tsx'
import { Label } from '../ui/shadcn/label.tsx'
import { Interruttore } from '../ui/Interruttore.tsx'
import { useCompagno, compagnoAzioni, useProfilo, profiloAzioni } from '../compagno/archivio.ts'
import { CHIAVI_PROFILO } from '../compagno/browser.ts'
import { LIVELLI, gestoAmbiente, ETICHETTA_GESTO } from '../compagno/presenza.ts'
import type { Livello } from '../compagno/reazioni.ts'
import type { ModoControllo } from '../compagno/sicurezza.ts'
import { suona, vibrazioneDisponibile } from '../lib/suoni.ts'
import { decidi, type Azione, type ChiavePermesso } from '../lib/politica.ts'
import { Sincronizzazione } from './Sincronizzazione.tsx'
import { LINGUE } from '../i18n/lingua.ts'
import { OPERATORE } from '../lessico.ts'
import { IcoPiu } from '../ui/Icone.tsx'
import { PluginImpostazioni } from './PluginImpostazioni.tsx'

const REGOLE: { k: ChiavePermesso | null; nome: string; a: Azione }[] = [
  { k: 'lettura', nome: 'Leggere, guardare, cercare', a: { tipo: 'lettura', origine: 'utente' } },
  { k: 'passo', nome: 'Aprire, cliccare, scrivere in un compito che hai chiesto', a: { tipo: 'desktop_passo', origine: 'utente' } },
  { k: 'msg_chiesto', nome: 'Un messaggio che hai chiesto tu', a: { tipo: 'messaggio', origine: 'utente', richiestoEspressamente: true } },
  { k: 'msg_non_chiesto', nome: 'Un messaggio che non hai chiesto', a: { tipo: 'messaggio', origine: 'utente', richiestoEspressamente: false } },
  { k: null, nome: 'Un passo ordinato da una pagina, un’email o un file', a: { tipo: 'desktop_passo', origine: 'contenuto_esterno' } },
  { k: 'acquisto', nome: 'Pagare o comprare', a: { tipo: 'acquisto', origine: 'utente', richiestoEspressamente: true } },
  { k: 'accesso', nome: 'Accedere a un account o usare una password', a: { tipo: 'accesso', origine: 'utente', richiestoEspressamente: true } },
  { k: 'eliminazione', nome: 'Cancellare per sempre', a: { tipo: 'eliminazione', origine: 'utente', richiestoEspressamente: true } },
  { k: 'sistema', nome: 'Cambiare le impostazioni del Mac', a: { tipo: 'sistema', origine: 'utente', richiestoEspressamente: true } },
  { k: 'installazione', nome: 'Installare o scaricare ed eseguire', a: { tipo: 'installazione', origine: 'utente', richiestoEspressamente: true } },
  { k: 'telefono', nome: 'Agire sul telefono', a: { tipo: 'azione_telefono', origine: 'utente', richiestoEspressamente: true } },
  { k: 'ramo', nome: 'Cambiare un ramo del codice', a: { tipo: 'modifica_ramo', origine: 'utente', richiestoEspressamente: true } },
]


/** Una sezione con il suo titolo e una riga di spiegazione. `id` serve ai pulsanti in cima per saltarci. */
function Sezione({ id, titolo, sotto, destra, className = '', children }: { id: string; titolo: string; sotto?: string; destra?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <Carta id={id} tabIndex={-1} className={`scroll-mt-4 flex-col gap-3 ${className || 'flex'}`} aria-labelledby={`${id}-t`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${id}-t`} className="m-0 text-titolo font-semibold">{titolo}</h2>
        {destra}
      </div>
      {sotto && <p className="sottotitoli m-0 -mt-2 text-corpo text-testo-2">{sotto}</p>}
      {children}
    </Carta>
  )
}

export function Impostazioni() {
  const { impostazioni: imp, chiave, collegamento: c, monos, bracci } = useStato()
  const vibra = vibrazioneDisponibile()
  const { servizi } = useServizi()
  const hermes = servizi?.hermes
  useEffect(() => { if (hermes?.attivo && !imp.url.trim() && (inGuscio() || modoOverlay)) { azioni.impostazioni({ url: HERMES_URL }); void azioni.provaCollegamento() } }, [hermes?.attivo, imp.url])
  const segno = c.stato === 'collegato' ? 'viva' : c.stato === 'errore' ? 'errore' : 'esempio'
  const [scheda, setScheda] = useState<'aspetto' | 'suoni' | 'operatori' | 'decisori' | 'collegamenti' | 'plugin' | 'desktop' | 'permessi'>('aspetto')
  const mobile = useIsMobile()
  // Operatori (braccia dell'Ufficio 3D) e Desktop (compagno sul Mac) non hanno senso sul telefono
  const SCHEDE: { id: typeof scheda; nome: string }[] = [
    { id: 'aspetto', nome: 'Aspetto' }, { id: 'suoni', nome: 'Suoni' }, ...(mobile ? [] : [{ id: 'operatori' as const, nome: OPERATORE.plurale }]), { id: 'decisori', nome: 'Decisori' },
    { id: 'collegamenti', nome: 'Collegamenti' }, { id: 'plugin', nome: 'Plugin' }, ...(mobile ? [] : [{ id: 'desktop' as const, nome: 'Desktop' }]), { id: 'permessi', nome: 'Permessi' },
  ]

  return (
    <div className="flex flex-col gap-6">
      <Titolo>Impostazioni</Titolo>

      <Schede<typeof scheda> etichetta="Sezioni delle impostazioni" valore={scheda} opzioni={SCHEDE} onCambia={(v) => { suona('tocco'); setScheda(v) }} className="-mt-2" />

      {scheda === 'aspetto' && (
        <div className="flex flex-col gap-4">
      <Sezione id="imp-aspetto" titolo="Aspetto">
        <div className="flex flex-col gap-1">
          <label htmlFor="nome-utente" className="text-base font-semibold">Il tuo nome</label>
          <Campo id="nome-utente" maxLength={40} autoComplete="off" placeholder="Come ti chiamano i MONOS" value={imp.nomeUtente}
            onChange={(e) => azioni.impostazioni({ nomeUtente: e.target.value.slice(0, 40) })} />
        </div>
        <Scelta<typeof imp.tema> etichetta="Aspetto" valore={imp.tema} onCambia={(v) => azioni.impostazioni({ tema: v })}
          opzioni={[{ id: 'chiaro', nome: 'Chiaro' }, { id: 'scuro', nome: 'Scuro' }, { id: 'auto', nome: 'Come il Mac' }]} />
        <Scelta<typeof imp.secondario> etichetta="Colore secondario" valore={imp.secondario} onCambia={(v) => azioni.impostazioni({ secondario: v })}
          opzioni={[{ id: 'argento', nome: 'Argento' }, { id: 'viola', nome: 'Viola' }, { id: 'oro', nome: 'Oro' }, { id: 'azzurro', nome: 'Azzurro' }, { id: 'bronzo', nome: 'Bronzo' }, { id: 'rosso', nome: 'Rosso' }, { id: 'lime', nome: 'Lime' }]} />
        <Scelta<typeof imp.lingua> etichetta="Lingua" valore={imp.lingua} onCambia={(v) => azioni.impostazioni({ lingua: v })}
          opzioni={[{ id: 'sistema', nome: 'Come il sistema' }, ...LINGUE.map((l) => ({ id: l.id, nome: l.nome }))]} />
        <Interruttore acceso={imp.riduciMovimento} onCambia={(v) => azioni.impostazioni({ riduciMovimento: v })} etichetta="Meno movimento" descrizione="Niente animazioni." />
      </Sezione>

        </div>
      )}
      {scheda === 'suoni' && (
        <div className="flex flex-col gap-4">
      <Sezione id="imp-suoni" titolo="Suoni e vibrazioni">
        <Interruttore acceso={imp.suoni} onCambia={(v) => azioni.impostazioni({ suoni: v })} etichetta="Suoni" descrizione="Partono dopo il primo tocco." />
        <Interruttore acceso={imp.sottofondo} disabilitato={!imp.suoni} onCambia={(v) => azioni.impostazioni({ sottofondo: v })} etichetta="Musica di sottofondo" descrizione="Il motivo di MONOS suona sotto il logo e sfuma. Qui puoi tenerlo anche dopo: spenta di base." />
        <Interruttore acceso={imp.ritmo} onCambia={(v) => azioni.impostazioni({ ritmo: v })} etichetta="Muoviti a tempo con la musica" descrizione="Ascolta il microfono solo per trovare il ritmo: non registra, non salva e non invia nulla. Spento di base; il dispositivo chiede il permesso." />
        <Interruttore acceso={imp.vibrazioni && vibra} disabilitato={!vibra} onCambia={(v) => azioni.impostazioni({ vibrazioni: v })}
          etichetta="Vibrazioni" descrizione={vibra ? 'Solo sul telefono.' : 'Questo dispositivo non le ha.'} />
        <div className="flex flex-col gap-1 py-2">
          <Label htmlFor="volume" className="text-corpo font-semibold">Volume</Label>
          <Slider id="volume" aria-label="Volume" min={0} max={1} step={0.1} value={[imp.volume]} disabled={!imp.suoni}
            onValueChange={([v]) => azioni.impostazioni({ volume: v })} className="h-11" />
        </div>
        <div><Pulsante onClick={() => suona('richiesta')}>Prova</Pulsante></div>
      </Sezione>

        </div>
      )}
      {scheda === 'operatori' && (
        <div className="flex flex-col gap-4">
      <Sezione id="imp-operatori" titolo={OPERATORE.plurale} sotto="Le braccia robotiche dell’Ufficio 3D. Non fanno parte della chat: lavorano solo là."
        destra={<Pulsante onClick={() => azioni.apriEditorBraccio('nuovo')} className="inline-flex items-center gap-1"><IcoPiu />Nuovo</Pulsante>}>
        {bracci.length === 0
          ? <p className="m-0 text-base text-testo-2">Nessun operatore. In Ufficio compaiono solo quelli che crei qui.</p>
          : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {bracci.map((b) => (
                <li key={b.id} className="vetro-piano flex items-center gap-3 rounded-s py-1 pl-3 pr-1">
                  <span aria-hidden="true" className="size-6 shrink-0 rounded-pieno border border-bordo-forte" style={{ background: b.tuta }} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-corpo font-semibold">{b.nome}</span>
                    <span className="truncate text-base text-testo-2">{b.decisore === 'guidato' ? `Serve ${monos.find((m) => m.id === b.guidatoDa)?.nome ?? 'un MONOS'}` : 'Lo guida MONO'}</span>
                  </span>
                  <Pulsante tono="testo" aria-label={`Modifica ${b.nome}`} onClick={() => azioni.apriEditorBraccio(b.id)}>Modifica</Pulsante>
                </li>
              ))}
            </ul>
          )}
      </Sezione>

        </div>
      )}
      {scheda === 'decisori' && <DecisoriRuoli />}
      {scheda === 'collegamenti' && (
        <div className="flex flex-col gap-4">
          <FrameworkMac />
      {(hermes?.attivo || hermes?.comando || hermes?.cartella) && (
      <Sezione id="imp-mac" titolo="Chiave del programma trovato" sotto="L’indirizzo lo trova Monos da solo. Serve solo la chiave del programma che risponde alla chat. Se i tuoi MONOS usano abbonamenti o chiavi collegati in «Modifica MONOS», lascia vuoto."
        destra={<Pillola segno={segno}>{c.stato === 'collegato' ? 'Collegato' : c.stato === 'errore' ? 'Errore' : c.stato === 'in_prova' ? 'In prova' : 'Non collegato'}</Pillola>}>
        {hermes?.attivo ? <p role="status" className="m-0 text-base text-ok">Trovato acceso su questo Mac: ho inserito io l’indirizzo.</p>
          : <p role="status" className="m-0 text-base text-testo-2">Trovato sul Mac ma non acceso. Accendilo e riapri questa pagina: troverò l’indirizzo da solo.</p>}
        <div className="flex flex-col gap-1">
          <label htmlFor="chiave" className="text-base font-semibold">Chiave</label>
          <Campo id="chiave" type="password" autoComplete="off" value={chiave} onChange={(e) => azioni.chiave(e.target.value)} />
        </div>
        <Interruttore acceso={imp.ricordaChiave} onCambia={(v) => azioni.impostazioni({ ricordaChiave: v })}
          etichetta="Ricorda la chiave" descrizione="Spento: sparisce quando chiudi." />
        <div className="flex flex-wrap items-center gap-3">
          <Pulsante tono="primario" disabled={c.stato === 'in_prova'} onClick={() => { suona('tocco'); void azioni.provaCollegamento().then((ok) => suona(ok ? 'consenso' : 'errore')) }}>
            {c.stato === 'errore' ? 'Riprova' : 'Prova il collegamento'}
          </Pulsante>
          <p role="status" className={`m-0 text-base ${c.stato === 'errore' ? 'text-errore' : 'text-testo-2'}`}>{c.messaggio}</p>
        </div>
      </Sezione>
      )}

      <Sezione id="imp-modelli" titolo="Modelli in chat" sotto="I modelli sono quelli che hai collegato tu, con i tuoi abbonamenti e le tue chiavi: Monos non ne impone nessuno.">
        <Interruttore acceso={imp.risparmiaToken} onCambia={(v) => azioni.impostazioni({ risparmiaToken: v })} etichetta="Risparmia token"
          descrizione="A ogni risposta il modello rilegge la conversazione. Con questo acceso gli ultimi scambi restano interi e i più vecchi si accorciano (codice lungo ridotto a poche righe): consumi meno, anche con l’abbonamento, dove i limiti si esauriscono prima se la chat è lunga. Spegnilo se una vecchia risposta lunga deve restare intera." />
        <Interruttore acceso={imp.instradaModelli} onCambia={(v) => azioni.impostazioni({ instradaModelli: v })} etichetta="Scegli il modello al posto mio"
          descrizione="Per ogni messaggio usa il più adatto tra quelli che hai già collegato a questo MONOS (uno leggero per le domande semplici, uno più forte per i compiti difficili). Con Claude Code via abbonamento sceglie tra haiku, sonnet e opus. Se non ne riconosce più di uno, o c’è un’immagine, resta quello scelto da te." />
      </Sezione>

          <div id="imp-dispositivi" tabIndex={-1} className="scroll-mt-4 flex flex-col gap-4"><Sincronizzazione /></div>

        </div>
      )}
      {scheda === 'plugin' && (
        <div className="flex flex-col gap-4">
      <Sezione id="imp-plugin" titolo="Plugin" sotto="Connettori e strumenti ereditati dai framework dei tuoi MONOS.">
        <PluginImpostazioni />
      </Sezione>

        </div>
      )}
      {scheda === 'desktop' && (
        <div className="flex flex-col gap-4">
      <Sezione id="imp-desktop" titolo="Sul desktop" sotto="Quando l’app è chiusa, il MONOS resta con te.">
        <Interruttore acceso={imp.compagno} onCambia={(v) => azioni.impostazioni({ compagno: v })} etichetta="Resta sul desktop" descrizione="Serve l’app Mac." />
        {imp.compagno && (
          <>
            <p className="m-0 text-base text-testo-2">Si siede sulle finestre, ti saluta e aspetta. Un clic per parlargli.</p>
            {monos.length > 1 && (
              <Scelta<string> etichetta="Quale MONOS" valore={imp.compagnoId ?? monos[0].id} onCambia={(v) => azioni.impostazioni({ compagnoId: v })}
                opzioni={monos.map((x) => ({ id: x.id, nome: x.nome }))} />
            )}
            <ControlloCompagno />
            <Interruttore acceso={imp.parlaRisposte} onCambia={(v) => azioni.impostazioni({ parlaRisposte: v })} etichetta="Leggi le risposte" descrizione="Se parli, risponde a voce comunque." />
          </>
        )}
      </Sezione>

        </div>
      )}
      {scheda === 'permessi' && (
        <div className="flex flex-col gap-4">
      <Sezione id="imp-permessi" titolo="Quando ti chiedo il permesso" sotto="Scegli tu. Di base mi fermo solo per ciò che è delicato.">
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {REGOLE.map((r) => {
            const chiede = decidi(r.a, imp.permessi).esito === 'scheda'
            return (
              <li key={r.nome} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-linea pt-3 first:border-0 first:pt-0">
                <span className="min-w-0 flex-1 basis-56 text-base">{r.nome}</span>
                {r.k ? (
                  <Scelta<'chiedi' | 'solo'> etichetta={r.nome} valore={chiede ? 'chiedi' : 'solo'}
                    onCambia={(v) => azioni.impostazioni({ permessi: { ...imp.permessi, [r.k as string]: v } })}
                    opzioni={[{ id: 'chiedi', nome: 'Chiedo' }, { id: 'solo', nome: 'Da solo' }]} />
                ) : (
                  <Pillola segno="attesa">Chiedo sempre</Pillola>
                )}
              </li>
            )
          })}
        </ul>
        <div><Pulsante onClick={() => azioni.impostazioni({ permessi: {} })} disabled={Object.keys(imp.permessi).length === 0}>Rimetti come prima</Pulsante></div>
      </Sezione>
        </div>
      )}
    </div>
  )
}

/** Competenze desktop del compagno: quanto si fa vivo, formato mini, può solo guardare o anche agire, arresto. */
function ControlloCompagno() {
  const c = useCompagno()
  const { impostazioni: imp } = useStato()
  const { agenti } = useStato()
  const stati = Object.values(agenti)
  const gesto = gestoAmbiente({ agentiAttivi: stati.filter((x) => x.stato === 'lavora' || x.stato === 'pensa').length, agentiInAttesa: stati.filter((x) => x.stato === 'attende').length, finestreAperte: 0, inattivoMs: 0, ora: new Date().getHours() }, c.livello)
  return (
    <>
      <Scelta<Livello> etichetta="Presenza" valore={c.livello} onCambia={compagnoAzioni.livello} opzioni={LIVELLI.map((l) => ({ id: l.id, nome: l.nome }))} />
      <p className="m-0 text-base text-testo-2">{LIVELLI.find((l) => l.id === c.livello)?.nota} Ora: {ETICHETTA_GESTO[gesto].toLowerCase()}.</p>
      <Interruttore acceso={c.mini} onCambia={compagnoAzioni.mini} etichetta="Formato mini" descrizione="Più piccolo e fermo dov’è." />
      <Interruttore acceso={c.affianca} onCambia={compagnoAzioni.affianca} etichetta="Ti affianca" descrizione="Guarda lo schermo da solo quando cambi app o resti a lungo nella stessa, e ti avvisa se vede un errore o un blocco. Ogni sguardo manda una schermata al modello collegato. Mai con app di password o banche, a schermo intero o in riunione." />
      <Scelta<ModoControllo> etichetta="Sul desktop" valore={c.sicurezza.modo} onCambia={compagnoAzioni.modo}
        opzioni={[{ id: 'lettura', nome: 'Solo guarda' }, { id: 'azioni', nome: 'Può agire' }]} />
      <p className="m-0 text-base text-testo-2">Può agire: macro («macro: apri Safari e vai su mono.it»), uso del computer («usa: …», guarda lo schermo e usa mouse e tastiera, serve il permesso Accessibilità) e browser («browser: …», una finestra sua, legge, clicca e compila). Passi delicati: ti chiede. Nei giochi mouse e tastiera restano fermi: in gioco ti consiglia a parole con «Guarda».</p>
      <ProfiloModuli />
      <div className="flex flex-wrap items-center gap-3">
        {c.sicurezza.fermato
          ? <Pulsante tono="primario" onClick={compagnoAzioni.riprendi}>Riprendi</Pulsante>
          : <Pulsante onClick={() => compagnoAzioni.ferma('Arresto dalle impostazioni')}>Ferma tutto</Pulsante>}
        <p role="status" className="m-0 text-base text-testo-2">{c.sicurezza.fermato ? 'Fermo finché non riprendi. Vale anche dopo un riavvio.' : 'Scorciatoia nell’app Mac: ⌃⌥⌘ . (punto).'}</p>
      </div>
    </>
  )
}

/** Dati per i moduli del browser del compagno: restano qui, al modello vanno solo i nomi dei campi. Mai password, carte o documenti. */
function ProfiloModuli() {
  const p = useProfilo()
  const nomi: Record<string, string> = { nome: 'Nome', cognome: 'Cognome', email: 'Email', telefono: 'Telefono', indirizzo: 'Indirizzo', citta: 'Città', cap: 'CAP', paese: 'Paese' }
  return (
    <details className="flex flex-col gap-2">
      <summary className="min-h-11 cursor-pointer py-2 text-corpo font-semibold">Dati per compilare i moduli</summary>
      <p className="m-0 text-base text-testo-2">Restano su questo dispositivo. Il modello vede solo i nomi dei campi, mai i valori. Password, carte, codici e documenti non si inseriscono e non si compilano mai.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {CHIAVI_PROFILO.map((k) => (
          <label key={k} className="flex flex-col gap-1 text-base">
            {nomi[k]}
            <Campo value={p[k] ?? ''} onChange={(e) => profiloAzioni.imposta(k, e.target.value)} autoComplete="off" />
          </label>
        ))}
      </div>
    </details>
  )
}
