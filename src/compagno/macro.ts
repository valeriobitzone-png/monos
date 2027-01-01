// Macro in italiano: frasi come «apri Safari e vai su mono.it» diventano una lista di passi da una grammatica CHIUSA.
// Niente interpretazione libera: ciò che non è nel vocabolario non si esegue. Passi sensibili (pagare, accedere, eliminare,
// installare, impostazioni, messaggi) non esistono qui: si rifiutano. Prima si mostra il piano (prova a vuoto), poi si esegue; si può interrompere.
import { urlSicuro } from './sicurezza.ts'

export type Passo =
  | { tipo: 'apri_app'; app: string }
  | { tipo: 'apri_url'; url: string }
  | { tipo: 'attendi'; ms: number }
  | { tipo: 'scorri'; direzione: 'su' | 'giu' }
  | { tipo: 'scrivi'; testo: string }
export interface Piano { passi: Passo[]; rifiutati: { frase: string; motivo: string }[]; descrizione: string[] }

const APP_NOTE: Record<string, string> = {
  safari: 'Safari', chrome: 'Google Chrome', firefox: 'Firefox', note: 'Notes', notes: 'Notes', calendario: 'Calendar', musica: 'Music',
  finder: 'Finder', terminale: 'Terminal', mappe: 'Maps', foto: 'Photos', calcolatrice: 'Calculator', xcode: 'Xcode', vscode: 'Visual Studio Code',
}
const SENSIBILE = /(paga|pagamento|acquist|compra|bonifico|password|accedi|login|credenzial|elimina|cancella|svuota|installa|scarica|impostazion|preferenze di sistema|invia|manda|scrivi a |mail a |messaggio a )/i

function url(p: string): string | null {
  const t = p.replace(/^(il sito|sito|la pagina)\s+/i, '').trim()
  return urlSicuro(/^[a-z]+:\/\//i.test(t) ? t : `https://${t}`)
}

export function interpreta(frase: string): Piano {
  const passi: Passo[] = [], rifiutati: Piano['rifiutati'] = []
  const pezzi = frase.split(/\s*(?:,|;|\be poi\b|\bpoi\b|\be\b|\bquindi\b)\s*/i).map((s) => s.trim()).filter(Boolean)
  for (const p of pezzi) {
    if (SENSIBILE.test(p)) { rifiutati.push({ frase: p, motivo: 'Passo sensibile: lo fai tu o passa dalla scheda del consenso.' }); continue }
    let m: RegExpMatchArray | null
    if ((m = p.match(/^(?:apri|avvia|lancia)\s+(?:l['’]app\s+|app\s+)?(.+)$/i))) {
      const nome = m[1].trim().toLowerCase()
      if (APP_NOTE[nome]) { passi.push({ tipo: 'apri_app', app: APP_NOTE[nome] }); continue }
      const u = /\.[a-z]{2,}/i.test(nome) ? url(nome) : null
      if (u) { passi.push({ tipo: 'apri_url', url: u }); continue }
      rifiutati.push({ frase: p, motivo: `App non nel vocabolario: ${m[1].trim()}.` }); continue
    }
    if ((m = p.match(/^(?:vai su|vai a|visita|naviga (?:su|verso))\s+(.+)$/i))) {
      const u = url(m[1])
      if (u) passi.push({ tipo: 'apri_url', url: u }); else rifiutati.push({ frase: p, motivo: 'Indirizzo non sicuro o non valido.' })
      continue
    }
    if ((m = p.match(/^(?:aspetta|attendi)\s+(\d{1,2})\s*(?:secondi|secondo|s)$/i))) { passi.push({ tipo: 'attendi', ms: Math.min(30, Number(m[1])) * 1000 }); continue }
    if ((m = p.match(/^scorri\s+(?:in\s+)?(su|giù|giu|alto|basso)$/i))) { passi.push({ tipo: 'scorri', direzione: /su|alto/i.test(m[1]) ? 'su' : 'giu' }); continue }
    if ((m = p.match(/^scrivi\s+["“«](.{1,200})["”»]$/i))) { passi.push({ tipo: 'scrivi', testo: m[1] }); continue }
    rifiutati.push({ frase: p, motivo: 'Non è nel vocabolario delle macro.' })
  }
  return { passi, rifiutati, descrizione: passi.map(descrivi) }
}
export function descrivi(p: Passo): string {
  switch (p.tipo) {
    case 'apri_app': return `Apre ${p.app}`
    case 'apri_url': return `Apre ${p.url}`
    case 'attendi': return `Aspetta ${p.ms / 1000} s`
    case 'scorri': return `Scorre ${p.direzione === 'su' ? 'in su' : 'in giù'}`
    case 'scrivi': return `Scrive «${p.testo}»`
  }
}
/** Esecuzione con interruzione: `eseguiPasso` fa il lavoro vero (nativo); `deveFermarsi` si controlla PRIMA di ogni passo. */
export async function esegui(piano: Piano, eseguiPasso: (p: Passo) => Promise<void>, deveFermarsi: () => boolean): Promise<{ fatti: number; interrotto: boolean }> {
  let fatti = 0
  for (const p of piano.passi) {
    if (deveFermarsi()) return { fatti, interrotto: true }
    await eseguiPasso(p); fatti++
  }
  return { fatti, interrotto: false }
}
