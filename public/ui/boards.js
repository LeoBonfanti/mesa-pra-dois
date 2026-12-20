// Desenho de cada jogo. Cada função recebe o elemento e o contexto da partida
// e devolve { status, note } opcionais pra linha de status.
import { legalMoves as damasMoves } from '../games/damas.js';
import { legalMoves as reversiMoves, count as reversiCount } from '../games/reversi.js';
import { N as DOTS } from '../games/pontinhos.js';
import { SIZE, randomFleet, shipCells, SHIP_NAMES } from '../games/naval.js';
import { pitIndex, store } from '../games/mancala.js';
import { ROUNDS as STOP_ROUNDS, norm, valid as stopValid, roundPoints } from '../games/stop.js';
import { MAX_ERRORS } from '../games/forca.js';
import { OPTIONS as JKP, TARGET as JKP_TARGET } from '../games/jokenpo.js';
import { legalMoves as chessMoves, colorOf, inCheck } from '../games/xadrez.js';
import { POS as T_POS, legalMoves as trilhaMoves, count as trilhaCount } from '../games/trilha.js';
import { TILES, fits as dominoFits, pips } from '../games/domino.js';
import { N as GO_N } from '../games/cinco.js';

const eq = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
const has = (list, p) => list.some((x) => eq(x, p));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tally = (ctx, a, b) => {
  const y = ctx.you ?? 0;
  const mine = y === 0 ? a : b, theirs = y === 0 ? b : a;
  return `${ctx.label(y)} ${mine} × ${theirs} ${esc(ctx.name(1 - y))}`;
};

// ---------------- Damas ----------------
let dSel = null, dKey = null;
function damas(el, ctx) {
  const v = ctx.view;
  const key = JSON.stringify([ctx.round, v.last, v.turn]);
  if (key !== dKey) { dKey = key; dSel = null; }
  const flip = ctx.you === 1 && !ctx.local;
  const legal = ctx.isMyTurn ? damasMoves(v, ctx.you) : [];
  const capture = legal.some((m) => m.caps.length > 0);
  const cand = dSel
    ? legal.filter((m) => eq(m.from, dSel.from) && dSel.prefix.every((p, i) => eq(m.path[i], p)))
    : [];
  const nexts = cand.filter((m) => m.path.length > dSel.prefix.length).map((m) => m.path[dSel.prefix.length]);
  const doomed = cand.length && dSel.prefix.length ? cand[0].caps.slice(0, dSel.prefix.length) : [];
  const last = v.last;
  const lastSquares = last ? [last.from, ...last.path] : [];

  let html = '<div class="checkers" role="grid">';
  for (let vr = 0; vr < 8; vr++)
    for (let vc = 0; vc < 8; vc++) {
      const r = flip ? 7 - vr : vr, c = flip ? 7 - vc : vc;
      const dark = (r + c) % 2 === 1;
      if (!dark) { html += '<div class="sq light"></div>'; continue; }
      const p = v.board[r][c];
      const cls = ['sq', 'dark'];
      const pos = [r, c];
      if (has(lastSquares, pos)) cls.push('last');
      if (dSel && eq(dSel.from, pos)) cls.push('sel');
      if (!dSel && legal.some((m) => eq(m.from, pos))) cls.push('can');
      if (has(nexts, pos)) cls.push('target');
      const step = dSel ? dSel.prefix.findIndex((q) => eq(q, pos)) : -1;
      if (step >= 0) cls.push('step');
      if (last && last.caps && has(last.caps, pos) && !p) cls.push('took');
      html += `<button class="${cls.join(' ')}" data-r="${r}" data-c="${c}" aria-label="casa ${r},${c}">`;
      if (p) html += `<span class="piece p${p.p} ${p.k ? 'king' : ''} ${has(doomed, pos) ? 'doomed' : ''}"></span>`;
      if (step >= 0) html += `<span class="stepn">${step + 1}</span>`;
      html += '</button>';
    }
  html += '</div>';
  el.innerHTML = html;

  el.querySelectorAll('button.sq').forEach((b) => {
    b.onclick = () => {
      if (!ctx.isMyTurn) return;
      const pos = [+b.dataset.r, +b.dataset.c];
      if (dSel && has(nexts, pos)) {
        dSel.prefix.push(pos);
        const done = cand.some((m) => m.path.length === dSel.prefix.length && m.path.every((q, i) => eq(q, dSel.prefix[i])));
        if (done) {
          const mv = { from: dSel.from, path: dSel.prefix };
          dSel = null;
          ctx.send(mv);
        }
        return ctx.rerender();
      }
      dSel = legal.some((m) => eq(m.from, pos)) ? { from: pos, prefix: [] } : null;
      ctx.rerender();
    };
  });

  const count = (s) => v.board.flat().filter((x) => x && x.p === s).length;
  let note = tally(ctx, count(0), count(1)) + ' peças';
  if (capture && !dSel) note = 'Dá pra capturar, mas não é obrigatório.';
  if (dSel && dSel.prefix.length) note = 'Continue a captura: toque na próxima casa.';
  return { note };
}

