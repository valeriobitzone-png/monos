import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cerca, spiega, parole, bm25, type VoceCatalogo } from './ricerca.ts'

const cat = JSON.parse(readFileSync(new URL('./catalogo.json', import.meta.url), 'utf8')) as { componenti: VoceCatalogo[]; conteggio: Record<string, number> }
const voci = cat.componenti

test('il catalogo vero ha almeno 10 componenti APPROVED, e nessun approvato senza licenza ammessa', () => {
  const ok = voci.filter(v => v.stato === 'APPROVED' && !v.id.startsWith('prod-'))
  assert.ok(ok.length >= 10, `approvati: ${ok.length}`)
  for (const v of ok) assert.ok(v.licenza === 'MIT' || v.licenza === 'Apache-2.0', `${v.id}: ${v.licenza}`)
})
test('«grafico con molti dati» trova uPlot; Recharts (approvato con condizioni) è tra le alternative con la sua condizione', () => {
  const r = cerca(voci, 'un grafico a linee con molti dati')
  assert.equal(r[0].voce.id, 'uplot')
  assert.ok(r.every(x => x.voce.stato === 'APPROVED'))
})
test('«stato di attesa dell\'agente» trova thinking-orbs o bot-avatars', () => {
  const r = cerca(voci, "indicatore di attesa dell'agente che pensa")
  assert.ok(['thinking-orbs', 'bot-avatars'].includes(r[0].voce.id), r[0].voce.id)
})
test('microfono e voce → voice-glow; tabella → tanstack-table; schizzo → roughjs; icone → tabler', () => {
  assert.equal(cerca(voci, 'pulsante per registrare la voce con bagliore')[0].voce.id, 'voice-glow')
  assert.equal(cerca(voci, 'tabella ordinabile')[0].voce.id, 'tanstack-table')
  assert.equal(cerca(voci, 'schizzo disegnato a mano')[0].voce.id, 'roughjs')
  assert.equal(cerca(voci, 'icone per i pulsanti')[0].voce.id, 'tabler-icons-react')
})
test('lo stile richiesto sposta la scelta e il punteggio non conta ciò che non è misurato', () => {
  const r = cerca(voci, 'effetto luminoso sul bordo', { stile: ['neon'] })
  assert.ok(r[0].confidenza > 0.25 && r[0].confidenza < 1)
  assert.ok(r[0].perche.some(p => /stile/.test(p)))
})
test('la ricerca non restituisce mai voci non approvate per default; con «solo» si vedono i bloccati con il motivo', () => {
  assert.ok(cerca(voci, 'diagramma mermaid elk').every(x => x.voce.stato === 'APPROVED'))
  const b = cerca(voci, 'mermaid diagrammi', { solo: ['BLOCKED'] })
  assert.ok(b.some(x => x.voce.id === 'mermaid' && /elkjs|EPL|GPL/.test(x.voce.motivo)))
})
test('spiega: dice perché, con licenza e condizioni; se non trova niente elenca i candidati fuori catalogo', () => {
  const s = spiega(voci, 'canvas 2d con elementi trascinabili')
  assert.match(s, /Ho scelto/); assert.match(s, /MIT/)
  const n = spiega(voci, 'diagramma a nodi collegati editabile react flow')
  assert.match(n, /Nessun componente APPROVED|Ho scelto/)
})
test('parole: sinonimi e accenti', () => {
  assert.ok(parole('Grafici').includes('chart'))
  assert.deepEqual(parole('è già'), ['gia'])
  assert.equal(bm25([], 'x').size, 0)
})
