// Forca: cada um escolhe uma palavra pro outro adivinhar, uma rodada pra cada.
// Ganha quem acertar com menos erros.
import { clone, err } from './util.js';

export const MAX_ERRORS = 6;
export const base = (ch) => ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const isLetter = (ch) => /[a-z]/.test(base(ch));

function solved(s) {
  return [...s.word].every((ch) => !isLetter(ch) || s.guessed.includes(base(ch)));
}

function startRound(s) {
  s.phase = 'pick';
  s.chooser = (s.first + s.round) % 2;
  s.turn = s.chooser;
  s.word = null;
  s.hint = '';
  s.guessed = [];
  s.errors = 0;
}

function finish(s) {
  const guesser = 1 - s.chooser;
  s.results[guesser] = { solved: solved(s), errors: s.errors, word: s.word };
  s.reveal = { word: s.word, guesser, solved: solved(s) };
  if (s.round === 1) {
    const [a, b] = s.results;
    const score = (r) => (r.solved ? MAX_ERRORS + 1 - r.errors : 0);
    const x = score(a), y = score(b);
    s.winner = x === y ? 'draw' : x > y ? 0 : 1;
    s.phase = 'done';
    s.turn = null;
  } else {
    s.round++;
    startRound(s);
  }
}

function move(state, seat, mv) {
  if (state.winner !== null) return err('A partida já acabou');
  if (state.turn !== seat) return err('Não é sua vez');
  if (!mv) return err('Jogada inválida');
  const s = clone(state);
  if (s.phase === 'pick') {
    const word = String(mv.word || '').trim().replace(/\s+/g, ' ');
    if (!/^[\p{L} -]{3,24}$/u.test(word) || [...word].filter(isLetter).length < 3)
      return err('Use de 3 a 24 letras, sem números');
    s.word = word.toUpperCase();
    s.hint = String(mv.hint || '').slice(0, 40);
    s.phase = 'guess';
    s.turn = 1 - seat;
    return { state: s };
  }
  if (s.phase === 'guess') {
    const l = base(String(mv.letter || '')).slice(0, 1);
    if (!/[a-z]/.test(l)) return err('Escolha uma letra');
    if (s.guessed.includes(l)) return err('Essa letra já foi');
    s.guessed.push(l);
    const hit = [...s.word].some((ch) => base(ch) === l);
    if (!hit) s.errors++;
    s.last = { letter: l, hit };
    if (solved(s) || s.errors >= MAX_ERRORS) finish(s);
    return { state: s };
  }
  return err('Jogada inválida');
}

function view(s, seat) {
  const guesser = 1 - s.chooser;
  const hide = s.phase === 'guess' && seat !== s.chooser;
  const masked = s.word
    ? [...s.word].map((ch) => (!isLetter(ch) ? ch : hide && !s.guessed.includes(base(ch)) ? null : ch))
    : null;
  return { ...s, word: hide ? null : s.word, masked, guesser };
}

function moves(s, seat) {
  if (s.winner !== null || s.turn !== seat) return [];
  if (s.phase === 'pick') return [{ word: ['banana', 'jacaré', 'pão de queijo'][s.round % 3], hint: 'teste' }];
  return [...'abcdefghijklmnopqrstuvwxyz'].filter((l) => !s.guessed.includes(l)).map((letter) => ({ letter }));
}

export default {
  id: 'forca',
  name: 'Forca',
  icon: '?',
  blurb: 'Cada um escolhe uma palavra secreta pro outro descobrir.',
  local: 'cover',
  init: (first) => {
    const s = { round: 0, first, results: [null, null], reveal: null, winner: null, last: null };
    startRound(s);
    return s;
  },
  move,
  view,
  moves,
  hidden: true,
};
