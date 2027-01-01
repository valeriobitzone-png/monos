// Skill di governo del design: regole brevi che guidano le scelte, non codice. Per ogni richiesta se ne attivano al massimo 3, con il motivo.
// Le regole sono distillate dalle linee guida di gusto MONO; qui non si esegue niente di terzi.

export interface SkillGoverno { id: string; nome: string; quando: string[]; regole: string[] }
export interface Scelta { skill: SkillGoverno; perche: string }

export const SKILL: SkillGoverno[] = [
  { id: 'gusto-mono', nome: 'Gusto MONO', quando: ['schermata', 'interfaccia', 'ui', 'pagina', 'layout', 'card', 'componente', 'stile', 'bella', 'brutta', 'design'],
    regole: ['Un elemento dominante per sezione, una sola azione primaria.', 'Scale chiuse: pochi raggi, pochi corpi di testo.', 'Colori di stato solo per significare, non per decorare.', 'Conservare caratteri, colori e mascotte esistenti salvo richiesta.'] },
  { id: 'accessibilita', nome: 'Accessibilità', quando: ['accessibile', 'tastiera', 'screen', 'lettore', 'contrasto', 'aria', 'focus', 'pulsante', 'form', 'campo', 'grafico', 'tabella', 'icona'],
    regole: ['Elementi semantici, :focus-visible chiaro, bersagli da almeno 44 px.', 'Grafici e canvas con testo alternativo e tabella per lettori di schermo.', 'Contrasto minimo AA.', 'Mai il solo colore a dire uno stato.'] },
  { id: 'movimento', nome: 'Movimento con un motivo', quando: ['animazione', 'animato', 'movimento', 'effetto', 'bagliore', 'bordo', 'luce', 'transizione', 'pulsa', 'brilla', 'illumina'],
    regole: ['Un effetto dice uno stato (sta accadendo adesso), non decora.', 'Hover 120–180 ms, uscite più rapide delle entrate.', 'Ogni animazione ha l’alternativa con «riduci movimento»; a riposo si vede il valore vero.'] },
  { id: 'dati-onesti', nome: 'Dati onesti', quando: ['grafico', 'dati', 'numeri', 'barre', 'linea', 'tabella', 'statistica', 'serie', 'confronto', 'percentuale', 'dashboard'],
    regole: ['I dati d’esempio si dichiarano come tali.', 'Nessun numero inventato: ciò che non si misura non entra nel punteggio.', 'Due numeri sulla stessa vista non si contraddicono.', 'Etichette e unità sempre presenti.'] },
  { id: 'copy-italiano', nome: 'Testi in italiano', quando: ['testo', 'etichetta', 'messaggio', 'errore', 'titolo', 'copy', 'scrivi', 'pulsante', 'avviso', 'vuoto'],
    regole: ['Etichette brevi e concrete, niente esclamativi né superlativi.', 'Errori: cosa è successo, perché, cosa fare.', 'Un termine per cosa: se il progetto dice «gate», «banco», «capsula», si usano quelli.'] },
  { id: 'licenze', nome: 'Licenze dichiarate', quando: ['libreria', 'pacchetto', 'npm', 'installa', 'importa', 'licenza', 'componente', 'esporta', 'usa', 'prendi'],
    regole: ['Solo MIT e Apache-2.0 per i componenti grafici delle librerie.', 'Si dichiara cosa si prende e quando si prende.', 'Apache-2.0: conservare LICENSE e NOTICE e indicare le modifiche.', 'Un componente non APPROVED non si installa.'] },
]

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Al massimo 3 skill, in ordine di pertinenza. Se nessuna parola corrisponde, resta solo il gusto MONO. */
export function scegliSkill(richiesta: string, max = 3): Scelta[] {
  const f = norm(richiesta)
  const conPunti = SKILL.map((s, i) => {
    const hit = s.quando.filter((k) => f.includes(norm(k)))
    return { s, i, hit }
  }).filter((x) => x.hit.length)
  conPunti.sort((a, b) => b.hit.length - a.hit.length || a.i - b.i)
  const scelte = conPunti.slice(0, Math.min(3, Math.max(1, max))).map((x) => ({ skill: x.s, perche: `parole: ${x.hit.join(', ')}` }))
  return scelte.length ? scelte : [{ skill: SKILL[0], perche: 'nessuna parola specifica: resta il gusto di base' }]
}

/** DESIGN.md: le regole attive in forma leggibile, da portare accanto a ciò che si costruisce. */
export function designMd(richiesta: string, scelte: Scelta[] = scegliSkill(richiesta)): string {
  return [
    '# DESIGN.md',
    '',
    `Richiesta: ${richiesta.trim() || '(non indicata)'}`,
    '',
    ...scelte.flatMap((s) => [`## ${s.skill.nome}`, `Attivata da ${s.perche}.`, ...s.skill.regole.map((r) => `- ${r}`), '']),
  ].join('\n')
}