// ---------------- Quatro em linha ----------------
function quatro(el, ctx) {
  const v = ctx.view;
  const win = v.line || [];
  let html = '<div class="c4">';
  for (let c = 0; c < 7; c++) {
    const full = v.grid[0][c] !== null;
    html += `<button class="col" data-c="${c}" ${!ctx.isMyTurn || full ? 'disabled' : ''} aria-label="coluna ${c + 1}">`;
    for (let r = 0; r < 6; r++) {
      const x = v.grid[r][c];
      const isLast = v.last && v.last.r === r && v.last.c === c;
      html += `<span class="hole">${x !== null
        ? `<span class="disc p${x} ${isLast ? 'drop' : ''} ${has(win, [r, c]) ? 'win' : ''}" style="--fall:${r + 1}"></span>`
        : ''}</span>`;
    }
    html += '</button>';
  }
  html += '</div>';
  el.innerHTML = html;
  el.querySelectorAll('.col').forEach((b) => (b.onclick = () => ctx.send({ c: +b.dataset.c })));
}

// ---------------- Jogo da velha ----------------
function velha(el, ctx) {
  const v = ctx.view;
  const win = v.line || [];
  el.innerHTML = `<div class="ttt">${v.cells.map((x, i) => `
    <button class="cell ${win.includes(i) ? 'win' : ''} ${v.last === i ? 'last' : ''}" data-i="${i}"
      ${!ctx.isMyTurn || x !== null ? 'disabled' : ''} aria-label="casa ${i + 1}">
      ${x === 0 ? '<span class="mark x p0"></span>' : x === 1 ? '<span class="mark o p1"></span>' : ''}
    </button>`).join('')}</div>`;
  el.querySelectorAll('.cell').forEach((b) => (b.onclick = () => ctx.send({ i: +b.dataset.i })));
}

// ---------------- Reversi ----------------
function reversi(el, ctx) {
  const v = ctx.view;
  const hints = ctx.isMyTurn ? reversiMoves(v, ctx.you) : [];
  const flipped = v.last ? v.last.flipped : [];
  let html = '<div class="rev">';
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const x = v.board[r][c];
      const hint = hints.some((h) => h.r === r && h.c === c);
      const isLast = v.last && v.last.r === r && v.last.c === c;
      html += `<button class="rc ${hint ? 'hint' : ''}" data-r="${r}" data-c="${c}" ${hint ? '' : 'tabindex="-1"'} aria-label="casa ${r},${c}">
        ${x !== null ? `<span class="disc p${x} ${has(flipped, [r, c]) ? 'flip' : ''} ${isLast ? 'placed' : ''}"></span>` : ''}
      </button>`;
    }
  html += '</div>';
  el.innerHTML = html;
  el.querySelectorAll('.rc.hint').forEach((b) => (b.onclick = () => ctx.send({ r: +b.dataset.r, c: +b.dataset.c })));
  let note = tally(ctx, reversiCount(v.board, 0), reversiCount(v.board, 1)) + ' peças';
  if (v.passed !== null && v.passed !== undefined && v.winner === null)
    note = `${v.passed === ctx.you ? 'Você não tinha jogada' : esc(ctx.name(v.passed)) + ' não tinha jogada'}, então a vez passou. ` + note;
  return { note };
}

