import { useState } from 'react'
import { useStato, azioni } from '../stato.ts'
import { Campo, Menu } from '../ui/Campo.tsx'
import { CATEGORIE, TIPI_LAVORO, MAX_LAVORI, MAX_PROGETTI, finito, type Categoria, type LavoroV, type ProgettoV } from '../progetti.ts'
import { Pillola, Vuoto, Pulsante } from '../ui/Base.tsx'
import { Titolo } from '../ui/Titolo.tsx'
import { Schede } from '../ui/Schede.tsx'
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '../ui/shadcn/breadcrumb.tsx'
import { Avatar } from '../ui/Avatar.tsx'
import { Entra } from '../ui/effetti/Entra.tsx'
import { Luce } from '../ui/effetti/Luce.tsx'
import { IcoCubo, IcoCanvas, IcoIndietro, IcoPiu } from '../ui/Icone.tsx'
import { STATI, bloccatoDa, ordineTimeline, perResponsabile, type LavoroP, type StatoLavoro } from '../lib/progetto.ts'
import { suona } from '../lib/suoni.ts'

type Scheda = 'lavori' | 'team' | 'chat'
type Vista = 'elenco' | 'board' | 'timeline'
type Lavoro = LavoroV

const NOME_PRIORITA = { alta: 'Alta', media: 'Media', bassa: 'Bassa' } as const

