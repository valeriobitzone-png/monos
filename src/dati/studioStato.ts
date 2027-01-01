// Archivio dello Studio nella pagina: una lista di artefatti, salvata nel dispositivo (come i MONOS).
import { useSyncExternalStore } from 'react'
import { carica, salva, salvaTesto, ripristina, creaArtefatto, type Artefatto, type TipoArtefatto } from '../lib/studio.ts'

interface Studio { lista: Artefatto[]; aperto: string | null; errore: string }
let s: Studio = { lista: carica().sort((a, b) => b.aggiornato - a.aggiornato), aperto: null, errore: '' }
const ascoltatori = new Set<() => void>()
function imposta(p: Partial<Studio>) { s = { ...s, ...p }; ascoltatori.forEach((f) => f()) }
function conserva(lista: Artefatto[], aperto: string | null = s.aperto) {
  const ok = salva(lista)
  imposta({ lista, aperto, errore: ok ? '' : 'Spazio finito: l’ultima modifica non è stata salvata. Elimina qualcosa o usa file più piccoli.' })
}

export const useStudio = (): Studio => useSyncExternalStore((f) => { ascoltatori.add(f); return () => ascoltatori.delete(f) }, () => s)

export const studio = {
  apri(id: string | null) { imposta({ aperto: id }) },
  nuovo(nome: string, tipo: TipoArtefatto, contenuto = ''): string {
    const a = creaArtefatto(nome, tipo, contenuto)
    conserva([a, ...s.lista], a.id)
    return a.id
  },
  scrivi(id: string, testo: string) { conserva(s.lista.map((a) => (a.id === id ? salvaTesto(a, testo) : a))) },
  rinomina(id: string, nome: string) { const n = nome.trim(); if (n) conserva(s.lista.map((a) => (a.id === id ? { ...a, nome: n.slice(0, 120) } : a))) },
  torna(id: string, quando: number) { conserva(s.lista.map((a) => (a.id === id ? ripristina(a, quando) : a))) },
  elimina(id: string) { conserva(s.lista.filter((a) => a.id !== id), s.aperto === id ? null : s.aperto) },
  chiudiErrore() { imposta({ errore: '' }) },
}
