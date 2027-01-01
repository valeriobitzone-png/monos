import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Monos, Missione } from '../monos.ts'
import { MAX_MISSIONI, MAX_PASSI, avanzamento } from '../monos.ts'
import { Campo } from '../ui/Campo.tsx'
import { Scelta } from '../ui/Scelta.tsx'
import { voceAvviata, VOCI_MONOS, INSTALLA_VOCE } from '../lib/voceMonos.ts'
import { ponteMac } from '../lib/vault.ts'
import { ScegliModello } from '../ui/ScegliModello.tsx'
import { suggeriti } from '../lib/modelliSuggeriti.ts'
import { Menu } from '../ui/Campo.tsx'
import { Pulsante } from '../ui/Base.tsx'
import { Interruttore } from '../ui/Interruttore.tsx'
import { IcoPiu } from '../ui/Icone.tsx'
import { haVoce, parla, tace, vociItaliane } from '../lib/allegati.ts'
import { leggiUso, riepilogo, azzeraUso } from '../lib/uso.ts'

type Imposta = <K extends keyof Omit<Monos, 'id'>>(k: K, v: Omit<Monos, 'id'>[K]) => void

/** Modello di ripiego: un secondo modello dello stesso collegamento, usato se il principale non risponde. */
export function Ripiego({ m, imposta, elenco }: { m: Omit<Monos, 'id'>; imposta: Imposta; elenco: string[] }) {
  if (m.collegamento === 'nessuno') return null
  const programma = m.collegamento === 'abbonamento' ? m.abbonamento : undefined
  return (
    <div className="flex flex-col gap-2">
      <p className="m-0 text-base font-semibold">Modello di ripiego</p>
      <p className="m-0 text-nota text-testo-2">Se il principale non risponde prima di aver scritto qualcosa, la chat riprova con questo e te lo dice. A metà risposta non cambia.</p>
      <ScegliModello etichetta="Ripiego" valore={m.ripiego} elenco={elenco.filter((x) => x !== m.modello)} suggeriti={suggeriti(elenco, programma, m.modello)}
        onScegli={(v) => imposta('ripiego', v && v !== m.modello ? v : undefined)} base={{ nome: 'Nessun ripiego', spiega: 'Se il principale non risponde, la chat si ferma' }} />
    </div>
  )
}

/** Contatori d'uso di questo MONOS, misurati su questo dispositivo. I token sono una stima; i limiti del servizio non sono disponibili. */
export function Uso({ id }: { id: string }) {
  const raw = useSyncExternalStore(
    (f) => { window.addEventListener('mono-uso', f); return () => window.removeEventListener('mono-uso', f) },
    () => localStorage.getItem('mono.uso.v1') ?? '',
  )
  void raw
  const r = riepilogo(leggiUso()[id])
  const righe: [string, string][] = [['Richieste', String(r.richieste)], ['Errori', String(r.errori)], ['Ripieghi', String(r.ripieghi)], ['Ultima risposta', r.ultima], ['Media', r.media], ['Token', r.token], ['Limiti del servizio', r.limiti]]
  return (
    <section aria-label="Uso" className="vetro flex flex-col gap-2 rounded-m p-4">
      <h3 className="m-0 text-corpo font-semibold">Uso su questo dispositivo</h3>
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-1 text-base">
        {righe.map(([k, v]) => <div key={k} className="contents"><dt className="text-testo-2">{k}</dt><dd className="m-0 text-right font-semibold">{v}</dd></div>)}
      </dl>
      {r.richieste > 0 && <div><Pulsante type="button" tono="testo" onClick={() => azzeraUso(id)}>Azzera</Pulsante></div>}
    </section>
  )
}

