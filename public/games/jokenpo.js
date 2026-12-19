// Pedra, papel e tesoura: os dois escolhem escondido. Quem fizer 3 pontos primeiro ganha.
import { clone, err } from './util.js';

export const OPTIONS = ['pedra', 'papel', 'tesoura'];
export const TARGET = 3;
const beats = { pedra: 'tesoura', papel: 'pedra', tesoura: 'papel' };

function move(state, seat, mv) {
  if (state.winner !== null) return err('A partida já acabou');
  const p = mv && mv.pick;
  if (!OPTIONS.includes(p)) return err('Escolha pedra, papel ou tesoura');
  if (state.choice[seat] !== null) return err('Você já escolheu');
  const s = clone(state);
  s.choice[seat] = p;
  if (s.choice[0] !== null && s.choice[1] !== null) {
    const [a, b] = s.choice;
    const w = a === b ? null : beats[a] === b ? 0 : 1;
    if (w !== null) s.wins[w]++;
    s.history.push({ c: [a, b], w });
    s.choice = [null, null];
    if (s.wins[0] >= TARGET) s.winner = 0;
    else if (s.wins[1] >= TARGET) s.winner = 1;
  }
  return { state: s };
}

function view(s, seat) {
  const me = seat === 1 ? 1 : 0;
  const choice = [null, null];
  choice[me] = s.choice[me];
  return { ...s, choice, foeReady: s.choice[1 - me] !== null };
}

export default {
  id: 'jokenpo',
  name: 'Pedra, papel e tesoura',
  icon: '✊',
  blurb: 'Os dois escolhem escondido. Quem fizer 3 pontos ganha.',
  local: 'cover',
  init: (first) => ({ choice: [null, null], wins: [0, 0], history: [], turn: null, first, winner: null }),
  move,
  view,
  moves: (s, seat) => (s.winner === null && s.choice[seat] === null ? OPTIONS.map((pick) => ({ pick })) : []),
  simultaneous: true,
  hidden: true,
};
