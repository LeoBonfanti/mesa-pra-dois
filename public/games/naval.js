// Batalha naval: cada um esconde a frota e os dois atiram, um tiro por vez.
import { clone, err } from './util.js';

export const SIZE = 8;
export const FLEET = [4, 3, 3, 2, 2];
export const SHIP_NAMES = { 4: 'Navio grande', 3: 'Navio médio', 2: 'Barquinho' };

export function shipCells({ r, c, len, dir }) {
  return Array.from({ length: len }, (_, i) => (dir === 'v' ? [r + i, c] : [r, c + i]));
}

export function randomFleet(rand = Math.random) {
  for (let attempt = 0; attempt < 500; attempt++) {
    const taken = new Set();
    const ships = [];
    let ok = true;
    for (const len of FLEET) {
      let placed = false;
      for (let t = 0; t < 200 && !placed; t++) {
        const dir = rand() < 0.5 ? 'h' : 'v';
        const r = Math.floor(rand() * (dir === 'v' ? SIZE - len + 1 : SIZE));
        const c = Math.floor(rand() * (dir === 'h' ? SIZE - len + 1 : SIZE));
        const cells = shipCells({ r, c, len, dir });
        // navios não encostam nem na diagonal
        const touches = cells.some(([a, b]) => {
          for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (taken.has(`${a + i},${b + j}`)) return true;
          return false;
        });
        if (touches) continue;
        cells.forEach(([a, b]) => taken.add(`${a},${b}`));
        ships.push({ r, c, len, dir });
        placed = true;
      }
      if (!placed) { ok = false; break; }
    }
    if (ok) return ships;
  }
  throw new Error('não consegui posicionar a frota');
}

function validFleet(ships) {
  if (!Array.isArray(ships) || ships.length !== FLEET.length) return false;
  const lens = ships.map((s) => s && s.len).sort();
  if (lens.join() !== [...FLEET].sort().join()) return false;
  const taken = new Set();
  for (const s of ships) {
    if (!['h', 'v'].includes(s.dir) || !Number.isInteger(s.r) || !Number.isInteger(s.c)) return false;
    for (const [a, b] of shipCells(s)) {
      if (a < 0 || b < 0 || a >= SIZE || b >= SIZE || taken.has(`${a},${b}`)) return false;
      taken.add(`${a},${b}`);
    }
  }
  return true;
}

const isSunk = (ship, shots) =>
  shipCells(ship).every(([a, b]) => shots.some((s) => s.r === a && s.c === b));

function move(state, seat, mv) {
  if (state.winner !== null) return err('A partida já acabou');
  if (!mv) return err('Jogada inválida');
  if (mv.type === 'place') {
    if (state.phase !== 'setup') return err('A batalha já começou');
    if (state.ready[seat]) return err('Você já tá pronto');
    if (!validFleet(mv.ships)) return err('Frota inválida');
    const s = clone(state);
    s.ships[seat] = mv.ships.map(({ r, c, len, dir }) => ({ r, c, len, dir }));
    s.ready[seat] = true;
    if (s.ready[0] && s.ready[1]) s.phase = 'play';
    return { state: s };
  }
  if (mv.type === 'shoot') {
    if (state.phase !== 'play') return err('Espera os dois posicionarem a frota');
    if (state.turn !== seat) return err('Não é sua vez');
    const { r, c } = mv;
    if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0 || r >= SIZE || c >= SIZE) return err('Casa inválida');
    if (state.shots[seat].some((x) => x.r === r && x.c === c)) return err('Você já atirou aí');
    const s = clone(state);
    const enemy = s.ships[1 - seat];
    const ship = enemy.find((sh) => shipCells(sh).some(([a, b]) => a === r && b === c));
    s.shots[seat].push({ r, c, hit: !!ship });
    let sunk = null;
    if (ship && isSunk(ship, s.shots[seat])) sunk = ship.len;
    s.last = { seat, r, c, hit: !!ship, sunk };
    if (enemy.every((sh) => isSunk(sh, s.shots[seat]))) s.winner = seat;
    s.turn = 1 - seat;
    return { state: s };
  }
  return err('Jogada inválida');
}

function view(state, seat) {
  const me = seat === 1 ? 1 : 0;
  const foe = 1 - me;
  const over = state.winner !== null;
  return {
    phase: state.phase,
    ready: state.ready,
    turn: state.turn,
    winner: state.winner,
    last: state.last,
    mine: { ships: state.ships[me], shots: state.shots[foe] },
    theirs: {
      shots: state.shots[me],
      sunk: (state.ships[foe] || []).filter((sh) => isSunk(sh, state.shots[me])),
      ships: over ? state.ships[foe] : null,
    },
  };
}

function moves(state, seat) {
  if (state.winner !== null) return [];
  if (state.phase === 'setup') return state.ready[seat] ? [] : [{ type: 'place', ships: randomFleet() }];
  if (state.turn !== seat) return [];
  const out = [];
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++)
      if (!state.shots[seat].some((x) => x.r === r && x.c === c)) out.push({ type: 'shoot', r, c });
  return out;
}

export default {
  id: 'naval',
  name: 'Batalha naval',
  icon: '⚓',
  blurb: 'Esconda sua frota e ache a do outro, tiro a tiro.',
  local: 'cover',
  init: (first) => ({
    phase: 'setup', ready: [false, false], ships: [null, null], shots: [[], []],
    turn: first, winner: null, last: null,
  }),
  move,
  view,
  moves,
  hidden: true,
};
