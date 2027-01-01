import { useState } from 'react'
import { Pulsante } from '../ui/Base.tsx'
import { aggiungi, decidi, promuovi, leggi, perTipo, TIPI_VOCE, type MemoriaProgetto as Mem, type TipoVoce } from '../lib/memoriaProgetto.ts'

const NOMI: Record<TipoVoce, string> = { fatto: 'Fatti', deduzione: 'Deduzioni (non verificate)', preferenza: 'Preferenze', suggerimento: 'Suggerimenti' }
const chiave = (id: string) => `mono.memoria.progetto.v1.${id}`

/** Memoria di un progetto: ogni voce ha fonte e data; le proposte di Monos aspettano la tua approvazione. */
export function MemoriaProgetto({ progettoId, nome, utente }: { progettoId: string; nome: string; utente: string }) {
  const [m, setM] = useState<Mem>(() => leggi(localStorage.getItem(chiave(progettoId)), progettoId))
  const [testo, setTesto] = useState('')
  const [tipo, setTipo] = useState<TipoVoce>('fatto')
  const salva = (n: Mem) => { setM(n); localStorage.setItem(chiave(progettoId), JSON.stringify(n)) }
  const giorno = (ts: number) => new Date(ts).toISOString().slice(0, 10)
  const attesa = m.proposte.filter((p) => p.stato === 'attesa')
  return (
    <details className="rounded-m border border-bordo p-3 text-corpo">
      <summary className="cursor-pointer font-medium">Memoria di «{nome}»{attesa.length ? ` · ${attesa.length} da approvare` : ''}</summary>
      <div className="mt-3 flex flex-col gap-3">
        {attesa.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center gap-2 rounded-s border border-dashed border-bordo p-2">
            <span className="min-w-0 flex-1">Monos propone come fatto: {p.voce.testo}</span>
            <Pulsante onClick={() => salva(decidi(m, p.id, true, utente, Date.now()))}>Approva</Pulsante>
            <Pulsante tono="testo" onClick={() => salva(decidi(m, p.id, false, utente, Date.now()))}>Rifiuta</Pulsante>
          </div>
        ))}
        {TIPI_VOCE.map((t) => perTipo(m, t).length > 0 && (
          <section key={t}>
            <h4 className="m-0 mb-1 text-corpo font-semibold">{NOMI[t]}</h4>
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {perTipo(m, t).map((v) => (
                <li key={v.id} className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1">{v.testo} <small className="opacity-70">[{v.fonte.tipo}: {v.fonte.rif}, {giorno(v.ts)}{v.autorizzataDa ? `, approvata da ${v.autorizzataDa}` : ''}]</small></span>
                  {t === 'deduzione' && <Pulsante tono="testo" onClick={() => salva(promuovi(m, v.id, utente, Date.now()))}>Conferma come fatto</Pulsante>}
                </li>
              ))}
            </ul>
          </section>
        ))}
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); const r = aggiungi(m, { tipo, testo: testo.trim(), fonte: { tipo: 'utente', rif: 'scritto da te' } }, Date.now()); if (r.esito !== 'rifiutata') { salva(r.memoria); setTesto('') } }}>
          <select aria-label="Tipo di voce" value={tipo} onChange={(e) => setTipo(e.target.value as TipoVoce)} className="rounded-s border border-bordo bg-transparent px-2 py-1">
            {TIPI_VOCE.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <input aria-label="Nuova voce di memoria" value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Cosa deve ricordare Monos di questo progetto" className="min-w-0 flex-1 rounded-s border border-bordo bg-transparent px-2 py-1" />
          <Pulsante type="submit" disabled={!testo.trim()}>Aggiungi</Pulsante>
        </form>
      </div>
    </details>
  )
}
