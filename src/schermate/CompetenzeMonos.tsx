// Scheda «Competenze» dell'editor: Smart Presets + Skill DNA.
// Il nome suggerisce un profilo; il framework collegato dice cosa c'è davvero; MONOS mostra da dove viene ogni capacità, cosa è effettivo
// e cosa chiede il tuo consenso. Nulla viene installato o collegato senza una conferma.
import { useEffect, useMemo, useState } from 'react'
import { useStato } from '../stato.ts'
import { Pulsante, Carta } from '../ui/Base.tsx'
import { Interruttore } from '../ui/Interruttore.tsx'
import { AreaTesto } from '../ui/Campo.tsx'
import type { Monos } from '../monos.ts'
import { PROFILI } from '../dna/profili.ts'
import { catalogo, profiloDi, aggiungiPack, rimuoviPack, leggiProve, salvaProve } from '../dna/catalogo.ts'
import { proponi } from '../dna/risolutore.ts'
import { frameworkDi, nomeFramework, scansiona, inventarioNonVerificato, canaleDi, type Inventario } from '../dna/scanner.ts'
import { abbina, type CapAbbinata, type StatoCap } from '../dna/abbinatore.ts'
import { verifica, componiIstruzioni, eseguiProve, separaBase, type Azione } from '../dna/verificatore.ts'
import { manifestoMono, esportaPack, skillMd, idSkill } from '../dna/manifesto.ts'
import { ponteMac } from '../lib/vault.ts'
import { connessione } from '../lib/collega.ts'
import { chatPunto } from '../lib/provider.ts'
import { chiaveDi } from '../lib/chiavi.ts'
import { useDescrizioni } from '../i18n/useDescrizioni.ts'
import { CATEGORIE, NESSUN_PERMESSO, attivi, supportate, normalizzaPermessi, type Categoria } from '../lib/permessiProgramma.ts'
import { Campo } from '../ui/Campo.tsx'

const ETICHETTA: Record<StatoCap, { forma: string; testo: string }> = {
  ereditata: { forma: '◆', testo: 'Dal framework' },
  fornita: { forma: '▣', testo: 'Fornita da MONOS' },
  utente: { forma: '●', testo: 'Aggiunta da te' },
  mancante: { forma: '○', testo: 'Mancante' },
  da_verificare: { forma: '◇', testo: 'Da verificare' },
}

function Riga({ v, effettiva, bloccata, descr }: { v: CapAbbinata; effettiva: boolean; bloccata?: string; descr: (t: string) => { testo: string; originale: boolean } }) {
  const e = ETICHETTA[v.stato]
  return (
    <li className="flex flex-col gap-0.5 border-b border-bordo py-2 last:border-b-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-corpo font-semibold">{v.cap.nome}</span>
        <span className="inline-flex items-center gap-1 rounded-capsula border border-bordo-forte px-2 py-0.5 text-nota"><span aria-hidden="true">{e.forma}</span>{e.testo}{v.stato === 'ereditata' && v.verificata === false ? ' · dichiarata' : ''}</span>
        <span className="text-nota text-testo-2">{v.cap.livello === 'base' ? 'Base' : v.cap.livello === 'opzionale' ? 'Opzionale' : 'Con permesso'}</span>
        <span className="ml-auto text-nota font-semibold">{effettiva ? 'Attiva' : bloccata ? 'Bloccata' : 'Non attiva'}</span>
      </div>
      {v.voce && <p className="m-0 text-nota text-testo-2">Richiama «{v.voce.nome}» del framework{v.voce.descrizione ? ` · ${descr(v.voce.descrizione).testo}` : ''}</p>}
      {(bloccata || v.nota) && <p className="m-0 text-nota text-testo-2">{bloccata ?? v.nota}</p>}
    </li>
  )
}

