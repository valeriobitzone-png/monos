import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './stile.css'
import './typeset.css'
import App from './App.tsx'
import { modoOverlay, inGuscio } from './nativo.ts'
import { azioni, leggiStato, ascoltaStato } from './stato.ts'
import { risolvi, type LinguaId } from './i18n/lingua.ts'
import { applicaLingua, testiNonTradotti } from './i18n/traduttore.ts'
import { Compagno } from './ui/Compagno.tsx'
import { BollaPagina } from './ui/BollaMonos.tsx'
import { BollaBraccioPagina } from './ui/BollaBraccio.tsx'
import { avviaInstalla } from './lib/installa.ts'
import { leggiServizi, HERMES_URL } from './lib/serviziMac.ts'
import { ponteMac } from './lib/vault.ts'

// Overlay nativi: pagina trasparente con il solo compagno (vedi nativo/macos)
if (modoOverlay) document.documentElement.dataset.overlay = modoOverlay

// Luce del vetro che segue il puntatore (una sola scrittura per fotogramma). Con «riduci movimento» resta ferma.
let aspetta = false
window.addEventListener('pointermove', (e) => {
  if (aspetta || document.documentElement.dataset.riduciMovimento === 'true' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  aspetta = true
  requestAnimationFrame(() => {
    document.documentElement.style.setProperty('--px', `${e.clientX}px`)
    document.documentElement.style.setProperty('--py', `${e.clientY}px`)
    aspetta = false
  })
})

// Lingua: quella scelta in Impostazioni, o quella del sistema. Si applica a tutta l'interfaccia, anche a ciò che compare dopo.
let linguaApplicata: LinguaId | null = null
const sincronizzaLingua = () => { const id = risolvi(leggiStato().impostazioni.lingua); if (id !== linguaApplicata) { linguaApplicata = id; void applicaLingua(id) } }
if (location.search.includes('lingua-debug')) (window as unknown as { __lingua: unknown }).__lingua = { testiNonTradotti, vai: (x: Parameters<typeof azioni.vai>[0]) => azioni.vai(x), azioni }

createRoot(document.getElementById('root')!).render(<StrictMode>{modoOverlay === 'compagno' ? <Compagno nativo /> : modoOverlay === 'bolla' ? <BollaPagina /> : modoOverlay === 'braccio' ? <BollaBraccioPagina /> : <App />}</StrictMode>)

// all'avvio (finestra e compagno) il collegamento al framework si verifica da solo: se l'app Mac dice che Hermes ascolta e nessun server è scelto, si usa quello;
// così l'indicatore in alto e le Impostazioni dicono la stessa cosa e non serve cliccare.
if (modoOverlay || inGuscio()) {
  void (async () => {
    if (!leggiStato().impostazioni.url) { const sv = await leggiServizi(ponteMac()?.base ?? null); if (sv?.hermes?.attivo) azioni.impostazioni({ url: HERMES_URL }) }
    if (leggiStato().impostazioni.url) await azioni.provaCollegamento()
  })()
}

// icona sulla Home di Android: pulsante «Installa» e, da https, copia per aprire l'app anche col Mac irraggiungibile
if (!modoOverlay && !inGuscio()) {
  avviaInstalla()
  const vai = new URLSearchParams(location.search).get('vai')
  if (vai === 'chat' || vai === 'oggi') azioni.vai(vai)
}

sincronizzaLingua()
ascoltaStato(sincronizzaLingua)
