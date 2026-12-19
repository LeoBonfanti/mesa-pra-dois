// Pontinhos: liga dois pontos; fechou um quadrado, ganha ele e joga de novo.
import { clone, grid, err, checkTurn } from './util.js';

export const N = 5; // quadrados por lado

const closed = (s, r, c) =>
  s.h[r][c] !== null && s.h[r + 1][c] !== null && s.v[r][c] !== null && s.v[r][c + 1] !== null;

function move(state, seat, mv) {
  const t = checkTurn(state, seat);
  if (t) return err(t);
  const { o, r, c } = mv || {};
  const arr = o === 'h' ? state.h : o === 'v' ? state.v : null;
  if (!arr || !Number.isInteger(r) || !Number.isInteger(c) || !arr[r] || arr[r][c] === undefined)
    return err('Linha inválida');
  if (arr[r][c] !== null) return err('Essa linha já foi');
  const s = clone(state);
  s[o][r][c] = seat;
  s.last = { o, r, c };
  const boxes = o === 'h' ? [[r - 1, c], [r, c]] : [[r, c - 1], [r, c]];
  let got = 0;
  for (const [br, bc] of boxes) {
    if (br < 0 || bc < 0 || br >= N || bc >= N) continue;
    if (s.boxes[br][bc] === null && closed(s, br, bc)) { s.boxes[br][bc] = seat; got++; }
  }
  const all = s.boxes.flat();
  if (all.every((x) => x !== null)) {
    const a = all.filter((x) => x === 0).length, b = all.length - a;
    s.winner = a === b ? 'draw' : a > b ? 0 : 1;
  }
  s.turn = got ? seat : 1 - seat;
  return { state: s };
}

function moves(s) {
  const out = [];
  s.h.forEach((row, r) => row.forEach((v, c) => v === null && out.push({ o: 'h', r, c })));
  s.v.forEach((row, r) => row.forEach((v, c) => v === null && out.push({ o: 'v', r, c })));
  return out;
}

export default {
  id: 'pontinhos',
  name: 'Pontinhos',
  icon: '⁘',
  blurb: 'Feche quadradinhos. Fechou, joga de novo.',
  local: 'shared',
  init: (first) => ({
    h: grid(N + 1, N), v: grid(N, N + 1), boxes: grid(N, N),
    turn: first, winner: null, last: null,
  }),
  move,
  view: (s) => s,
  moves,
};
