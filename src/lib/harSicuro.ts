// File HAR (registrazione di rete di una navigazione) ripulito PRIMA di qualunque uso: intestazioni con credenziali, cookie,
// token negli indirizzi e nei corpi, numeri di carta. Usa il mascheramento di OpenBot (MIT, src/terze_parti/openbot).
// Un HAR grezzo non esce mai da qui: serve per ricostruire le chiamate di un sito autorizzato (metodo di Reverse API Engineer, MIT).
import { dominioDaHar, pulisciDominio } from '../terze_parti/reverse-api-engineer/har.ts'
import { maskHeaders, maskBody, scrubUrl, REDACTED } from '../terze_parti/openbot/recorder-masking.ts'

interface Voce { name: string; value: string }
interface HarEntry {
  request?: { method?: string; url?: string; headers?: Voce[]; cookies?: Voce[]; queryString?: Voce[]; postData?: { mimeType?: string; text?: string } }
  response?: { status?: number; headers?: Voce[]; cookies?: Voce[]; content?: { mimeType?: string; text?: string } }
  [k: string]: unknown
}
export interface Har { log?: { entries?: HarEntry[]; [k: string]: unknown }; [k: string]: unknown }

const lista = (v: Voce[] | undefined, url?: string): Voce[] | undefined => {
  if (!v) return v
  const mascherate = maskHeaders(Object.fromEntries(v.map((x) => [x.name, x.value])), { url })
  return v.map((x) => ({ name: x.name, value: mascherate[x.name] ?? REDACTED }))
}

/** Ritorna una COPIA ripulita; l'originale non viene toccato. I cookie sono sempre oscurati. */
export function ripulisciHar(har: Har): Har {
  const copia = structuredClone(har)
  for (const e of copia.log?.entries ?? []) {
    const rq = e.request, rs = e.response
    const url = rq?.url
    if (rq) {
      if (rq.url) rq.url = scrubUrl(rq.url)
      rq.headers = lista(rq.headers, url)
      rq.cookies = rq.cookies?.map((c) => ({ ...c, value: REDACTED }))
      rq.queryString = lista(rq.queryString, url)
      if (rq.postData?.text) rq.postData.text = maskBody(rq.postData.text, rq.postData.mimeType, { url })
    }
    if (rs) {
      rs.headers = lista(rs.headers, url)
      rs.cookies = rs.cookies?.map((c) => ({ ...c, value: REDACTED }))
      if (rs.content?.text) rs.content.text = maskBody(rs.content.text, rs.content.mimeType, { url })
    }
  }
  return copia
}

/** Riassunto per lo Studio: solo metodo, indirizzo ripulito e stato; mai corpi né intestazioni. */
export function riassuntoChiamate(har: Har): { metodo: string; url: string; stato: number }[] {
  return (ripulisciHar(har).log?.entries ?? []).map((e) => ({ metodo: e.request?.method ?? '?', url: e.request?.url ?? '', stato: e.response?.status ?? 0 }))
}

/** Nome di cartella sicuro per i file di un sito, dal primo indirizzo del HAR (funzione di Reverse API Engineer, MIT). */
export const cartellaPerHar = (har: Har): string => pulisciDominio(dominioDaHar(har)?.split(':')[0] ?? '') || 'sito'
