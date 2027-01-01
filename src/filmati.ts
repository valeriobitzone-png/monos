// I filmati delle storie: li registra l'Ufficio 3D (ufficio/registratore.js) nell'archivio IndexedDB «mono.filmati»,
// con l'id dell'evento. Qui si leggono soltanto. Se il filmato non c'è (Ufficio chiuso in quel momento), la storia resta di sola scritta.
const DB = 'mono.filmati', ST = 'clip'

/** Un indirizzo `blob:` per il filmato della storia, oppure null. Chi lo usa lo libera con URL.revokeObjectURL. */
export async function filmatoDi(id: string): Promise<string | null> {
  if (typeof indexedDB === 'undefined') return null
  try {
    const db = await new Promise<IDBDatabase>((ok, no) => {
      const r = indexedDB.open(DB, 1)
      r.onupgradeneeded = () => { r.result.createObjectStore(ST, { keyPath: 'id' }) }
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error)
    })
    const clip = await new Promise<{ blob?: Blob } | undefined>((ok, no) => { const q = db.transaction(ST, 'readonly').objectStore(ST).get(id); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error) })
    db.close()
    return clip?.blob ? URL.createObjectURL(clip.blob) : null
  } catch { return null }
}
