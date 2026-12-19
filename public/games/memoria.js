// Jogo da memória: vira duas cartas; achou o par, fica com ele e joga de novo.
import { clone, err, checkTurn } from './util.js';

const FACES = ['🍓', '🌻', '🐱', '🍕', '🌙', '⭐', '🎈', '🐢', '🍩', '🦋'];

function shuffle(a, rand = Math.random) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function move(state, seat, mv) {
  const t = checkTurn(state, seat);
  if (t) return err(t);
  const i = mv && mv.i;
  if (!Number.isInteger(i) || i < 0 || i >= state.cards.length) return err('Carta inválida');
  if (state.matched[i] !== null || state.open.includes(i)) return err('Essa carta já tá virada');
  const s = clone(state);
  s.mismatch = null;
  s.open.push(i);
  if (s.open.length === 2) {
    const [a, b] = s.open;
    if (s.cards[a] === s.cards[b]) {
      s.matched[a] = seat;
      s.matched[b] = seat;
      s.scores[seat]++;
      s.last = { seat, pair: [a, b], match: true };
    } else {
      s.mismatch = [a, b];
      s.turn = 1 - seat;
      s.last = { seat, pair: [a, b], match: false };
    }
    s.open = [];
  }
  if (s.matched.every((x) => x !== null)) {
    const [x, y] = s.scores;
    s.winner = x === y ? 'draw' : x > y ? 0 : 1;
  }
  return { state: s };
}

function view(s) {
  const over = s.winner !== null;
  return {
    ...s,
    cards: s.cards.map((f, i) =>
      over || s.matched[i] !== null || s.open.includes(i) || (s.mismatch && s.mismatch.includes(i)) ? f : null
    ),
  };
}

export default {
  id: 'memoria',
  name: 'Jogo da memória',
  icon: '❖',
  blurb: 'Ache os pares. Quem lembrar mais, ganha.',
  local: 'shared',
  init: (first) => {
    const cards = shuffle([...FACES, ...FACES]);
    return {
      cards, matched: Array(cards.length).fill(null), open: [], mismatch: null,
      scores: [0, 0], turn: first, winner: null, last: null,
    };
  },
  move,
  view,
  moves: (s) =>
    s.cards.map((_, i) => (s.matched[i] === null && !s.open.includes(i) ? { i } : null)).filter(Boolean),
  hidden: true,
};
