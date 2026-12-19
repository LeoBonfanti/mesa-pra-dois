// Mancala: 6 casinhas pra cada um, 4 sementes em cada.
// Casas 0-5 e depósito 6 são do jogador 0; casas 7-12 e depósito 13 do jogador 1.
import { clone, err, checkTurn } from './util.js';

export const store = (seat) => (seat === 0 ? 6 : 13);
export const pitIndex = (seat, i) => (seat === 0 ? i : 7 + i);
const own = (seat, pos) => (seat === 0 ? pos >= 0 && pos <= 5 : pos >= 7 && pos <= 12);

function move(state, seat, mv) {
  const t = checkTurn(state, seat);
  if (t) return err(t);
  const i = mv && mv.i;
  if (!Number.isInteger(i) || i < 0 || i > 5) return err('Casa inválida');
  const idx = pitIndex(seat, i);
  if (state.pits[idx] === 0) return err('Essa casa tá vazia');
  const s = clone(state);
  let seeds = s.pits[idx];
  s.pits[idx] = 0;
  let pos = idx;
  const skip = store(1 - seat);
  while (seeds) {
    pos = (pos + 1) % 14;
    if (pos === skip) continue;
    s.pits[pos]++;
    seeds--;
  }
  let captured = 0;
  const opp = 12 - pos;
  if (own(seat, pos) && s.pits[pos] === 1 && s.pits[opp] > 0) {
    captured = s.pits[opp] + 1;
    s.pits[store(seat)] += captured;
    s.pits[pos] = 0;
    s.pits[opp] = 0;
  }
  const again = pos === store(seat);
  s.last = { seat, from: idx, end: pos, captured, again };
  const side0 = s.pits.slice(0, 6).reduce((a, b) => a + b, 0);
  const side1 = s.pits.slice(7, 13).reduce((a, b) => a + b, 0);
  if (side0 === 0 || side1 === 0) {
    s.pits[6] += side0;
    s.pits[13] += side1;
    for (let k = 0; k < 14; k++) if (k !== 6 && k !== 13) s.pits[k] = 0;
    s.winner = s.pits[6] === s.pits[13] ? 'draw' : s.pits[6] > s.pits[13] ? 0 : 1;
  }
  s.turn = again ? seat : 1 - seat;
  return { state: s };
}

export default {
  id: 'mancala',
  name: 'Mancala',
  icon: '◌',
  blurb: 'Semeie as casinhas e encha seu depósito.',
  local: 'shared',
  init: (first) => ({
    pits: [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0],
    turn: first, winner: null, last: null,
  }),
  move,
  view: (s) => s,
  moves: (s, seat) =>
    [0, 1, 2, 3, 4, 5].filter((i) => s.pits[pitIndex(seat, i)] > 0).map((i) => ({ i })),
};