export function CompetenzeMonos({ m, imposta, idBozza }: { m: Omit<Monos, 'id'>; imposta: <K extends keyof Omit<Monos, 'id'>>(k: K, v: Omit<Monos, 'id'>[K]) => void; idBozza: string }) {
  const { impostazioni, collegamento, chiave } = useStato()
  const [rev, setRev] = useState(0)                       // si incrementa quando cambia il catalogo (import/rimozione)
  const cat = useMemo(() => catalogo(), [rev])            // eslint-disable-line react-hooks/exhaustive-deps
  const proposte = useMemo(() => proponi(m.nome), [m.nome])
  const profilo = profiloDi(m.profilo) ?? undefined
  const fw = frameworkDi(m)
  const [inv, setInv] = useState<Inventario>(() => inventarioNonVerificato(fw))
  const [scansione, setScansione] = useState<'idle' | 'in_corso'>('idle')
  const [consensi, setConsensi] = useState<string[]>(m.dna?.consensi ?? [])
  const [aggiunte, setAggiunte] = useState<string>((m.dna?.aggiunte ?? []).join('\n'))
  const [msg, setMsg] = useState('')
  const [blueprint, setBlueprint] = useState('')
  const [prove, setProve] = useState<{ ok: number; tot: number; stato: 'idle' | 'corso' | 'errore'; nota?: string }>(() => ({ ok: 0, tot: 0, stato: 'idle' }))
  const [importa, setImporta] = useState('')
  const [erroriImporta, setErroriImporta] = useState<string[]>([])

  // cambiare collegamento cambia il framework: l'identità resta, le capacità si ricalcolano
  useEffect(() => { setInv(inventarioNonVerificato(fw)) }, [fw])

  const listaAggiunte = aggiunte.split('\n').map((s) => s.trim()).filter(Boolean)
  const piano = profilo ? abbina(profilo, inv, listaAggiunte) : null
  const descrizioni = useDescrizioni(useMemo(() => (piano?.voci ?? []).map((x) => x.voce?.descrizione ?? '').filter(Boolean), [piano]))
  const concessi = attivi(m.permessiProgramma, m.abbonamento)
  const esito = piano ? verifica(piano, inv, consensi, concessi) : null

  async function verificaAmbiente() {
    setScansione('in_corso'); setMsg('')
    const r = await scansiona(ponteMac(), fw)
    setInv(r); setScansione('idle')
    setMsg(r.rilevato ? `Letto ${nomeFramework(fw)}: ${r.voci.filter((v) => v.verificata).length} voci trovate.` : r.note[0] ?? '')
  }

  function applica() {
    if (!profilo || !piano || !esito) return
    imposta('profilo', profilo.id)
    imposta('dna', { v: 1, framework: fw, consensi, aggiunte: listaAggiunte, ts: Date.now() })
    imposta('istruzioni', componiIstruzioni(piano, esito, separaBase(m.istruzioni)))
    setMsg('Profilo applicato. Le istruzioni sono aggiornate: ricorda di salvare.')
  }
  function togli() {
    imposta('profilo', undefined); imposta('dna', undefined); imposta('istruzioni', separaBase(m.istruzioni) || undefined)
    setMsg('Profilo tolto: restano le tue istruzioni.')
  }

  async function aggiungiAlFramework(a: Extract<Azione, { tipo: 'skillpack' }>) {
    const pon = ponteMac()
    if (!pon || !profilo) { setMsg('Serve l’app Monos sul Mac.'); return }
    try {
      const r = await fetch(`${pon.base.replace(/\/+$/, '')}/mono/v1/skillpack`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...(pon.codice ? { Authorization: `Bearer ${pon.codice}` } : {}) },
        body: JSON.stringify({ framework: fw, id: idSkill(profilo), contenuto: skillMd(profilo), consenso: true }),
      })
      const j = (await r.json()) as { ok?: boolean; percorso?: string; errore?: string }
      setMsg(j.ok ? `Aggiunto in ${j.percorso}. Non ho toccato altro.` : j.errore ?? 'Non sono riuscito ad aggiungerlo.')
      void a
      if (j.ok) void verificaAmbiente()
    } catch { setMsg('Impossibile raggiungere l’app Monos sul Mac.') }
  }

  async function eseguiLeProve() {
    if (!profilo || !piano || !esito) return
    const bozza: Monos = { ...m, id: idBozza, istruzioni: componiIstruzioni(piano, esito, separaBase(m.istruzioni)) }
    const conn = connessione(bozza, { url: impostazioni.url, chiave, collegato: collegamento.stato === 'collegato', modelli: collegamento.modelli }, chiaveDi(idBozza))
    if (!conn.pronto) { setProve({ ok: 0, tot: 0, stato: 'errore', nota: conn.motivo }); return }
    setProve({ ok: 0, tot: 0, stato: 'corso' })
    const chiama = async (prompt: string) => {
      let acc = ''
      for await (const e of chatPunto(conn.punto, { modello: conn.modello, storia: [{ ruolo: 'utente', testo: prompt }], sistema: bozza.istruzioni })) if (e.t === 'testo') acc += e.v
      return acc
    }
    const r = await eseguiProve(profilo.prove, chiama)
    if (r.qualita === null) { setProve({ ok: 0, tot: 0, stato: 'errore', nota: 'Il modello non ha risposto: nessuna misura salvata.' }); return }
    const ok = r.esiti.filter((x) => x.ok).length
    salvaProve(profilo.id, fw, conn.modello, ok, r.esiti.length)
    setProve({ ok, tot: r.esiti.length, stato: 'idle' })
  }
  const misura = profilo ? leggiProve(profilo.id, fw, m.modello ?? '') : null

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-2" aria-label="Profilo">
        <p className="m-0 text-base font-semibold">Profilo</p>
        {!profilo && proposte[0] && (
          <Carta className="flex flex-col gap-2">
            <p className="m-0 text-corpo">Suggerito dal nome: <strong>{proposte[0].profilo.ruolo}</strong></p>
            <p className="m-0 text-nota text-testo-2">{proposte[0].perche}. È una proposta: la scegli tu.</p>
            <Pulsante type="button" tono="primario" onClick={() => imposta('profilo', proposte[0].profilo.id)}>Usa «{proposte[0].profilo.nome}»</Pulsante>
          </Carta>
        )}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Profili disponibili">
          {cat.map((p) => (
            <button key={p.id} type="button" aria-pressed={m.profilo === p.id} onClick={() => imposta('profilo', m.profilo === p.id ? undefined : p.id)}
              className={`min-h-11 cursor-pointer rounded-capsula border px-4 text-corpo font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${m.profilo === p.id ? 'border-testo bg-vetro-2' : 'border-bordo-forte hover:bg-vetro-2'}`}>
              {m.profilo === p.id ? '● ' : ''}{p.nome}
            </button>
          ))}
        </div>
        {profilo && <p className="m-0 text-nota text-testo-2"><strong>{profilo.ruolo}.</strong> {profilo.sapra}</p>}
      </section>

      {profilo && piano && esito && (
        <>
          <section className="flex flex-col gap-2" aria-label="Ambiente">
            <p className="m-0 text-base font-semibold">Ambiente: {nomeFramework(fw)}</p>
            <p className="m-0 text-nota text-testo-2">
              {canaleDi(fw) === 'harness' ? 'Gli strumenti del programma lavorano con le sue regole e le sue conferme.'
                : canaleDi(fw) === 'programma' ? (concessi.length ? 'Monos lo lancia con i permessi che gli dai qui sotto: fa solo quello.' : 'Di base risponde soltanto. Per fargli usare strumenti, file o connettori accendi i permessi qui sotto.')
                : 'Un modello senza strumenti propri: riceve istruzioni, non capacità operative. Per fargli fare cose collega un programma o un harness.'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Pulsante type="button" onClick={() => void verificaAmbiente()} disabled={scansione === 'in_corso' || fw === 'modello'}>{scansione === 'in_corso' ? 'Leggo…' : inv.rilevato ? 'Rileggi ambiente' : 'Verifica ambiente'}</Pulsante>
              <span className="text-nota text-testo-2" role="status">{inv.rilevato ? 'Verificato su questo Mac' : 'Non verificato'}</span>
            </div>
            {inv.note.map((n) => <p key={n} className="m-0 text-nota text-testo-2">{n}</p>)}
          </section>

          {canaleDi(fw) === 'programma' && (
            <section className="flex flex-col gap-2" aria-label="Cosa può fare il programma">
              <p className="m-0 text-base font-semibold">Cosa può fare il programma</p>
              {supportate(m.abbonamento).length === 0
                ? <p className="m-0 text-nota text-testo-2">Per {nomeFramework(fw)} Monos sa far rispettare solo la risposta in chat: gli strumenti restano spenti. Con Claude Code, Codex o Gemini CLI si possono dare permessi.</p>
                : (
                  <>
                    <p className="m-0 text-nota text-testo-2">Spento è spento: ogni permesso è tuo e vale solo per questo MONOS. Acquisti, accessi, eliminazioni e pubblicazioni chiedono sempre conferma.</p>
                    {CATEGORIE.map((k) => {
                      const ok = supportate(m.abbonamento).includes(k.id)
                      return <Interruttore key={k.id} acceso={!!m.permessiProgramma?.[k.id as Categoria] && ok} disabilitato={!ok}
                        onCambia={(on) => imposta('permessiProgramma', normalizzaPermessi({ ...(m.permessiProgramma ?? NESSUN_PERMESSO), [k.id]: on }))}
                        etichetta={k.nome} descrizione={ok ? k.spiega : `${nomeFramework(fw)} non permette a Monos di limitarlo: resta spento.`} />
                    })}
                    {concessi.some((x) => x !== 'web' && x !== 'connettori') && (
                      <div className="flex flex-col gap-1">
                        <label htmlFor="cartella-lavoro" className="text-base font-semibold">Cartella di lavoro</label>
                        <Campo id="cartella-lavoro" autoComplete="off" spellCheck={false} value={m.permessiProgramma?.cartella ?? ''} placeholder="Vuota = una cartella riservata di Monos"
                          onChange={(e) => imposta('permessiProgramma', normalizzaPermessi({ ...(m.permessiProgramma ?? NESSUN_PERMESSO), cartella: e.target.value.trim() || undefined }))} />
                        <p className="m-0 text-nota text-testo-2">Percorso intero, per esempio /Users/tu/Progetti/sito. Il programma lavora lì dentro; lasciala vuota se non vuoi dargli i tuoi file.</p>
                      </div>
                    )}
                  </>
                )}
            </section>
          )}

          <section className="flex flex-col gap-1" aria-label="Capacità">
            <p className="m-0 text-base font-semibold">Capacità · origine e stato</p>
            <ul className="m-0 list-none p-0">
              {piano.voci.map((v) => {
                const b = esito.bloccate.find((x) => x.voce.cap.id === v.cap.id)
                return <Riga key={v.cap.id} v={v} effettiva={esito.effettive.includes(v)} bloccata={b?.motivo} descr={descrizioni.testo} />
              })}
            </ul>
            {esito.avvisi.map((a) => <p key={a} className="m-0 text-nota text-testo-2" role="note">{a}</p>)}
          </section>

          {esito.daApprovare.length > 0 && (
            <section className="flex flex-col gap-2" aria-label="Da approvare">
              <p className="m-0 text-base font-semibold">Da approvare da te</p>
              {esito.daApprovare.map((a) => a.tipo === 'permesso'
                ? <Interruttore key={`p-${a.id}`} acceso={consensi.includes(a.id)} onCambia={(on) => setConsensi((c) => on ? [...c, a.id] : c.filter((x) => x !== a.id))} etichetta={`Permesso: ${a.titolo}`} descrizione={a.dettaglio} />
                : (
                  <Carta key={`s-${a.id}`} className="flex flex-col gap-2">
                    <p className="m-0 text-corpo font-semibold">{a.titolo}</p>
                    <p className="m-0 text-nota text-testo-2">{a.dettaglio}</p>
                    <Pulsante type="button" onClick={() => void aggiungiAlFramework(a)}>Aggiungi a {nomeFramework(fw)}</Pulsante>
                  </Carta>
                ))}
            </section>
          )}

          <section className="flex flex-col gap-1" aria-label="Preferenze">
            <label htmlFor="aggiunte-dna" className="text-base font-semibold">Le tue preferenze</label>
            <AreaTesto id="aggiunte-dna" rows={3} maxLength={400} value={aggiunte} onChange={(e) => setAggiunte(e.target.value)} placeholder="Una per riga: ad esempio «risponde sempre in italiano»" />
          </section>

          <section className="flex flex-col gap-2" aria-label="Prove">
            <p className="m-0 text-base font-semibold">Prove di competenza</p>
            <p className="m-0 text-nota text-testo-2">{misura ? `Ultima misura: ${misura.ok}/${misura.tot} prove superate con questo modello.` : 'Non ancora misurata: la reputazione di un modello non basta per dire che sa fare questo lavoro.'}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Pulsante type="button" onClick={() => void eseguiLeProve()} disabled={prove.stato === 'corso'}>{prove.stato === 'corso' ? 'Provo…' : 'Esegui le prove'}</Pulsante>
              {prove.stato === 'idle' && prove.tot > 0 && <span className="text-nota font-semibold" role="status">{prove.ok}/{prove.tot} superate</span>}
              {prove.stato === 'errore' && <span className="text-nota text-errore" role="alert">{prove.nota}</span>}
            </div>
          </section>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Pulsante type="button" tono="primario" className="sm:flex-1" onClick={applica}>Applica al MONOS</Pulsante>
            <Pulsante type="button" className="sm:flex-1" onClick={() => setBlueprint(manifestoMono({ id: idBozza, nome: m.nome || 'MONOS' }, piano, esito, consensi))}>Genera blueprint</Pulsante>
            {m.profilo && <Pulsante type="button" tono="testo" onClick={togli}>Togli profilo</Pulsante>}
          </div>
          {blueprint && (
            <div className="flex flex-col gap-1">
              <label htmlFor="blueprint-dna" className="text-base font-semibold">Blueprint (YAML)</label>
              <AreaTesto id="blueprint-dna" readOnly rows={10} value={blueprint} className="font-mono text-nota" />
              <div className="flex gap-2">
                <Pulsante type="button" onClick={() => void navigator.clipboard?.writeText(blueprint).then(() => setMsg('Copiato.'))}>Copia</Pulsante>
                <Pulsante type="button" onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([blueprint], { type: 'text/yaml' })); a.download = `${idSkill(profilo)}.yaml`; a.click() }}>Scarica</Pulsante>
              </div>
            </div>
          )}
        </>
      )}

      <section className="flex flex-col gap-2" aria-label="SkillPack">
        <p className="m-0 text-base font-semibold">SkillPack condivisibili</p>
        <p className="m-0 text-nota text-testo-2">Il catalogo è aperto. Un pack importato viene controllato (niente chiavi, comandi o richieste di ignorare le regole) e resta spento finché non lo scegli.</p>
        {profilo && <Pulsante type="button" onClick={() => { const t = esportaPack(profilo); void navigator.clipboard?.writeText(t).then(() => setMsg('SkillPack copiato negli appunti.')) }}>Copia lo SkillPack «{profilo.nome}»</Pulsante>}
        <AreaTesto aria-label="Incolla uno SkillPack" rows={4} value={importa} onChange={(e) => setImporta(e.target.value)} placeholder="Incolla qui uno SkillPack (YAML)" />
        <Pulsante type="button" disabled={!importa.trim()} onClick={() => {
          const r = aggiungiPack(importa)
          if (r.ok) { setErroriImporta([]); setImporta(''); setRev((x) => x + 1); setMsg(`Aggiunto «${r.profilo.nome}». ${r.avvisi.join(' ')}`) } else setErroriImporta(r.motivi)
        }}>Controlla e importa</Pulsante>
        {erroriImporta.map((e) => <p key={e} className="m-0 text-nota text-errore" role="alert">{e}</p>)}
        {cat.filter((p) => !profiloDiSerie(p.id)).map((p) => (
          <div key={p.id} className="flex items-center gap-2"><span className="text-corpo">{p.nome} · importato</span>
            <Pulsante type="button" tono="testo" onClick={() => { rimuoviPack(p.id); setRev((x) => x + 1); if (m.profilo === p.id) imposta('profilo', undefined) }}>Rimuovi</Pulsante></div>
        ))}
      </section>
      {msg && <p className="m-0 text-nota text-testo-2" role="status">{msg}</p>}
    </div>
  )
}

const profiloDiSerie = (id: string) => PROFILI.some((p) => p.id === id)
