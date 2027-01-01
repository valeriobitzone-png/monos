// Esportazione dal catalogo: tutto ciò che esce porta con sé licenza, obblighi e cosa è stato preso. Nessun dato inventato.
import type { Widget } from './widget/schema.ts'

export interface SchedaLicenza {
  id: string; nome: string; versione: string | null; licenza: string | null; stato: string; sha256?: string | null; repo?: string | null
  condizioni: string[]; dichiarazioni?: unknown
}

const OBBLIGHI_APACHE = ['Conservare il testo della licenza Apache-2.0 e il file NOTICE del pacchetto.', 'Indicare le modifiche fatte ai file presi.']
const OBBLIGHI_MIT = ['Conservare l’avviso di copyright e il testo della licenza MIT.']

export function obblighiDi(licenza: string | null): string[] {
  if (licenza === 'Apache-2.0') return OBBLIGHI_APACHE
  if (licenza === 'MIT') return OBBLIGHI_MIT
  return ['Licenza fuori politica: non si esporta.']
}

/** Scheda di un componente scelto: cosa si prende, da dove, con quale licenza e cosa si deve fare. */
export function schedaDocumento(v: SchedaLicenza, quando: Date = new Date()): string {
  if (v.stato !== 'APPROVED') throw new Error(`«${v.nome}» è ${v.stato}: si esporta solo ciò che è APPROVED`)
  const righe = [
    `# Scheda componente: ${v.nome} ${v.versione ?? ''}`.trim(),
    '',
    `Data: ${quando.toISOString().slice(0, 10)}`,
    `Licenza: ${v.licenza}`,
    v.repo ? `Origine: ${v.repo}` : '',
    v.sha256 ? `SHA-256 del pacchetto verificato: ${v.sha256}` : '',
    '',
    '## Cosa si prende',
    `Il pacchetto ${v.nome} alla versione ${v.versione ?? 'non indicata'}, così com’è, senza copie del suo codice nel progetto.`,
    '',
    '## Obblighi della licenza',
    ...obblighiDi(v.licenza).map((o) => `- ${o}`),
    ...(v.condizioni.length ? ['', '## Condizioni d’uso emerse dall’audit', ...v.condizioni.map((c) => `- ${c}`)] : []),
    '',
  ]
  return righe.filter((r, i, a) => r !== '' || a[i - 1] !== '').join('\n')
}

/** Widget portato nello Studio: il blocco si incolla in una chat e si ridisegna; i componenti sono nostri (SVG), senza codice di terzi. */
export function widgetDocumento(w: Widget): string {
  return [
    `# Widget: ${w.titolo ?? w.id}`,
    '',
    `Fonte dei dati: ${w.fonte === 'demo' ? 'd’esempio (demo), da sostituire' : 'dichiarata'}.`,
    'Schema: monos.inline-ui.v1. Incolla il blocco qui sotto in un messaggio della chat per vederlo e comandarlo.',
    '',
    '```monos-ui',
    JSON.stringify(w, null, 2),
    '```',
    '',
    '## NOTICE',
    'Questo widget usa solo i componenti SVG di MONOS: nessuna libreria di terzi, nessun obbligo di licenza da riportare.',
    '',
  ].join('\n')
}
