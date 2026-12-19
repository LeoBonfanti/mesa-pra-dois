// Dois clientes de verdade jogam uma partida completa de cada jogo pelo servidor.
// Uso: node test/e2e.mjs ws://localhost:3000/ws
import WebSocket from 'ws';
import { GAME_LIST, GAMES } from '../public/games/index.js';
import { randomFleet, SIZE } from '../public/games/naval.js';

const URL_ = process.argv[2] || 'ws://localhost:3000/ws';
const room = 'teste-' + Math.random().toString(36).slice(2, 8);

function client(id, name) {
  const ws = new WebSocket(URL_);
  const c = { ws, id, last: null, waiters: [], errors: [] };
  ws.on('message', (d) => {
    const m = JSON.parse(d);
    if (m.t === 'room') { c.last = m; c.waiters.splice(0).forEach((f) => f(m)); }
    if (m.t === 'error') c.errors.push(m.msg);
  });
  c.ready = new Promise((r) => ws.on('open', r)).then(() =>
    ws.send(JSON.stringify({ t: 'hello', room, clientId: id, name })));
  c.send = (o) => ws.send(JSON.stringify(o));
  c.next = () => new Promise((r) => c.waiters.push(r));
  return c;
}

function pick(game, v, seat) {
  if (game === 'naval') {
    if (v.phase === 'setup') return v.ready[seat] ? null : { type: 'place', ships: randomFleet() };
    if (v.turn !== seat) return null;
    const free = [];
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++)
      if (!v.theirs.shots.some((s) => s.r === r && s.c === c)) free.push({ type: 'shoot', r, c });
    return free[Math.floor(Math.random() * free.length)];
  }
  if (!GAMES[game].simultaneous && v.turn !== seat) return null;
  const ms = GAMES[game].moves(v, seat);
  if (!ms.length) return null;
  return ms[Math.floor(Math.random() * ms.length)];
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const A = client('cliente-a', 'Leo');
const B = client('cliente-b', 'Ela');
await A.ready;
await sleep(300);
await B.ready;
await sleep(300);
const seatOf = { a: A.last.you, b: B.last.you };
console.log('assentos', seatOf, 'jogadores', A.last.players.map((p) => p && p.name));

let ok = true;
for (const g of GAME_LIST) {
  A.send({ t: 'newGame', game: g.id });
  await sleep(250);
  let moves = 0;
  const t0 = Date.now();
  while (A.last.view.winner === null) {
    let acted = false;
    for (const c of [A, B]) {
      const v = c.last.view;
      if (v.winner !== null) break;
      const mv = pick(g.id, v, c.last.you);
      if (mv) {
        const p = c.next();
        c.send({ t: 'move', move: mv });
        await Promise.race([p, sleep(2000)]);
        await sleep(15);
        moves++;
        acted = true;
      }
    }
    if (!acted) await sleep(50);
    if (Date.now() - t0 > 120000) { console.log('TIMEOUT', g.id); ok = false; break; }
  }
  const vA = A.last.view, vB = B.last.view;
  const same = JSON.stringify(vA.winner) === JSON.stringify(vB.winner);
  const sc = A.last.scores[g.id];
  console.log(`${g.name}: ${moves} jogadas, vencedor ${vA.winner}, placar ${JSON.stringify(sc)}, os dois veem o mesmo: ${same}`);
  if (!same || !sc) ok = false;
}
const errs = [...A.errors, ...B.errors];
console.log('erros do servidor:', errs.length ? errs : 'nenhum');
A.ws.close(); B.ws.close();
console.log(ok && !errs.length ? 'TUDO OK' : 'FALHOU');
process.exit(ok && !errs.length ? 0 : 1);
