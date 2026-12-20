// Xadrez: regras completas de movimento, roque, en passant, promoção (vira dama),
// xeque-mate, afogamento e empate por 50 lances sem captura ou só reis.
import { clone, grid, err, checkTurn } from './util.js';

const N = 8;
const inB = (r, c) => r >= 0 && r < N && c >= 0 && c < N;
const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];

export const colorOf = (state, seat) => (seat === state.white ? 'w' : 'b');

function init(first) {
  const board = grid(N, N);
  const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  for (let c = 0; c < N; c++) {
    board[0][c] = { t: back[c], c: 'b' };
    board[1][c] = { t: 'p', c: 'b' };
    board[6][c] = { t: 'p', c: 'w' };
    board[7][c] = { t: back[c], c: 'w' };
  }
  return {
    board, white: first, turn: first, winner: null, last: null, ep: null,
    castle: { wK: true, wQ: true, bK: true, bQ: true }, half: 0, check: false,
  };
}

export function attacked(b, r, c, by) {
  const dir = by === 'w' ? 1 : -1; // peão branco ataca pra cima, então vem de baixo
  for (const dc of [-1, 1]) {
    const pr = r + dir, pc = c + dc;
    if (inB(pr, pc) && b[pr][pc] && b[pr][pc].c === by && b[pr][pc].t === 'p') return true;
  }
  for (const [dr, dc] of KN) {
    const x = inB(r + dr, c + dc) && b[r + dr][c + dc];
    if (x && x.c === by && x.t === 'n') return true;
  }
  for (const [dr, dc] of KG) {
    const x = inB(r + dr, c + dc) && b[r + dr][c + dc];
    if (x && x.c === by && x.t === 'k') return true;
  }
  for (const [dirs, kinds] of [[DIAG, 'bq'], [ORTH, 'rq']])
    for (const [dr, dc] of dirs) {
      let rr = r + dr, cc = c + dc;
      while (inB(rr, cc)) {
        const x = b[rr][cc];
        if (x) { if (x.c === by && kinds.includes(x.t)) return true; break; }
        rr += dr; cc += dc;
      }
    }
  return false;
}

function kingPos(b, color) {
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (b[r][c] && b[r][c].t === 'k' && b[r][c].c === color) return [r, c];
  return null;
}

export const inCheck = (b, color) => {
  const k = kingPos(b, color);
  return !!k && attacked(b, k[0], k[1], color === 'w' ? 'b' : 'w');
};

function pseudo(state, color) {
  const b = state.board;
  const out = [];
  const foe = color === 'w' ? 'b' : 'w';
  const add = (fr, fc, tr, tc, extra = {}) => out.push({ from: [fr, fc], to: [tr, tc], ...extra });
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      const p = b[r][c];
      if (!p || p.c !== color) continue;
      if (p.t === 'p') {
        const d = color === 'w' ? -1 : 1;
        const start = color === 'w' ? 6 : 1;
        if (inB(r + d, c) && !b[r + d][c]) {
          add(r, c, r + d, c);
          if (r === start && !b[r + 2 * d][c]) add(r, c, r + 2 * d, c, { double: true });
        }
        for (const dc of [-1, 1]) {
          const tr = r + d, tc = c + dc;
          if (!inB(tr, tc)) continue;
          if (b[tr][tc] && b[tr][tc].c === foe) add(r, c, tr, tc);
          else if (state.ep && state.ep[0] === tr && state.ep[1] === tc) add(r, c, tr, tc, { enPassant: true });
        }
      } else if (p.t === 'n' || p.t === 'k') {
        for (const [dr, dc] of p.t === 'n' ? KN : KG) {
          const tr = r + dr, tc = c + dc;
          if (inB(tr, tc) && (!b[tr][tc] || b[tr][tc].c === foe)) add(r, c, tr, tc);
        }
        if (p.t === 'k') {
          const row = color === 'w' ? 7 : 0;
          const cs = state.castle;
          if (r === row && c === 4 && !attacked(b, row, 4, foe)) {
            if (cs[color + 'K'] && !b[row][5] && !b[row][6] && b[row][7] && b[row][7].t === 'r' && b[row][7].c === color &&
              !attacked(b, row, 5, foe) && !attacked(b, row, 6, foe)) add(r, c, row, 6, { castle: 'K' });
            if (cs[color + 'Q'] && !b[row][3] && !b[row][2] && !b[row][1] && b[row][0] && b[row][0].t === 'r' && b[row][0].c === color &&
              !attacked(b, row, 3, foe) && !attacked(b, row, 2, foe)) add(r, c, row, 2, { castle: 'Q' });
          }
        }
      } else {
        const dirs = p.t === 'b' ? DIAG : p.t === 'r' ? ORTH : [...DIAG, ...ORTH];
        for (const [dr, dc] of dirs) {
          let tr = r + dr, tc = c + dc;
          while (inB(tr, tc)) {
            if (b[tr][tc]) { if (b[tr][tc].c === foe) add(r, c, tr, tc); break; }
            add(r, c, tr, tc);
            tr += dr; tc += dc;
          }
        }
      }
    }
  return out;
}

