const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 3000;
const page = fs.readFileSync(path.join(__dirname, 'public', 'index.html'));

const server = http.createServer((req, res) => {
  if (req.url === '/healthz') { res.writeHead(200); return res.end('ok'); }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
  res.end(page);
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
const rooms = new Map();
let nid = 0;

wss.on('connection', (ws, req) => {
  const q = new URL(req.url, 'http://x').searchParams;
  const name = String(q.get('room') || '').toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 48);
  if (!name) return ws.close();
  let room = rooms.get(name);
  if (!room) { room = new Map(); rooms.set(name, room); }
  if (room.size >= 8) return ws.close();
  const id = 'p' + (++nid).toString(36) + Math.random().toString(36).slice(2, 6);
  const me = { ws, state: {} };
  ws.send(JSON.stringify({ t: 'hi', id, peers: [...room].map(([i, c]) => ({ id: i, d: c.state })) }));
  room.set(id, me);

  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (m && m.t === 'p' && m.d && typeof m.d === 'object') {
      me.state = m.d;
      const s = JSON.stringify({ t: 'p', id, d: m.d });
      for (const [i, c] of room) if (i !== id && c.ws.readyState === 1) c.ws.send(s);
    }
  });
  ws.on('close', () => {
    room.delete(id);
    if (!room.size) rooms.delete(name);
    const s = JSON.stringify({ t: 'l', id });
    for (const c of room.values()) if (c.ws.readyState === 1) c.ws.send(s);
  });
});

server.listen(PORT, () => console.log('Dinleniyor: ' + PORT));