function Riga({ l, tutti, pid }: { l: Lavoro; tutti: LavoroP[]; pid: string }) {
  const aspetta = bloccatoDa(l, tutti)
  return (
    <div className="vetro flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 rounded-m px-4 py-2">
      {l.tipo === '3D' ? <IcoCubo /> : <IcoCanvas />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-corpo font-semibold">{l.nome}</span>
        <span className="block truncate text-base text-testo-2">{l.chi} · priorità {NOME_PRIORITA[l.priorita].toLowerCase()}</span>
      </span>
      {aspetta.length > 0 && <Pillola segno="attesa">Aspetta {aspetta[0].nome}</Pillola>}
      <Menu<StatoLavoro> etichetta={`Stato di ${l.nome}`} valore={l.stato} opzioni={STATI.map((s) => ({ id: s.id, nome: s.nome }))} className="min-w-32"
        onCambia={(v) => { suona(v === 'fatto' ? 'consenso' : 'tocco'); azioni.cambiaLavoro(pid, l.id, { stato: v }) }} />
      <Pulsante tono="testo" aria-label={`Elimina il lavoro ${l.nome}`} onClick={() => { suona('tocco'); azioni.eliminaLavoro(pid, l.id) }}>Elimina</Pulsante>
    </div>
  )
}

function NuovoLavoro({ p }: { p: ProgettoV }) {
  const { monos } = useStato()
  const [nome, setNome] = useState('')
  const [chi, setChi] = useState('Valerio')
  const [priorita, setPriorita] = useState<Lavoro['priorita']>('media')
  const [tipo, setTipo] = useState<Lavoro['tipo']>('Documento')
  const persone = ['Valerio', ...monos.map((m) => m.nome)]
  const pieno = p.lavori.length >= MAX_LAVORI
  return (
    <form className="vetro flex flex-wrap items-end gap-3 rounded-m p-4" aria-label="Nuovo lavoro" onSubmit={(e) => {
      e.preventDefault()
      if (!nome.trim() || pieno) return
      suona('tocco'); azioni.aggiungiLavoro(p.id, { nome: nome.trim(), chi, priorita, tipo }); setNome('')
    }}>
      <label className="flex min-w-48 flex-1 flex-col gap-1 text-base text-testo-2">Nuovo lavoro
        <Campo maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="off" placeholder="Cosa va fatto" />
      </label>
      <Menu<string> etichetta="Chi lo fa" valore={chi} onCambia={setChi} opzioni={persone.map((x) => ({ id: x, nome: x }))} />
      <Menu<Lavoro['priorita']> etichetta="Priorità" valore={priorita} onCambia={setPriorita} opzioni={(['alta', 'media', 'bassa'] as const).map((x) => ({ id: x, nome: `Priorità ${NOME_PRIORITA[x].toLowerCase()}` }))} />
      <Menu<Lavoro['tipo']> etichetta="Tipo" valore={tipo} onCambia={setTipo} opzioni={TIPI_LAVORO.map((x) => ({ id: x, nome: x }))} className="min-w-32" />
      <Pulsante type="submit" tono="primario" disabled={!nome.trim() || pieno}><IcoPiu />Aggiungi</Pulsante>
    </form>
  )
}

function Lavori({ p }: { p: ProgettoV }) {
  const lavori = p.lavori
  const [vista, setVista] = useState<Vista>('elenco')
  return (
    <div className="flex flex-col gap-4">
      <NuovoLavoro p={p} />
      {lavori.length === 0 && <Vuoto titolo="Nessun lavoro" testo="Aggiungine uno qui sopra: compare subito nella Project Wall dell'Ufficio." />}
      <Schede<Vista> etichetta="Vista" valore={vista} onCambia={setVista} opzioni={[{ id: 'elenco', nome: 'Elenco' }, { id: 'board', nome: 'Board' }, { id: 'timeline', nome: 'Timeline' }]} />
      {vista === 'elenco' && (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {lavori.map((l, i) => <li key={l.id}><Entra i={i}><Riga l={l} tutti={lavori} pid={p.id} /></Entra></li>)}
        </ul>
      )}
      {vista === 'board' && (
        <div className="grid gap-4 md:grid-cols-3">
          {STATI.map((c) => {
            const qui = lavori.filter((l) => l.stato === c.id)
            return (
              <section key={c.id} aria-label={c.nome} className="flex flex-col gap-2">
                <h3 className="m-0 text-corpo font-semibold">{c.nome} <span className="text-testo-2">{qui.length}</span></h3>
                {qui.length === 0 ? <p className="m-0 text-base text-testo-2">Niente qui.</p> : qui.map((l) => <Riga key={l.id} l={l} tutti={lavori} pid={p.id} />)}
              </section>
            )
          })}
        </div>
      )}
      {vista === 'timeline' && (
        <ol className="m-0 flex list-none flex-col p-0">
          {ordineTimeline(lavori).map((l, i, tutti) => (
            <li key={l.id} className="flex gap-3">
              <span className="flex flex-col items-center" aria-hidden="true">
                <span className={`mt-4 size-3 rounded-pieno border-2 ${l.stato === 'fatto' ? 'border-ok bg-ok' : l.stato === 'in_corso' ? 'border-accento bg-accento' : 'border-testo-2'}`} />
                {i < tutti.length - 1 && <span className="w-px flex-1 bg-linea" />}
              </span>
              <div className="flex-1 pb-3"><Riga l={lavori.find((x) => x.id === l.id)!} tutti={lavori} pid={p.id} /></div>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

/** Chi fa cosa: un gruppo per responsabile, con i passaggi di consegna. */
function Team({ lavori }: { lavori: Lavoro[] }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {perResponsabile(lavori).map((g, i) => (
        <li key={g.chi}>
          <Entra i={i}>
            <div className="vetro flex flex-col gap-2 rounded-m p-4">
              <span className="text-corpo font-semibold">{g.chi}</span>
              <span className="text-base text-testo-2">{g.lavori.map((l) => l.nome).join(' · ')}</span>
              {g.passaA.length > 0 && <span className="text-base">Poi passa a <strong>{g.passaA.join(', ')}</strong></span>}
            </div>
          </Entra>
        </li>
      ))}
    </ul>
  )
}

function NuovoProgetto({ pieno }: { pieno: boolean }) {
  const [nome, setNome] = useState('')
  const [categoria, setCategoria] = useState<Categoria>('Software')
  return (
    <form className="vetro flex flex-wrap items-end gap-3 rounded-m p-4" aria-label="Nuovo progetto" onSubmit={(e) => {
      e.preventDefault()
      if (!nome.trim() || pieno) return
      suona('tocco'); const id = azioni.creaProgetto(nome, categoria); if (id) { setNome(''); azioni.apriProgetto(id) }
    }}>
      <label className="flex min-w-48 flex-1 flex-col gap-1 text-base text-testo-2">Nuovo progetto
        <Campo maxLength={40} value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="off" placeholder="Nome del progetto" />
      </label>
      <Menu<Categoria> etichetta="Categoria" valore={categoria} onCambia={setCategoria} opzioni={CATEGORIE.map((c) => ({ id: c, nome: c }))} />
      <Pulsante type="submit" tono="primario" disabled={!nome.trim() || pieno}><IcoPiu />Crea</Pulsante>
    </form>
  )
}

export function Progetti() {
  const { progettoAperto, monos, progetti } = useStato()
  const [scheda, setScheda] = useState<Scheda>('lavori')
  const p = progetti.find((x) => x.id === progettoAperto)
  const [conferma, setConferma] = useState(false)

  if (!p) {
    return (
      <div className="flex flex-col gap-6">
        <Titolo sotto="Lavori e chat, divisi per progetto. Compaiono anche sul telefono e nell'Ufficio.">Progetti</Titolo>
        <NuovoProgetto pieno={progetti.length >= MAX_PROGETTI} />
        {progetti.length === 0 ? (
          <Vuoto titolo="Nessun progetto" testo="Creane uno qui sopra: la Project Wall dell'Ufficio si riempie con i suoi lavori." />
        ) : (
          <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
            {progetti.map((x, i) => (
              <li key={x.id}>
                <Entra i={i}>
                  <Luce className="vetro rounded-m">
                    <button type="button" onClick={() => { suona('tocco'); setScheda('lavori'); azioni.apriProgetto(x.id) }}
                      className="flex w-full cursor-pointer flex-col items-start gap-2 rounded-m p-4 text-left">
                      <span className="text-corpo font-semibold">{x.nome}</span>
                      <span className="text-base text-testo-2">{x.lavori.length} {x.lavori.length === 1 ? 'lavoro' : 'lavori'}{x.lavori.length ? ` · ${x.lavori.filter((l) => l.stato === 'fatto').length} fatti` : ''}</span>
                      <span className="flex flex-wrap gap-2">
                        <Pillola segno="attesa">{x.categoria}</Pillola>
                        {finito(x) && <Pillola segno="fatto">Completato</Pillola>}
                      </span>
                    </button>
                  </Luce>
                </Entra>
              </li>
            ))}
          </ul>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Breadcrumb aria-label="Percorso">
          <BreadcrumbList className="text-base">
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <button type="button" onClick={() => azioni.apriProgetto(null)} className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-s bg-transparent text-accento"><IcoIndietro />Progetti</button>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem><BreadcrumbPage>{p.nome}</BreadcrumbPage></BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <Titolo sotto={p.categoria} azione={conferma
          ? <span className="flex items-center gap-2"><Pulsante tono="secondario" onClick={() => setConferma(false)}>Annulla</Pulsante><Pulsante tono="primario" onClick={() => { suona('tocco'); azioni.eliminaProgetto(p.id) }}>Elimina davvero</Pulsante></span>
          : <Pulsante tono="testo" onClick={() => setConferma(true)}>Elimina progetto</Pulsante>}>{p.nome}</Titolo>
      </div>
      <Schede<Scheda> etichetta="Sezione del progetto" valore={scheda} onCambia={setScheda}
        opzioni={[{ id: 'lavori', nome: 'Lavori' }, { id: 'team', nome: 'Team' }, { id: 'chat', nome: 'Chat' }]} />

      {scheda === 'lavori' ? (
        <Lavori p={p} />
      ) : scheda === 'team' ? (
        <Team lavori={p.lavori} />
      ) : monos.length === 0 ? (
        <Vuoto titolo="Nessun MONOS" testo="Creane uno nella Chat per scrivergli da qui."
          azione={<Pulsante tono="primario" onClick={() => azioni.vai('chat')}>Vai alla Chat</Pulsante>} />
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {monos.map((m, i) => (
            <li key={m.id}>
              <Entra i={i}>
                <button type="button" onClick={() => { suona('tocco'); azioni.apriChat(m.id, p.id) }}
                  className="vetro flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-m px-4 py-2 text-left">
                  <Avatar m={m} dim={40} />
                  <span className="text-corpo font-semibold">{m.nome}</span>
                </button>
              </Entra>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