// ---------------- Pontinhos ----------------
function pontinhos(el, ctx) {
  const v = ctx.view;
  const S = 56, M = 16, W = DOTS * S + 2 * M;
  const X = (c) => M + c * S, Y = (r) => M + r * S;
  const isLast = (o, r, c) => v.last && v.last.o === o && v.last.r === r && v.last.c === c;
  let boxes = '', lines = '', hits = '', dots = '';
  v.boxes.forEach((row, r) => row.forEach((b, c) => {
    if (b === null) return;
    boxes += `<rect class="box p${b}" x="${X(c) + 3}" y="${Y(r) + 3}" width="${S - 6}" height="${S - 6}" rx="6"/>
      <text class="box-t p${b}" x="${X(c) + S / 2}" y="${Y(r) + S / 2 + 7}" text-anchor="middle">${esc(ctx.name(b)).slice(0, 1).toUpperCase()}</text>`;
  }));
  const line = (o, r, c, x1, y1, x2, y2, owner) => {
    lines += owner !== null
      ? `<line class="ln p${owner} ${isLast(o, r, c) ? 'last' : ''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`
      : `<line class="ln empty" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    if (owner === null && ctx.isMyTurn)
      hits += `<line class="hit" data-o="${o}" data-r="${r}" data-c="${c}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  };
  v.h.forEach((row, r) => row.forEach((x, c) => line('h', r, c, X(c), Y(r), X(c + 1), Y(r), x)));
  v.v.forEach((row, r) => row.forEach((x, c) => line('v', r, c, X(c), Y(r), X(c), Y(r + 1), x)));
  for (let r = 0; r <= DOTS; r++) for (let c = 0; c <= DOTS; c++) dots += `<circle class="dt" cx="${X(c)}" cy="${Y(r)}" r="5"/>`;
  el.innerHTML = `<svg class="dots" viewBox="0 0 ${W} ${W}">${boxes}${lines}${dots}${hits}</svg>`;
  el.querySelectorAll('.hit').forEach((h) => (h.onclick = () =>
    ctx.send({ o: h.dataset.o, r: +h.dataset.r, c: +h.dataset.c })));
  const all = v.boxes.flat();
  return { note: tally(ctx, all.filter((x) => x === 0).length, all.filter((x) => x === 1).length) + ' quadrados' };
}

// ---------------- Batalha naval ----------------
let nDraft = null, nRound = null;
function navalGrid(cls, cellFn) {
  let html = `<div class="sea ${cls}">`;
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) html += cellFn(r, c);
  return html + '</div>';
}
function naval(el, ctx) {
  const v = ctx.view;
  if (nRound !== `${ctx.round}-${ctx.you}`) { nRound = `${ctx.round}-${ctx.you}`; nDraft = null; }
  const you = ctx.you ?? 0;
  const foe = 1 - you;
  const foeName = esc(ctx.name(foe));

  if (v.phase === 'setup') {
    const ready = v.ready[you];
    if (!ready && !nDraft) nDraft = randomFleet();
    const ships = ready ? v.mine.ships : nDraft;
    const cells = new Set(ships.flatMap(shipCells).map(([a, b]) => `${a},${b}`));
    el.innerHTML = `
      <p class="sea-label">Sua frota</p>
      ${navalGrid('mine big', (r, c) => `<span class="sc ${cells.has(`${r},${c}`) ? 'ship' : ''}"></span>`)}
      ${ready || ctx.you === null ? '' : `<div class="row-btns">
        <button class="btn" id="shuffle">Sortear outra posição</button>
        <button class="btn primary" id="ready">Pronto, esconder frota</button>
      </div>`}`;
    if (!ready && ctx.you !== null) {
      el.querySelector('#shuffle').onclick = () => { nDraft = randomFleet(); ctx.rerender(); };
      el.querySelector('#ready').onclick = () => ctx.send({ type: 'place', ships: nDraft });
    }
    let status;
    if (!ready) status = 'Posicione sua frota';
    else if (!v.ready[foe]) status = `Esperando ${foeName} posicionar a frota`;
    return { status, note: 'Navios: um de 4 casas, dois de 3 e dois de 2.' };
  }

  const myShots = v.theirs.shots;
  const sunkCells = new Set(v.theirs.sunk.flatMap(shipCells).map(([a, b]) => `${a},${b}`));
  const reveal = new Set((v.theirs.ships || []).flatMap(shipCells).map(([a, b]) => `${a},${b}`));
  const lastMine = v.last && v.last.seat === you ? v.last : null;
  const lastTheirs = v.last && v.last.seat === foe ? v.last : null;
  const enemy = navalGrid('enemy big', (r, c) => {
    const s = myShots.find((x) => x.r === r && x.c === c);
    const k = `${r},${c}`;
    const cls = ['sc', s ? (s.hit ? 'hit' : 'miss') : '', sunkCells.has(k) ? 'sunk' : '', !s && reveal.has(k) ? 'ship ghost' : '',
      lastMine && lastMine.r === r && lastMine.c === c ? 'lastshot' : ''].join(' ');
    return s || !ctx.isMyTurn
      ? `<span class="${cls}"></span>`
      : `<button class="${cls} aim" data-r="${r}" data-c="${c}" aria-label="atirar em ${r},${c}"></button>`;
  });
  const myCells = new Set((v.mine.ships || []).flatMap(shipCells).map(([a, b]) => `${a},${b}`));
  const mine = navalGrid('mine small', (r, c) => {
    const s = v.mine.shots.find((x) => x.r === r && x.c === c);
    const cls = ['sc', myCells.has(`${r},${c}`) ? 'ship' : '', s ? (s.hit ? 'hit' : 'miss') : '',
      lastTheirs && lastTheirs.r === r && lastTheirs.c === c ? 'lastshot' : ''].join(' ');
    return `<span class="${cls}"></span>`;
  });
  el.innerHTML = `
    <p class="sea-label">Mar de ${foeName}</p>${enemy}
    <p class="sea-label">Seu mar</p>${mine}`;
  el.querySelectorAll('.aim').forEach((b) => (b.onclick = () =>
    ctx.send({ type: 'shoot', r: +b.dataset.r, c: +b.dataset.c })));

  let note = '';
  if (v.last) {
    const who = v.last.seat === you ? 'Você' : esc(ctx.name(v.last.seat));
    note = v.last.sunk ? `${who} afundou um ${SHIP_NAMES[v.last.sunk].toLowerCase()}!`
      : v.last.hit ? `${who} acertou um navio!` : `${who} atirou na água.`;
  }
  const left = (v.mine.ships || []).length - (v.mine.ships || []).filter((sh) =>
    shipCells(sh).every(([a, b]) => v.mine.shots.some((x) => x.r === a && x.c === b))).length;
  note += ` Você ainda tem ${left} navio${left === 1 ? '' : 's'}.`;
  return { note };
}

