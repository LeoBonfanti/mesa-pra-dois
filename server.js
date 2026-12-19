import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { GAMES } from './public/games/index.js';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const PORT = process.env.PORT || 3000;
const EMOJIS = ['💖', '😂', '😤', '🤔', '👏', '😘', '🔥', '😴'];
const POLL_WAIT = 25000; // quanto um pedido de atualização (modo sem WebSocket) espera por novidade
const POLL_ONLINE = 40000; // quem fez um pedido há menos que isso conta como online
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};

// ---------------- mesas ----------------
const rooms = new Map();

function getRoom(code) {
  let room = rooms.get(code);
  if (!room) {
    room = {
      code, seats: [null, null], scores: {}, game: null, state: null,
      first: 0, nextFirst: 0, round: 0, recorded: false, fresh: true,
      conns: new Set(), // WebSockets abertos
      polls: new Map(), // clientId -> último pedido no modo sem WebSocket
      waiting: new Set(), // pedidos esperando novidade
      version: 0, emojis: [], chat: [], touched: Date.now(),
    };
    rooms.set(code, room);
  }
  return room;
}

const online = (room, id) =>
  [...room.conns].some((c) => c.clientId === id && c.readyState === 1) ||
  Date.now() - (room.polls.get(id) || 0) < POLL_ONLINE;

const seatOf = (room, id) => {
  const i = room.seats.findIndex((s) => s && s.id === id);
  return i === -1 ? null : i;
};

function roomView(room, seat) {
  const G = room.game && GAMES[room.game];
  return {
    t: 'room',
    code: room.code,
    version: room.version,
    you: seat,
    players: room.seats.map((s) => (s ? { name: s.name, online: online(room, s.id) } : null)),
    scores: room.scores,
    game: room.game,
    first: room.first,
    round: room.round,
    view: G && room.state ? G.view(room.state, seat) : null,
    chat: room.chat,
  };
}

function broadcast(room) {
  room.version++;
  room.touched = Date.now();
  for (const ws of room.conns) if (ws.readyState === 1) ws.send(JSON.stringify(roomView(room, seatOf(room, ws.clientId))));
  for (const w of room.waiting) w();
  room.waiting.clear();
}

function record(room) {
  const w = room.state && room.state.winner;
  if (w === null || w === undefined || room.recorded) return;
  room.recorded = true;
  const sc = (room.scores[room.game] ||= [0, 0, 0]);
  if (w === 'draw') sc[2]++;
  else sc[w]++;
}

const cleanName = (n) => String(n || '').replace(/[<>]/g, '').trim().slice(0, 20) || 'Alguém';

const cleanText = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 300);

function validChat(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(-60).filter((m) => m && (m.seat === 0 || m.seat === 1) && cleanText(m.text) && Number.isFinite(m.at))
    .map((m) => ({ id: String(m.id || '').slice(0, 40) || Math.random().toString(36).slice(2), seat: m.seat, text: cleanText(m.text), at: m.at }));
}

function validScores(s) {
  if (!s || typeof s !== 'object') return null;
  const out = {};
  for (const [k, v] of Object.entries(s))
    if (GAMES[k] && Array.isArray(v) && v.length === 3 && v.every((n) => Number.isInteger(n) && n >= 0 && n < 10000))
      out[k] = v;
  return out;
}

// Entrada na mesa. Devolve a mesa ou uma mensagem de erro.
function join(msg) {
  const code = String(msg.room || '').toLowerCase();
  if (!/^[a-z0-9-]{3,32}$/.test(code)) return { error: 'Código de mesa inválido' };
  const id = String(msg.clientId || '').slice(0, 64);
  if (!id) return { error: 'Sem identificação' };
  const room = getRoom(code);
  let seat = seatOf(room, id);
  if (seat === null) {
    const free = room.seats.findIndex((s) => s === null);
    if (free !== -1) room.seats[free] = { id, name: cleanName(msg.name) };
  } else if (msg.name) room.seats[seat].name = cleanName(msg.name);
  if (room.fresh) {
    const saved = validScores(msg.savedScores);
    if (saved) room.scores = saved;
    room.chat = validChat(msg.savedChat);
    room.fresh = false;
  }
  return { room, id };
}

