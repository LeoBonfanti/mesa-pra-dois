import { clone, err, checkTurn } from './util.js';

const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function move(state, seat, mv) {
  const t = checkTurn(state, seat);
  if (t) return err(t);
  const i = mv && mv.i;
  if (!Number.isInteger(i) || i < 0 || i > 8) return err('Casa inválida');
  if (state.cells[i] !== null) return err('Essa casa já foi');
  const s = clone(state);
  s.cells[i] = seat;
  s.last = i;
  const line = LINES.find((l) => l.every((k) => s.cells[k] === seat));
  if (line) { s.winner = seat; s.line = line; }
  else if (s.cells.every((x) => x !== null)) s.winner = 'draw';
  s.turn = 1 - seat;
  return { state: s };
}

export default {
  id: 'velha',
  name: 'Jogo da velha',
  icon: '✕',
  blurb: 'Rapidinho, pra decidir quem escolhe o próximo.',
  local: 'shared',
  init: (first) => ({ cells: Array(9).fill(null), turn: first, winner: null, last: null, line: null }),
  move,
  view: (s) => s,
  moves: (s) => s.cells.map((v, i) => (v === null ? { i } : null)).filter(Boolean),
};
