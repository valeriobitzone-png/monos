import { useEffect, useMemo, useState } from 'react'
import { Scelta } from '../ui/Scelta.tsx'
import { Campo } from '../ui/Campo.tsx'
import { Pulsante, Pillola } from '../ui/Base.tsx'
import { Switch } from '../ui/shadcn/switch.tsx'
import { FRAMEWORK, ETICHETTA_RISCHIO, caricaPlugin, salvaPlugin, nuovoProprio, nomeFramework, daInventario, leggiRepo, unisci, type Framework, type Plugin, type EsitoFonte } from '../lib/plugin.ts'
import { scansiona } from '../dna/scanner.ts'
import { ponteMac } from '../lib/vault.ts'
import { suona } from '../lib/suoni.ts'
import { useDescrizioni } from '../i18n/useDescrizioni.ts'

type Filtro = 'tutti' | Framework
type FwLetto = Exclude<Framework, 'proprio'>
interface Letto { plugin: Plugin[]; mac: { rilevato: boolean; nota: string } | null; repo: EsitoFonte[] }
const MASSIMO = 60
const ETICHETTA_ORIGINE = { mac: 'Sul Mac', repo: 'Nel repo', 'mac+repo': 'Sul Mac e nel repo', proprio: 'Aggiunto da te' } as const

