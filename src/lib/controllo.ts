// Passaggio del controllo fra chi usa MONO e un MONOS. Nessun nuovo tipo di evento: il segnale viaggia nel compito dichiarato dello stato «ascolta»
// («Tuo il controllo · prima: lavora · compito»), quindi lo vedono tutti i dispositivi e l'Ufficio senza cambiare il protocollo.
// L'Ufficio 3D (ufficio/logica.js) importa questa stessa funzione: nessuna copia.
import { STATI_AGENTE, LIMITI, type StatoAgente } from '../nucleo/registro.ts'

export const MARCA_CONTROLLO = 'Tuo il controllo'

/** Il compito da dichiarare quando prendi il controllo: ricorda cosa faceva il MONOS, per restituirglielo com'era. */
export function marcaControllo(prima?: { stato: string; compito?: string }): string {
  const parti = [MARCA_CONTROLLO]
  if (prima && STATI_AGENTE.includes(prima.stato as StatoAgente) && prima.stato !== 'ascolta') parti.push(`prima: ${prima.stato}`)
  const c = (prima?.compito ?? '').trim()
  if (c && !c.startsWith(MARCA_CONTROLLO)) parti.push(c)
  return parti.join(' · ').slice(0, LIMITI.compito)
}

/** Se il compito dichiarato è un passaggio di controllo, cosa faceva prima il MONOS. Altrimenti null. */
export function leggiControllo(compito: string | undefined): { prima: StatoAgente; compito: string } | null {
  const t = String(compito ?? '')
  if (!t.startsWith(MARCA_CONTROLLO)) return null
  const resto = t.slice(MARCA_CONTROLLO.length).split(' · ').map((x) => x.trim()).filter(Boolean)
  let prima: StatoAgente = 'libero'
  const m = resto[0]?.match(/^prima: (\w+)$/)
  if (m && STATI_AGENTE.includes(m[1] as StatoAgente) && m[1] !== 'ascolta') { prima = m[1] as StatoAgente; resto.shift() }
  return { prima, compito: resto.join(' · ') }
}

/** Il messaggio con cui si restituisce il lavoro all'agente: lo invii tu, come ogni altra bozza. */
export function bozzaRestituzione(nota: string, compito: string): string {
  const n = nota.trim()
  return `${n ? `Ho fatto un intervento io: ${n}.` : 'Ho finito il mio intervento.'} Riprendi da dove eri${compito ? ` («${compito.slice(0, 80)}»)` : ''} e controlla prima cosa ho cambiato.`
}
