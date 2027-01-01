// Primo giro di misura sul risparmio token: 3 conversazioni scritte a mano (modifica di codice, ricerca, piano a più passi), ognuna con 3 fatti
// piantati all'inizio. Per ogni invio dell'ultimo turno si confrontano tre storie: intera, solo accorciata, capsula. Misura SOLO ciò che si manda
// (caratteri) e se i fatti sopravvivono: costo in euro, tempi e successo del compito richiedono un servizio vero e non sono misurati qui.
import { compattaStoria } from '../src/lib/compattaStoria.ts'
import { conCapsula } from '../src/lib/capsulaSessione.ts'

type M = { ruolo: 'utente' | 'assistente'; testo: string }
const riempi = (i: number) => `Dettaglio ${i}: ` + 'il modulo legge i dati, li normalizza e li passa al passo successivo senza modificarne l’ordine; '.repeat(5)

function conversazione(fatti: string[], tema: string): { storia: M[]; fatti: string[] } {
  const s: M[] = []
  for (let i = 0; i < 40; i++) {
    if (i % 2 === 0) s.push({ ruolo: 'utente', testo: i === 2 ? `${fatti[0]}. ${riempi(i)}` : i === 6 ? `Ricorda: ${fatti[1]}. ${riempi(i)}` : `Come procediamo con ${tema} al punto ${i}? ${riempi(i)}` })
    else s.push({ ruolo: 'assistente', testo: i === 3 ? `Ho deciso così: ${fatti[2]}.\nFatto: aggiornato src/lib/passo${i}.ts\n${riempi(i)}\n\`\`\`ts\n${'const x = 1\n'.repeat(12)}\`\`\`` : `Ho sistemato il punto ${i} in src/lib/passo${i}.ts. ${riempi(i)}\n\`\`\`ts\n${'const x = 1\n'.repeat(10)}\`\`\`` })
  }
  s.push({ ruolo: 'utente', testo: 'Riassumi cosa abbiamo deciso finora.' })
  return { storia: s, fatti }
}

const compiti = [
  conversazione(['Il file da non toccare è src/lib/sicuro.ts', 'il limite di richieste è 42 al minuto', 'si usa SQLite e non Postgres'], 'la correzione del bug'),
  conversazione(['Le fonti ammesse sono solo siti .gov.it', 'la scadenza del rapporto è il 18 dicembre', 'il confronto è tra tre fornitori: Alfa, Beta, Gamma'], 'la ricerca'),
  conversazione(['Il piano ha 5 fasi e la terza è il collaudo', 'il budget massimo è 1200 euro', 'il responsabile è Marta Rinaldi'], 'il piano'),
]
const car = (l: M[]) => l.reduce((n, x) => n + x.testo.length, 0)
const out = compiti.map((c, k) => {
  const piena = c.storia, acc = compattaStoria(piena), cap = conCapsula(piena)
  const testoDi = (l: M[]) => l.map((x) => x.testo).join('\n')
  const tiene = (l: M[]) => c.fatti.filter((f) => testoDi(l).includes(f)).length
  return { compito: k + 1, caratteri: { intera: car(piena), accorciata: car(acc), capsula: car(cap) }, fattiSalvati: { intera: tiene(piena), accorciata: tiene(acc), capsula: tiene(cap), su: c.fatti.length },
    testi: { intera: testoDi(piena), accorciata: testoDi(acc), capsula: testoDi(cap) } }
})
console.log(JSON.stringify(out))
