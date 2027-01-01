// Nucleo di Mono · archivio del dispositivo su IndexedDB.
// Il vecchio deposito (`localStorage`, circa 5 MB) riscriveva tutto il registro a ogni evento e, quando si riempiva, smetteva di salvare senza dirlo.
// Qui si scrive solo ciò che cambia, in una transazione sola (eventi aggiunti e tolti, coda, cursore): o c'è tutto o non c'è niente.
import type { Evento } from './registro.ts'
import type { ArchivioLocale } from './sync.ts'

const NOME = 'monos-nucleo'
const S_EVENTI = 'eventi'
const S_META = 'meta'

export function archivioIndexedDB(nome = NOME, fabbrica: IDBFactory | undefined = (globalThis as { indexedDB?: IDBFactory }).indexedDB): ArchivioLocale | null {
  if (!fabbrica) return null
  let db: Promise<IDBDatabase> | null = null
  const apri = (): Promise<IDBDatabase> => (db ??= new Promise<IDBDatabase>((ok, ko) => {
    let r: IDBOpenDBRequest
    try { r = fabbrica.open(nome, 1) } catch (e) { ko(e); return }
    r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains(S_EVENTI)) d.createObjectStore(S_EVENTI, { keyPath: 'id' }); if (!d.objectStoreNames.contains(S_META)) d.createObjectStore(S_META) }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => ko(r.error ?? new Error('IndexedDB non si apre.'))
    r.onblocked = () => ko(new Error('IndexedDB bloccato.'))
  }).catch((e) => { db = null; throw e }))
  const chiedi = <T,>(r: IDBRequest<T>): Promise<T> => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error ?? new Error('IndexedDB: richiesta fallita.')) })
  return {
    async carica() {
      const d = await apri()
      const t = d.transaction([S_EVENTI, S_META], 'readonly')
      const [eventi, coda, cursore] = await Promise.all([chiedi(t.objectStore(S_EVENTI).getAll()), chiedi(t.objectStore(S_META).get('coda')), chiedi(t.objectStore(S_META).get('cursore'))])
      return { eventi: eventi as unknown[], coda: Array.isArray(coda) ? (coda as unknown[]) : [], cursore: typeof cursore === 'number' ? cursore : null }
    },
    async salva(x: { aggiungi: Evento[]; togli: string[]; coda: Evento[]; cursore: number }) {
      const d = await apri()
      await new Promise<void>((ok, ko) => {
        const t = d.transaction([S_EVENTI, S_META], 'readwrite')
        const ev = t.objectStore(S_EVENTI), meta = t.objectStore(S_META)
        for (const e of x.aggiungi) ev.put(e)
        for (const id of x.togli) ev.delete(id)
        meta.put(x.coda, 'coda'); meta.put(x.cursore, 'cursore')
        t.oncomplete = () => ok()
        t.onerror = () => ko(t.error ?? new Error('IndexedDB: scrittura fallita.'))
        t.onabort = () => ko(t.error ?? new Error('IndexedDB: scrittura annullata.'))
      })
    },
  }
}
