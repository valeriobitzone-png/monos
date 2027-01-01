import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { useStato } from '../stato.ts'
import { Avatar } from './Avatar.tsx'
import { Colori } from './Colori.tsx'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from './shadcn/drawer.tsx'
import { CATEGORIE_EMOJI, RAPIDE, ESPRESSIONI, coloriPack, coloreFaccia, scegliColorePack, gettone, spezzaEmoji, soloFaccine } from '../emoji.ts'
import type { Occhi } from '../monos.ts'
import { suona } from '../lib/suoni.ts'

/** Un pannello che sale dal basso (telefono e desktop): per emoji, reazioni e allegati. Esc o tocco fuori = chiudere. */
export function FoglioBasso({ titolo, onChiudi, children }: { titolo: string; onChiudi: () => void; children: ReactNode }) {
  return (
    <Drawer open onOpenChange={(a) => { if (!a) onChiudi() }}>
      <DrawerContent className="mx-auto max-h-[80dvh] w-full max-w-lg outline-none">
        <DrawerTitle className="sr-only">{titolo}</DrawerTitle>
        <DrawerDescription className="sr-only">Scegli, oppure chiudi.</DrawerDescription>
        <div className="flex flex-col gap-3 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <h2 className="m-0 text-corpo font-semibold">{titolo}</h2>
          {children}
        </div>
      </DrawerContent>
    </Drawer>
  )
}

function useColoriPack(): Record<string, string> {
  const raw = useSyncExternalStore(
    (f) => { window.addEventListener('mono-emoji', f); window.addEventListener('storage', f); return () => { window.removeEventListener('mono-emoji', f); window.removeEventListener('storage', f) } },
    () => localStorage.getItem('mono.emoji.colori.v1') ?? '',
  )
  void raw
  return coloriPack()
}

/** La faccina di un MONOS (pack emoji): la testa vera, nel colore scelto per il pack o nella tuta del MONOS. */
export function Faccia({ id, occhi, dim = 24 }: { id: string; occhi: Occhi; dim?: number }) {
  const { monos } = useStato()
  const colori = useColoriPack()
  const m = monos.find((x) => x.id === id)
  if (!m) return <span role="img" aria-label="Faccina di un MONOS che non c’è più" className="inline-block text-testo-2" style={{ width: dim, textAlign: 'center' }}>◌</span>
  return (
    <span role="img" aria-label={`Faccina di ${m.nome}, ${occhi}`} className="inline-block align-text-bottom">
      <Avatar m={{ tuta: coloreFaccia(m, colori), occhi }} dim={dim} vivo={false} />
    </span>
  )
}

/** Testo con le faccine MONOS disegnate al posto dei codici; se ci sono solo faccine, grandi. */
export function ConEmoji({ testo }: { testo: string }) {
  const pezzi = spezzaEmoji(testo)
  if (pezzi.every((p) => p.t === 'testo')) return <>{testo}</>
  const grandi = soloFaccine(testo)
  return <>{pezzi.map((p, i) => p.t === 'testo' ? <span key={i}>{p.v}</span> : <Faccia key={i} id={p.id} occhi={p.occhi} dim={grandi ? 44 : 26} />)}</>
}

/** Una reazione (emoji o faccina) a misura di etichetta. */
export function EmojiPiccola({ v, dim = 20 }: { v: string; dim?: number }) {
  const p = spezzaEmoji(v)
  return p.length === 1 && p[0].t === 'faccia' ? <Faccia id={p[0].id} occhi={p[0].occhi} dim={dim} /> : <span aria-hidden="false">{v}</span>
}

const tasto = 'flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-s bg-transparent text-titolo transition-colors hover:bg-vetro-2 focus-visible:outline-2 focus-visible:outline-accento'

/** Il selettore: emoji canoniche per categoria e il pack con le facce dei MONOS (colore a scelta per ognuno). */
export function SelettoreEmoji({ onScegli }: { onScegli: (e: string) => void }) {
  const { monos } = useStato()
  const colori = useColoriPack()
  const [cat, setCat] = useState<string>('facce')
  const schede = [...CATEGORIE_EMOJI.map((c) => ({ id: c.id, nome: c.nome, icona: c.icona })), { id: 'monos', nome: 'MONOS', icona: '◉' }]
  return (
    <div className="flex flex-col gap-2">
      <div role="tablist" aria-label="Categorie di emoji" className="flex gap-1 overflow-x-auto">
        {schede.map((s) => (
          <button key={s.id} type="button" role="tab" aria-selected={cat === s.id} aria-label={s.nome} title={s.nome} onClick={() => setCat(s.id)}
            className={`${tasto} shrink-0 ${cat === s.id ? 'bg-vetro-2 ring-2 ring-accento' : ''}`}>{s.icona}</button>
        ))}
      </div>
      {cat !== 'monos' ? (
        <div role="tabpanel" className="grid max-h-60 grid-cols-7 gap-0.5 overflow-y-auto">
          {CATEGORIE_EMOJI.find((c) => c.id === cat)?.lista.map((e) => <button key={e} type="button" className={tasto} aria-label={e} onClick={() => { suona('tocco'); onScegli(e) }}>{e}</button>)}
        </div>
      ) : monos.length === 0 ? (
        <p className="m-0 text-base text-testo-2">Il pack si riempie con i MONOS che crei: uno per ogni faccia.</p>
      ) : (
        <div role="tabpanel" className="flex max-h-72 flex-col gap-4 overflow-y-auto">
          {monos.map((m) => (
            <section key={m.id} aria-label={`Faccine di ${m.nome}`} className="flex flex-col gap-1">
              <h3 className="m-0 text-base font-semibold">{m.nome}</h3>
              <div className="flex flex-wrap">
                {ESPRESSIONI.map((o) => (
                  <button key={o} type="button" className={tasto} aria-label={`${m.nome}, ${o}`} title={o} onClick={() => { suona('tocco'); onScegli(gettone(m.id, o)) }}>
                    <Faccia id={m.id} occhi={o} dim={34} />
                  </button>
                ))}
              </div>
              <Colori scelto={coloreFaccia(m, colori)} onScegli={(hex) => scegliColorePack(m.id, hex === m.tuta ? null : hex)} />
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

/** Reagire a un messaggio: le sei reazioni rapide e tutte le altre. */
export function FoglioReazione({ attuale, onScegli, onChiudi }: { attuale?: string; onScegli: (e: string) => void; onChiudi: () => void }) {
  return (
    <FoglioBasso titolo="Reagisci" onChiudi={onChiudi}>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Reazioni rapide">
        {RAPIDE.map((e) => (
          <button key={e} type="button" aria-label={e} aria-pressed={attuale === e} className={`${tasto} ${attuale === e ? 'bg-vetro-2 ring-2 ring-accento' : ''}`} onClick={() => { onScegli(e); onChiudi() }}>{e}</button>
        ))}
      </div>
      <SelettoreEmoji onScegli={(e) => { onScegli(e); onChiudi() }} />
    </FoglioBasso>
  )
}
