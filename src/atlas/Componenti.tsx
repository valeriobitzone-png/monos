// Vista «Componenti» dello Studio: ricerca nel catalogo verificato, anteprima dei widget, e «Porta nello Studio» con scheda di licenza.
import { useEffect, useMemo, useState } from 'react'
import { Carta, Pillola, Pulsante, Vuoto } from '../ui/Base.tsx'
import { studio } from '../dati/studioStato.ts'
import { cerca, type VoceCatalogo } from './ricerca.ts'
import { schedaDocumento } from './esporta.ts'
import { scegliSkill, designMd } from './skill.ts'

type Catalogo = { generatoIl: string; politica: string; ammesse: string[]; conteggio: Record<string, number>; componenti: (VoceCatalogo & { npm?: string; sha256?: string; repo?: string })[] }

export function Componenti() {
  const [cat, setCat] = useState<Catalogo | null>(null)
  const [q, setQ] = useState('')
  const [msg, setMsg] = useState('')
  useEffect(() => { let vivo = true; void import('./catalogo.json').then((m) => { if (vivo) setCat(m.default as unknown as Catalogo) }); return () => { vivo = false } }, [])

  const risultati = useMemo(() => {
    if (!cat || !q.trim()) return []
    return cerca(cat.componenti, q, { solo: ['APPROVED'], max: 8 })
  }, [cat, q])

  const regole = useMemo(() => (q.trim() ? scegliSkill(q) : []), [q])

  function portaScheda(v: Catalogo['componenti'][number]) {
    try { studio.nuovo(`Scheda ${v.nome}`, 'documento', schedaDocumento(v)); setMsg(`Scheda di ${v.nome} salvata nei Documenti dello Studio.`) } catch (e) { setMsg((e as Error).message) }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto" data-atlas>
      <Carta className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-base">
          <span className="font-semibold">Cosa ti serve?</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Es. un grafico a barre, un bordo che si illumina" className="min-h-11 rounded-s border border-bordo-forte bg-vetro px-3 text-corpo text-testo" />
        </label>
        {regole.length > 0 && (
          <div className="flex flex-col gap-1 text-base" data-regole>
            <span className="font-semibold">Regole attive (al massimo 3)</span>
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0">{regole.map((r) => <li key={r.skill.id}><Pillola segno="esempio">{r.skill.nome}</Pillola></li>)}</ul>
            <div><Pulsante onClick={() => { studio.nuovo('DESIGN.md', 'documento', designMd(q, regole)); setMsg('DESIGN.md salvato nei Documenti dello Studio.') }}>Porta DESIGN.md nello Studio</Pulsante></div>
          </div>
        )}
        {msg && <p role="status" className="m-0 text-base text-ok">{msg}</p>}
      </Carta>

      {q.trim() && (risultati.length === 0
        ? <Vuoto titolo="Nessun componente corrisponde" testo="Prova con altre parole." />
        : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Risultati">
            {risultati.map((r) => (
              <li key={r.voce.id} className="vetro flex flex-col gap-2 rounded-m p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-corpo">{r.voce.nome} <span className="font-normal text-testo-2">{r.voce.versione ?? ''}</span></strong>
                  <Pillola segno="fatto">Approvato</Pillola>
                </div>
                <p className="m-0 text-base">{r.voce.descrizione}</p>
                <p className="m-0 text-nota text-testo-2">Licenza {r.voce.licenza ?? 'non letta'} · {r.perche.join(' · ')} · punteggio {r.punteggio.toFixed(2)} (confidenza {r.confidenza.toFixed(2)})</p>
                {r.voce.condizioni.length > 0 && <ul className="m-0 pl-5 text-base">{r.voce.condizioni.map((c, i) => <li key={i}>{c}</li>)}</ul>}
                <div><Pulsante onClick={() => portaScheda(r.voce)}>Porta la scheda nello Studio</Pulsante></div>
              </li>
            ))}
          </ul>
        ))}
    </div>
  )
}
