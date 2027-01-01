// MONO ∞ · Ufficio — registratore dei filmati delle storie.
// Quando un MONOS finisce, consegna o chiude uno strumento, l'Ufficio filma per qualche secondo la propria scena (la tela 3D) e
// conserva il filmato nell'archivio del browser (IndexedDB), con lo stesso id dell'evento. Le storie lo mostrano se esiste.
// Onestà: il filmato esiste solo se l'Ufficio era aperto in quel momento; senza MediaRecorder o captureStream non si registra nulla.
const DB = 'mono.filmati', ST = 'clip', MAX = 12, SCADE = 24 * 3_600_000

function apri() {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => { r.result.createObjectStore(ST, { keyPath: 'id' }) }
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error)
  })
}
const tx = (db, modo) => db.transaction(ST, modo).objectStore(ST)
const prom = (rq) => new Promise((ok, no) => { rq.onsuccess = () => ok(rq.result); rq.onerror = () => no(rq.error) })

async function pota(db) {
  const tutti = await prom(tx(db, 'readonly').getAll())
  const adesso = Date.now()
  const vecchi = tutti.filter((c) => adesso - c.ts > SCADE)
  const resto = tutti.filter((c) => adesso - c.ts <= SCADE).sort((a, b) => b.ts - a.ts).slice(MAX)
  for (const c of [...vecchi, ...resto]) await prom(tx(db, 'readwrite').delete(c.id))
}

export function creaRegistratore(canvas, { fps = 24, bitrate = 1_600_000 } = {}) {
  const ok = typeof MediaRecorder !== 'undefined' && typeof canvas.captureStream === 'function' && typeof indexedDB !== 'undefined'
  let attivo = false, traccia = null, ultimo = 0, copia = null, cx = null
  const mime = ok ? ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((m) => MediaRecorder.isTypeSupported(m)) : undefined
  /** Registra `secondi` di scena e li salva con `id`. Una sola registrazione alla volta; risponde true se è partita. */
  function registra(id, secondi = 5) {
    if (!ok || !mime || attivo || !id) return false
    attivo = true
    let rec
    try {
      // fotogrammi su richiesta: uno per ogni disegno della scena (più affidabile del flusso automatico con la grafica accelerata)
      // si filma una copia 2D ridotta della scena: la tela 3D da sola non produce fotogrammi su tutte le schede grafiche
      const k = Math.min(1, 720 / Math.max(1, canvas.width)); copia = document.createElement('canvas'); copia.width = Math.max(2, Math.round(canvas.width * k) & ~1); copia.height = Math.max(2, Math.round(canvas.height * k) & ~1); cx = copia.getContext('2d')
      cx.drawImage(canvas, 0, 0, copia.width, copia.height)
      const flusso = copia.captureStream(0); traccia = flusso.getVideoTracks()[0]
      rec = new MediaRecorder(flusso, { mimeType: mime, videoBitsPerSecond: bitrate })
    } catch (e) { attivo = false; traccia = null; copia = null; return false }
    const pezzi = []
    rec.ondataavailable = (e) => { if (e.data && e.data.size) pezzi.push(e.data) }
    rec.onstop = async () => {
      try {
        const blob = new Blob(pezzi, { type: mime.split(';')[0] })
        if (blob.size > 2_000) { const db = await apri(); await prom(tx(db, 'readwrite').put({ id, ts: Date.now(), mime: blob.type, blob })); await pota(db); db.close() }
      } catch (e) { /* archivio non disponibile: niente filmato */ }
      attivo = false; traccia = null; copia = null; cx = null
    }
    rec.start(500)
    setTimeout(() => { try { if (rec.state !== 'inactive') rec.stop() } catch (e) { attivo = false } }, secondi * 1000)
    return true
  }
  /** Da chiamare dopo ogni disegno della scena: se si sta registrando, ne passa una copia al filmato (al massimo `fps` al secondo). */
  function fotogramma() { if (!traccia || !traccia.requestFrame) return; const t = performance.now(); if (t - ultimo < 1000 / fps) return; ultimo = t; cx.drawImage(canvas, 0, 0, copia.width, copia.height); traccia.requestFrame() }
  return { registra, fotogramma, get disponibile() { return !!(ok && mime) }, get inCorso() { return attivo } }
}
