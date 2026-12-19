// Reversi: cerca as peças do outro pra virar pra sua cor.
import { clone, grid, err, checkTurn } from './util.js';

const N = 8;
const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

export function flips(b, r, c, p) {
  if (b[r][c] !== null) return [];
  const out = [];
  for (const [dr, dc] of DIRS) {
    const run = [];
    let rr = r + dr, cc = c + dc;
    while (rr >= 0 && rr < N && cc >= 0 && cc < N && b[rr][cc] === 1 - p) {
      run.push([rr, cc]); rr += dr; cc += dc;
    }
    if (run.length && rr >= 0 && rr < N && cc >= 0 && cc < N && b[rr][cc] === p) out.push(...run);
  }
  return out;
}

export function legalMoves(state, seat) {
  const out = [];
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) if (flips(state.board, r, c, seat).length) out.push({ r, c });
  return out;
}

export const count = (b, p) => b.flat().filter((x) => x === p).length;

function init(first) {
  const board = grid(N, N);
  board[3][3] = 1; board[4][4] = 1; board[3][4] = 0; board[4][3] = 0;
  return { board, turn: first, winner: null, last: null, passed: null };
}

function move(state, seat, mv) {
  const t = checkTurn(state, seat);
  if (t) return err(t);
  const { r, c } = mv || {};
  if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r >= N || c < 0 || c >= N) return err('Casa inválida');
  const f = flips(state.board, r, c, seat);
  if (!f.length) return err('Essa casa não vira nenhuma peça');
  const s = clone(state);
  s.board[r][c] = seat;
  for (const [a, b] of f) s.board[a][b] = seat;
  s.last = { r, c, flipped: f };
  s.passed = null;
  const other = 1 - seat;
  if (legalMoves(s, other).length) s.turn = other;
  else if (legalMoves(s, seat).length) { s.turn = seat; s.passed = other; }
  else {
    const a = count(s.board, 0), b = count(s.board, 1);
    s.winner = a === b ? 'draw' : a > b ? 0 : 1;
  }
  return { state: s };
}

export default {
  id: 'reversi',
  name: 'Reversi',
  icon: '◐',
  blurb: 'Cerque as peças do outro e vire tudo pra sua cor.',
  local: 'shared',
  init,
  move,
  view: (s) => s,
  moves: legalMoves,
};