// ---------------- Mancala ----------------
function seeds(n) {
  const k = Math.min(n, 15);
  return `<span class="seeds">${'<i></i>'.repeat(k)}</span><span class="num">${n}</span>`;
}
function mancala(el, ctx) {
  const v = ctx.view;
  const you = ctx.you ?? 0, foe = 1 - you;
  const endAt = v.last ? v.last.end : -1;
  const mineRow = [0, 1, 2, 3, 4, 5].map((i) => {
    const idx = pitIndex(you, i);
    const can = ctx.isMyTurn && v.pits[idx] > 0;
    return `<button class="pit ${endAt === idx ? 'last' : ''}" data-i="${i}" ${can ? '' : 'disabled'} aria-label="casa ${i + 1}, ${v.pits[idx]} sementes">${seeds(v.pits[idx])}</button>`;
  }).join('');
  const foeRow = [5, 4, 3, 2, 1, 0].map((i) => {
    const idx = pitIndex(foe, i);
    return `<span class="pit theirs ${endAt === idx ? 'last' : ''}">${seeds(v.pits[idx])}</span>`;
  }).join('');
  el.innerHTML = `
    <div class="mancala">
      <span class="store p${foe}">${seeds(v.pits[store(foe)])}</span>
      <div class="rows"><div class="prow">${foeRow}</div><div class="prow">${mineRow}</div></div>
      <span class="store p${you}">${seeds(v.pits[store(you)])}</span>
    </div>
    <p class="sea-label center">${ctx.local ? `Casas de ${esc(ctx.name(you))} embaixo, depósito à direita.` : 'Suas casas embaixo. Seu depósito fica à direita.'}</p>`;
  el.querySelectorAll('.pit[data-i]').forEach((b) => (b.onclick = () => ctx.send({ i: +b.dataset.i })));
  let note = tally(ctx, v.pits[6], v.pits[13]) + ' no depósito';
  if (v.last && v.winner === null) {
    const who = v.last.seat === you ? 'Você' : esc(ctx.name(v.last.seat));
    if (v.last.again) note = `${who} caiu no depósito e joga de novo. ` + note;
    else if (v.last.captured) note = `${who} capturou ${v.last.captured} sementes. ` + note;
  }
  return { note };
}

// ---------------- Memória ----------------
function memoria(el, ctx) {
  const v = ctx.view;
  el.innerHTML = `<div class="memo">${v.cards.map((f, i) => {
    const owner = v.matched[i];
    const miss = v.mismatch && v.mismatch.includes(i);
    const open = f !== null;
    const can = ctx.isMyTurn && owner === null && !v.open.includes(i);
    return `<button class="card ${open ? 'open' : ''} ${owner !== null ? 'got p' + owner : ''} ${miss ? 'miss' : ''}"
      data-i="${i}" ${can ? '' : 'disabled'} aria-label="carta ${i + 1}">
      <span class="face">${open ? f : ''}</span></button>`;
  }).join('')}</div>`;
  el.querySelectorAll('.card').forEach((b) => (b.onclick = () => ctx.send({ i: +b.dataset.i })));
  let note = tally(ctx, v.scores[0], v.scores[1]) + ' pares';
  if (v.open.length === 1 && v.winner === null && ctx.isMyTurn) note = 'Agora vira a segunda carta.';
  return { note };
}

// ---------------- Stop ----------------
let sDraft = { key: null, answers: {} }, sTimer = null;
function stop(el, ctx) {
  const v = ctx.view;
  const you = ctx.you ?? 0, foe = 1 - you;
  const foeName = esc(ctx.name(foe));
  const key = `${ctx.round}-${v.round}`;
  if (sDraft.key !== key) sDraft = { key, answers: { ...(v.answers[you] || {}) } };
  const totals = tally(ctx, v.points[0], v.points[1]) + ' pontos';

  if (v.phase === 'write') {
    const full = () => v.cats.every((c) => norm(sDraft.answers[c]).length > 1);
    el.innerHTML = `
      <div class="stop-head"><span class="letter">${v.letter}</span>
        <span>Rodada ${v.round} de ${STOP_ROUNDS}<br><small>Tudo começando com ${v.letter}</small></span></div>
      <div class="stop-form">${v.cats.map((c, i) => `
        <label class="stop-field"><span>${esc(c)}</span>
          <input id="stop-${i}" data-cat="${esc(c)}" autocomplete="off" autocapitalize="words" maxlength="40"
            value="${esc(sDraft.answers[c] || '')}" ${ctx.you === null ? 'disabled' : ''} /></label>`).join('')}
      </div>
      ${ctx.you === null ? '' : `<button class="btn primary big stop-btn" id="stopbtn" ${full() ? '' : 'disabled'}>STOP!</button>`}`;
    const btn = el.querySelector('#stopbtn');
    el.querySelectorAll('input[data-cat]').forEach((inp) => {
      inp.oninput = () => {
        sDraft.answers[inp.dataset.cat] = inp.value;
        if (btn) btn.disabled = !full();
        clearTimeout(sTimer);
        sTimer = setTimeout(() => ctx.send({ type: 'save', answers: sDraft.answers }), 500);
      };
    });
    if (btn) btn.onclick = () => { clearTimeout(sTimer); ctx.send({ type: 'stop', answers: sDraft.answers }); };
    return { status: `Letra ${v.letter}: preencha tudo e peça STOP`, note: totals };
  }

  if (v.phase === 'review') {
    const pts = roundPoints(v);
    const cell = (seat, c) => {
      const a = v.answers[seat][c] || '';
      const ok = stopValid(v, seat, c);
      return `<span class="ans ${ok ? '' : 'bad'}">${a ? esc(a) : '—'}</span>`;
    };
    el.innerHTML = `
      <div class="stop-head"><span class="letter">${v.letter}</span>
        <span>Rodada ${v.round} de ${STOP_ROUNDS}<br><small>Toque em "vale" se uma resposta de ${foeName} não valer</small></span></div>
      <div class="review">
        <div class="rv-row rv-top"><span></span><b>Você</b><b>${foeName}</b></div>
        ${v.cats.map((c) => {
          const rejected = !!v.rejects[you][c];
          const foeAns = norm(v.answers[foe][c]);
          return `<div class="rv-row"><span class="rv-cat">${esc(c)}</span>${cell(you, c)}
            <span class="rv-foe">${cell(foe, c)}${foeAns.length > 1 && foeAns[0] === norm(v.letter) && ctx.you !== null
              ? `<button class="chip-btn ${rejected ? 'off' : ''}" data-cat="${esc(c)}" data-on="${rejected ? 0 : 1}">${rejected ? 'não vale' : 'vale'}</button>` : ''}</span></div>`;
        }).join('')}
        <div class="rv-row rv-sum"><span>Rodada</span><b>${pts[you]}</b><b>${pts[foe]}</b></div>
      </div>
      ${ctx.you === null ? '' : v.ok[you]
        ? `<p class="center muted">Esperando ${foeName} conferir</p>`
        : `<button class="btn primary big" id="okbtn">Conferi, somar pontos</button>`}`;
    el.querySelectorAll('.chip-btn').forEach((b) => (b.onclick = () =>
      ctx.send({ type: 'reject', cat: b.dataset.cat, on: b.dataset.on === '1' })));
    const ok = el.querySelector('#okbtn');
    if (ok) ok.onclick = () => ctx.send({ type: 'ok' });
    const who = v.stoppedBy === you ? 'Você pediu STOP' : `${foeName} pediu STOP`;
    return { status: `${who}!`, note: 'Resposta igual vale 5, diferente vale 10. ' + totals };
  }

  el.innerHTML = `<div class="review">
    <div class="rv-row rv-top"><span>Letra</span><b>Você</b><b>${foeName}</b></div>
    ${v.history.map((h) => `<div class="rv-row"><span class="rv-cat">${h.letter}</span><b>${h.pts[you]}</b><b>${h.pts[foe]}</b></div>`).join('')}
    <div class="rv-row rv-sum"><span>Total</span><b>${v.points[you]}</b><b>${v.points[foe]}</b></div></div>`;
  return { note: totals };
}

