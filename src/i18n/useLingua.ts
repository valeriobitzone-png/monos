import { useSyncExternalStore } from 'react'
import { ascoltaLingua, lingua, type LinguaId } from './lingua.ts'
/** Per i componenti che compongono testi con Intl (date, numeri): si ridisegnano quando la lingua cambia. */
export const useLingua = (): LinguaId => useSyncExternalStore(ascoltaLingua, lingua)
