// Lingua dell'Ufficio 3D: la stessa scelta in Impostazioni e lo stesso dizionario dell'app (src/i18n). Tutto il testo dell'Ufficio è disegnato
// su canvas (schermi, pannelli, etichette): invece di passare ogni stringa a mano, si traduce nel punto in cui viene disegnata o misurata.
// Italiano = nessuna traduzione. Un testo che non è nel dizionario resta com'è (e si elenca in window.__trCanvas.mancanti per aggiungerlo).
import { risolvi, lingua } from '../src/i18n/lingua.ts'
import { applicaLingua } from '../src/i18n/traduttore.ts'
import { caricaDizionario, traduci } from '../src/i18n/dizionario.ts'

const CHIAVE_IMPOSTAZIONI = 'mono.ws.impostazioni.v1'
const scelta = () => { try { return JSON.parse(localStorage.getItem(CHIAVE_IMPOSTAZIONI) || '{}').lingua } catch (e) { return undefined } }

let _d = null
/** Traduce una frase intera (serve prima di andare a capo o di mettere in maiuscolo: dopo, il dizionario non la riconoscerebbe più). */
export const T = (t) => (_d ? traduci(String(t), _d) : t)

export async function iniziaLingua() {
  const id = risolvi(scelta())
  const stat = (window.__trCanvas = { lingua: id, tradotti: 0, mancanti: new Set() })
  if (id === 'it') return id
  await applicaLingua(id)                       // pagina HTML (barra dei modi, HUD) e <html lang>
  const d = _d = await caricaDizionario(id)    // già in cache: serve per il testo disegnato su canvas
  const proto = CanvasRenderingContext2D.prototype
  const fill = proto.fillText, misura = proto.measureText, cache = new Map()
  const tr = (t) => {
    const s = String(t)
    let o = cache.get(s)
    if (o === undefined) {
      o = traduci(s, d)
      if (cache.size > 2000) cache.clear()
      cache.set(s, o)
      if (o !== s) stat.tradotti++
      else if (/\p{L}{3}/u.test(s)) stat.mancanti.add(s)
    }
    return o
  }
  proto.fillText = function (t, ...r) { return fill.call(this, tr(t), ...r) }
  proto.measureText = function (t) { return misura.call(this, tr(t)) }
  // la lingua cambia in Impostazioni → l'Ufficio si ridisegna da capo (i testi sono già dentro le texture)
  window.addEventListener('storage', (e) => { if (e.key === CHIAVE_IMPOSTAZIONI && risolvi(scelta()) !== lingua()) location.reload() })
  return id
}
