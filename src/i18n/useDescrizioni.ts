import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useStato } from '../stato.ts'
import { connessione } from '../lib/collega.ts'
import { chiaveDi } from '../lib/chiavi.ts'
import { chatPunto } from '../lib/provider.ts'
import { useLingua } from './useLingua.ts'
import { caricaCache, chiaveCache, salvaCache, sembraInglese, traduciDescrizioni, type Chiedi } from './descrizioni.ts'

/** Descrizioni inglesi dei framework nella lingua scelta: quelle già tradotte (cache sul dispositivo) si mostrano subito,
 *  le altre si traducono da sole con il modello del primo MONOS collegato (si può spegnere in Impostazioni → Lingua) o a richiesta. */
export function useDescrizioni(testi: string[]) {
  const lingua = useLingua()
  const { monos, impostazioni, chiave, collegamento } = useStato()
  const cache = useRef<Map<string, string>>(null as unknown as Map<string, string>)
  if (!cache.current) cache.current = caricaCache()
  const [giro, setGiro] = useState(0)
  const [inCorso, setInCorso] = useState(false)
  const [esito, setEsito] = useState('')
  const ac = useRef<AbortController | null>(null)

  const conn = useMemo(() => {
    for (const m of monos) {
      const c = connessione(m, { url: impostazioni.url, chiave, collegato: collegamento.stato === 'collegato', modelli: collegamento.modelli }, chiaveDi(m.id))
      if (c.pronto) return c
    }
    return null
  }, [monos, impostazioni.url, chiave, collegamento.stato, collegamento.modelli])

  const inglesi = useMemo(() => [...new Set(testi.filter(sembraInglese))], [testi])
  const mancano = lingua === 'en' ? [] : inglesi.filter((t) => !cache.current.has(chiaveCache(lingua, t)))
  void giro
  const testo = useCallback((t: string): { testo: string; originale: boolean } => {
    if (!sembraInglese(t) || lingua === 'en') return { testo: t, originale: false }
    const x = cache.current.get(chiaveCache(lingua, t))
    return x ? { testo: x, originale: false } : { testo: t, originale: true }
  }, [lingua, giro]) // eslint-disable-line react-hooks/exhaustive-deps

  const traduci = useCallback(async () => {
    if (!conn || inCorso) return
    ac.current?.abort(); const a = new AbortController(); ac.current = a
    setInCorso(true); setEsito('')
    const chiedi: Chiedi = async (sistema, utente, segnale) => {
      let acc = ''
      for await (const e of chatPunto(conn.punto, { modello: conn.modello, storia: [{ ruolo: 'utente', testo: utente }], sistema, segnale })) if (e.t === 'testo') acc += e.v
      return acc
    }
    try {
      const n = await traduciDescrizioni(mancano, lingua, cache.current, chiedi, a.signal)
      salvaCache(cache.current); setGiro((x) => x + 1)
      setEsito(n === mancano.length ? '' : 'Il modello non ha risposto in modo leggibile per alcune descrizioni: restano in originale.')
    } finally { setInCorso(false) }
  }, [conn, inCorso, mancano, lingua])

  // traduzione automatica: una volta per gruppo di testi, mai in ciclo (se non riesce, resta il pulsante)
  const provati = useRef('')
  const firma = mancano.join('\u0001')
  useEffect(() => {
    if (!impostazioni.traduciDescrizioni || !conn || inCorso || !mancano.length || provati.current === firma) return
    provati.current = firma
    void traduci()
  }, [impostazioni.traduciDescrizioni, conn, inCorso, firma]) // eslint-disable-line react-hooks/exhaustive-deps

  return { testo, mancano: mancano.length, puoTradurre: !!conn, inCorso, esito, traduci }
}