// Ações dentro da mesa, iguais pros dois modos de conexão.
function act(room, id, msg) {
  const seat = seatOf(room, id);
  if (msg.t === 'emoji') {
    if (!EMOJIS.includes(msg.e) || seat === null) return {};
    const ev = { t: 'emoji', seat, e: msg.e, v: room.version + 1 };
    room.emojis.push(ev);
    room.emojis = room.emojis.slice(-10);
    for (const c of room.conns) if (c.readyState === 1) c.send(JSON.stringify(ev));
    broadcast(room);
    return {};
  }
  if (seat === null) return { error: 'Essa mesa já tem dois jogadores, você tá só assistindo' };
  if (msg.t === 'chat') {
    const text = cleanText(msg.text);
    if (!text) return {};
    room.chat.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), seat, text, at: Date.now() });
    room.chat = room.chat.slice(-60);
  } else if (msg.t === 'name') {
    room.seats[seat].name = cleanName(msg.name);
  } else if (msg.t === 'newGame') {
    const G = GAMES[msg.game];
    if (!G) return { error: 'Jogo desconhecido' };
    room.game = G.id;
    room.first = room.nextFirst;
    room.nextFirst = 1 - room.nextFirst;
    room.state = G.init(room.first);
    room.round++;
    room.recorded = false;
  } else if (msg.t === 'leaveGame') {
    room.game = null;
    room.state = null;
  } else if (msg.t === 'move') {
    if (!room.state) return { error: 'Escolha um jogo primeiro' };
    if (!room.seats[0] || !room.seats[1]) return { error: 'Espera a outra pessoa entrar na mesa' };
    const r = GAMES[room.game].move(room.state, seat, msg.move);
    if (r.error) return { error: r.error };
    room.state = r.state;
    if (r.quiet) return {};
    record(room);
  } else if (msg.t === 'resign') {
    if (!room.state || room.state.winner !== null) return {};
    room.state = { ...room.state, winner: 1 - seat, resigned: seat };
    record(room);
  } else return {};
  broadcast(room);
  return {};
}

// ---------------- HTTP ----------------
function json(res, code, obj) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 16384) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(data)); } catch { resolve(null); } });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');

  if (url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'text/plain' });
    return res.end('ok');
  }
  if (url.pathname === '/stats') return json(res, 200, { conexoes: wss.clients.size, mesas: rooms.size });

  // modo sem WebSocket: mandar ação
  if (url.pathname === '/api' && req.method === 'POST') {
    const msg = await readBody(req);
    if (!msg) return json(res, 400, { error: 'Pedido inválido' });
    if (msg.t === 'hello') {
      const j = join(msg);
      if (j.error) return json(res, 400, j);
      j.room.polls.set(j.id, Date.now());
      broadcast(j.room);
      return json(res, 200, roomView(j.room, seatOf(j.room, j.id)));
    }
    const room = rooms.get(String(msg.room || '').toLowerCase());
    if (!room) return json(res, 410, { error: 'Mesa reiniciada, entrando de novo' });
    const id = String(msg.clientId || '');
    room.polls.set(id, Date.now());
    const r = act(room, id, msg);
    return json(res, r.error ? 400 : 200, r.error ? r : { ok: true });
  }

  // modo sem WebSocket: esperar novidade
  if (url.pathname === '/poll') {
    const room = rooms.get(String(url.searchParams.get('room') || '').toLowerCase());
    if (!room) return json(res, 410, { error: 'Mesa reiniciada' });
    const id = String(url.searchParams.get('id') || '');
    const since = Number(url.searchParams.get('v') || 0);
    const wasOnline = online(room, id);
    room.polls.set(id, Date.now());
    if (!wasOnline) broadcast(room);
    const reply = () => {
      if (res.writableEnded) return;
      room.polls.set(id, Date.now());
      json(res, 200, { room: roomView(room, seatOf(room, id)), emojis: room.emojis.filter((e) => e.v > since) });
    };
    if (room.version > since) return reply();
    let timer;
    const done = () => { clearTimeout(timer); reply(); };
    room.waiting.add(done);
    timer = setTimeout(() => { room.waiting.delete(done); reply(); }, POLL_WAIT);
    req.on('close', () => { clearTimeout(timer); room.waiting.delete(done); });
    return;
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

// ---------------- WebSocket ----------------
const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });

wss.on('connection', (ws) => {
  ws.alive = true;
  ws.on('pong', () => (ws.alive = true));
  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    const fail = (m) => ws.send(JSON.stringify({ t: 'error', msg: m }));
    if (msg.t === 'hello') {
      const j = join(msg);
      if (j.error) return fail(j.error);
      if (ws.room) ws.room.conns.delete(ws);
      ws.room = j.room;
      ws.clientId = j.id;
      j.room.conns.add(ws);
      return broadcast(j.room);
    }
    if (!ws.room) return fail('Entre numa mesa primeiro');
    const r = act(ws.room, ws.clientId, msg);
    if (r.error) fail(r.error);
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
  for (const [code, room] of rooms) if (!room.conns.size && !room.waiting.size && room.touched < old) rooms.delete(code);
}, 25000);

server.listen(PORT, () => console.log(`Mesa pra Dois na porta ${PORT}`));
