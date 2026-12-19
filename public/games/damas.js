// Damas brasileiras: 8x8, peça captura pra trás, captura obrigatória
// pela lei da maioria (tem que pegar o máximo de peças), dama voa.
import { clone, eq, grid, err, checkTurn } from './util.js';

const N = 8;
const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const inB = (r, c) => r >= 0 && r < N && c >= 0 && c < N;

function init(first) {
  const board = grid(N, N);
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++)
      if ((r + c) % 2 === 1) {
        if (r < 3) board[r][c] = { p: 1, k: false };
        else if (r > 4) board[r][c] = { p: 0, k: false };
      }
  return { board, turn: first, winner: null, quiet: 0, last: null };
}

function capturesFrom(b, r0, c0) {
  const piece = b[r0][c0];
  const res = [];
  const caps = [];
  const path = [];
  const empty = (r, c) => (r === r0 && c === c0) || b[r][c] === null;
  const taken = (r, c) => caps.some((x) => x[0] === r && x[1] === c);
  const enemy = (r, c) => b[r][c] && b[r][c].p !== piece.p && !taken(r, c);

  function dfs(r, c) {
    let extended = false;
    for (const [dr, dc] of DIRS) {
      if (!piece.k) {
        const mr = r + dr, mc = c + dc, lr = r + 2 * dr, lc = c + 2 * dc;
        if (!inB(lr, lc)) continue;
        if (enemy(mr, mc) && empty(lr, lc)) {
          caps.push([mr, mc]); path.push([lr, lc]); extended = true;
          dfs(lr, lc);
          caps.pop(); path.pop();
        }
      } else {
        let rr = r + dr, cc = c + dc;
        while (inB(rr, cc) && empty(rr, cc)) { rr += dr; cc += dc; }
        if (!inB(rr, cc) || !enemy(rr, cc)) continue;
        let lr = rr + dr, lc = cc + dc;
        while (inB(lr, lc) && empty(lr, lc)) {
          caps.push([rr, cc]); path.push([lr, lc]); extended = true;
          dfs(lr, lc);
          caps.pop(); path.pop();
          lr += dr; lc += dc;
        }
      }
    }
    if (!extended && path.length)
      res.push({ from: [r0, c0], path: path.map((x) => [...x]), caps: caps.map((x) => [...x]) });
  }
  dfs(r0, c0);
  return res;
}

export function legalMoves(state, seat) {
  const b = state.board;
  let caps = [];
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++)
      if (b[r][c] && b[r][c].p === seat) caps.push(...capturesFrom(b, r, c));
  if (caps.length) {
    const max = Math.max(...caps.map((m) => m.caps.length));
    return caps.filter((m) => m.caps.length === max);
  }
  const moves = [];
  const fwd = seat === 0 ? -1 : 1;
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      const p = b[r][c];
      if (!p || p.p !== seat) continue;
      for (const [dr, dc] of DIRS) {
        if (!p.k) {
          if (dr !== fwd) continue;
          const tr = r + dr, tc = c + dc;
          if (inB(tr, tc) && !b[tr][tc]) moves.push({ from: [r, c], path: [[tr, tc]], caps: [] });
        } else {
          let tr = r + dr, tc = c + dc;
          while (inB(tr, tc) && !b[tr][tc]) {
            moves.push({ from: [r, c], path: [[tr, tc]], caps: [] });
            tr += dr; tc += dc;
          }
        }
      }
    }
  return moves;
}

function move(state, seat, mv) {
  const t = checkTurn(state, seat);
  if (t) return err(t);
  if (!mv || !Array.isArray(mv.from) || !Array.isArray(mv.path)) return err('Jogada inválida');
  const m = legalMoves(state, seat).find(
    (x) => eq(x.from, mv.from) && x.path.length === mv.path.length && x.path.every((p, i) => eq(p, mv.path[i]))
  );
  if (!m) return err('Jogada inválida');
  const s = clone(state);
  const piece = s.board[m.from[0]][m.from[1]];
  s.board[m.from[0]][m.from[1]] = null;
  for (const [r, c] of m.caps) s.board[r][c] = null;
  const [er, ec] = m.path[m.path.length - 1];
  s.board[er][ec] = piece;
  const wasKing = piece.k;
  let promoted = false;
  if (!piece.k && ((seat === 0 && er === 0) || (seat === 1 && er === N - 1))) {
    piece.k = true;
    promoted = true;
  }
  s.quiet = m.caps.length === 0 && wasKing ? s.quiet + 1 : 0;
  s.last = { from: m.from, path: m.path, caps: m.caps, promoted };
  s.turn = 1 - seat;
  if (legalMoves(s, s.turn).length === 0) s.winner = seat;
  else if (s.quiet >= 40) s.winner = 'draw';
  return { state: s };
}

export default {
  id: 'damas',
  name: 'Damas',
  icon: '⛀',
  blurb: 'Regra brasileira: captura obrigatória e dama voa.',
  local: 'shared',
  init,
  move,
  view: (s) => s,
  moves: legalMoves,
};
