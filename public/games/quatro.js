// Quatro em linha: 7 colunas, 6 linhas, a peça cai até o fundo.
import { clone, grid, err, checkTurn } from './util.js';

const R = 6, C = 7;

function findLine(g, r, c) {
  const p = g[r][c];
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const line = [[r, c]];
    for (const s of [1, -1]) {
      let rr = r + dr * s, cc = c + dc * s;
      while (rr >= 0 && rr < R && cc >= 0 && cc < C && g[rr][cc] === p) {
        line.push([rr, cc]);
        rr += dr * s; cc += dc * s;
      }
    }
    if (line.length >= 4) return line;
  }
  return null;
}

function move(state, seat, mv) {
  const t = checkTurn(state, seat);
  if (t) return err(t);
  const c = mv && mv.c;
  if (!Number.isInteger(c) || c < 0 || c >= C) return err('Coluna inválida');
  let r = R - 1;
  while (r >= 0 && state.grid[r][c] !== null) r--;
  if (r < 0) return err('Essa coluna tá cheia');
  const s = clone(state);
  s.grid[r][c] = seat;
  s.last = { r, c };
  const line = findLine(s.grid, r, c);
  if (line) { s.winner = seat; s.line = line; }
  else if (s.grid[0].every((x) => x !== null)) s.winner = 'draw';
  s.turn = 1 - seat;
  return { state: s };
}

export default {
  id: 'quatro',
  name: 'Quatro em linha',
  icon: '◉',
  blurb: 'Solte as fichas e alinhe quatro antes do outro.',
  local: 'shared',
  init: (first) => ({ grid: grid(R, C), turn: first, winner: null, last: null, line: null }),
  move,
  view: (s) => s,
  moves: (s) => [...Array(C).keys()].filter((c) => s.grid[0][c] === null).map((c) => ({ c })),
};
