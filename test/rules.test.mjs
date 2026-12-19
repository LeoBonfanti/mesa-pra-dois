import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_LIST, GAMES } from '../public/games/index.js';
import { legalMoves } from '../public/games/damas.js';

const empty = () => Array.from({ length: 8 }, () => Array(8).fill(null));
const D = GAMES.damas;

test('damas: peça captura pra trás', () => {
  const b = empty();
  b[4][3] = { p: 0, k: false };
  b[5][4] = { p: 1, k: false };
  const m = legalMoves({ board: b }, 0);
  assert.equal(m.length, 1);
  assert.deepEqual(m[0].path, [[6, 5]]);
});

test('damas: captura obrigatória e lei da maioria', () => {
  const b = empty();
  b[7][0] = { p: 0, k: false };
  b[6][1] = { p: 1, k: false };
  b[4][3] = { p: 1, k: false };
  b[2][7] = { p: 0, k: false };
  b[1][6] = { p: 1, k: false }; // captura simples possível com a outra peça
  const m = legalMoves({ board: b }, 0);
  assert.equal(m.length, 1);
  assert.deepEqual(m[0].from, [7, 0]);
  assert.equal(m[0].caps.length, 2);
});

test('damas: dama voa e pode parar em qualquer casa depois', () => {
  const b = empty();
  b[7][0] = { p: 0, k: true };
  b[3][4] = { p: 1, k: false };
  const m = legalMoves({ board: b }, 0);
  assert.deepEqual(m.map((x) => x.path[0]).sort(), [[0, 7], [1, 6], [2, 5]].sort());
});

test('damas: não pula a mesma peça duas vezes', () => {
  const b = empty();
  b[4][4] = { p: 0, k: true };
  b[3][3] = { p: 1, k: false };
  const m = legalMoves({ board: b }, 0);
  assert.ok(m.every((x) => x.caps.length === 1));
});

test('damas: promove ao chegar na última fileira', () => {
  const b = empty();
  b[1][2] = { p: 0, k: false };
  b[7][0] = { p: 1, k: false };
  const s = { board: b, turn: 0, winner: null, quiet: 0 };
  const r = D.move(s, 0, { from: [1, 2], path: [[0, 1]] });
  assert.equal(r.state.board[0][1].k, true);
});

test('damas: jogada fora da regra é recusada', () => {
  const s = D.init(0);
  assert.ok(D.move(s, 0, { from: [5, 0], path: [[3, 2]] }).error);
  assert.ok(D.move(s, 1, { from: [2, 1], path: [[3, 0]] }).error);
});

test('quatro em linha: vence na diagonal', () => {
  const G = GAMES.quatro;
  let s = G.init(0);
  for (const [seat, c] of [[0, 0], [1, 1], [0, 1], [1, 2], [0, 2], [1, 3], [0, 2], [1, 3], [0, 3], [1, 6], [0, 3]]) {
    s = G.move(s, seat, { c }).state;
  }
  assert.equal(s.winner, 0);
});

test('mancala: última semente no depósito joga de novo', () => {
  const G = GAMES.mancala;
  const s = G.move(G.init(0), 0, { i: 2 }).state;
  assert.equal(s.turn, 0);
  assert.equal(s.pits[6], 1);
});

test('memória: esconde cartas não viradas', () => {
  const G = GAMES.memoria;
  const v = G.view(G.init(0), 0);
  assert.ok(v.cards.every((x) => x === null));
});

test('batalha naval: não mostra a frota dela', () => {
  const G = GAMES.naval;
  let s = G.init(0);
  s = G.move(s, 0, G.moves(s, 0)[0]).state;
  s = G.move(s, 1, G.moves(s, 1)[0]).state;
  const v = G.view(s, 0);
  assert.equal(v.theirs.ships, null);
  assert.ok(!JSON.stringify(v).includes(JSON.stringify(s.ships[1])));
});

for (const G of GAME_LIST) {
  test(`${G.name}: 200 partidas aleatórias terminam`, () => {
    for (let n = 0; n < 200; n++) {
      let s = G.init(n % 2);
      let steps = 0;
      while (s.winner === null) {
        const seat = G.simultaneous || G.id === 'naval' ? [0, 1].find((x) => G.moves(s, x).length) : s.turn;
        const ms = G.moves(s, seat);
        assert.ok(ms.length > 0, `${G.id} sem jogadas`);
        const r = G.move(s, seat, ms[Math.floor(Math.random() * ms.length)]);
        assert.ok(!r.error, r.error);
        s = r.state;
        assert.ok(++steps < 5000, 'partida infinita');
      }
    }
  });
}

test('stop: igual vale 5, diferente 10, recusada 0, letra errada 0', () => {
  const G = GAMES.stop;
  let s = G.init(0, () => 0);
  const L = s.letter;
  const [c1, c2, c3, c4] = s.cats;
  const a0 = Object.fromEntries(s.cats.map((c) => [c, L + 'xx']));
  a0[c1] = L + 'igual';
  const a1 = { [c1]: L + 'ígual', [c2]: L + 'outra', [c3]: 'Zerrada', [c4]: L + 'recusar' };
  s = G.move(s, 1, { type: 'save', answers: a1 }).state;
  assert.equal(G.view(s, 0).answers[1][c2], undefined, 'esconde respostas dela durante a rodada');
  s = G.move(s, 0, { type: 'stop', answers: a0 }).state;
  s = G.move(s, 0, { type: 'reject', cat: c4, on: true }).state;
  s = G.move(s, 0, { type: 'ok' }).state;
  s = G.move(s, 1, { type: 'ok' }).state;
  assert.deepEqual(s.history[0].pts, [5 + 10 * 5, 5 + 10]);
  assert.equal(s.round, 2);
});

test('forca: quem adivinha não vê a palavra', () => {
  const G = GAMES.forca;
  let s = G.init(0);
  s = G.move(s, 0, { word: 'Jacaré', hint: 'bicho' }).state;
  const v = G.view(s, 1);
  assert.equal(v.word, null);
  assert.ok(!JSON.stringify(v.masked).includes('J'));
  s = G.move(s, 1, { letter: 'e' }).state;
  assert.equal(G.view(s, 1).masked[5], 'É');
});
