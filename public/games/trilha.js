// Trilha (moinho): coloca 9 peças, depois move. Fez três em linha, tira uma peça do outro.
// Com 3 peças, a peça pode pular pra qualquer casa. Perde quem ficar com 2 peças ou sem jogada.
import { clone, err, checkTurn } from './util.js';

// casas numeradas 0-23: anel de fora 0-7, do meio 8-15, de dentro 16-23 (sentido horário)
export const POS = [
  [0, 0], [0, 3], [0, 6], [3, 6], [6, 6], [6, 3], [6, 0], [3, 0],
  [1, 1], [1, 3], [1, 5], [3, 5], [5, 5], [5, 3], [5, 1], [3, 1],
  [2, 2], [2, 3], [2, 4], [3, 4], [4, 4], [4, 3], [4, 2], [3, 2],
];
export const ADJ = POS.map(() => []);
const link = (a, b) => { ADJ[a].push(b); ADJ[b].push(a); };
for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 8; i++) link(ring * 8 + i, ring * 8 + ((i + 1) % 8));
for (const i of [1, 3, 5, 7]) { link(i, i + 8); link(i + 8, i + 16); }

export const MILLS = [];
for (let ring = 0; ring < 3; ring++)
  for (const [a, b, c] of [[0, 1, 2], [2, 3, 4], [4, 5, 6], [6, 7, 0]]) MILLS.push([ring * 8 + a, ring * 8 + b, ring * 8 + c]);
for (const i of [1, 3, 5, 7]) MILLS.push([i, i + 8, i + 16]);

const inMill = (b, i) => MILLS.some((m) => m.includes(i) && m.every((k) => b[k] === b[i]));
export const count = (b, p) => b.filter((x) => x === p).length;

export function removable(s, seat) {
  const foe = 1 - seat;
  const all = s.board.map((x, i) => (x === foe ? i : -1)).filter((i) => i >= 0);
  const free = all.filter((i) => !inMill(s.board, i));
  return free.length ? free : all;
}

export function legalMoves(s, seat) {
  if (s.winner !== null || s.turn !== seat) return [];
  if (s.remove === seat) return removable(s, seat).map((at) => ({ type: 'remove', at }));
  const empty = s.board.map((x, i) => (x === null ? i : -1)).filter((i) => i >= 0);
  if (s.hand[seat] > 0) return empty.map((to) => ({ type: 'place', to }));
  const flying = count(s.board, seat) === 3;
  const out = [];
  s.board.forEach((x, from) => {
    if (x !== seat) return;
    for (const to of flying ? empty : ADJ[from].filter((k) => s.board[k] === null)) out.push({ type: 'move', from, to });
  });
  return out;
}

function lost(s, seat) {
  return (s.hand[seat] === 0 && count(s.board, seat) < 3) || legalMoves({ ...s, turn: seat, remove: null }, seat).length === 0;
}

function move(state, seat, mv) {
  const t = checkTurn(state, seat);
  if (t) return err(t);
  if (!mv) return err('Jogada inválida');
  const ok = legalMoves(state, seat).find((m) => m.type === mv.type && m.to === mv.to && m.from === mv.from && m.at === mv.at);
  if (!ok) return err(state.remove === seat ? 'Escolha uma peça do outro pra tirar' : 'Jogada inválida');
  const s = clone(state);
  if (mv.type === 'remove') {
    s.board[mv.at] = null;
    s.last = { ...s.last, removed: mv.at };
    s.remove = null;
    s.quiet = 0;
  } else {
    if (mv.type === 'place') { s.board[mv.to] = seat; s.hand[seat]--; }
    else { s.board[mv.from] = null; s.board[mv.to] = seat; }
    s.last = { seat, from: mv.from ?? null, to: mv.to, removed: null };
    s.quiet++;
    if (inMill(s.board, mv.to)) { s.remove = seat; s.last.mill = true; return { state: s }; }
  }
  const foe = 1 - seat;
  s.turn = foe;
  if (lost(s, foe)) s.winner = seat;
  else if (s.quiet >= 60) s.winner = 'draw';
  return { state: s };
}

export default {
  id: 'trilha',
  name: 'Trilha',
  icon: '⊞',
  blurb: 'Faça três em linha e tire uma peça do outro.',
  local: 'shared',
  init: (first) => ({ board: Array(24).fill(null), hand: [9, 9], turn: first, remove: null, winner: null, last: null, quiet: 0 }),
  move,
  view: (s) => s,
  moves: legalMoves,
};
