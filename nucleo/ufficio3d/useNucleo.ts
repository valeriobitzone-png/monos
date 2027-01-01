// Per l'Ufficio 3D: legge e scrive la conversazione di un MONOS nello stesso registro dell'app, del compagno e del telefono.
// Copia nell'Ufficio i due file src/nucleo/registro.ts e src/nucleo/sync.ts (nessuna dipendenza) e questo hook.
//
//   const { messaggi, scrivi, stato } = useNucleo({ base: 'http://127.0.0.1:47821', codice: '<codice di Impostazioni>' }, monosId)
//   scrivi('utente', 'Ciao')            // subito visibile, poi sugli altri dispositivi
//   scrivi('monos', rispostaCompleta)   // a risposta finita, non a pezzi
import { useEffect, useMemo, useRef, useState } from 'react'
import { creaSincronia, type ConfigSync } from '../../src/nucleo/sync.ts'
import { costruisciConversazioni, type Messaggio } from '../../src/nucleo/registro.ts'

const deposito = { get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* archivio non disponibile */ } } }

export function useNucleo(config: ConfigSync | null, monosId: string, progettoId: string | null = null) {
  const filo = `${monosId}|${progettoId ?? '-'}`
  const disp = useRef(deposito.get('mono.ufficio.disp') ?? (() => { const d = `ufficio-${Math.random().toString(36).slice(2, 10)}`; deposito.set('mono.ufficio.disp', d); return d })())
  const sync = useMemo(() => creaSincronia({ deposito, dispositivo: disp.current, config }), [config?.base, config?.codice]) // eslint-disable-line react-hooks/exhaustive-deps
  const [messaggi, setMessaggi] = useState<Messaggio[]>(() => costruisciConversazioni(sync.tutti())[filo] ?? [])
  const [stato, setStato] = useState(sync.stato())
  useEffect(() => {
    const aggiorna = () => { setMessaggi(costruisciConversazioni(sync.tutti())[filo] ?? []); setStato(sync.stato()) }
    aggiorna()
    const off = sync.ascolta(aggiorna)
    sync.avvia(1500)
    return () => { off(); sync.ferma() }
  }, [sync, filo])
  return { messaggi, stato, scrivi: (ruolo: Messaggio['ruolo'], testo: string) => { if (testo) sync.scrivi({ tipo: 'msg', filo, ruolo, testo }) } }
}