// ---------------- Forca ----------------
let fDraft = '';
function gallows(errors) {
  const parts = [
    '<circle cx="140" cy="62" r="16"/>',
    '<line x1="140" y1="78" x2="140" y2="128"/>',
    '<line x1="140" y1="90" x2="118" y2="112"/>',
    '<line x1="140" y1="90" x2="162" y2="112"/>',
    '<line x1="140" y1="128" x2="122" y2="158"/>',
    '<line x1="140" y1="128" x2="158" y2="158"/>',
  ];
  return `<svg class="gallows" viewBox="0 0 220 180" aria-label="${errors} de ${MAX_ERRORS} erros">
    <g class="wood"><line x1="30" y1="172" x2="190" y2="172"/><line x1="70" y1="172" x2="70" y2="14"/>
    <line x1="66" y1="16" x2="144" y2="16"/><line x1="140" y1="16" x2="140" y2="44"/></g>
    <g class="body">${parts.slice(0, errors).join('')}</g></svg>`;
}
function forca(el, ctx) {
  const v = ctx.view;
  const you = ctx.you ?? 0;
  const chooserName = v.chooser === you ? 'Você' : esc(ctx.name(v.chooser));
  let reveal = '';
  if (v.reveal) {
    const who = v.reveal.guesser === you ? 'Você' : esc(ctx.name(v.reveal.guesser));
    reveal = `A palavra era ${esc(v.reveal.word)}. ${who} ${v.reveal.solved ? 'acertou' : 'não acertou'}.`;
  }
  if (v.phase === 'pick') {
    if (v.chooser === you && ctx.you !== null) {
      el.innerHTML = `
        <form class="forca-pick" id="fp">
          <label class="field">Palavra secreta<input id="fw" maxlength="24" autocomplete="off" value="${esc(fDraft)}" /></label>
          <label class="field">Dica (opcional)<input id="fh" maxlength="40" autocomplete="off" placeholder="Ex.: fruta" /></label>
          <button class="btn primary big">Esconder palavra</button>
        </form>`;
      el.querySelector('#fw').oninput = (e) => (fDraft = e.target.value);
      el.querySelector('#fp').onsubmit = (e) => {
        e.preventDefault();
        ctx.send({ word: el.querySelector('#fw').value, hint: el.querySelector('#fh').value });
        fDraft = '';
      };
      return { status: `Escolha uma palavra pra ${esc(ctx.name(1 - you))}`, note: reveal };
    }
    el.innerHTML = gallows(0);
    return { status: `${chooserName} tá escolhendo a palavra`, note: reveal };
  }
  if (v.phase === 'done') {
    el.innerHTML = gallows(v.results[you] ? v.results[you].errors : 0);
    const line = (seat) => {
      const r = v.results[seat];
      return `${seat === you ? 'Você' : esc(ctx.name(seat))}: ${r.solved ? `acertou ${esc(r.word)} com ${r.errors} erro${r.errors === 1 ? '' : 's'}` : `não acertou ${esc(r.word)}`}`;
    };
    return { note: `${line(you)}. ${line(1 - you)}.` };
  }
  const guesser = v.chooser === you ? 1 - you : you;
  const slots = v.masked.map((ch) => ch === ' ' ? '<span class="gap"></span>'
    : ch === '-' ? '<span class="slot sep">-</span>'
    : `<span class="slot ${ch ? 'on' : ''}">${ch ? esc(ch) : ''}</span>`).join('');
  const keys = [...'abcdefghijklmnopqrstuvwxyz'].map((l) => {
    const used = v.guessed.includes(l);
    const hit = used && v.masked.some((ch) => ch && ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() === l);
    return `<button class="key ${used ? (hit ? 'hit' : 'miss') : ''}" data-l="${l}" ${used || !ctx.isMyTurn ? 'disabled' : ''}>${l.toUpperCase()}</button>`;
  }).join('');
  el.innerHTML = `${gallows(v.errors)}
    <div class="word">${slots}</div>
    ${v.hint ? `<p class="center muted">Dica: ${esc(v.hint)}</p>` : ''}
    <div class="keys">${keys}</div>`;
  el.querySelectorAll('.key').forEach((b) => (b.onclick = () => ctx.send({ letter: b.dataset.l })));
  const left = MAX_ERRORS - v.errors;
  const status = guesser === you && ctx.you !== null ? 'Sua vez de chutar letras' : `${esc(ctx.name(guesser))} tá chutando`;
  return { status, note: `${left} erro${left === 1 ? '' : 's'} sobrando. ${reveal}` };
}

