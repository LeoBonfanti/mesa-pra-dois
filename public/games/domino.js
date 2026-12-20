// Dominó pra dois: 7 pedras pra cada, o resto fica no monte.
// Sem pedra que encaixe, compra do monte; acabou o monte, passa a vez.
// Ganha quem bater (ficar sem pedras). Se travar, ganha quem tiver menos pontos na mão.
import { clone, err, checkTurn } from './util.js';

export const TILES = [];
for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) TILES.push([a, b]);

const ends = (s) => (s.line.length ? [s.line[0][0], s.line[s.line.length - 1][1]] : null);
export const pips = (hand) => hand.reduce((n, id) => n + TILES[id][0] + TILES[id][1], 0);

export function fits(s, id) {
  const e = ends(s);
  const [a, b] = TILES[id];
  if (!e) return ['R'];
  const out = [];
  if (a === e[0] || b === e[0]) out.push('L');
  if (a === e[1] || b === e[1]) out.push('R');
  return out;
}

export function legalMoves(s, seat) {
  if (s.winner !== null || s.turn !== seat) return [];
  const plays = s.hands[seat].flatMap((id) => fits(s, id).map((side) => ({ type: 'play', id, side })));
  if (plays.length) return plays;
  const pile = Array.isArray(s.pile) ? s.pile.length : s.pile;
  return pile ? [{ type: 'draw' }] : [{ type: 'pass' }];
}

function init(first, rand = Math.random) {
  const ids = TILES.map((_, i) => i);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return { hands: [ids.slice(0, 7), ids.slice(7, 14)], pile: ids.slice(14), line: [], turn: first, passes: 0, winner: null, last: null };
}

function move(state, seat, mv) {
  const t = checkTurn(state, seat);
  if (t) return err(t);
  const legal = legalMoves(state, seat);
  if (!mv || !legal.some((m) => m.type === mv.type && m.id === mv.id && m.side === mv.side))
    return err(mv && mv.type === 'pass' ? 'Ainda dá pra jogar ou comprar' : mv && mv.type === 'draw' ? 'Você tem pedra que encaixa' : 'Essa pedra não encaixa aí');
  const s = clone(state);
  if (mv.type === 'draw') {
    s.hands[seat].push(s.pile.pop());
    s.last = { seat, type: 'draw' };
    return { state: s };
  }
  if (mv.type === 'pass') {
    s.passes++;
    s.last = { seat, type: 'pass' };
    s.turn = 1 - seat;
    if (s.passes >= 2) {
      const a = pips(s.hands[0]), b = pips(s.hands[1]);
      s.winner = a === b ? 'draw' : a < b ? 0 : 1;
      s.blocked = true;
    }
    return { state: s };
  }
  const [a, b] = TILES[mv.id];
  const e = ends(s);
  if (!e) s.line.push([a, b]);
  else if (mv.side === 'L') s.line.unshift(b === e[0] ? [a, b] : [b, a]);
  else s.line.push(a === e[1] ? [a, b] : [b, a]);
  s.hands[seat] = s.hands[seat].filter((x) => x !== mv.id);
  s.passes = 0;
  s.last = { seat, type: 'play', id: mv.id, side: mv.side };
  s.turn = 1 - seat;
  if (!s.hands[seat].length) s.winner = seat;
  return { state: s };
}

function view(s, seat) {
  const me = seat === 1 ? 1 : 0;
  const over = s.winner !== null;
  const hands = [null, null];
  hands[me] = s.hands[me];
  if (over) hands[1 - me] = s.hands[1 - me];
  return { ...s, hands, counts: [s.hands[0].length, s.hands[1].length], pile: s.pile.length };
}

export default {
  id: 'domino',
  name: 'Dominó',
  icon: '⚃',
  blurb: 'Encaixe as pedras e bata primeiro.',
  local: 'cover',
  init,
  move,
  view,
  moves: legalMoves,
  hidden: true,
};
