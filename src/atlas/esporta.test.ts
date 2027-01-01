import { test } from 'node:test'
import assert from 'node:assert/strict'
import { schedaDocumento, widgetDocumento, obblighiDi } from './esporta.ts'
import { SCHEMA, validaWidget, leggiWidget, type Widget } from './widget/schema.ts'
import { spezza } from '../lib/testo.ts'

const PROVA: Widget = { schema: SCHEMA, id: 'prova', titolo: 'Prova', fonte: 'dato',
  radice: { componente: 'Carta', id: 'carta', props: { titolo: 'Richieste' }, figli: [
    { componente: 'GraficoBarre', id: 'barre', props: { unita: 'richieste', dati: [{ etichetta: 'A', valore: 4 }, { etichetta: 'B', valore: 2 }] } }] } }
test('un widget di prova è valido', () => { const r = validaWidget(PROVA); assert.ok(r.ok, JSON.stringify(r)) })
test('il documento di un widget contiene un blocco che la chat sa ridisegnare', () => {
  const md = widgetDocumento(PROVA)
  const blocco = spezza(md).find((p) => p.t === 'codice' && p.lingua === 'monos-ui')
  assert.ok(blocco && blocco.t === 'codice')
  assert.ok(leggiWidget(blocco.v).ok)
  assert.match(md, /NOTICE/)
})
test('la scheda di un componente Apache porta gli obblighi, non si esporta ciò che non è APPROVED', () => {
  const base = { id: 'x', nome: 'x', versione: '1.0.0', licenza: 'Apache-2.0', stato: 'APPROVED', condizioni: ['anima anche con movimento ridotto'] }
  const s = schedaDocumento(base, new Date('2026-11-10'))
  assert.match(s, /NOTICE del pacchetto/); assert.match(s, /Indicare le modifiche/); assert.match(s, /anima anche/); assert.match(s, /2026-11-10/)
  assert.throws(() => schedaDocumento({ ...base, stato: 'BLOCKED' }), /APPROVED/)
  assert.match(obblighiDi('ISC')[0], /fuori politica/)
})