// ---------------- Pedra, papel e tesoura ----------------
const HAND = { pedra: '✊', papel: '✋', tesoura: '✌️' };
function jokenpo(el, ctx) {
  const v = ctx.view;
  const you = ctx.you ?? 0, foe = 1 - you;
  const foeName = esc(ctx.name(foe));
  const last = v.history[v.history.length - 1];
  let result = '';
  if (last) {
    const msg = last.w === null ? 'Empatou essa' : last.w === you ? 'Ponto seu!' : `Ponto de ${foeName}`;
    result = `<div class="jkp-last"><span>${HAND[last.c[you]]}<small>Você</small></span><b>${msg}</b><span>${HAND[last.c[foe]]}<small>${foeName}</small></span></div>`;
  }
  const mine = v.choice[you];
  el.innerHTML = `
    <div class="jkp-score"><span class="p${you}">${v.wins[you]}</span><small>até ${JKP_TARGET}</small><span class="p${foe}">${v.wins[foe]}</span></div>
    ${result}
    <div class="jkp">${JKP.map((o) => `<button class="hand ${mine === o ? 'chosen' : ''}" data-o="${o}"
      ${mine || v.winner !== null || ctx.you === null ? 'disabled' : ''} aria-label="${o}">${HAND[o]}<small>${o}</small></button>`).join('')}</div>`;
  el.querySelectorAll('.hand').forEach((b) => (b.onclick = () => ctx.send({ pick: b.dataset.o })));
  if (v.winner !== null) return {};
  const status = mine ? `Esperando ${foeName}` : 'Escolha a sua';
  const note = v.foeReady && !mine ? `${foeName} já escolheu.` : '';
  return { status, note };
}

// ---------------- Xadrez ----------------
const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const PIECE_NAME = { q: 'dama', r: 'torre', b: 'bispo', n: 'cavalo', p: 'peão', k: 'rei' };
let xSel = null, xKey = null;
function xadrez(el, ctx) {
  const v = ctx.view;
  const key = JSON.stringify([ctx.round, v.last, v.turn]);
  if (key !== xKey) { xKey = key; xSel = null; }
  const you = ctx.you ?? 0;
  const myColor = colorOf(v, you);
  const flip = !ctx.local && myColor === 'b';
  const legal = ctx.isMyTurn ? chessMoves(v, ctx.local ? v.turn : you) : [];
  const targets = xSel ? legal.filter((m) => eq(m.from, xSel)).map((m) => m.to) : [];
  const turnColor = colorOf(v, v.turn);
  const checked = v.check && v.winner === null ? (() => {
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const p = v.board[r][c]; if (p && p.t === 'k' && p.c === turnColor) return [r, c]; }
    return null;
  })() : null;
  let html = '<div class="chess">';
  for (let vr = 0; vr < 8; vr++)
    for (let vc = 0; vc < 8; vc++) {
      const r = flip ? 7 - vr : vr, c = flip ? 7 - vc : vc;
      const p = v.board[r][c];
      const pos = [r, c];
      const cls = ['cs', (r + c) % 2 ? 'dark' : 'light'];
      if (v.last && (eq(v.last.from, pos) || eq(v.last.to, pos))) cls.push('last');
      if (xSel && eq(xSel, pos)) cls.push('sel');
      if (has(targets, pos)) cls.push(p ? 'take' : 'target');
      if (checked && eq(checked, pos)) cls.push('check');
      html += `<button class="${cls.join(' ')}" data-r="${r}" data-c="${c}" aria-label="casa ${'abcdefgh'[c]}${8 - r}${p ? ' ' + PIECE_NAME[p.t] : ''}">${p ? `<span class="cp ${p.c}">${GLYPH[p.t]}</span>` : ''}</button>`;
    }
  el.innerHTML = html + '</div>';
  el.querySelectorAll('.cs').forEach((b) => {
    b.onclick = () => {
      if (!ctx.isMyTurn) return;
      const pos = [+b.dataset.r, +b.dataset.c];
      if (xSel && has(targets, pos)) { const from = xSel; xSel = null; ctx.send({ from, to: pos }); return; }
      xSel = legal.some((m) => eq(m.from, pos)) ? pos : null;
      ctx.rerender();
    };
  });
  const colorName = (seat) => (colorOf(v, seat) === 'w' ? 'brancas' : 'pretas');
  let note = ctx.local
    ? `${esc(ctx.name(v.white))} joga de brancas.`
    : `Você joga de ${colorName(you)}.`;
  if (v.winner === null && v.check) note = `<b>Xeque!</b> ` + note;
  if (v.winner === 'draw' && v.drawReason) note = `Empate por ${v.drawReason}.`;
  if (v.winner !== null && v.winner !== 'draw' && v.check) note = 'Xeque-mate!';
  return { note };
}

