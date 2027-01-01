import { useEffect, useState } from 'react'
import { useStato, azioni } from '../stato.ts'
import { Foglio } from '../ui/Foglio.tsx'
import { ScenaMonos } from '../ui/ScenaMonos.tsx'
import { pulisciNome } from '../lib/utente.ts'
import { Pulsante } from '../ui/Base.tsx'
import { Avatar } from '../ui/Avatar.tsx'
import { Scelta } from '../ui/Scelta.tsx'
import { Colori } from '../ui/Colori.tsx'
import { Schede } from '../ui/Schede.tsx'
import { Campo, AreaTesto } from '../ui/Campo.tsx'
import { FORME_OCCHI, CARATTERI, NUOVO, nuovoId, harnessConIndirizzo, type Monos, type FormaOcchi, type Autonomia } from '../monos.ts'
import { CollegaMonos } from './CollegaMonos.tsx'
import { CompetenzeMonos } from './CompetenzeMonos.tsx'
import { chiaveDi, ricordata, salvaChiave, dimenticaChiave } from '../lib/chiavi.ts'
import { salvaNelVault, eliminaDalVault, vaultHa } from '../lib/vault.ts'
import { normalizza as normalizzaUrl } from '../lib/hermes.ts'
import { OPENCLAW_PREDEFINITO } from '../lib/collega.ts'
import { suona } from '../lib/suoni.ts'
import { Ripiego, Uso, Missioni, Voce } from './MissioniVoce.tsx'

