// Nucleo di prova (solo per le prove): stesso protocollo dell'app Mac, codice «prova-codice», porta 47830. Usa il vero Archivio del registro.
import http from 'node:http'
import { Archivio, validaEvento } from '../src/nucleo/registro.ts'
const arch = new Archivio()
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' }
http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end() }
  if (req.headers.authorization !== 'Bearer prova-codice') { res.writeHead(401, CORS); return res.end('{}') }
  const u = new URL(req.url, 'http://x')
  if (req.method === 'GET' && u.pathname === '/mono/v1/eventi') { res.writeHead(200, { ...CORS, 'Content-Type': 'application/json' }); return res.end(JSON.stringify(arch.dopo(Number(u.searchParams.get('dopo') || 0)))) }
  if (req.method === 'POST' && u.pathname === '/mono/v1/eventi') {
    let c = ''; req.on('data', (d) => (c += d)); req.on('end', () => {
      try { const evs = (JSON.parse(c).eventi ?? []).map(validaEvento).filter(Boolean); arch.aggiungi(evs); res.writeHead(200, { ...CORS, 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true, ultimo: arch.ultimo })) }
      catch { res.writeHead(400, CORS); res.end('{}') }
    }); return
  }
  res.writeHead(404, CORS); res.end()
}).listen(47830, '127.0.0.1')
