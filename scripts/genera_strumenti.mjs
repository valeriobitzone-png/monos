// Genera public/ufficio/strumenti.json dal catalogo unico (src/banco/strumenti.ts). Si lancia: node scripts/genera_strumenti.mjs
import fs from 'node:fs'
import { ARGOMENTI, catalogoStrumenti } from '../src/banco/strumenti.ts'
fs.writeFileSync(new URL('../public/ufficio/strumenti.json', import.meta.url), JSON.stringify({ v: 1, argomenti: ARGOMENTI, strumenti: catalogoStrumenti() }, null, 1) + '\n')
console.log('strumenti.json:', catalogoStrumenti().length, 'strumenti')
