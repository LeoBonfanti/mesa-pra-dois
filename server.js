import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { GAMES } from './public/games/index.js';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const PORT = process.env.PORT || 3000;
const EMOJIS = ['💖', '😂', '😤', '🤔', '👏', '😘', '🔥', '😴'];
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/stats') {
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    return res.end(JSON.stringify({ conexoes: wss.clients.size, mesas: rooms.size, upgrades }));
  }
  if (url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'text/plain', 'access-control-allow-origin': '*' });
    return res.end('ok');
  }
  let file = path.normalize(path.join(PUBLIC, decodeURIComponent(url.pathname)));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  if (url.pathname === '/' || !fs.existsSync(file) || fs.statSync(file).isDirectory())
    file = path.join(PUBLIC, 'index.html');
  res.writeHead(200, {
    'content-type': MIME[path.extname(file)] || 'application/octet-stream',
    'cache-control': 'no-cache',
  });
  fs.createReadStream(file).pipe(res);
});

const rooms = new Map();
let upgrades = 0;
server.on('upgrade', () => upgrades++);

function getRoom(code) {
  let room = rooms.get(code);
  if (!room) {
    room = {
      code, seats: [null, null], scores: {}, game: null, state: null,
      first: 0, nextFirst: 0, round: 0, recorded: false, fresh: true, conns: new Set(), touched: Date.now(),
    };
    rooms.set(code, room);
  }
  return room;
}

const online = (room, id) => [...room.conns].some((c) => c.clientId === id && c.readyState === 1);

function roomView(room, seat) {
  const G = room.game && GAMES[room.game];
  return {
    t: 'room',
    code: room.code,
    you: seat,
    players: room.seats.map((s) => (s ? { name: s.name, online: online(room, s.id) } : null)),
    scores: room.scores,
    game: room.game,
    first: room.first,
    round: room.round,
    view: G && room.state ? G.view(room.state, seat) : null,
  };
}

function broadcast(room) {
  room.touched = Date.now();
  for (const ws of room.conns) if (ws.readyState === 1) ws.send(JSON.stringify(roomView(room, ws.seat)));
}

function record(room) {
  const w = room.state && room.state.winner;
  if (w === null || w === undefined || room.recorded) return;
  room.recorded = true;
  const sc = (room.scores[room.game] ||= [0, 0, 0]);
  if (w === 'draw') sc[2]++;
  else sc[w]++;
}

function cleanName(n) {
  return String(n || '').replace(/[<>]/g, '').trim().slice(0, 20) || 'Alguém';
}

function validScores(s) {
  if (!s || typeof s !== 'object') return null;
  const out = {};
  for (const [k, v] of Object.entries(s)) {
    if (GAMES[k] && Array.isArray(v) && v.length === 3 && v.every((n) => Number.isInteger(n) && n >= 0 && n < 10000))
      out[k] = v;
  }
  return out;
}

const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });

wss.on('connection', (ws) => {
  ws.alive = true;
  ws.on('pong', () => (ws.alive = true));
  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    const fail = (m) => ws.send(JSON.stringify({ t: 'error', msg: m }));

    if (msg.t === 'hello') {
      const code = String(msg.room || '').toLowerCase();
      if (!/^[a-z0-9-]{3,32}$/.test(code)) return fail('Código de mesa inválido');
      const id = String(msg.clientId || '').slice(0, 64);
      if (!id) return fail('Sem identificação');
      if (ws.room) ws.room.conns.delete(ws);
      const room = getRoom(code);
      ws.room = room;
      ws.clientId = id;
      let seat = room.seats.findIndex((s) => s && s.id === id);
      if (seat === -1) {
        seat = room.seats.findIndex((s) => s === null);
        if (seat !== -1) room.seats[seat] = { id, name: cleanName(msg.name) };
      } else if (msg.name) room.seats[seat].name = cleanName(msg.name);
      ws.seat = seat === -1 ? null : seat;
      if (room.fresh) {
        const saved = validScores(msg.savedScores);
        if (saved) room.scores = saved;
        room.fresh = false;
      }
      room.conns.add(ws);
      return broadcast(room);
    }

    const room = ws.room;
    if (!room) return fail('Entre numa mesa primeiro');

    if (msg.t === 'emoji') {
      if (!EMOJIS.includes(msg.e) || ws.seat === null) return;
      for (const c of room.conns) if (c.readyState === 1) c.send(JSON.stringify({ t: 'emoji', seat: ws.seat, e: msg.e }));
      return;
    }
    if (ws.seat === null) return fail('Essa mesa já tem dois jogadores, você tá só assistindo');

    if (msg.t === 'name') {
      room.seats[ws.seat].name = cleanName(msg.name);
      return broadcast(room);
    }
    if (msg.t === 'newGame') {
      const G = GAMES[msg.game];
      if (!G) return fail('Jogo desconhecido');
      room.game = G.id;
      room.first = room.nextFirst;
      room.nextFirst = 1 - room.nextFirst;
      room.state = G.init(room.first);
      room.round++;
      room.recorded = false;
      return broadcast(room);
    }
    if (msg.t === 'leaveGame') {
      room.game = null;
      room.state = null;
      return broadcast(room);
    }
    if (msg.t === 'move') {
      if (!room.state) return fail('Escolha um jogo primeiro');
      if (!room.seats[0] || !room.seats[1]) return fail('Espera ela entrar na mesa');
      const r = GAMES[room.game].move(room.state, ws.seat, msg.move);
      if (r.error) return fail(r.error);
      room.state = r.state;
      if (r.quiet) return;
      record(room);
      return broadcast(room);
    }
    if (msg.t === 'resign') {
      if (!room.state || room.state.winner !== null) return;
      room.state = { ...room.state, winner: 1 - ws.seat, resigned: ws.seat };
      record(room);
      return broadcast(room);
    }
  });
  ws.on('close', () => {
    if (ws.room) {
      ws.room.conns.delete(ws);
      broadcast(ws.room);
    }
  });
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
  const old = Date.now() - 3 * 24 * 3600 * 1000;
  for (const [code, room] of rooms) if (!room.conns.size && room.touched < old) rooms.delete(code);
}, 25000);

server.listen(PORT, () => console.log(`Mesa pra Dois na porta ${PORT}`));
