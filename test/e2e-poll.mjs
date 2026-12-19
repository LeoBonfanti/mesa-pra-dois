// Mesmo teste do e2e, mas pelo modo sem WebSocket (HTTP), com um jogador em cada modo.
// Uso: node test/e2e-poll.mjs http://localhost:3000
import WebSocket from 'ws';
import { GAME_LIST, GAMES } from '../public/games/index.js';
import { randomFleet, SIZE } from '../public/games/naval.js';

const BASE = process.argv[2] || 'http://localhost:3000';
const room = 'poll-' + Math.random().toString(36).slice(2, 8);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (b) => (await fetch(BASE + '/api', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json();

// jogador A: HTTP
const A = { id: 'poll-a', last: null, errors: [], v: -1 };
A.last = await post({ t: 'hello', room, clientId: A.id, name: 'Leo' });
A.v = A.last.version;
(async () => {
  while (true) {
    const r = await fetch(`${BASE}/poll?room=${room}&id=${A.id}&v=${A.v}`).then((x) => x.json());
    if (r.room) { A.last = r.room; A.v = r.room.version; }
  }
})();
A.send = async (o) => { const r = await post({ ...o, room, clientId: A.id }); if (r.error) A.errors.push(r.error); };

// jogador B: WebSocket
const B = { last: null, errors: [] };
const ws = new WebSocket(BASE.replace('http', 'ws') + '/ws');
ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'room') B.last = m; if (m.t === 'error') B.errors.push(m.msg); });
await new Promise((r) => ws.on('open', r));
ws.send(JSON.stringify({ t: 'hello', room, clientId: 'ws-b', name: 'Ela' }));
B.send = async (o) => ws.send(JSON.stringify(o));
await sleep(500);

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
  return ms.length ? ms[Math.floor(Math.random() * ms.length)] : null;
}

let ok = true;
for (const g of GAME_LIST) {
  await A.send({ t: 'newGame', game: g.id });
  await sleep(300);
  const t0 = Date.now();
  let n = 0;
  while (!A.last.view || A.last.game !== g.id || A.last.view.winner === null) {
    for (const c of [A, B]) {
      const v = c.last.view;
      if (!v || c.last.game !== g.id || v.winner !== null) continue;
      const mv = pick(g.id, v, c.last.you);
      if (mv) { const before = c.last.version; await c.send({ t: 'move', move: mv }); n++;
        const t = Date.now(); while (c.last.version === before && Date.now() - t < 2000) await sleep(10); }
    }
    await sleep(5);
    if (Date.now() - t0 > 90000) { ok = false; console.log('TIMEOUT', g.id); break; }
  }
  await sleep(100);
  const same = JSON.stringify(A.last.view.winner) === JSON.stringify(B.last.view.winner);
  console.log(`${g.name}: ${n} jogadas, vencedor ${A.last.view.winner}, iguais: ${same}`);
  if (!same) ok = false;
}
console.log('online:', A.last.players.map((p) => p.online));
const errs = [...A.errors, ...B.errors];
console.log('erros:', errs.length ? errs : 'nenhum');
console.log(ok && !errs.length ? 'TUDO OK' : 'FALHOU');
process.exit(ok && !errs.length ? 0 : 1);
