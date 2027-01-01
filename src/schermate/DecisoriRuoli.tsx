import { useState } from 'react'
import { Campo } from '../ui/Campo.tsx'
import { Carta, Pulsante, Pillola } from '../ui/Base.tsx'
import { RUOLI, NOME_RUOLO } from '../decisione/ruoli.ts'
import { REQUISITI } from '../decisione/ruoliDecisori.ts'
import { INFO } from '../decisione/adattatori/modelli.ts'
import { useServizi, azioneServizio, type IdServizio } from '../lib/serviziMac.ts'
import { ponteMac, salvaNelVault, vaultHa } from '../lib/vault.ts'

type Voce = { id: keyof typeof INFO; servizio?: IdServizio; installabile?: boolean; nota: string }
const VOCI: Voce[] = [
  { id: 'laya-mlx', servizio: 'laya-mlx', installabile: true, nota: 'Piccolo, veloce, gira sul Mac.' },
  { id: 'rizzo-flow', servizio: 'rizzo-flow', installabile: true, nota: 'Gira sul Mac con la GPU Apple. Scarica programma e modello: alcuni GB, può volerci un po’.' },
  { id: 'thx-02', servizio: 'thx-02', installabile: true, nota: 'Guarda anche le immagini. Su Mac gira sul processore, quindi è lento: circa 10 GB da scaricare.' },
  { id: 'clm', nota: 'Richiede un computer con GPU: non gira su questo Mac.' },
  { id: 'jev', nota: 'Servizio in cloud di TypeSafe: serve la tua chiave API (la crei su console.typesafe.ai). Ogni decisione manda lo stato fuori dal Mac.' },
]

/** Decisori per ruolo: Monos cerca da solo quelli già presenti sul Mac e, dove può, li installa con un pulsante. La scelta del migliore per ruolo è nostra, non dell'utente. */
export function DecisoriRuoli() {
  const { servizi, letto, aggiorna } = useServizi()
  const [msg, setMsg] = useState('')
  const [chiaveJev, setChiaveJev] = useState('')
  const [jevOk, setJevOk] = useState(() => vaultHa('decisore-jev'))
  const salvaJev = async () => { setMsg(''); const r = await salvaNelVault('decisore-jev', 'typesafe', chiaveJev.trim(), { etichetta: 'Jev' }); if (r.ok) { setChiaveJev(''); setJevOk(true) } else setMsg(r.motivo) }
  const base = ponteMac()?.base ?? null
  const installa = async (id: IdServizio) => { setMsg(''); const ok = await azioneServizio(base, 'installa', id); if (!ok) setMsg('L’app Mac non ha accettato la richiesta.'); void aggiorna() }
  const avvia = async (id: IdServizio) => { setMsg(''); const ok = await azioneServizio(base, 'avvia', id); if (!ok) setMsg('Non sono riuscito ad avviarlo.'); setTimeout(() => void aggiorna(), 2500) }

  return (
    <div className="flex flex-col gap-4">
      <Carta className="flex flex-col gap-3">
        <h2 className="m-0 text-titolo font-semibold">Decisori per ruolo</h2>
        <p className="m-0 text-base text-testo-2">Sono piccoli modelli facoltativi che aiutano il Cognitive Core e i bracci a scegliere cosa fare. Non servono per chattare. Senza di loro funziona tutto con le regole fisse. Monos li cerca da solo sul tuo Mac; la scelta del migliore per ogni ruolo la facciamo noi con le nostre prove.</p>
        {!base && <p role="status" className="m-0 text-base text-testo-2">Per cercarli serve l’app Mac.</p>}
        {base && !letto && <p role="status" className="m-0 text-base text-testo-2">Controllo sul Mac…</p>}
        {base && letto && !servizi && <p role="status" className="m-0 text-base text-errore">L’app Mac non ha risposto.</p>}
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {VOCI.map((v) => {
            const st = v.servizio ? servizi?.[v.servizio] : undefined
            return (
              <li key={v.id} className="vetro-piano flex flex-wrap items-center gap-3 rounded-s p-3">
                <span className="flex min-w-0 flex-1 basis-56 flex-col">
                  <span className="text-corpo font-semibold">{INFO[v.id].nome}</span>
                  <span className="text-nota text-testo-2">{st?.errore ?? v.nota}</span>
                </span>
                {st?.attivo ? <Pillola segno="viva">Attivo</Pillola>
                  : st?.inCorso ? <Pillola segno="attesa">Installo… può volerci qualche minuto</Pillola>
                  : v.installabile && servizi ? (st?.installato
                    ? <Pulsante onClick={() => void avvia(v.servizio as IdServizio)}>Avvia</Pulsante>
                    : <Pulsante tono="primario" onClick={() => void installa(v.servizio as IdServizio)}>Scarica e installa</Pulsante>)
                  : servizi && v.servizio ? <Pillola segno="esempio">Non trovato</Pillola> : null}
                {v.id === 'jev' && (
                  <span className="flex w-full flex-wrap items-center gap-2">
                    <label htmlFor="chiave-jev" className="sr-only">Chiave API di Jev</label>
                    <Campo id="chiave-jev" type="password" autoComplete="off" placeholder={jevOk ? 'Chiave salvata nel portachiavi' : 'Chiave API'} value={chiaveJev} onChange={(e) => setChiaveJev(e.target.value)} />
                    <Pulsante tono="primario" disabled={!chiaveJev.trim() || !base} onClick={() => void salvaJev()}>Salva la chiave</Pulsante>
                    {jevOk && <Pillola segno="fatto">Chiave salvata</Pillola>}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
        {msg && <p role="status" className="m-0 text-base text-errore">{msg}</p>}
      </Carta>

      <Carta className="flex flex-col gap-2">
        <h3 className="m-0 text-corpo font-semibold">Chi decide, ruolo per ruolo</h3>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {RUOLI.map((r) => (
            <li key={r} className="flex flex-col"><span className="text-base font-semibold">{NOME_RUOLO[r]}: regole fisse</span><span className="text-nota text-testo-2">{REQUISITI[r].descrizione}. Quando avremo provato i decisori sul tuo tipo di scelte, Monos userà il migliore.</span></li>
          ))}
        </ul>
      </Carta>
    </div>
  )
}
