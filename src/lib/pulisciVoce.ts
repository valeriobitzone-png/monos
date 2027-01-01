// Prepara un testo per essere letto ad alta voce: via blocchi di codice, tabelle, intestazioni, elenchi, URL, grassetti.
// Idea e ordine dei passaggi da Moltis (crates/voice, licenza MIT, © Fabien Penso), riscritti in TypeScript. Vedi src/ui/effetti/NOTICE.md.
const URL_RE = /https?:\/\/\S+/g
export function pulisciPerVoce(testo: string): string {
  let t = testo.replace(/```[\s\S]*?(```|$)/g, ' ')                       // blocchi di codice (anche non chiusi)
  t = t.split('\n').filter((r) => !/^\s*\|.*\|\s*$/.test(r) && !/^\s*[-:| ]{3,}$/.test(r)).join('\n')   // tabelle markdown
  const righe: string[] = []
  for (let r of t.split('\n')) {
    r = r.replace(/^\s{0,3}#{1,6}\s+/, '').replace(/^\s*(?:[-*+•]|\d+[.)])\s+/, '')   // intestazioni, elenchi
    r = r.replace(/`/g, '').replace(URL_RE, '').replace(/(\*\*|__)(.+?)\1/g, '$2').replace(/(\*|_)(.+?)\1/g, '$2').replace(/<[^>]+>/g, '')
    r = r.trim()
    if (r) righe.push(r)
  }
  return righe.join('\n').replace(/[ \t]{2,}/g, ' ').replace(/\n{2,}/g, '\n').trim()
}
