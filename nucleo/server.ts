// Nucleo di Mono · custode del registro da riga di comando.
// Serve a tre cose: sviluppo e prove, un host che non è il Mac (Linux, un server di casa), e come riferimento del protocollo
// (l'app Mac parla lo stesso protocollo: vedi nucleo/PROTOCOLLO.md).
//   node nucleo/server.ts --porta 47830 --dati ./dati-nucleo --codice <segreto> [--ascolta 127.0.0.1]
import { createServer, type Server } from 'node:http'
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { Archivio, validaEvento, LIMITI, TIPI_EVENTO, type Evento } from '../src/nucleo/registro.ts'

export interface Opzioni { dati?: string; codice: string }

function uguali(a: string, b: string): boolean { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y) }

export function creaNucleo(o: Opzioni): { server: Server; archivio: Archivio } {
  const file = o.dati ? join(o.dati, 'eventi.jsonl') : null
  if (o.dati && !existsSync(o.dati)) mkdirSync(o.dati, { recursive: true })
  const iniziali: Array<Evento & { n?: number }> = []
  // un evento per riga; dopo una compattazione ogni riga porta il suo `n` (i numeri non si riusano), le righe aggiunte dopo no (seguono di uno)
  if (file && existsSync(file)) for (const riga of readFileSync(file, 'utf8').split('\n')) { try { const o = JSON.parse(riga) as { n?: unknown }; const v = validaEvento(o); if (v) iniziali.push(typeof o.n === 'number' ? { ...v, n: o.n } : v) } catch { /* riga rovinata: si salta */ } }
  const archivio = new Archivio(iniziali)
  /** Riscrive il file con ciò che resta (e i suoi `n`), in modo atomico: o il vecchio o il nuovo, mai a metà. */
  const riscrivi = () => {
    if (!file) return
    const tmp = `${file}.nuovo`
    writeFileSync(tmp, archivio.tutti().map((e) => JSON.stringify(e)).join('\n') + '\n')
    renameSync(tmp, file)
  }
  if (archivio.compatta() > 0) riscrivi()

  // Attesa lunga: `GET /eventi?dopo=N&attendi=25` resta aperta finché arriva un evento (dei tipi chiesti) o scade; così nessuno deve interrogare ogni secondo.
  interface Attesa { dopo: number; tipi: ReadonlySet<string> | null; risposta: () => void; timer: ReturnType<typeof setTimeout> }
  const attese = new Set<Attesa>()
  const MAX_ATTESE = 64
  const MAX_ATTESA_S = 25
  const sveglia = (nuovi: ReadonlyArray<{ tipo: string }>) => {
    for (const a of [...attese]) if (!a.tipi || nuovi.some((e) => a.tipi!.has(e.tipo))) { clearTimeout(a.timer); attese.delete(a); a.risposta() }
  }

  const server = createServer((req, res) => {
    const origine = req.headers.origin
    const cors = (): Record<string, string> => (origine ? { 'Access-Control-Allow-Origin': origine, Vary: 'Origin' } : {})
    const json = (stato: number, corpo: unknown) => { res.writeHead(stato, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors() }); res.end(JSON.stringify(corpo)) }
    const url = new URL(req.url ?? '/', 'http://x')
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': origine ?? '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Max-Age': '600' }); res.end(); return }
    const auth = req.headers.authorization ?? ''
    if (!auth.startsWith('Bearer ') || !uguali(auth.slice(7), o.codice)) return json(401, { errore: 'codice' })
    if (url.pathname === '/mono/v1/stato' && req.method === 'GET') return json(200, { nucleo: 'mono', protocollo: 1, ultimo: archivio.ultimo })
    if (url.pathname === '/mono/v1/roster' && req.method === 'GET') return json(200, archivio.roster() ?? { ts: 0, testo: '' })
    if (url.pathname === '/mono/v1/eventi' && req.method === 'GET') {
      const tipi = (url.searchParams.get('tipi') ?? '').split(',').filter((t) => (TIPI_EVENTO as readonly string[]).includes(t))
      const filtro = tipi.length ? new Set(tipi) : null
      const dopo = Number(url.searchParams.get('dopo') ?? 0)
      const rispondi = () => json(200, { ...archivio.dopo(dopo, LIMITI.perRichiesta, filtro), lunga: true })
      const attesa = Math.min(MAX_ATTESA_S, Math.max(0, Math.floor(Number(url.searchParams.get('attendi') ?? 0)) || 0))
      if (!attesa || attese.size >= MAX_ATTESE || archivio.dopo(dopo, 1, filtro).eventi.length || dopo > archivio.ultimo) return rispondi()
      const a: Attesa = { dopo, tipi: filtro, risposta: rispondi, timer: setTimeout(() => { attese.delete(a); rispondi() }, attesa * 1000) }
      attese.add(a)
      res.on('close', () => { clearTimeout(a.timer); attese.delete(a) })
      return
    }
    if (url.pathname === '/mono/v1/eventi' && req.method === 'POST') {
      let corpo = ''
      req.on('data', (c: Buffer) => { corpo += c; if (corpo.length > 4_000_000) req.destroy() })
      req.on('end', () => {
        let j: { eventi?: unknown[] }
        try { j = JSON.parse(corpo) as { eventi?: unknown[] } } catch { return json(400, { errore: 'json' }) }
        const validi = (Array.isArray(j.eventi) ? j.eventi.slice(0, LIMITI.perRichiesta) : []).map(validaEvento).filter((e): e is Evento => !!e)
        const nuovi = archivio.aggiungi(validi)
        if (file && nuovi.length) appendFileSync(file, nuovi.map(({ n: _n, ...e }) => JSON.stringify(e)).join('\n') + '\n')
        if (archivio.daCompattare() && archivio.compatta() > 0) riscrivi()
        if (nuovi.length) sveglia(nuovi)
        json(200, { accettati: nuovi.length, scartati: (Array.isArray(j.eventi) ? j.eventi.length : 0) - validi.length, ultimo: archivio.ultimo })
      })
      return
    }
    json(404, { errore: 'non trovato' })
  })
  return { server, archivio }
}

// avvio da riga di comando
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const arg = (n: string, d?: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d }
  const codice = arg('codice') ?? randomBytes(9).toString('base64url')
  const porta = Number(arg('porta', '47830'))
  const host = arg('ascolta', '127.0.0.1')
  const { server } = creaNucleo({ dati: arg('dati', './dati-nucleo'), codice })
  server.listen(porta, host, () => console.log(`Nucleo di Mono su http://${host}:${porta}  codice: ${codice}`))
}