// ---------------- Trilha ----------------
let tSel = null, tKey = null;
function trilha(el, ctx) {
  const v = ctx.view;
  const key = JSON.stringify([ctx.round, v.last, v.turn, v.remove]);
  if (key !== tKey) { tKey = key; tSel = null; }
  const actor = ctx.local ? v.turn : ctx.you ?? 0;
  const legal = ctx.isMyTurn ? trilhaMoves(v, actor) : [];
  const S = 46, M = 22, W = 6 * S + 2 * M;
  const X = (i) => M + T_POS[i][1] * S, Y = (i) => M + T_POS[i][0] * S;
  const sq = (k) => `<rect class="tl" x="${M + k * S}" y="${M + k * S}" width="${(6 - 2 * k) * S}" height="${(6 - 2 * k) * S}"/>`;
  let lines = sq(0) + sq(1) + sq(2);
  for (const [a, b] of [[1, 17], [3, 19], [5, 21], [7, 23]]) lines += `<line class="tl" x1="${X(a)}" y1="${Y(a)}" x2="${X(b)}" y2="${Y(b)}"/>`;
  const removeMode = v.remove === actor && ctx.isMyTurn;
  const can = new Set(), targets = new Set();
  for (const m of legal) {
    if (m.type === 'place') targets.add(m.to);
    if (m.type === 'remove') can.add(m.at);
    if (m.type === 'move') { if (tSel === m.from) targets.add(m.to); else can.add(m.from); }
  }
  if (tSel !== null) can.add(tSel);
  let pts = '';
  v.board.forEach((x, i) => {
    const isLast = v.last && (v.last.to === i);
    const cls = ['tp', x !== null ? 'p' + x : 'empty', can.has(i) ? (removeMode ? 'kill' : 'can') : '', targets.has(i) ? 'target' : '', tSel === i ? 'sel' : '', isLast ? 'last' : ''].join(' ');
    pts += `<circle class="${cls}" cx="${X(i)}" cy="${Y(i)}" r="${x !== null ? 15 : 7}" data-i="${i}"/>`;
    if (targets.has(i) || can.has(i)) pts += `<circle class="hit" cx="${X(i)}" cy="${Y(i)}" r="22" data-i="${i}"/>`;
  });
  el.innerHTML = `<svg class="mill" viewBox="0 0 ${W} ${W}">${lines}${pts}</svg>`;
  el.querySelectorAll('.hit').forEach((h) => {
    h.onclick = () => {
      const i = +h.dataset.i;
      const pick = (type, extra) => ctx.send({ type, ...extra });
      if (removeMode) return pick('remove', { at: i });
      if (legal.some((m) => m.type === 'place' && m.to === i)) return pick('place', { to: i });
      if (tSel !== null && legal.some((m) => m.type === 'move' && m.from === tSel && m.to === i)) { const from = tSel; tSel = null; return pick('move', { from, to: i }); }
      tSel = legal.some((m) => m.type === 'move' && m.from === i) ? i : null;
      ctx.rerender();
    };
  });
  const you = ctx.you ?? 0;
  const pieces = (seat) => `${v.hand[seat] ? `${v.hand[seat]} na mão, ` : ''}${trilhaCount(v.board, seat)} no tabuleiro`;
  let note = `${ctx.label(you)}: ${pieces(you)}. ${esc(ctx.name(1 - you))}: ${pieces(1 - you)}.`;
  let status;
  if (v.remove !== null && v.winner === null) {
    const who = ctx.local || v.remove !== you ? esc(ctx.name(v.remove)) : 'Você';
    status = removeMode ? `Trilha! Tire uma peça de ${esc(ctx.name(1 - actor))}` : `${who} fez trilha e vai tirar uma peça`;
  } else if (ctx.isMyTurn && v.hand[actor] === 0 && trilhaCount(v.board, actor) === 3) note = '<b>Você tem 3 peças: pode pular pra qualquer casa.</b> ' + note;
  return { status, note };
}