function apply(state, m) {
  const s = clone(state);
  const b = s.board;
  const [fr, fc] = m.from, [tr, tc] = m.to;
  const p = b[fr][fc];
  const captured = b[tr][tc] || (m.enPassant ? b[fr][tc] : null);
  if (m.enPassant) b[fr][tc] = null;
  b[tr][tc] = p;
  b[fr][fc] = null;
  if (m.castle) {
    const row = tr;
    if (m.castle === 'K') { b[row][5] = b[row][7]; b[row][7] = null; }
    else { b[row][3] = b[row][0]; b[row][0] = null; }
  }
  let promoted = false;
  if (p.t === 'p' && (tr === 0 || tr === 7)) { b[tr][tc] = { t: 'q', c: p.c }; promoted = true; }
  if (p.t === 'k') { s.castle[p.c + 'K'] = false; s.castle[p.c + 'Q'] = false; }
  for (const [rr, cc, key] of [[7, 0, 'wQ'], [7, 7, 'wK'], [0, 0, 'bQ'], [0, 7, 'bK']])
    if ((fr === rr && fc === cc) || (tr === rr && tc === cc)) s.castle[key] = false;
  s.ep = m.double ? [(fr + tr) / 2, fc] : null;
  s.half = captured || p.t === 'p' ? 0 : state.half + 1;
  s.last = { from: m.from, to: m.to, captured: captured ? captured.t : null, promoted, castle: m.castle || null };
  return s;
}

export function legalMoves(state, seat) {
  const color = colorOf(state, seat);
  return pseudo(state, color).filter((m) => !inCheck(apply(state, m).board, color));
}

function onlyKings(b) {
  const rest = b.flat().filter((x) => x && x.t !== 'k');
  return rest.length === 0 || (rest.length === 1 && 'nb'.includes(rest[0].t));
}

function move(state, seat, mv) {
  const t = checkTurn(state, seat);
  if (t) return err(t);
  if (!mv || !Array.isArray(mv.from) || !Array.isArray(mv.to)) return err('Jogada inválida');
  const m = legalMoves(state, seat).find((x) =>
    x.from[0] === mv.from[0] && x.from[1] === mv.from[1] && x.to[0] === mv.to[0] && x.to[1] === mv.to[1]);
  if (!m) return err('Esse lance não vale');
  const s = apply(state, m);
  const other = 1 - seat;
  s.turn = other;
  const oc = colorOf(s, other);
  s.check = inCheck(s.board, oc);
  if (legalMoves(s, other).length === 0) s.winner = s.check ? seat : 'draw';
  else if (s.half >= 100 || onlyKings(s.board)) s.winner = 'draw';
  if (s.winner === 'draw' && !s.check) s.drawReason = s.half >= 100 ? '50 lances sem captura' : legalMoves(s, other).length ? 'só sobrou rei' : 'afogamento';
  return { state: s };
}

export default {
  id: 'xadrez',
  name: 'Xadrez',
  icon: '♞',
  blurb: 'O clássico, com roque, en passant e promoção.',
  local: 'shared',
  init,
  move,
  view: (s) => s,
  moves: legalMoves,
};
