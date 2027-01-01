import { Fragment, useMemo, type ReactNode } from 'react'
import { spezza } from '../lib/testo.ts'
import { blocchi, èSemplice, type Blocco, type Inline } from '../lib/markdown.ts'
import { ConEmoji } from './Emoji.tsx'
import { WidgetInline } from '../atlas/widget/Widget.tsx'
import { CodeBlock, CodeBlockContent, CodeBlockCopyButton, CodeBlockHeader, CodeBlockTitle } from './shadcn/code-block.tsx'

function Riga({ v }: { v: Inline[] }): ReactNode {
  return v.map((x, i) => {
    switch (x.t) {
      case 'testo': return <ConEmoji key={i} testo={x.v} />
      case 'forte': return <strong key={i}><Riga v={x.v} /></strong>
      case 'enfasi': return <em key={i}><Riga v={x.v} /></em>
      case 'barrato': return <del key={i}><Riga v={x.v} /></del>
      case 'codice': return <code key={i}>{x.v}</code>
      case 'link': return <a key={i} href={x.href} target="_blank" rel="noopener noreferrer nofollow"><Riga v={x.v} /></a>
    }
  })
}

function Blocchi({ bl }: { bl: Blocco[] }) {
  return (
    <>
      {bl.map((b, i) => {
        switch (b.t) {
          case 'titolo': { const T = (`h${Math.min(4, b.livello + 1)}`) as 'h2' | 'h3' | 'h4'; return <T key={i}><Riga v={b.v} /></T> }
          case 'p': return <p key={i}><Riga v={b.v} /></p>
          case 'elenco': { const L = b.ordinato ? 'ol' : 'ul'; return <L key={i}>{b.voci.map((v, j) => <li key={j}><Riga v={v} /></li>)}</L> }
          case 'citazione': return <blockquote key={i} className="typeset"><Blocchi bl={b.v} /></blockquote>
          case 'riga': return <hr key={i} />
          case 'tabella': return (
            <div key={i} className="tabella">
              <table>
                <thead><tr>{b.testa.map((c, j) => <th key={j}><Riga v={c} /></th>)}</tr></thead>
                <tbody>{b.corpo.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k}><Riga v={c} /></td>)}</tr>)}</tbody>
              </table>
            </div>
          )
        }
      })}
    </>
  )
}

/** Testo di un messaggio: prosa in markdown (titoli, elenchi, tabelle, link) con la tipografia Typeset, e blocchi di codice con il tasto «copia». */
export function TestoMessaggio({ testo }: { testo: string }) {
  // il testo scritto da te o dal MONOS non si traduce con l'interfaccia: `contents` non cambia l'impaginazione
  return <span translate="no" className="contents"><TestoMessaggioInterno testo={testo} /></span>
}
function TestoMessaggioInterno({ testo }: { testo: string }) {
  const pezzi = useMemo(() => spezza(testo).map((p) => (p.t === 'testo' ? { ...p, bl: blocchi(p.v) } : p)), [testo])
  if (pezzi.length === 1 && pezzi[0].t === 'testo' && èSemplice(pezzi[0].bl)) return <ConEmoji testo={pezzi[0].v} />
  return (
    <div className="typeset typeset-chat flex min-w-[min(22rem,68vw)] flex-col whitespace-normal">
      {pezzi.map((p, i) => p.t === 'testo'
        ? <Fragment key={i}><Blocchi bl={p.bl} /></Fragment>
        : p.lingua === 'monos-ui' ? <WidgetInline key={i} json={p.v} /> : (
          <CodeBlock key={i} className="not-typeset">
            <CodeBlockHeader><CodeBlockTitle>{p.lingua || 'Codice'}</CodeBlockTitle><CodeBlockCopyButton value={p.v} /></CodeBlockHeader>
            <CodeBlockContent>{p.v}</CodeBlockContent>
          </CodeBlock>
        ))}
    </div>
  )
}