// ---------------- Dominó ----------------
const PIP = { 0: [], 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const half = (n) => `<span class="half">${[...Array(9)].map((_, i) => `<i class="${PIP[n].includes(i) ? 'on' : ''}"></i>`).join('')}</span>`;
const tile = ([a, b], extra = '') => `<span class="tile ${a === b ? 'double' : ''} ${extra}">${half(a)}${half(b)}</span>`;
let dPick = null, domKey = null;
function domino(el, ctx) {
  const v = ctx.view;
  const you = ctx.you ?? 0, foe = 1 - you;
  const key = JSON.stringify([ctx.round, v.last, v.turn]);
  if (key !== domKey) { domKey = key; dPick = null; }
  const hand = v.hands[you] || [];
  const myTurn = ctx.isMyTurn;
  const lastId = v.last && v.last.type === 'play' ? v.last.id : null;
  const lastTile = lastId !== null ? TILES[lastId] : null;
  const line = v.line.length
    ? v.line.map((t) => tile(t, lastTile && ((t[0] === lastTile[0] && t[1] === lastTile[1]) || (t[0] === lastTile[1] && t[1] === lastTile[0])) ? 'fresh' : '')).join('')
    : '<span class="muted">A mesa tá vazia. Quem começa joga qualquer pedra.</span>';
  const foeHand = v.hands[foe]
    ? v.hands[foe].map((id) => tile(TILES[id], 'small')).join('')
    : '<span class="back"></span>'.repeat(v.counts[foe]);
  el.innerHTML = `
    <div class="dom-foe"><span class="muted">${esc(ctx.name(foe))}: ${v.counts[foe]} pedra${v.counts[foe] === 1 ? '' : 's'}</span><div class="dom-backs">${foeHand}</div></div>
    <div class="dom-line">${line}</div>
    <p class="muted center">Monte: ${v.pile} pedra${v.pile === 1 ? '' : 's'}</p>
    <div class="dom-hand">${hand.map((id) => {
      const f = myTurn ? dominoFits(v, id) : [];
      return `<button class="tile-btn ${dPick === id ? 'picked' : ''}" data-id="${id}" ${f.length ? '' : 'disabled'} aria-label="pedra ${TILES[id][0]} e ${TILES[id][1]}">${tile(TILES[id])}</button>`;
    }).join('')}</div>
    <div class="row-btns" id="dact"></div>`;
  const act = el.querySelector('#dact');
  const playable = myTurn && hand.some((id) => dominoFits(v, id).length);
  if (dPick !== null) {
    act.innerHTML = `<button class="btn" data-side="L">Pôr na ponta ${v.line[0][0]}</button><button class="btn" data-side="R">Pôr na ponta ${v.line[v.line.length - 1][1]}</button>`;
    act.querySelectorAll('[data-side]').forEach((b) => (b.onclick = () => { const id = dPick; dPick = null; ctx.send({ type: 'play', id, side: b.dataset.side }); }));
  } else if (myTurn && !playable && v.winner === null) {
    act.innerHTML = v.pile ? '<button class="btn primary" id="dbuy">Comprar do monte</button>' : '<button class="btn primary" id="dpass">Passar a vez</button>';
    const buy = act.querySelector('#dbuy'), pass = act.querySelector('#dpass');
    if (buy) buy.onclick = () => ctx.send({ type: 'draw' });
    if (pass) pass.onclick = () => ctx.send({ type: 'pass' });
  }
  el.querySelectorAll('.tile-btn').forEach((b) => {
    b.onclick = () => {
      const id = +b.dataset.id;
      const f = dominoFits(v, id);
      if (f.length === 1 || (f.length === 2 && v.line[0][0] === v.line[v.line.length - 1][1])) return ctx.send({ type: 'play', id, side: f[0] });
      dPick = dPick === id ? null : id;
      ctx.rerender();
    };
  });
  let note = '';
  if (v.last && v.winner === null) {
    const who = v.last.seat === you && !ctx.local ? 'Você' : esc(ctx.name(v.last.seat));
    note = v.last.type === 'draw' ? `${who} comprou uma pedra.` : v.last.type === 'pass' ? `${who} passou a vez.` : '';
  }
  if (v.winner !== null && v.blocked) note = `Travou. Pontos na mão: ${esc(ctx.label(you))} ${pips(v.hands[you])}, ${esc(ctx.name(foe))} ${pips(v.hands[foe])}.`;
  if (dPick !== null) note = 'Essa pedra encaixa nas duas pontas. Escolha onde pôr.';
  return { note };
}

// ---------------- Cinco em linha ----------------
function cinco(el, ctx) {
  const v = ctx.view;
  const win = v.line || [];
  let html = `<div class="go" style="--n:${GO_N}">`;
  for (let r = 0; r < GO_N; r++)
    for (let c = 0; c < GO_N; c++) {
      const x = v.grid[r][c];
      const isLast = v.last && v.last.r === r && v.last.c === c;
      html += x === null
        ? `<button class="gc" data-r="${r}" data-c="${c}" ${ctx.isMyTurn ? '' : 'disabled'} aria-label="casa ${r + 1},${c + 1}"></button>`
        : `<span class="gc"><span class="stone p${x} ${isLast ? 'placed' : ''} ${has(win, [r, c]) ? 'win' : ''}"></span></span>`;
    }
  el.innerHTML = html + '</div>';
  el.querySelectorAll('button.gc').forEach((b) => (b.onclick = () => ctx.send({ r: +b.dataset.r, c: +b.dataset.c })));
}

export const RENDERERS = { damas, quatro, velha, reversi, pontinhos, naval, mancala, memoria, stop, forca, jokenpo, xadrez, trilha, domino, cinco };
