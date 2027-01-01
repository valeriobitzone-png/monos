// Occhi e mani del compagno: collega la logica pura (uso.ts) al guscio Mac (schermata, mouse, tastiera, browser).
import { chiediSchermo, passoNativo, browserNativo } from '../nativo.ts'
import { mappaPunto, type AzioneUso, type Dipendenze, type Modo, type Osservazione } from './uso.ts'
import { clicDelicato, campoSensibile, descriviPagina, type Profilo } from './browser.ts'
import { classifica, type ContestoApp } from './contesto.ts'
import { sistemaAiuto, DOMANDA_DI_BASE } from './aiuto.ts'
import type { Elemento } from './uso.ts'

const pausa = (ms: number) => new Promise((ok) => setTimeout(ok, ms))

export interface Base {
  chiedi: Dipendenze['chiedi']
  conferma: Dipendenze['conferma']
  deveFermarsi: () => boolean
  passo: (s: string) => void
  contesto: () => ContestoApp | null
  profilo: () => Profilo
}

export function creaDipendenze(modo: Modo, compito: string, chiaviProfilo: string[], b: Base): Dipendenze {
  return { modo, compito, chiaviProfilo, chiedi: b.chiedi, conferma: b.conferma, deveFermarsi: b.deveFermarsi, passo: b.passo,
    inGioco: () => { const c = b.contesto(); return !!c && classifica(c) === 'gioco' },
    osserva: modo === 'schermo' ? osservaSchermo : osservaBrowser,
    esegui: (a, oss) => (modo === 'schermo' ? eseguiSchermo(a, oss) : eseguiBrowser(a, oss, b)) }
}

async function osservaSchermo(): Promise<Osservazione> {
  const s = await chiediSchermo()
  if (!s.immagine || !s.img || !s.rect) throw new Error(s.errore ?? 'Non riesco a vedere lo schermo.')
  return { descrizione: '', immagine: s.immagine, img: s.img, schermo: s.rect }
}
async function eseguiSchermo(a: AzioneUso, oss: Osservazione): Promise<{ ok: boolean; errore?: string }> {
  switch (a.a) {
    case 'attendi': await pausa(a.ms); return { ok: true }
    case 'clicca': {
      const p = oss.img && oss.schermo ? mappaPunto({ x: a.x, y: a.y }, oss.img, oss.schermo) : null
      if (!p) return { ok: false, errore: 'Il punto indicato è fuori dalla schermata.' }
      const r = await passoNativo({ tipo: 'clicca', x: p.x, y: p.y }); await pausa(700); return r
    }
    case 'scrivi': { const r = await passoNativo({ tipo: 'scrivi', testo: a.testo }); await pausa(400); return r }
    case 'scorri': { const r = await passoNativo({ tipo: 'scorri', direzione: a.direzione }); await pausa(500); return r }
    case 'tasto': { const r = await passoNativo({ tipo: 'tasto', tasto: a.tasto }); await pausa(500); return r }
    case 'apri_url': { const r = await passoNativo({ tipo: 'apri_url', url: a.url }); await pausa(1500); return r }
    default: return { ok: false, errore: 'Azione non valida in questo modo.' }
  }
}

async function osservaBrowser(): Promise<Osservazione> {
  const r = await browserNativo({ op: 'leggi' })
  if (!r.ok || !r.dati) throw new Error(r.errore ?? 'Non riesco a leggere la pagina.')
  const d = r.dati as { url: string; titolo: string; testo: string; elementi: Elemento[] }
  return { descrizione: descriviPagina(d), elementi: d.elementi }
}
async function eseguiBrowser(a: AzioneUso, oss: Osservazione, b: Base): Promise<{ ok: boolean; errore?: string }> {
  const el = (i: number) => oss.elementi?.find((e) => e.i === i)
  switch (a.a) {
    case 'attendi': await pausa(a.ms); return { ok: true }
    case 'b_leggi': return { ok: true }
    case 'b_apri': { const r = await browserNativo({ op: 'apri', url: a.url }); return { ok: r.ok, errore: r.errore } }
    case 'b_clicca': {
      const e = el(a.i)
      if (!e) return { ok: false, errore: 'Elemento non presente: rileggo la pagina.' }
      if (e.sensibile) return { ok: false, errore: 'È un elemento sensibile: lo fai tu.' }
      let consenso = false
      if (clicDelicato(e)) { if (!(await b.conferma({ a: 'b_clicca', i: a.i, motivo: `${e.etichetta}`, sensibile: true }))) return { ok: false, errore: 'Clic delicato non consentito.' }; consenso = true }
      const r = await browserNativo({ op: 'clicca', i: a.i, consenso }); await pausa(1200); return { ok: r.ok, errore: r.errore }
    }
    case 'b_scrivi': case 'b_compila': {
      const e = el(a.i)
      if (!e) return { ok: false, errore: 'Elemento non presente: rileggo la pagina.' }
      if (e.sensibile || campoSensibile({ tipo: e.tipo, etichetta: e.etichetta })) return { ok: false, errore: 'Campo sensibile (password, carta, codice): lo scrivi tu.' }
      const testo = a.a === 'b_compila' ? (b.profilo() as Record<string, string | undefined>)[a.chiave] : a.testo
      if (!testo) return { ok: false, errore: `Non ho «${a.a === 'b_compila' ? a.chiave : 'testo'}» tra i tuoi dati: aggiungilo in Impostazioni.` }
      const r = await browserNativo({ op: 'scrivi', i: a.i, testo }); return { ok: r.ok, errore: r.errore }
    }
    default: return { ok: false, errore: 'Azione non valida in questo modo.' }
  }
}

/** Aiuto sullo schermo: una schermata, una risposta a parole. Nessun mouse o tastiera. */
export async function guardaESpiega(domanda: string, b: Pick<Base, 'chiedi' | 'contesto'>): Promise<string> {
  const s = await chiediSchermo()
  if (!s.immagine) throw new Error(s.errore ?? 'Non riesco a vedere lo schermo.')
  const att = classifica(b.contesto() ?? { app: '' })
  return b.chiedi(sistemaAiuto(att), domanda.trim() || DOMANDA_DI_BASE[att], s.immagine)
}