/** Piccolo editor del companion: stessi campi dell'editor 3D, così su 2D e 3D il MONOS combacia. */
export function EditorMonos() {
  const { editor, monos, impostazioni } = useStato()
  const esistente = monos.find((m) => m.id === editor)
  const [m, setM] = useState<Omit<Monos, 'id'>>(() => (esistente ? { ...esistente } : { ...NUOVO }))
  const [conferma, setConferma] = useState(false)
  // il primissimo MONOS si crea a tutto schermo, come in un videogioco; dopo, su schermo largo, l'editor ha lo stesso palco
  const [primo] = useState(() => editor === 'nuovo' && monos.length === 0 && (!navigator.webdriver || /[?&]apertura=1/.test(location.search)))
  const [largo, setLargo] = useState(() => window.matchMedia('(min-width: 1024px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)'), f = () => setLargo(mq.matches)
    mq.addEventListener('change', f); return () => mq.removeEventListener('change', f)
  }, [])
  const [scheda, setScheda] = useState<'aspetto' | 'intelligenza' | 'competenze' | 'missioni' | 'voce'>(() => (sessionStorage.getItem('mono.editor.scheda') === 'intelligenza' ? 'intelligenza' : 'aspetto'))
  // la richiesta di aprire sulla scheda Intelligenza si consuma DOPO il montaggio (un rendering scartato da Suspense non deve perderla)
  useEffect(() => { try { sessionStorage.removeItem('mono.editor.scheda') } catch { /* archivio non disponibile */ } }, [])
  const [elenco, setElenco] = useState<string[]>([])
  const [idBozza] = useState(() => esistente?.id ?? nuovoId())
  const [chiave, setChiave] = useState(() => chiaveDi(esistente?.id ?? ''))
  const [ricorda, setRicorda] = useState(() => (esistente ? ricordata(esistente.id) || !chiaveDi(esistente.id) : true))
  if (editor === null) return null
  const imposta = <K extends keyof typeof m>(k: K, v: (typeof m)[K]) => setM((x) => ({ ...x, [k]: v }))

  const titolo = esistente ? 'Modifica MONOS' : 'Nuovo MONOS'
  const modulo = (
      <form className="flex flex-col gap-4" onSubmit={(e) => {
        e.preventDefault()
        if (!m.nome.trim()) return
        suona('consenso')
        const { servizio, urlApi, abbonamento, harness, locale, ...resto } = m
        const api = m.collegamento === 'api'
        const libero = m.collegamento === 'harness' && harnessConIndirizzo(harness)
        const proprio = api || libero || m.collegamento === 'locale'
        azioni.salvaMonos({
          ...resto, nome: m.nome.trim(), id: idBozza,
          servizio: api ? servizio : undefined, urlApi: proprio ? urlApi : undefined,
          abbonamento: m.collegamento === 'abbonamento' ? abbonamento : undefined,
          harness: m.collegamento === 'harness' ? harness : undefined,
          locale: m.collegamento === 'locale' ? locale : undefined,
        })
        // credenziali: nel Vault del Mac se c'è l'app; altrimenti, e solo se l'utente lo vuole, nel browser. Mai in più posti.
        const chatgpt = m.collegamento === 'abbonamento' && abbonamento === 'chatgpt'
        if ((api || libero) && chiave) {
          const base = libero || servizio === 'altro' ? (() => { const n = normalizzaUrl(urlApi || (harness === 'openclaw' ? OPENCLAW_PREDEFINITO : '')); return n.ok ? n.base : undefined })() : undefined
          void salvaNelVault(idBozza, libero ? 'altro' : servizio!, chiave, { base, etichetta: libero ? 'Harness' : undefined }).then((r) => {
            if (r.ok) dimenticaChiave(idBozza); else salvaChiave(idBozza, chiave, ricorda)
          })
        } else if (!(api || libero)) {
          dimenticaChiave(idBozza)
        }
        if (!(api || libero || chatgpt) && vaultHa(idBozza)) void eliminaDalVault(idBozza)
      }}>
        <div className="flex items-center gap-4">
          <Avatar m={m} dim={72} />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <label htmlFor="nome-monos" className="text-base font-semibold">Nome</label>
            <Campo id="nome-monos" maxLength={24} value={m.nome} onChange={(e) => imposta('nome', e.target.value)} autoComplete="off" />
          </div>
        </div>
        <Schede<'aspetto' | 'intelligenza' | 'competenze' | 'missioni' | 'voce'> etichetta="Sezione" piena valore={scheda} onCambia={setScheda} opzioni={[{ id: 'aspetto', nome: 'Aspetto' }, { id: 'intelligenza', nome: 'Cervello' }, { id: 'competenze', nome: 'Abilità' }, { id: 'missioni', nome: 'Missioni' }, { id: 'voce', nome: 'Voce' }]} />
        {scheda === 'aspetto' ? (
          <>
            <Colori scelto={m.tuta} onScegli={(c) => imposta('tuta', c)} />
            <div className="flex flex-col gap-1">
              <p className="m-0 text-base font-semibold">Forma degli occhi</p>
              <Scelta<FormaOcchi> etichetta="Forma degli occhi" valore={m.forma ?? 'nostri'} onCambia={(v) => imposta('forma', v)} opzioni={FORME_OCCHI.map((o) => ({ id: o.id, nome: o.nome }))} />
            </div>
            <div className="flex flex-col gap-1">
              <p className="m-0 text-base font-semibold">Carattere</p>
              <Scelta<Monos['carattere']> etichetta="Carattere" valore={m.carattere} onCambia={(v) => imposta('carattere', v)} opzioni={CARATTERI.map((o) => ({ id: o, nome: o }))} />
            </div>
          </>
        ) : scheda === 'missioni' ? (
          <Missioni m={m} imposta={imposta} />
        ) : scheda === 'voce' ? (
          <Voce m={m} imposta={imposta} />
        ) : scheda === 'competenze' ? (
          <CompetenzeMonos m={m} imposta={imposta} idBozza={idBozza} />
        ) : (
          <>
            <CollegaMonos m={m} imposta={imposta} idBozza={idBozza} chiave={chiave} setChiave={setChiave} ricorda={ricorda} setRicorda={setRicorda} onElenco={setElenco} />
            <Ripiego m={m} imposta={imposta} elenco={elenco} />
            <div className="flex flex-col gap-1">
              <label htmlFor="istruzioni-monos" className="text-base font-semibold">Istruzioni</label>
              <AreaTesto id="istruzioni-monos" rows={4} maxLength={1500} value={m.istruzioni ?? ''} onChange={(e) => imposta('istruzioni', e.target.value || undefined)}
                placeholder="Come vuoi che risponda e che ruolo ha" />
            </div>
            <div className="flex flex-col gap-1">
              <p className="m-0 text-base font-semibold">Quando agisce sul desktop</p>
              <Scelta<Autonomia> etichetta="Autonomia" valore={m.autonomia ?? 'delicate'} onCambia={(v) => imposta('autonomia', v === 'delicate' ? undefined : v)}
                opzioni={[{ id: 'sempre', nome: 'Chiede sempre' }, { id: 'delicate', nome: 'Semi-automatico' }, { id: 'automatico', nome: 'Automatico' }]} />
              <p className="m-0 text-nota text-testo-2">Acquisti, accessi, eliminazioni, pubblicazioni e sistema chiedono sempre, anche in automatico: le firme sono separate dall’autonomia.</p>
            </div>
            {esistente && <Uso id={esistente.id} />}
          </>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Pulsante type="button" className="sm:flex-1" onClick={() => { if (!esistente && vaultHa(idBozza)) void eliminaDalVault(idBozza); azioni.apriEditor(null) }}>Annulla</Pulsante>
          <Pulsante type="submit" tono="primario" className="sm:flex-1" disabled={!m.nome.trim()}>Salva</Pulsante>
        </div>
        {esistente && (conferma
          ? <Pulsante type="button" className="text-errore" onClick={() => { suona('rifiuto'); dimenticaChiave(esistente.id); azioni.eliminaMonos(esistente.id) }}>Elimina davvero · cancella chat e chiave</Pulsante>
          : <Pulsante type="button" tono="testo" className="text-errore" onClick={() => setConferma(true)}>Elimina</Pulsante>)}
      </form>
  )
  if (primo || largo) {
    const nomeUtente = pulisciNome(impostazioni.nomeUtente)
    return <Cinema titolo={primo ? 'Il tuo primo MONOS' : titolo} sotto={primo ? `${nomeUtente ? `${nomeUtente}, scegli` : 'Scegli'} il colore e gli occhi, poi come collegarmi.` : m.nome ? m.nome : undefined} tuta={m.tuta} forma={m.forma} onChiudi={() => azioni.apriEditor(null)}>{modulo}</Cinema>
  }
  return <Foglio titolo={titolo} onChiudi={() => azioni.apriEditor(null)}>{modulo}</Foglio>
}

/** L'editor in stile videogioco: a sinistra il palco con il MONOS su un piedistallo di vetro satinato, a destra le opzioni. Sfondo del tema dell'app. */
function Cinema({ titolo, sotto, tuta, forma, onChiudi, children }: { titolo: string; sotto?: string; tuta: string; forma?: FormaOcchi; onChiudi: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onChiudi() }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [onChiudi])
  return (
    <div role="dialog" aria-modal="true" aria-label={titolo} className="entra fixed inset-0 z-[150] flex flex-col overflow-hidden bg-fondo lg:flex-row">
      <div aria-hidden="true" className="apertura-alone" />
      <section className="relative z-10 flex min-h-0 flex-[0_0_36%] items-end justify-center lg:flex-1">
        <ScenaMonos tuta={tuta} forma={forma} className="h-full w-full max-w-[720px]" />
        <div className="pointer-events-none absolute left-5 top-5 flex flex-col gap-0.5 lg:left-8 lg:top-8">
          <h2 className="m-0 text-grande font-bold text-testo">{titolo}</h2>
          {sotto && <p className="m-0 max-w-sm text-corpo text-testo-2">{sotto}</p>}
        </div>
      </section>
      <aside className="vetro vetro-denso relative z-10 m-3 flex min-h-0 flex-1 flex-col overflow-y-auto rounded-m p-5 lg:m-4 lg:w-[480px] lg:flex-none">{children}</aside>
    </div>
  )
}
