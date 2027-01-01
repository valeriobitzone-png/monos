// Confronto sul Mac: S0 contro gli adattatori che rispondono davvero (es. Laya-MLX su 127.0.0.1:8767).
// Uso: node scripts/prova_adattatori.mjs   (dalla cartella che contiene src/)
// ATTENZIONE: i casi nascono dalle PREFERENZE di S0 → «accuratezza» qui = ACCORDO con le regole, non verità. Serve solo a vedere
// che l'adattatore risponde, quanto ci mette e quanto si astiene; il benchmark vero (casi etichettati da Valerio) viene dopo.
import { PREFERENZE } from './src/decisione/piano.ts'
import { creaAdattatori, confronta } from './src/decisione/adattatori/registro.ts'
const TUTTE = ['MOVE', 'LOOK', 'REACT', 'COLLABORATE', 'USE_TOOL', 'WAIT', 'ASK_USER']
const casi = []
let seme = 7; const r = () => (seme = (seme * 1664525 + 1013904223) >>> 0) / 2 ** 32
for (const [evento, pref] of Object.entries(PREFERENZE)) {
  for (let k = 0; k < 4; k++) {
    const altri = TUTTE.filter((a) => !pref.includes(a)).sort(() => r() - 0.5).slice(0, 2)
    const ops = [pref[0], ...altri, ...(k % 2 ? [pref[1] ?? pref[0]] : [])].filter((a, i, v) => v.indexOf(a) === i).sort(() => r() - 0.5)
    if (ops.length >= 2) casi.push({ s: { evento, opzioni: ops.map((azione) => ({ azione })) }, attesa: pref.find((p) => ops.includes(p)) ?? null })
  }
}
const cfg = JSON.parse(process.env.ADATTATORI ?? '{}')
const ad = creaAdattatori(cfg, (u, i) => fetch(u, i))
const righe = await confronta(Object.values(ad), casi)
console.log(`casi: ${casi.length}`)
for (const x of righe) console.log(JSON.stringify({ nome: x.nome, stato: x.stato, ...(x.misura ? { accordo: +x.misura.accuratezza.toFixed(2), astensioni: +x.misura.astensioni.toFixed(2), robustezzaOrdine: +x.misura.robustezzaOrdine.toFixed(2), p50ms: +x.misura.p50ms.toFixed(1), p95ms: +x.misura.p95ms.toFixed(1) } : { nota: x.nota }) }))
