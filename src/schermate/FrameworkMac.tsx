import { useEffect, useState } from 'react'
import { Carta, Pillola, Pulsante } from '../ui/Base.tsx'
import { cercaProgrammi, type RigaProgramma, type StatoRiga } from '../lib/programmiAgenti.ts'
import { ponteMac } from '../lib/vault.ts'

const SEGNO: Record<StatoRiga, 'fatto' | 'attesa' | 'esempio'> = { pronto: 'fatto', 'da-accedere': 'attesa', trovato: 'attesa', 'non-avviabile': 'attesa', 'non-trovato': 'esempio' }
const NOME: Record<StatoRiga, string> = { pronto: 'Pronto', 'da-accedere': 'Da accedere', trovato: 'Trovato', 'non-avviabile': 'Trovato, non avviabile', 'non-trovato': 'Non trovato' }

/** Programmi per agenti sul Mac: li cerca sul serio (l'app Mac li prova) e dice per ciascuno cosa è verificato. Non installa e non avvia nulla. */
export function FrameworkMac() {
  const ponte = ponteMac()
  const base = ponte?.base ?? null
  const [righe, setRighe] = useState<RigaProgramma[] | null>(null)
  const [errore, setErrore] = useState('')
  const [giro, setGiro] = useState(0)
  useEffect(() => {
    if (!base) return
    let vivo = true
    setRighe(null); setErrore('')
    cercaProgrammi({ base, codice: ponte?.codice }).then((r) => { if (vivo) setRighe(r) }).catch((e: Error) => { if (vivo) setErrore(/40[13]/.test(e.message) ? 'Codice non valido: ricollega questo dispositivo al Mac.' : 'L’app Mac non ha risposto. Controlla che sia aperta.') })
    return () => { vivo = false }
  }, [base, ponte?.codice, giro])
  const trovati = (righe ?? []).filter((r) => r.stato !== 'non-trovato')
  const mancanti = (righe ?? []).filter((r) => r.stato === 'non-trovato')
  return (
    <Carta className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-titolo font-semibold">Programmi per agenti sul Mac</h2>
        <Pulsante tono="testo" onClick={() => setGiro((g) => g + 1)}>Cerca di nuovo</Pulsante>
      </div>
      <p className="m-0 text-base text-testo-2">L’app Mac cerca i programmi per agenti e prova se l’accesso è fatto. Quelli pronti si scelgono in un MONOS, sotto «Abbonamento». Non installa e non avvia nulla.</p>
      {!base ? <p role="status" className="m-0 text-base text-testo-2">Per cercarli serve il collegamento al Mac.</p>
        : errore ? <p role="status" className="m-0 text-base text-errore">{errore}</p>
        : !righe ? <p role="status" className="m-0 text-base text-testo-2">Cerco sul Mac…</p>
        : (
          <>
            <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Programmi trovati">
              {trovati.length === 0 && <li className="text-base text-testo-2">Nessun programma per agenti trovato su questo Mac.</li>}
              {trovati.map((r) => (
                <li key={r.id} className="vetro-piano flex flex-wrap items-center gap-3 rounded-s p-3">
                  <span className="min-w-0 flex-1 basis-40"><span className="block text-corpo font-semibold">{r.nome}</span><span className="block text-nota text-testo-2">{r.nota}</span></span>
                  <Pillola segno={SEGNO[r.stato]}>{NOME[r.stato]}</Pillola>
                </li>
              ))}
            </ul>
            {mancanti.length > 0 && (
              <details className="text-base">
                <summary className="min-h-11 cursor-pointer content-center text-testo-2">Non trovati ({mancanti.length})</summary>
                <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0">
                  {mancanti.map((r) => <li key={r.id} className="flex flex-wrap items-center gap-3"><span className="flex-1">{r.nome}</span>{r.pagina && <a href={r.pagina} target="_blank" rel="noreferrer" className="min-h-11 content-center underline">Apri la pagina per installarlo</a>}</li>)}
                </ul>
              </details>
            )}
          </>
        )}
    </Carta>
  )
}
