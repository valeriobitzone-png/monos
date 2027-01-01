// Regole di metodo prese da testi MIT di terzi (vedi terze_parti/MANIFEST.md), caricate solo quando servono.
const senzaIntestazione = (t: string) => t.replace(/^---[\s\S]*?---\s*/, '').trim()
export const haCodice = (testo: string) => testo.includes('```')

/** Regola «scrivi il minimo necessario» (Ponytail, MIT) per le richieste che contengono codice. */
export async function regoleCodice(): Promise<string> {
  const { TESTI } = await import('../terze_parti/testi.ts')
  const t = TESTI['ponytail/skills/ponytail/SKILL.md']
  return t ? `Metodo per il codice (Ponytail, licenza MIT, DietrichGebert):\n${senzaIntestazione(t)}` : ''
}

/** Regole di stile dei diagrammi (Diagram Design, MIT, Cathryn Lavery) per chi disegna diagrammi. */
export async function regoleDiagramma(): Promise<string> {
  const { TESTI } = await import('../terze_parti/testi.ts')
  const t = TESTI['diagram-design/skills/diagram-design/references/style-guide.md']
  return t ? `Stile dei diagrammi (Diagram Design, licenza MIT, Cathryn Lavery):\n${senzaIntestazione(t)}` : ''
}