/** Le missioni: ciò che questo MONOS porta avanti. Vanno al modello come promemoria a ogni messaggio. */
export function Missioni({ m, imposta }: { m: Omit<Monos, 'id'>; imposta: Imposta }) {
  const [testo, setTesto] = useState('')
  const lista = m.missioni ?? []
  const aggiorna = (l: Missione[]) => imposta('missioni', l.length ? l : undefined)
  const pieno = lista.length >= MAX_MISSIONI
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-base text-testo-2">Cose che {m.nome || 'questo MONOS'} deve tenere presenti e portare avanti. Spente, restano qui ma il modello non le vede.</p>
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-base font-semibold" htmlFor="nuova-missione">Nuova missione
          <Campo id="nuova-missione" maxLength={200} value={testo} onChange={(e) => setTesto(e.target.value)} autoComplete="off" placeholder="Es. Tieni d’occhio le scadenze del progetto"
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (testo.trim() && !pieno) { aggiorna([...lista, { id: `ms-${Date.now().toString(36)}`, testo: testo.trim(), attiva: true }]); setTesto('') } } }} />
        </label>
        <Pulsante type="button" tono="primario" disabled={!testo.trim() || pieno} onClick={() => { aggiorna([...lista, { id: `ms-${Date.now().toString(36)}`, testo: testo.trim(), attiva: true }]); setTesto('') }}><IcoPiu />Aggiungi</Pulsante>
      </div>
      {lista.length === 0 ? <p className="m-0 text-base text-testo-2">Nessuna missione.</p> : (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {lista.map((x) => (
            <li key={x.id} className="vetro flex flex-wrap items-center gap-2 rounded-m pl-4 pr-1">
              <span className="min-w-0 flex-1 py-2 text-corpo">{x.testo}{avanzamento(x) && <span className="ml-2 text-nota text-testo-2">{avanzamento(x)!.fatti} di {avanzamento(x)!.totale} passi</span>}</span>
              <Interruttore acceso={x.attiva} etichetta={`Missione attiva: ${x.testo}`} onCambia={(v) => aggiorna(lista.map((y) => (y.id === x.id ? { ...y, attiva: v } : y)))} />
              <Pulsante type="button" tono="testo" aria-label={`Elimina la missione ${x.testo}`} onClick={() => aggiorna(lista.filter((y) => y.id !== x.id))}>Elimina</Pulsante>
              <Passi missione={x} onCambia={(p) => aggiorna(lista.map((y) => (y.id === x.id ? { ...y, passi: p.length ? p : undefined } : y)))} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Il piano di una missione: passi scritti da te, spuntati a mano. Il MONOS li vede insieme alla missione. */
function Passi({ missione, onCambia }: { missione: Missione; onCambia: (p: NonNullable<Missione['passi']>) => void }) {
  const [t, setT] = useState('')
  const p = missione.passi ?? []
  const aggiungi = () => { if (t.trim() && p.length < MAX_PASSI) { onCambia([...p, { id: `ps-${Date.now().toString(36)}`, testo: t.trim(), fatto: false }]); setT('') } }
  return (
    <details className="w-full pb-2 pr-3">
      <summary className="min-h-11 cursor-pointer py-2 text-base font-semibold">Piano{p.length ? ` (${p.filter((x) => x.fatto).length}/${p.length})` : ''}</summary>
      <ul className="m-0 mb-2 flex list-none flex-col gap-1 p-0">
        {p.map((x) => (
          <li key={x.id} className="flex items-center gap-2">
            <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-base"><input type="checkbox" checked={x.fatto} onChange={(e) => onCambia(p.map((y) => (y.id === x.id ? { ...y, fatto: e.target.checked } : y)))} className="size-5 shrink-0" /><span className={x.fatto ? 'text-testo-2 line-through' : ''}>{x.testo}</span></label>
            <Pulsante type="button" tono="testo" aria-label={`Togli il passo ${x.testo}`} onClick={() => onCambia(p.filter((y) => y.id !== x.id))}>Togli</Pulsante>
          </li>
        ))}
      </ul>
      <div className="flex items-end gap-2">
        <Campo aria-label={`Nuovo passo per ${missione.testo}`} maxLength={160} value={t} onChange={(e) => setT(e.target.value)} autoComplete="off" placeholder={p.length >= MAX_PASSI ? 'Passi al massimo' : 'Nuovo passo'} disabled={p.length >= MAX_PASSI}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); aggiungi() } }} />
        <Pulsante type="button" disabled={!t.trim() || p.length >= MAX_PASSI} onClick={aggiungi}>Aggiungi passo</Pulsante>
      </div>
    </details>
  )
}

/** La voce: se legge le risposte ad alta voce. È la voce del dispositivo (Web Speech), non un servizio a parte. */
export function Voce({ m, imposta }: { m: Omit<Monos, 'id'>; imposta: Imposta }) {
  const [voci, setVoci] = useState(vociItaliane())
  const [server, setServer] = useState<'?' | 'si' | 'no'>('?')
  const [pacchetto, setPacchetto] = useState(false)
  useEffect(() => {
    if (!haVoce()) return
    const agg = () => setVoci(vociItaliane())
    speechSynthesis.addEventListener('voiceschanged', agg)
    return () => { speechSynthesis.removeEventListener('voiceschanged', agg); tace() }
  }, [])
  const v = m.voce
  const motore = v?.motore === 'monos' ? 'monos' : 'dispositivo'
  const controlla = () => { setServer('?'); void voceAvviata(ponteMac() ?? null).then((r) => { setPacchetto(r.presente); setServer(r.pronta ? 'si' : 'no') }) }
  useEffect(() => { if (motore === 'monos') controlla() }, [motore]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!haVoce() && motore !== 'monos' && !v) return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-base text-testo-2">Questo dispositivo non ha una voce di sistema. Puoi usare la voce di Monos, che gira sul Mac.</p>
      <Interruttore acceso={false} etichetta={`${m.nome || 'Il MONOS'} legge le risposte`} onCambia={(on) => imposta('voce', on ? { parla: true, velocita: 1, motore: 'monos' } : undefined)} />
    </div>
  )
  const cambia = (p: Partial<NonNullable<Monos['voce']>>) => imposta('voce', { parla: true, velocita: 1, ...v, ...p })
  return (
    <div className="flex flex-col gap-3">
      <Interruttore acceso={!!v?.parla} etichetta={`${m.nome || 'Il MONOS'} legge le risposte`} descrizione="Dopo ogni risposta, a voce alta. Il tasto «Zitto» la ferma."
        onCambia={(on) => imposta('voce', on ? { parla: true, velocita: v?.velocita ?? 1, ...(v?.motore ? { motore: v.motore } : {}), ...(v?.vocale ? { vocale: v.vocale } : {}), ...(v?.nome ? { nome: v.nome } : {}) } : undefined)} />
      {v?.parla && (
        <>
          <div className="flex flex-col gap-1">
            <p className="m-0 text-base font-semibold">Chi parla</p>
            <Scelta<'dispositivo' | 'monos'> etichetta="Motore della voce" valore={motore} onCambia={(x) => cambia({ motore: x })}
              opzioni={[{ id: 'dispositivo', nome: 'Voce del dispositivo' }, { id: 'monos', nome: 'Voce di Monos' }]} />
            <p className="m-0 text-nota text-testo-2">{motore === 'monos' ? 'Gira sul tuo Mac, gratis e senza iscrizione: il testo non esce dal computer. È inclusa nell’app Mac, non c’è nulla da installare.' : 'La voce già presente sul dispositivo: nessuna installazione.'}</p>
          </div>
          {motore === 'monos' ? (
            <>
              <div className="vetro-piano flex flex-wrap items-center gap-3 rounded-m border border-bordo-forte p-3">
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="text-corpo font-semibold">{server === 'si' ? 'La voce di Monos è attiva' : server === 'no' ? (pacchetto ? 'La voce di Monos non è partita' : 'La voce di Monos è disponibile solo nell’app Mac') : 'La avvio… la prima volta ci vuole un minuto'}</span>
                  <span className="text-nota text-testo-2">{server === 'no' ? 'Finché non lo è, parla la voce del dispositivo.' : 'Pronta a leggere le risposte.'}</span>
                </div>
                <Pulsante type="button" onClick={controlla}>Ricontrolla</Pulsante>
              </div>
              {server === 'no' && !pacchetto && !ponteMac() && (
                <div className="flex flex-col gap-2">
                  <p className="m-0 text-base font-semibold">Come attivarla</p>
                  <p className="m-0 text-nota text-testo-2">Incolla queste righe nel Terminale, una dopo l’altra, e lascia aperta l’ultima. La prima volta scarica la voce (circa 1 GB). Motore: mlx-audio con Qwen3-TTS, entrambi a licenza libera. Non ancora provato su un Mac vero: i comandi seguono la documentazione.</p>
                  <pre className="vetro-piano m-0 overflow-x-auto rounded-s border border-bordo-forte p-3 text-nota"><code>{INSTALLA_VOCE}</code></pre>
                  <div><Pulsante type="button" tono="testo" onClick={() => void navigator.clipboard?.writeText(INSTALLA_VOCE)}>Copia le righe</Pulsante></div>
                </div>
              )}
              <div className="flex flex-col gap-1">
                <p className="m-0 text-base font-semibold">Voce</p>
                <Menu<string> etichetta="Voce di Monos" valore={v.vocale ?? 'serena'} onCambia={(x) => cambia({ vocale: x })} opzioni={VOCI_MONOS.map((x) => ({ id: x.id, nome: x.nome }))} />
                <p className="m-0 text-nota text-testo-2">Sono voci nate in altre lingue che parlano anche italiano: ascolta la prova per sentire se ti piacciono.</p>
              </div>
            </>
          ) : (
            haVoce() && (
              <div className="flex flex-col gap-1">
                <p className="m-0 text-base font-semibold">Voce</p>
                <Menu<string> etichetta="Voce" valore={v.nome ?? '-'} onCambia={(x) => cambia({ nome: x === '-' ? undefined : x })}
                  opzioni={[{ id: '-', nome: 'Voce del dispositivo' }, ...voci.map((x) => ({ id: x.nome, nome: x.nome }))]} />
                {voci.length === 0 && <p className="m-0 text-nota text-testo-2">Nessuna voce italiana trovata su questo dispositivo: userà quella di base.</p>}
              </div>
            )
          )}
          <div className="flex flex-col gap-1">
            <label htmlFor="velocita-voce" className="text-base font-semibold">Velocità · {String(v.velocita).replace('.', ',')}×</label>
            <input id="velocita-voce" type="range" min={0.6} max={1.6} step={0.1} value={v.velocita} onChange={(e) => cambia({ velocita: Number(e.target.value) })} className="min-h-11 w-full accent-[var(--color-accento)]" />
          </div>
          <div><Pulsante type="button" onClick={() => parla(`Ciao, sono ${m.nome || 'il tuo MONOS'}.`, v)}>Ascolta una prova</Pulsante></div>
        </>
      )}
    </div>
  )
}
