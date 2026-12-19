export const clone = (o) => JSON.parse(JSON.stringify(o));
export const eq = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
export const grid = (rows, cols, v = null) =>
  Array.from({ length: rows }, () => Array(cols).fill(v));
export const err = (msg) => ({ error: msg });
export function checkTurn(state, seat) {
  if (state.winner !== null) return 'A partida já acabou';
  if (state.turn !== seat) return 'Não é sua vez';
  return null;
}
