import { ThinkingOrb } from 'thinking-orbs'
import { useRiduci } from './useRiduci.ts'
import { useTema } from './useTema.ts'

/** Quello che l'agente sta davvero facendo, in una pallina di punti (thinking-orbs, MIT).
 *  Lo stato viene dai fatti: attesa del modello, ragionamento, uso di uno strumento, scrittura. Con «riduci movimento» resta un fotogramma fermo. */
export type StatoOrbe = 'attesa' | 'ragiona' | 'cerca' | 'strumento' | 'scrive' | 'ascolta'
const MAPPA = { attesa: 'breathing', ragiona: 'solving', cerca: 'searching', strumento: 'working', scrive: 'composing', ascolta: 'listening' } as const
const ETICHETTA: Record<StatoOrbe, string> = {
  attesa: 'In attesa del modello', ragiona: 'Sta ragionando', cerca: 'Sta cercando', strumento: 'Sta usando uno strumento', scrive: 'Sta scrivendo', ascolta: 'Sta ascoltando',
}
/** Gli strumenti che cercano (web, file, memoria) hanno il loro movimento. */
export const èRicerca = (nome: string): boolean => /search|cerc|web|fetch|grep|glob|find|read/i.test(nome)

export function Orbe({ stato, piccola = true }: { stato: StatoOrbe; piccola?: boolean }) {
  const fermo = useRiduci()
  return <ThinkingOrb state={MAPPA[stato]} size={piccola ? 20 : 64} theme={useTema()} paused={fermo} aria-label={ETICHETTA[stato]} data-orbe={stato} />
}
