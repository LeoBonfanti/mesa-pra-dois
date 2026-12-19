// Stop (adedonha): sorteia uma letra, os dois preenchem as categorias ao mesmo tempo.
// Quem completar tudo pode gritar STOP. Depois cada um confere as respostas do outro.
// Resposta válida e diferente vale 10, igual à do outro vale 5.
import { clone, err } from './util.js';

export const ROUNDS = 5;
const LETTERS = 'ABCDEFGILMNOPRSTV';
const POOL = [
  'Nome', 'Animal', 'Cidade, estado ou país', 'Fruta, verdura ou legume', 'Cor', 'Objeto',
  'Profissão', 'Comida', 'Marca', 'Filme, série ou desenho', 'Parte do corpo', 'Coisa que tem em casa',
];
const PER_ROUND = 6;

export const norm = (s) =>
  String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

const pick = (arr, n, rand) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
};

function newRound(s, rand = Math.random) {
  const free = [...LETTERS].filter((l) => !s.used.includes(l));
  s.letter = free[Math.floor(rand() * free.length)];
  s.used.push(s.letter);
  s.cats = pick(POOL, PER_ROUND, rand);
  s.phase = 'write';
  s.answers = [{}, {}];
  s.rejects = [{}, {}];
  s.ok = [false, false];
  s.stoppedBy = null;
}

function clean(answers, cats) {
  const out = {};
  if (!answers || typeof answers !== 'object') return out;
  for (const c of cats) if (typeof answers[c] === 'string') out[c] = answers[c].slice(0, 40);
  return out;
}

export function valid(s, seat, cat) {
  const a = norm(s.answers[seat][cat]);
  return a.length > 1 && a[0] === norm(s.letter) && !s.rejects[1 - seat][cat];
}

export function roundPoints(s) {
  const pts = [0, 0];
  for (const c of s.cats) {
    const v0 = valid(s, 0, c), v1 = valid(s, 1, c);
    const same = v0 && v1 && norm(s.answers[0][c]) === norm(s.answers[1][c]);
    if (v0) pts[0] += same ? 5 : 10;
    if (v1) pts[1] += same ? 5 : 10;
  }
  return pts;
}

function move(state, seat, mv) {
  if (state.winner !== null) return err('A partida já acabou');
  if (!mv) return err('Jogada inválida');
  const s = clone(state);
  if (mv.type === 'save' || mv.type === 'stop') {
    if (s.phase !== 'write') return err('Essa rodada já parou');
    s.answers[seat] = clean(mv.answers, s.cats);
    if (mv.type === 'save') return { state: s, quiet: true };
    if (s.cats.some((c) => norm(s.answers[seat][c]).length < 2)) return err('Preencha todas antes de pedir STOP');
    s.phase = 'review';
    s.stoppedBy = seat;
    return { state: s };
  }
  if (s.phase !== 'review') return err('Espera alguém pedir STOP');
  if (mv.type === 'reject') {
    if (!s.cats.includes(mv.cat)) return err('Categoria inválida');
    s.rejects[seat][mv.cat] = !!mv.on;
    s.ok = [false, false];
    return { state: s };
  }
  if (mv.type === 'ok') {
    s.ok[seat] = true;
    if (s.ok[0] && s.ok[1]) {
      const pts = roundPoints(s);
      s.points[0] += pts[0];
      s.points[1] += pts[1];
      s.history.push({ letter: s.letter, pts });
      if (s.round >= ROUNDS) {
        s.winner = s.points[0] === s.points[1] ? 'draw' : s.points[0] > s.points[1] ? 0 : 1;
        s.phase = 'done';
      } else {
        s.round++;
        newRound(s);
      }
    }
    return { state: s };
  }
  return err('Jogada inválida');
}

function view(s, seat) {
  if (s.phase !== 'write') return s;
  const me = seat === 1 ? 1 : 0;
  const foe = 1 - me;
  const filled = Object.values(s.answers[foe]).filter((x) => norm(x).length > 1).length;
  const answers = [{}, {}];
  answers[me] = s.answers[me];
  return { ...s, answers, foeFilled: filled };
}

function moves(s, seat) {
  if (s.winner !== null) return [];
  if (s.phase === 'write') {
    const answers = Object.fromEntries(s.cats.map((c, i) => [c, s.letter + (i % 2 ? 'aaa' : 'bbb')]));
    return [{ type: 'stop', answers }];
  }
  if (s.phase === 'review' && !s.ok[seat]) return [{ type: 'ok' }];
  return [];
}

export default {
  id: 'stop',
  name: 'Stop',
  icon: 'A',
  blurb: 'Letra sorteada, seis categorias. Quem terminar grita STOP.',
  local: false,
  init: (first, rand = Math.random) => {
    const s = { round: 1, used: [], points: [0, 0], history: [], turn: null, first, winner: null };
    newRound(s, rand);
    return s;
  },
  move,
  view,
  moves,
  simultaneous: true,
  hidden: true,
};
