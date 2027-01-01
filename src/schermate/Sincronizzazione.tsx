import { useState, useSyncExternalStore, useEffect } from 'react'
import { useStato, azioni, collegamentoSalvato } from '../stato.ts'
import { Carta, Pulsante, Pillola } from '../ui/Base.tsx'
import { Interruttore } from '../ui/Interruttore.tsx'
import { inGuscio, leggiRete, ascoltaRete, impostaRete, chiediRete } from '../nativo.ts'

import { Campo } from '../ui/Campo.tsx'
import qrcode from 'qrcode-generator'
import { provaCollegamento, messaggioProva } from '../lib/provaCollegamento.ts'
import { creaCodiceCollegamento, leggiCodiceCollegamento } from '../lib/codiceCollegamento.ts'

/** Collegamento al PC, a passi. Sul Mac: acceso → copia il codice. Sul telefono o altrove: incolla il codice e collega. */
export function Sincronizzazione() {
  const { sincronia: s } = useStato()
  const guscio = inGuscio()
  const rete = useSyncExternalStore(ascoltaRete, leggiRete)
  const [incolla, setIncolla] = useState('')
  const [copiato, setCopiato] = useState(false)
  const [avviso, setAvviso] = useState('')
  const [prova, setProva] = useState('')
  const verifica = (c: { base: string; codice: string }) => { setProva('Controllo…'); void provaCollegamento(c).then((e) => setProva(messaggioProva(e))) }
  useEffect(() => { if (guscio) chiediRete() }, [guscio])
  useEffect(() => { if (!guscio && s.attiva) { const c = collegamentoSalvato(); if (c) verifica(c) } }, [guscio, s.attiva])   // eslint-disable-line react-hooks/exhaustive-deps

  const stato = !s.attiva ? <Pillola segno="esempio">Non collegato</Pillola>
    : s.collegato ? <Pillola segno="viva">Collegato</Pillola>
    : <Pillola segno="errore">Non raggiungibile</Pillola>
  const ind = rete?.indirizzi.find((i) => i.tipo === 'tailscale') ?? rete?.indirizzi[0]
  const codice = rete?.attiva && !rete.errore && ind ? creaCodiceCollegamento({ base: `http://${ind.ip}:${rete.porta}`, codice: rete.codice }) : ''
  const qr = (() => {
    if (!codice) return ''
    try { const q = qrcode(0, 'L'); q.addData(`monos://collega?c=${encodeURIComponent(codice.slice(6))}`); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }) } catch { return '' }
  })()
  const Passo = ({ n, children }: { n: number; children: React.ReactNode }) => (
    <li className="flex items-start gap-3"><span aria-hidden className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-vetro text-base font-semibold">{n}</span><div className="flex min-w-0 flex-1 flex-col gap-2 text-base">{children}</div></li>
  )

  return (
    <Carta className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-titolo font-semibold">Collegamento al PC</h2>
        {stato}
      </div>
      <p className="m-0 text-base text-testo-2">Per ritrovare sul telefono la stessa chat del Mac, con la voce e i programmi del Mac. Si fa una volta sola.</p>
      {s.errore && <p role="status" className="m-0 text-base text-errore">{s.errore}</p>}

      {guscio ? (
        <ol className="m-0 flex list-none flex-col gap-4 p-0">
          <Passo n={1}>
            <span>Serve <strong>Tailscale</strong> sul Mac e sul telefono, con lo stesso account (gratis).</span>
            <div><a className="inline-flex min-h-11 items-center rounded-m border border-bordo-forte px-4 text-base font-semibold" href="https://tailscale.com/download">Scarica Tailscale</a></div>
            <Interruttore acceso={!!rete?.attiva} onCambia={(v) => impostaRete({ attiva: v })} etichetta="Consenti il collegamento dal telefono"
              descrizione="Acceso: il telefono si collega con un codice." />
            {rete?.attiva && (
              <Interruttore acceso={!!rete.soloTailscale} onCambia={(v) => impostaRete({ soloTailscale: v })} etichetta="Solo da Tailscale"
                descrizione="Consigliato: cifrato e invisibile alla rete di casa. Serve Tailscale su Mac e telefono, con lo stesso account." />
            )}
            {rete?.errore && <p role="status" className="m-0 text-base text-errore">{rete.errore}</p>}
          </Passo>
          <Passo n={2}>
            {codice ? (
              <>
                <span>Copia il codice di collegamento.</span>
                <div className="flex flex-wrap items-center gap-3">
                  <Pulsante tono="primario" onClick={() => { void navigator.clipboard?.writeText(codice).then(() => { setCopiato(true); setTimeout(() => setCopiato(false), 3000) }, () => setCopiato(false)) }}>{copiato ? 'Copiato' : 'Copia il codice'}</Pulsante>
                  <Pulsante onClick={() => impostaRete({ attiva: true, rigenera: true })}>Nuovo codice</Pulsante>
                </div>
                {qr && (
                  <div className="flex flex-col items-start gap-1">
                    <div role="img" aria-label="Codice QR di collegamento" className="h-44 w-44 rounded-s bg-white p-1 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
                    <span className="text-testo-2">Oppure inquadralo con la fotocamera del telefono: si apre MONOS e si collega da solo.</span>
                  </div>
                )}
                <span className="select-all break-all rounded-s bg-vetro px-3 py-2 font-mono text-sm text-testo-2">{codice}</span>
                {ind?.tipo !== 'tailscale' && <span className="text-testo-2">Non trovo Tailscale su questo Mac: il codice funziona solo a casa, sulla stessa rete Wi-Fi.</span>}
              </>
            ) : <span className="text-testo-2">Accendi il passo 1 per avere il codice.</span>}
          </Passo>
          <Passo n={3}>
            <span>Sul telefono apri la fotocamera e inquadra il QR: si apre MONOS e si collega da solo. Se non va, nell’app MONOS del telefono: Impostazioni → Collegamento al PC → incolla il codice.</span>
            <span className="text-testo-2">Il codice è come una password: non darlo a nessuno.</span>
          </Passo>
        </ol>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-4 p-0">
          <Passo n={1}>
            <span>Installa <strong>Tailscale</strong> sul telefono e accedi con lo stesso account del Mac. È gratis e serve per raggiungere il Mac da fuori casa, in modo cifrato.</span>
            <div><a className="inline-flex min-h-11 items-center rounded-m border border-bordo-forte px-4 text-base font-semibold" href="https://play.google.com/store/apps/details?id=com.tailscale.ipn">Scarica Tailscale</a></div>
          </Passo>
          <Passo n={2}>
            <span>Sul Mac apri MONOS → Impostazioni → <strong>Collegamento al PC</strong> e inquadra il QR con la fotocamera: MONOS si apre e si collega da solo.</span>
            <details className="text-base text-testo-2"><summary className="cursor-pointer">Il QR non va? Incolla il codice</summary>
              <div className="mt-2 flex flex-col gap-2">
                <Campo id="sync-codice" aria-label="Codice di collegamento" autoComplete="off" spellCheck={false} placeholder="MONOS:…" value={incolla} onChange={(e) => { setIncolla(e.target.value); setAvviso('') }} />
                <div><Pulsante tono="primario" disabled={!incolla.trim()} onClick={() => {
                  const c = leggiCodiceCollegamento(incolla)
                  if (!c) { setAvviso('Questo non sembra un codice di collegamento: copialo di nuovo dal Mac, per intero.'); return }
                  azioni.collegaNucleo(c); setIncolla(''); setAvviso(''); verifica(c)
                }}>Collega</Pulsante></div>
              </div>
            </details>
            {avviso && <span role="status" className="text-errore">{avviso}</span>}
          </Passo>
          {s.attiva && (
            <Passo n={3}>
              <div className="flex flex-wrap gap-3">
                <Pulsante onClick={() => { const c = collegamentoSalvato(); if (c) verifica(c) }}>Verifica il collegamento</Pulsante>
                <Pulsante onClick={() => azioni.collegaNucleo(null)}>Scollega</Pulsante>
              </div>
              {prova && <span role="status" className={prova.startsWith('Collegato') ? '' : 'text-errore'}>{prova}</span>}
            </Passo>
          )}
        </ol>
      )}
    </Carta>
  )
}
