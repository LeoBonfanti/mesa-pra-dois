// Cinco em linha: tabuleiro 13x13, quem alinhar cinco primeiro ganha.
import { clone, grid, err, checkTurn } from './util.js';

export const N = 13;

function findLine(g, r, c) {
  const p = g[r][c];
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const line = [[r, c]];
    for (const s of [1, -1]) {
      let rr = r + dr * s, cc = c + dc * s;
      while (rr >= 0 && rr < N && cc >= 0 && cc < N && g[rr][cc] === p) { line.push([rr, cc]); rr += dr * s; cc += dc * s; }
    }
    if (line.length >= 5) return line;
  }
  return null;
}

function move(state, seat, mv) {
  const t = checkTurn(state, seat);
  if (t) return err(t);
  const { r, c } = mv || {};
  if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0 || r >= N || c >= N) return err('Casa inválida');
  if (state.grid[r][c] !== null) return err('Essa casa já foi');
  const s = clone(state);
  s.grid[r][c] = seat;
  s.last = { r, c };
  const line = findLine(s.grid, r, c);
  if (line) { s.winner = seat; s.line = line; }
  else if (s.grid.every((row) => row.every((x) => x !== null))) s.winner = 'draw';
  s.turn = 1 - seat;
  return { state: s };
}

function moves(s) {
  const out = [];
  s.grid.forEach((row, r) => row.forEach((x, c) => x === null && out.push({ r, c })));
  return out;
}

export default {
  id: 'cinco',
  name: 'Cinco em linha',
  icon: '✦',
  blurb: 'Tabuleiro grande. Alinhe cinco antes do outro.',
  local: 'shared',
  init: (first) => ({ grid: grid(N, N), turn: first, winner: null, last: null, line: null }),
  move,
  view: (s) => s,
  moves,
};
