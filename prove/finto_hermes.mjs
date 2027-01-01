// Server finto, SOLO per provare il client: risponde come un server compatibile OpenAI. Non è Hermes.
import http from 'node:http'
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' }
http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end() }
  if (req.headers.authorization !== 'Bearer prova123') { res.writeHead(401, CORS); return res.end('{}') }
  if (req.url === '/v1/models') { res.writeHead(200, { ...CORS, 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ data: [{ id: 'modello-di-prova' }] })) }
  if (req.url === '/v1/chat/completions') {
    res.writeHead(200, { ...CORS, 'Content-Type': 'text/event-stream' })
    const parole = ['Questa', ' è', ' una', ' risposta', ' di', ' prova', ' dal', ' server', ' finto.']
    let i = 0
    const t = setInterval(() => {
      if (i < parole.length) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: parole[i++] } }] })}\n\n`)
      else { res.write('data: [DONE]\n\n'); clearInterval(t); res.end() }
    }, 60)
    return
  }
  res.writeHead(404, CORS); res.end()
}).listen(8642, '127.0.0.1')
