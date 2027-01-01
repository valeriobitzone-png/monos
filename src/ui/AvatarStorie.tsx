import { useStato, azioni } from '../stato.ts'
import { nonViste } from '../storie.ts'
import { Avatar } from './Avatar.tsx'
import type { Monos } from '../monos.ts'
import { suona } from '../lib/suoni.ts'

/** L'immagine profilo di un MONOS con l'anello delle storie: colorato e con la luce che gira se ha finito qualcosa che non hai ancora guardato. */
export function AvatarStorie({ m, dim = 48, tabIndex }: { m: Monos; dim?: number; tabIndex?: number }) {
  const { storie, storieViste } = useStato()
  const s = storie[m.id]
  if (!s?.length) return <Avatar m={m} dim={dim} />
  const nuove = nonViste(s, storieViste[m.id])
  return (
    <button type="button" tabIndex={tabIndex} className="anello-storie" data-stato={nuove ? 'nuove' : 'viste'} style={{ ['--anello' as string]: m.tuta }}
      aria-label={nuove ? `Guarda le storie nuove di ${m.nome}` : `Rivedi le storie di ${m.nome}`}
      onClick={(e) => { e.stopPropagation(); suona('tocco'); azioni.apriStorie(m.id) }}>
      <span className="anello-dentro"><Avatar m={m} dim={dim} /></span>
    </button>
  )
}
