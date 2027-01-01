// Server finti, SOLO per provare i client. Non sono servizi veri.
//  8650: compatibile OpenAI (chiave sk-prova): models, chat in streaming con ragionamento, strumento e un blocco di codice.
//  8651: nucleo di Mono (codice cod-prova): un solo evento «m-a lavora».
import http from 'node:http'
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' }
http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end() }
  if (req.headers.authorization !== 'Bearer sk-prova') { res.writeHead(401, { ...CORS, 'Content-Type': 'application/json' }); return res.end('{"error":{"message":"chiave sbagliata"}}') }
  if (req.url === '/v1/models') { res.writeHead(200, { ...CORS, 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ data: [{ id: 'modello-b' }, { id: 'modello-a' }, { id: 'text-embedding-x' }] })) }
  if (req.url === '/v1/chat/completions') {
    res.writeHead(200, { ...CORS, 'Content-Type': 'text/event-stream' })
    const pezzi = [
      { reasoning_content: 'Vediamo cosa chiede.' }, { reasoning_content: ' Meglio un esempio.' },
      { tool_calls: [{ index: 0, function: { name: 'leggi_file' } }] },
      { content: 'Ecco:\n```js\nconsole.log(1)\n```\n' }, { content: 'Fatto.' },
    ]
    let i = 0
    const t = setInterval(() => {
      if (i < pezzi.length) res.write(`data: ${JSON.stringify({ choices: [{ delta: pezzi[i++] }] })}\n\n`)
      else { res.write('data: [DONE]\n\n'); clearInterval(t); res.end() }
    }, 120)
    return
  }
  res.writeHead(404, CORS); res.end()
}).listen(8650, '127.0.0.1')

const eventi = [{ id: 'e1', ts: Date.now(), disp: 'prova', tipo: 'agente.stato', filo: 'm-a', stato: 'lavora', testo: 'scrive la relazione', n: 1 }]
http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end() }
  const u = new URL(req.url, 'http://x')
  // comando di prova (senza codice): aggiunge un evento «agente.stato» per m-a
  if (u.pathname === '/prova/stato') {
    eventi.push({ id: 'e' + (eventi.length + 1), ts: Date.now(), disp: 'prova', tipo: 'agente.stato', filo: 'm-a', stato: u.searchParams.get('stato'), testo: u.searchParams.get('testo') || '', n: eventi.length + 1 })
    res.writeHead(200, CORS); return res.end('ok')
  }
  if (req.headers.authorization !== 'Bearer cod-prova') { res.writeHead(401, CORS); return res.end('{}') }
  if (u.pathname === '/mono/v1/eventi') {
    const dopo = Number(u.searchParams.get('dopo') || 0)
    res.writeHead(200, { ...CORS, 'Content-Type': 'application/json' })
    return res.end(JSON.stringify({ eventi: eventi.slice(dopo), ultimo: eventi.length, ancora: false, totale: eventi.length }))
  }
  res.writeHead(404, CORS); res.end()
}).listen(8651, '127.0.0.1')
