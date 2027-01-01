// Traduce l'interfaccia già disegnata: ogni testo e ogni etichetta (aria-label, title, placeholder, alt) che trova nel dizionario.
// I testi originali (italiani) si ricordano, così si può cambiare lingua senza ricaricare e tornare all'italiano.
// Non tocca: campi di scrittura, codice, e tutto ciò che sta dentro un elemento con translate="no" (chat, nomi, testo dell'utente).
import { caricaDizionario, dizionarioVuoto, traduci, type Dizionario } from './dizionario.ts'
import { impostaLingua, lingua, type LinguaId } from './lingua.ts'

const ATTRIBUTI = ['aria-label', 'title', 'placeholder', 'alt', 'aria-description'] as const
const SALTA = 'script,style,textarea,pre,code,kbd,samp,[translate="no"],[contenteditable=""],[contenteditable="true"],[data-no-tr]'
interface Voce { orig: string; out: string }

let dizionario: Dizionario = dizionarioVuoto()
let osservatore: MutationObserver | null = null
const testi = new WeakMap<Node, Voce>()
const attributi = new WeakMap<Element, Map<string, Voce>>()
const nonTrovati = new Set<string>()

const saltato = (el: Element | null): boolean => !!el && !!el.closest(SALTA)

function conVoce(voce: Voce | undefined, valore: string): Voce {
  // il valore è quello che abbiamo scritto noi: l'originale resta. Altrimenti React (o altro) ha scritto un testo nuovo: è il nuovo originale.
  return voce && voce.out === valore ? voce : { orig: valore, out: valore }
}

function trattaTesto(n: Text): void {
  const v = n.nodeValue ?? ''
  if (!v.trim()) return
  if (saltato(n.parentElement)) return
  const voce = conVoce(testi.get(n), v)
  const out = dizionario.size ? traduci(voce.orig, dizionario) : voce.orig
  if (dizionario.size && out === voce.orig && /\p{L}{2}/u.test(voce.orig)) nonTrovati.add(voce.orig.replace(/\s+/g, ' ').trim())
  voce.out = out
  testi.set(n, voce)
  if (out !== v) n.nodeValue = out
}

function trattaAttributo(el: Element, nome: string): void {
  const v = el.getAttribute(nome)
  if (!v || !v.trim() || saltato(el)) return
  let mappa = attributi.get(el); if (!mappa) { mappa = new Map(); attributi.set(el, mappa) }
  const voce = conVoce(mappa.get(nome), v)
  const out = dizionario.size ? traduci(voce.orig, dizionario) : voce.orig
  if (dizionario.size && out === voce.orig && /\p{L}{2}/u.test(voce.orig)) nonTrovati.add(voce.orig.replace(/\s+/g, ' ').trim())
  voce.out = out
  mappa.set(nome, voce)
  if (out !== v) el.setAttribute(nome, out)
}

function percorri(radice: Node): void {
  if (radice.nodeType === Node.TEXT_NODE) { trattaTesto(radice as Text); return }
  if (radice.nodeType !== Node.ELEMENT_NODE && radice.nodeType !== Node.DOCUMENT_NODE) return
  if (radice.nodeType === Node.ELEMENT_NODE) { const el = radice as Element; if (saltato(el)) return; for (const a of ATTRIBUTI) if (el.hasAttribute(a)) trattaAttributo(el, a) }
  const w = document.createTreeWalker(radice, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (x) => (x.nodeType === Node.ELEMENT_NODE && saltato(x as Element) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  })
  for (let x = w.nextNode(); x; x = w.nextNode()) {
    if (x.nodeType === Node.TEXT_NODE) trattaTesto(x as Text)
    else for (const a of ATTRIBUTI) if ((x as Element).hasAttribute(a)) trattaAttributo(x as Element, a)
  }
}

function avviaOsservatore(): void {
  if (osservatore || typeof MutationObserver === 'undefined') return
  osservatore = new MutationObserver((muta) => {
    for (const m of muta) {
      if (m.type === 'characterData') { if (m.target.nodeType === Node.TEXT_NODE) trattaTesto(m.target as Text) }
      else if (m.type === 'attributes') { if (m.attributeName) trattaAttributo(m.target as Element, m.attributeName) }
      else m.addedNodes.forEach((x) => percorri(x))
    }
  })
  osservatore.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRIBUTI] })
}

/** Applica una lingua a tutta la pagina e a tutto ciò che verrà disegnato dopo. */
export async function applicaLingua(id: LinguaId): Promise<void> {
  const d = await caricaDizionario(id)
  if (lingua() !== id && id !== 'it') { /* la scelta può cambiare mentre il dizionario si carica: vale l'ultima */ }
  dizionario = d
  impostaLingua(id)
  avviaOsservatore()
  nonTrovati.clear()
  percorri(document.documentElement)
}

/** Testi visibili che il dizionario non conosce (per verificare la copertura). */
export const testiNonTradotti = (): string[] => [...nonTrovati].sort()