/** Plugin e connettori letti dai framework: dal Mac (cosa è installato davvero) e dai loro repository (cosa offrono). L'interruttore dà ai MONOS il permesso di usarli; ciò che scrive o tocca il Mac passa comunque dalle Approvazioni. */
export function PluginImpostazioni() {
  const [st, setSt] = useState(caricaPlugin)
  const [filtro, setFiltro] = useState<Filtro>('tutti')
  const [cerca, setCerca] = useState('')
  const [tutti, setTutti] = useState(false)
  const [nome, setNome] = useState(''), [indirizzo, setIndirizzo] = useState('')
  const [letto, setLetto] = useState<Record<FwLetto, Letto> | null>(null)
  const [giro, setGiro] = useState(0)

  useEffect(() => {
    const ac = new AbortController()
    void (async () => {
      const ponte = ponteMac()
      const r = await Promise.all(FRAMEWORK.map(async ({ id }): Promise<[FwLetto, Letto]> => {
        const [inv, repo] = await Promise.all([ponte ? scansiona(ponte, id, ac.signal) : Promise.resolve(null), leggiRepo(id, ac.signal)])
        const mac = inv ? daInventario(id, inv) : []
        return [id, { plugin: unisci(mac, repo.voci), mac: inv ? { rilevato: inv.rilevato, nota: inv.note[0] ?? '' } : null, repo: repo.esiti }]
      }))
      if (!ac.signal.aborted) setLetto(Object.fromEntries(r) as Record<FwLetto, Letto>)
    })()
    return () => ac.abort()
  }, [giro])

  const letti: Plugin[] = useMemo(() => letto ? FRAMEWORK.flatMap(({ id }) => letto[id].plugin) : [], [letto])
  const tuttiPlugin: Plugin[] = [...letti, ...st.propri]
  const q = cerca.trim().toLowerCase()
  const filtrati = tuttiPlugin.filter((p) => (filtro === 'tutti' || p.framework === filtro) && (!q || p.nome.toLowerCase().includes(q) || p.cosa.toLowerCase().includes(q)))
  const lista = tutti || q ? filtrati : filtrati.slice(0, MASSIMO)
  const descr = useDescrizioni(useMemo(() => lista.map((p) => p.cosa), [lista]))
  const agg = (n: typeof st) => { setSt(n); salvaPlugin(n) }
  const alterna = (id: string, v: boolean) => { suona('tocco'); agg({ ...st, abilitati: v ? [...new Set([...st.abilitati, id])] : st.abilitati.filter((x) => x !== id) }) }
  return (
    <div className="flex flex-col gap-3">
      <Scelta<Filtro> etichetta="Framework" valore={filtro} onCambia={setFiltro}
        opzioni={[{ id: 'tutti', nome: 'Tutti' }, ...FRAMEWORK.map((f) => ({ id: f.id as Filtro, nome: f.nome })), { id: 'proprio', nome: 'Tuoi' }]} className="[&_button]:min-w-16 [&_button]:px-4" />
      <Campo aria-label="Cerca un plugin" placeholder="Cerca per nome o descrizione" value={cerca} onChange={(e) => setCerca(e.target.value)} />
      <div className="flex flex-col gap-1" role="status" aria-live="polite">
        {!letto && <p className="m-0 text-base text-testo-2">Sto leggendo i framework…</p>}
        {letto && FRAMEWORK.map(({ id, nome: n }) => {
          const l = letto[id]
          const sulMac = l.mac ? (l.mac.rilevato ? `${l.plugin.filter((p) => p.origine !== 'repo').length} sul Mac` : 'non trovato sul Mac') : 'app Monos non raggiungibile'
          const repoOk = l.repo.filter((e) => e.ok).reduce((a, e) => a + e.voci, 0)
          const repoErr = l.repo.filter((e) => !e.ok)
          return <p key={id} className="m-0 text-nota text-testo-2"><span className="font-semibold text-testo">{n}</span> · {sulMac} · {repoOk} nel repo{repoErr.length ? ` · ${repoErr.map((e) => `non letto: ${e.fonte} · ${e.nota}`).join(' · ')}` : ''}</p>
        })}
      </div>
      {descr.mancano > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Pulsante type="button" disabled={!descr.puoTradurre || descr.inCorso} onClick={() => void descr.traduci()}>{descr.inCorso ? 'Traduco…' : 'Traduci le descrizioni'}</Pulsante>
          <span className="text-nota text-testo-2" role="status">{descr.puoTradurre ? `${descr.mancano} in inglese: le traduce il modello di un MONOS collegato.` : 'Collega un MONOS per tradurre le descrizioni inglesi: intanto restano in originale.'}</span>
          {descr.esito && <span className="text-nota text-testo-2">{descr.esito}</span>}
        </div>
      )}
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {lista.map((p) => {
          const acceso = st.abilitati.includes(p.id)
          return (
            <li key={p.id} className="vetro-piano flex items-center gap-3 rounded-s px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="m-0 flex flex-wrap items-center gap-2 text-corpo font-semibold">{p.url ? <a href={p.url} target="_blank" rel="noreferrer" className="text-inherit underline-offset-2 hover:underline">{p.nome}</a> : p.nome}
                  <span className="rounded-capsula border border-bordo-forte px-2 text-nota font-semibold text-testo-2">{p.tipo}</span>
                </p>
                <p className="m-0 line-clamp-2 text-base text-testo-2">{descr.testo(p.cosa).testo}{descr.testo(p.cosa).originale && <span className="text-nota"> (originale)</span>}</p>
                <p className="m-0 text-nota text-testo-2">{nomeFramework(p.framework)} · {ETICHETTA_ORIGINE[p.origine]} · {ETICHETTA_RISCHIO[p.rischio]}{p.rischio !== 'lettura' ? ' · con approvazione' : ''}</p>
              </div>
              <Switch size="capsula" checked={acceso} onCheckedChange={(v) => alterna(p.id, v)} aria-label={`Consenti ${p.nome}`} />
              {p.framework === 'proprio' && <button type="button" aria-label={`Rimuovi ${p.nome}`} onClick={() => agg({ abilitati: st.abilitati.filter((x) => x !== p.id), propri: st.propri.filter((x) => x.id !== p.id) })}
                className="min-h-11 min-w-11 cursor-pointer rounded-s text-testo-2 hover:bg-vetro"><svg aria-hidden="true" className="mx-auto" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg></button>}
            </li>
          )
        })}
        {letto && lista.length === 0 && <li className="text-base text-testo-2">Nessun plugin per questa ricerca.</li>}
      </ul>
      {!tutti && !q && filtrati.length > MASSIMO && <Pulsante onClick={() => setTutti(true)}>Mostra tutti ({filtrati.length})</Pulsante>}
      <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); const p = nuovoProprio(nome, indirizzo); if (!p) return; agg({ ...st, propri: [...st.propri, p] }); setNome(''); setIndirizzo('') }}>
        <Campo aria-label="Nome del connettore" placeholder="Nome (es. Linear)" value={nome} onChange={(e) => setNome(e.target.value)} />
        <Campo aria-label="Indirizzo o comando MCP" placeholder="Indirizzo https o comando MCP" value={indirizzo} onChange={(e) => setIndirizzo(e.target.value)} />
        <Pulsante type="submit" disabled={!nome.trim() || !indirizzo.trim()}>Aggiungi</Pulsante>
      </form>
      <div className="flex flex-wrap items-center gap-2"><Pillola segno={letti.length ? 'fatto' : 'attesa'}>{letti.length ? 'Letto dai framework' : 'Nessuna fonte letta'}</Pillola>
        <p className="m-0 text-base text-testo-2">«Sul Mac» è ciò che l’app Monos trova installato; «Nel repo» è ciò che il framework pubblica su GitHub. Le chiavi non stanno qui: vanno nel Vault.</p>
        <Pulsante onClick={() => { try { localStorage.removeItem('mono.plugin.repo.v1') } catch { /* nulla */ } setLetto(null); setGiro((g) => g + 1) }}>Rileggi</Pulsante></div>
    </div>
  )
}
