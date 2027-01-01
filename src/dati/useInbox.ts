import { useMemo } from 'react'
import { useStato } from '../stato.ts'
import { costruisciInbox, type VoceInbox } from '../lib/inbox.ts'

export function useInbox(): VoceInbox[] {
  const { richieste, agenti, conversazioni, monos, collegamento, sincronia, letti } = useStato()
  return useMemo(() => costruisciInbox({ richieste, agenti, conversazioni, monos, collegamento, sincronia, letti }), [richieste, agenti, conversazioni, monos, collegamento, sincronia, letti])
}
