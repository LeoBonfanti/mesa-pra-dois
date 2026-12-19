import { GAMES, GAME_LIST } from './games/index.js';
import { RENDERERS } from './ui/index.js';

// Servidor de tempo real (Render). Quando o site é servido por ele mesmo, usa o mesmo endereço.
const BACKEND_HOST = 'mesa-pra-dois.onrender.com';
const EMOJIS = ['💖', '😂', '😘', '👏', '🤔', '😤', '🔥', '😴'];

const $app = document.getElementById('app');
// ?perfil=x separa os dados salvos, pra testar dois jogadores no mesmo navegador
const PERFIL = (new URLSearchParams(location.search).get('perfil') || '').replace(/[^a-z0-9]/gi, '').slice(0, 8);
const PREFIX = 'mpd_' + (PERFIL ? PERFIL + '_' : '');
const store = {
  get: (k, d = null) => { try { return JSON.parse(localStorage.getItem(PREFIX + k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(PREFIX + k, JSON.stringify(v)); } catch {} },
};

const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
let clientId = store.get('id');
if (!clientId) { clientId = uid(); store.set('id', clientId); }

const state = {
  code: null,
  room: null,
  ws: null,
  status: 'off', // off | connecting | open
  connectingSince: 0,
  retry: 0,
  mode: 'ws', // ws | poll
  wsFails: 0,
  pollGen: 0,
  lastTurnMine: false,
  local: null, // jogo no mesmo celular
  chatOpen: false,
  chatSeen: null, // id da última mensagem vista
  unread: 0,
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function wsUrl() {
  const h = location.hostname;
  const same = h === 'localhost' || h === '127.0.0.1' || h.endsWith('.onrender.com');
  if (same) return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
  return `wss://${BACKEND_HOST}/ws`;
}

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 2600);
}

function floatEmoji(e, seat) {
  const box = document.getElementById('floaters');
  const s = document.createElement('span');
  s.className = 'floater';
  s.textContent = e;
  s.style.left = (seat === state.room?.you ? 60 : 15) + Math.random() * 25 + '%';
  box.appendChild(s);
  setTimeout(() => s.remove(), 2400);
}

// ---------- conexão ----------
// Usa WebSocket. Se a rede não deixar, cai pra pedidos HTTP que esperam novidade.
function httpBase() {
  const h = location.hostname;
  const same = h === 'localhost' || h === '127.0.0.1' || h.endsWith('.onrender.com');
  return same ? location.origin : `https://${BACKEND_HOST}`;
}

function connect() {
  if (!state.code) return;
  if (state.mode === 'ws' && (store.get('pollUntil') || 0) > Date.now()) state.mode = 'poll';
  if (state.mode === 'poll') return startPolling();
  if (state.ws) { state.ws.onclose = null; state.ws.close(); }
  state.status = 'connecting';
  if (!state.connectingSince) state.connectingSince = Date.now();
  render();
  let opened = false;
  const ws = new WebSocket(wsUrl());
  state.ws = ws;
  ws.onopen = () => {
    opened = true;
    state.status = 'open';
    state.retry = 0;
    state.wsFails = 0;
    state.connectingSince = 0;
    ws.send(JSON.stringify(helloMsg()));
  };
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.t === 'room') onRoom(msg);
    else if (msg.t === 'error') toast(msg.msg);
    else if (msg.t === 'emoji') floatEmoji(msg.e, msg.seat);
  };
  ws.onclose = (ev) => {
    state.lastClose = ev.code;
    if (!opened && ++state.wsFails >= 2) {
      state.mode = 'poll';
      store.set('pollUntil', Date.now() + 3600 * 1000);
      state.ws = null;
      return startPolling();
    }
    state.status = 'connecting';
    render();
    const wait = Math.min(1000 * 2 ** state.retry++, 5000);
    setTimeout(connect, wait);
  };
}

const helloMsg = () => ({
  t: 'hello', room: state.code, clientId, name: store.get('name'),
  savedScores: store.get('scores_' + state.code),
  savedChat: store.get('chat_' + state.code),
});

async function post(body) {
  const r = await fetch(httpBase() + '/api', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  return { status: r.status, data };
}

async function startPolling() {
  const gen = ++state.pollGen;
  const code = state.code;
  const alive = () => gen === state.pollGen && state.code === code;
  state.status = 'connecting';
  if (!state.connectingSince) state.connectingSince = Date.now();
  render();
  let version = -1;
  let joined = false;
  while (alive()) {
    try {
      if (!joined) {
        const r = await post(helloMsg());
        if (r.status !== 200) { if (r.data.error) toast(r.data.error); throw new Error('hello'); }
        joined = true;
        state.status = 'open';
        state.connectingSince = 0;
        version = r.data.version;
        if (alive()) onRoom(r.data);
        continue;
      }
      const res = await fetch(`${httpBase()}/poll?room=${encodeURIComponent(code)}&id=${encodeURIComponent(clientId)}&v=${version}`, { cache: 'no-store' });
      if (!alive()) return;
      if (res.status === 410) { joined = false; continue; }
      if (!res.ok) throw new Error('poll');
      const data = await res.json();
      if (state.status !== 'open') { state.status = 'open'; state.connectingSince = 0; }
      for (const e of data.emojis || []) if (e.v > version) floatEmoji(e.e, e.seat);
      if (data.room.version !== version) { version = data.room.version; onRoom(data.room); }
    } catch {
      if (!alive()) return;
      state.status = 'connecting';
      render();
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

async function send(obj) {
  if (state.local) return localAct(obj);
  if (state.mode === 'poll') {
    try {
      const r = await post({ ...obj, room: state.code, clientId });
      if (r.status === 410) { startPolling(); return; }
      if (r.data.error) toast(r.data.error);
    } catch { toast('Sem conexão, tentando de novo…'); }
    return;
  }
  if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify(obj));
  else toast('Sem conexão, tentando de novo…');
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.code && state.mode === 'ws' && (!state.ws || state.ws.readyState > 1)) {
    state.retry = 0;
    connect();
  }
});

function onRoom(room) {
  state.room = room;
  if (!state.local) {
    store.set('scores_' + room.code, room.scores);
    store.set('last', room.code);
    updateChat(room.chat || []);
  }
  const mine = isMyTurn();
  if (mine && !state.lastTurnMine && navigator.vibrate) navigator.vibrate(40);
  state.lastTurnMine = mine;
  render();
}

// ---------- helpers de sala ----------
const me = () => state.room?.you;
const other = () => (me() === 1 ? 0 : 1);
const pname = (seat) => state.room?.players?.[seat]?.name || (seat === me() ? 'Você' : 'ela');
const label = (seat) => (seat === me() && !state.local ? 'Você' : pname(seat));
const bothIn = () => !!(state.room?.players?.[0] && state.room?.players?.[1]);

function isMyTurn() {
  const r = state.room;
  if (state.local) return !!(r && r.view && r.view.winner === null && r.you === localActor() && !state.local.covering);
  if (!r || !r.view || r.you === null || !bothIn()) return false;
  const v = r.view;
  if (v.winner !== null) return false;
  if (r.game === 'naval' && v.phase === 'setup') return !v.ready[r.you];
  if (GAMES[r.game].simultaneous) return GAMES[r.game].moves(v, r.you).length > 0;
  return v.turn === r.you;
}

function shareLink() {
  const u = new URL(location.href);
  u.search = '?mesa=' + state.code;
  u.hash = '';
  return u.toString();
}

async function share() {
  const url = shareLink();
  const text = `Bora jogar? Entra na minha mesa: ${url}`;
  if (navigator.share) {
    try { await navigator.share({ title: 'Mesa pra Dois', text: 'Bora jogar? Entra na minha mesa:', url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text); toast('Link copiado'); }
  catch { prompt('Copie o link:', url); }
}

function goRoom(code) {
  state.pollGen++;
  state.code = code;
  state.room = null;
  state.chatSeen = null;
  state.unread = 0;
  state.chatOpen = false;
  history.replaceState(null, '', '?mesa=' + code + (PERFIL ? '&perfil=' + PERFIL : ''));
  connect();
}

function goHome() {
  state.pollGen++;
  state.local = null;
  state.chatOpen = false;
  if (state.ws) { state.ws.onclose = null; state.ws.close(); }
  state.ws = null;
  state.code = null;
  state.room = null;
  state.status = 'off';
  history.replaceState(null, '', location.pathname);
  render();
}

const newCode = () => {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: 6 }, () => a[Math.floor(Math.random() * a.length)]).join('');
};

// ---------- telas ----------
function render() {
  const a = document.activeElement;
  const keep = a && a.id && a.tagName === 'INPUT' ? { id: a.id, s: a.selectionStart, e: a.selectionEnd } : null;
  draw();
  if (keep) {
    const el = document.getElementById(keep.id);
    if (el && el !== document.activeElement) {
      el.focus({ preventScroll: true });
      try { el.setSelectionRange(keep.s, keep.e); } catch {}
    }
  }
}

function draw() {
  document.body.dataset.me = me() ?? '';
  document.body.classList.toggle('my-turn', isMyTurn());
  document.getElementById('chat').hidden = !!state.local || !state.room || !state.chatOpen;
  if (state.local) return state.local.names && !state.local.editing ? renderRoom() : renderLocalSetup();
  if (!state.code) return renderHome();
  if (!store.get('name')) return renderName();
  if (!state.room) return renderConnecting();
  renderRoom();
}

function renderHome() {
  const last = store.get('last');
  $app.innerHTML = `
    <main class="home">
      <div class="hero" aria-hidden="true">
        <span class="chip c0"></span><span class="chip c1"></span><span class="chip c0 small"></span>
      </div>
      <h1>Mesa pra Dois</h1>
      <p class="lead">Damas, Stop, batalha naval, forca e mais. Cada um no seu celular, jogando junto.</p>
      <label class="field">Seu nome
        <input id="name" maxlength="20" autocomplete="nickname" placeholder="Seu apelido" value="${esc(store.get('name') || '')}" />
      </label>
      <button class="btn primary big" id="open">Abrir uma mesa</button>
      ${last ? `<button class="btn ghost" id="back">Voltar pra última mesa</button>` : ''}
      <button class="btn ghost" id="here">Jogar os dois neste celular</button>
      <form class="join" id="join">
        <input id="code" placeholder="Código da mesa" autocapitalize="off" autocomplete="off" />
        <button class="btn">Entrar</button>
      </form>
    </main>`;
  const saveName = () => {
    const n = document.getElementById('name').value.trim();
    if (!n) { toast('Coloca seu nome primeiro'); document.getElementById('name').focus(); return false; }
    store.set('name', n);
    return true;
  };
  document.getElementById('open').onclick = () => saveName() && goRoom(newCode());
  document.getElementById('here').onclick = () => {
    const n = document.getElementById('name').value.trim();
    if (n) store.set('name', n);
    startLocal();
  };
  const back = document.getElementById('back');
  if (back) back.onclick = () => saveName() && goRoom(last);
  document.getElementById('join').onsubmit = (e) => {
    e.preventDefault();
    const raw = document.getElementById('code').value.trim();
    const m = raw.match(/mesa=([a-z0-9-]+)/i);
    const code = (m ? m[1] : raw).toLowerCase();
    if (!/^[a-z0-9-]{3,32}$/.test(code)) return toast('Esse código não parece certo');
    if (saveName()) goRoom(code);
  };
}

function renderName() {
  $app.innerHTML = `
    <main class="home">
      <h1 class="small">Te chamaram pra uma mesa</h1>
      <p class="lead">Só falta seu nome pra sentar e jogar.</p>
      <form id="nf">
        <label class="field">Seu nome
          <input id="name" maxlength="20" autocomplete="nickname" required />
        </label>
        <button class="btn primary big">Sentar na mesa</button>
      </form>
    </main>`;
  document.getElementById('name').focus();
  document.getElementById('nf').onsubmit = (e) => {
    e.preventDefault();
    const n = document.getElementById('name').value.trim();
    if (!n) return;
    store.set('name', n);
    connect();
    render();
  };
}

function renderConnecting() {
  const slow = state.connectingSince && Date.now() - state.connectingSince > 3500;
  $app.innerHTML = `
    <main class="home">
      <div class="spinner" aria-hidden="true"><span class="chip c0"></span><span class="chip c1"></span></div>
      <h1 class="small">Arrumando a mesa…</h1>
      <p class="lead">${slow ? 'O servidor tava dormindo. Na primeira vez do dia ele leva até 1 minuto pra acordar.' : 'Conectando'}</p>

      <button class="btn ghost" id="home">Voltar</button>
    </main>`;
  document.getElementById('home').onclick = goHome;
  if (!slow) setTimeout(() => !state.room && state.code && renderConnecting(), 3700);
}

function scoreLine(game) {
  const sc = state.room.scores[game];
  if (!sc) return '';
  const y = me() ?? 0, o = 1 - y;
  return `${label(y)} ${sc[y]} × ${sc[o]} ${esc(pname(o))}${sc[2] ? `, ${sc[2]} empate${sc[2] > 1 ? 's' : ''}` : ''}`;
}

function playersBar() {
  const r = state.room;
  const seats = me() === 1 && !state.local ? [1, 0] : [0, 1];
  return seats.map((s) => {
    const p = r.players[s];
    const turn = r.view && r.view.winner === null && r.view.turn === s && bothIn() &&
      !(r.game === 'naval' && r.view.phase === 'setup') && !GAMES[r.game].simultaneous;
    const who = !p ? 'Cadeira vazia' : state.local || s !== me() ? p.name : `${p.name} (você)`;
    return `<div class="player p${s} ${turn ? 'turn' : ''}">
      <span class="dot ${p && p.online ? 'on' : ''}"></span>
      <span class="pn">${esc(who)}</span>
    </div>`;
  }).join('<span class="vs">e</span>');
}

function statusText(extra) {
  const r = state.room;
  const v = r.view;
  if (!bothIn()) return 'Esperando alguém sentar na outra cadeira';
  if (extra && extra.status) return extra.status;
  if (v.winner === 'draw') return 'Empate!';
  if (v.winner !== null && v.winner !== undefined) {
    const res = v.resigned !== undefined ? `${v.resigned === me() ? 'Você desistiu. ' : esc(pname(v.resigned)) + ' desistiu. '}` : '';
    if (state.local) return res.replace('Você desistiu', esc(pname(v.resigned)) + ' desistiu') + `${esc(pname(v.winner))} ganhou! 🎉`;
    return res + (v.winner === me() ? 'Você ganhou! 🎉' : `${esc(pname(v.winner))} ganhou`);
  }
  if (state.local) return `Vez de ${esc(pname(localActor()))}`;
  if (me() === null) return `Vez de ${esc(pname(v.turn))}`;
  return v.turn === me() ? 'Sua vez' : `Vez de ${esc(pname(v.turn))}`;
}

function renderRoom() {
  const r = state.room;
  const G = r.game && GAMES[r.game];
  const offline = state.status !== 'open';
  const local = !!state.local;
  const offlineReal = !local && offline;
  const inviteNeeded = !local && r.you !== null && !r.players[other()];

  let body = '';
  if (!G) {
    body = `
      <section class="picker">
        <h2>Escolham um jogo</h2>
        <ul class="games">
          ${GAME_LIST.map((g) => `
            <li><button class="game-card" data-game="${g.id}" ${local && !g.local ? 'disabled' : ''}>
              <span class="gi" aria-hidden="true">${g.icon}</span>
              <span class="gt"><b>${g.name}</b><small>${local && !g.local ? 'Esse precisa de dois celulares.' : g.blurb}</small>
              ${r.scores[g.id] ? `<em>${esc(scoreLine(g.id))}</em>` : ''}</span>
            </button></li>`).join('')}
        </ul>
      </section>`;
  } else {
    const over = r.view.winner !== null;
    body = `
      <section class="play">
        <div class="play-head">
          <h2>${G.name}</h2>
          <button class="btn small ghost" id="switch">Trocar jogo</button>
        </div>
        <p class="score">${esc(scoreLine(G.id)) || (G.simultaneous ? '' : `Quem começou: ${esc(label(r.first))}`)}</p>
        <p class="status ${isMyTurn() ? 'mine' : ''}" id="status"></p>
        <p class="note" id="note"></p>
        <div class="board-wrap" id="board"></div>
        <div class="actions">
          ${over ? `<button class="btn primary" id="again">Jogar de novo</button>` : r.you !== null && bothIn() && !local ? `<button class="btn ghost small" id="resign">Desistir</button>` : ''}
        </div>
      </section>`;
  }

  $app.innerHTML = `
    <header class="bar">
      <button class="icon-btn" id="home" aria-label="Sair da mesa">‹</button>
      <div class="players">${playersBar()}</div>
      ${local ? `<button class="icon-btn" id="names" aria-label="Trocar nomes">✎</button>` : `<button class="icon-btn" id="share" aria-label="Chamar pra mesa">↗</button>`}
    </header>
    ${offlineReal ? `<div class="banner">Reconectando…</div>` : ''}
    ${r.you === null ? `<div class="banner">Essa mesa já tem dois jogadores. Você tá só assistindo.</div>` : ''}
    ${inviteNeeded ? `
      <section class="invite">
        <p>Manda o link da mesa pra outra pessoa entrar. Depois é só abrir o mesmo link sempre que quiserem jogar.</p>
        <div class="invite-btns">
          <button class="btn primary" id="share2">Compartilhar link</button>
          <a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Bora jogar? Entra na minha mesa: ' + shareLink())}">WhatsApp</a>
        </div>
        <p class="code">Código: <b>${esc(r.code)}</b></p>
      </section>` : ''}
    ${body}
    ${r.you !== null && !local ? `<nav class="emojis" aria-label="Mandar reação">
      <button class="chat-btn" id="chatbtn" aria-label="Abrir conversa">💬${state.unread ? `<span class="badge">${state.unread}</span>` : ''}</button>
      ${EMOJIS.map((e) => `<button data-e="${e}">${e}</button>`).join('')}</nav>` : ''}
  `;

  document.getElementById('home').onclick = goHome;
  const shareBtn = document.getElementById('share');
  if (shareBtn) shareBtn.onclick = share;
  const namesBtn = document.getElementById('names');
  if (namesBtn) namesBtn.onclick = () => { state.local.editing = true; renderLocalSetup(); };
  const chatBtn = document.getElementById('chatbtn');
  if (chatBtn) chatBtn.onclick = openChat;
  const s2 = document.getElementById('share2');
  if (s2) s2.onclick = share;
  $app.querySelectorAll('.emojis button[data-e]').forEach((b) => (b.onclick = () => send({ t: 'emoji', e: b.dataset.e })));
  $app.querySelectorAll('.game-card').forEach((b) => (b.onclick = () => send({ t: 'newGame', game: b.dataset.game })));

  if (G) {
    const sw = document.getElementById('switch');
    sw.onclick = () => {
      if (r.view.winner === null && bothIn() && (local || r.view.last || r.view.history?.length) && !confirm('Largar essa partida e escolher outro jogo?')) return;
      send({ t: 'leaveGame' });
    };
    const again = document.getElementById('again');
    if (again) again.onclick = () => send({ t: 'newGame', game: G.id });
    const rs = document.getElementById('resign');
    if (rs) rs.onclick = () => confirm('Desistir dessa partida?') && send({ t: 'resign' });
    drawBoard();
  }
}

function drawBoard() {
  const r = state.room;
  const el = document.getElementById('board');
  if (!el) return;
  const L = state.local;
  if (L && GAMES[r.game].local === 'cover' && r.view.winner === null && L.covering) {
    const who = esc(pname(localActor()));
    el.innerHTML = `<div class="cover">
      <span class="cover-chip p${localActor()}"></span>
      <p>Passa o celular pra <b>${who}</b>.<br>Só ${who} pode ver a próxima tela.</p>
      <button class="btn primary big" id="reveal">Sou ${who}, mostrar</button></div>`;
    document.getElementById('status').innerHTML = `Vez de ${who}`;
    document.getElementById('note').innerHTML = '';
    document.getElementById('reveal').onclick = () => { L.covering = false; L.shown = localActor(); saveLocal(); refreshLocal(); };
    return;
  }
  const ctx = {
    view: r.view,
    you: r.you,
    round: r.round,
    isMyTurn: isMyTurn() && (!!state.local || state.status === 'open'),
    bothIn: bothIn(),
    name: pname,
    label,
    send: (move) => send({ t: 'move', move }),
    rerender: drawBoard,
    local: !!L,
  };
  const extra = RENDERERS[r.game](el, ctx) || {};
  document.getElementById('status').innerHTML = statusText(extra);
  document.getElementById('note').innerHTML = extra.note || '';
  // jogo escondido no mesmo celular: depois da jogada, a pessoa vê o resultado e passa o celular
  if (L && GAMES[r.game].local === 'cover' && r.view.winner === null && r.you !== localActor()) {
    const who = esc(pname(localActor()));
    const b = document.createElement('button');
    b.className = 'btn primary big pass-btn';
    b.textContent = `Pronto, passar pra ${pname(localActor())}`;
    b.onclick = () => { L.covering = true; saveLocal(); refreshLocal(); };
    el.appendChild(b);
    document.getElementById('status').innerHTML = `Agora é a vez de ${who}`;
  }
}

// ---------- jogar no mesmo celular ----------
function saveLocal() {
  const { editing, ...keep } = state.local;
  store.set('local', keep);
}

function localActor() {
  const L = state.local;
  if (!L || !L.game) return 0;
  const G = GAMES[L.game];
  const s = L.state;
  if (s.winner !== null) return L.shown ?? 0;
  if (G.simultaneous || G.id === 'naval') {
    const a = [0, 1].find((x) => G.moves(s, x).length);
    return a ?? L.shown ?? 0;
  }
  return s.turn ?? L.shown ?? 0;
}

function localViewer() {
  const L = state.local;
  if (!L.game) return 0;
  if (GAMES[L.game].local !== 'cover') return localActor();
  return L.shown ?? localActor();
}

function refreshLocal() {
  const L = state.local;
  const G = L.game && GAMES[L.game];
  const you = localViewer();
  state.room = {
    code: null, you, round: L.round, first: L.first, game: L.game, scores: L.scores,
    players: L.names.map((n) => ({ name: n, online: false })),
    view: G ? G.view(L.state, you) : null,
  };
  const turnKey = `${L.round}-${localActor()}-${L.covering}`;
  if (turnKey !== state.lastLocalKey && navigator.vibrate && L.game) navigator.vibrate(30);
  state.lastLocalKey = turnKey;
  render();
}

function localAct(msg) {
  const L = state.local;
  if (msg.t === 'newGame') {
    const G = GAMES[msg.game];
    if (!G || !G.local) return toast('Esse jogo precisa de dois celulares');
    L.game = G.id;
    L.first = L.nextFirst;
    L.nextFirst = 1 - L.nextFirst;
    L.state = G.init(L.first);
    L.round++;
    L.recorded = false;
    L.shown = null;
    L.covering = G.local === 'cover';
  } else if (msg.t === 'leaveGame') {
    L.game = null;
    L.state = null;
  } else if (msg.t === 'move') {
    const G = GAMES[L.game];
    const r = G.move(L.state, localActor(), msg.move);
    if (r.error) return toast(r.error);
    if (G.local === 'cover') L.shown = localViewer();
    L.state = r.state;
    const w = L.state.winner;
    if (w !== null && !L.recorded) {
      L.recorded = true;
      const sc = (L.scores[L.game] ||= [0, 0, 0]);
      if (w === 'draw') sc[2]++;
      else sc[w]++;
    }
  } else return;
  saveLocal();
  refreshLocal();
}

function startLocal() {
  state.pollGen++;
  state.code = null;
  state.local = store.get('local') || { names: null, game: null, state: null, scores: {}, first: 0, nextFirst: 0, round: 0 };
  history.replaceState(null, '', '?aqui=1' + (PERFIL ? '&perfil=' + PERFIL : ''));
  if (state.local.names) refreshLocal();
  else render();
}

function renderLocalSetup() {
  const L = state.local;
  const [a, b] = L.names || [store.get('name') || '', ''];
  document.body.dataset.me = '';
  $app.innerHTML = `
    <main class="home">
      <div class="hero" aria-hidden="true"><span class="chip c0"></span><span class="chip c1"></span></div>
      <h1 class="small">Os dois no mesmo celular</h1>
      <p class="lead">Vocês jogam passando o celular. Nos jogos com segredo, aparece uma tela pra passar o celular sem espiar.</p>
      <form id="lf">
        <label class="field">Jogador 1 <input id="n1" maxlength="20" required value="${esc(a)}" /></label>
        <label class="field">Jogador 2 <input id="n2" maxlength="20" required value="${esc(b)}" placeholder="Nome da outra pessoa" /></label>
        <button class="btn primary big">${L.names ? 'Salvar nomes' : 'Começar'}</button>
      </form>
      <button class="btn ghost" id="lback">Voltar</button>
    </main>`;
  document.getElementById(a ? 'n2' : 'n1').focus();
  document.getElementById('lback').onclick = () => (L.names ? (L.editing = false, refreshLocal()) : goHome());
  document.getElementById('lf').onsubmit = (e) => {
    e.preventDefault();
    const n1 = document.getElementById('n1').value.trim(), n2 = document.getElementById('n2').value.trim();
    if (!n1 || !n2) return;
    L.names = [n1.slice(0, 20), n2.slice(0, 20)];
    L.editing = false;
    saveLocal();
    refreshLocal();
  };
}

// ---------- conversa ----------
const $chat = document.getElementById('chat');
$chat.innerHTML = `
  <div class="chat-head"><b>Conversa</b><button class="icon-btn small" id="chatclose" aria-label="Fechar conversa">✕</button></div>
  <ol class="chat-list" id="chatlist"></ol>
  <form class="chat-form" id="chatform">
    <input id="chat-input" maxlength="300" autocomplete="off" placeholder="Escreve aqui" />
    <button class="btn primary" aria-label="Enviar">Enviar</button>
  </form>`;
document.getElementById('chatclose').onclick = () => { state.chatOpen = false; render(); };
document.getElementById('chatform').onsubmit = (e) => {
  e.preventDefault();
  const inp = document.getElementById('chat-input');
  const text = inp.value.trim();
  if (!text) return;
  send({ t: 'chat', text });
  inp.value = '';
  inp.focus();
};

function openChat() {
  state.chatOpen = true;
  state.unread = 0;
  render();
  const list = document.getElementById('chatlist');
  list.scrollTop = list.scrollHeight;
  document.getElementById('chat-input').focus({ preventScroll: true });
}

const hhmm = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

function updateChat(chat) {
  store.set('chat_' + state.code, chat.slice(-40));
  const list = document.getElementById('chatlist');
  const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  const you = me();
  list.innerHTML = chat.length
    ? chat.map((m) => `<li class="msg ${m.seat === you ? 'mine' : ''} p${m.seat}">
        <span class="bubble">${esc(m.text)}</span><small>${m.seat === you ? '' : esc(pname(m.seat)) + ' · '}${hhmm(m.at)}</small></li>`).join('')
    : '<li class="chat-empty">Nada por aqui ainda. Manda um oi.</li>';
  if (atBottom || state.chatSeen === null) list.scrollTop = list.scrollHeight;
  const lastId = chat.length ? chat[chat.length - 1].id : '';
  if (state.chatSeen === null) { state.chatSeen = lastId; return; }
  if (lastId === state.chatSeen) return;
  const idx = chat.findIndex((m) => m.id === state.chatSeen);
  const fresh = chat.slice(idx + 1).filter((m) => m.seat !== you);
  state.chatSeen = lastId;
  if (!fresh.length) return;
  if (state.chatOpen && document.visibilityState === 'visible') return;
  state.unread += fresh.length;
  const m = fresh[fresh.length - 1];
  toast(`${pname(m.seat)}: ${m.text.slice(0, 60)}`);
  if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
}

// ---------- início ----------
const params = new URLSearchParams(location.search);
const fromUrl = params.get('mesa');
if (params.get('aqui')) startLocal();
else if (fromUrl && /^[a-z0-9-]{3,32}$/i.test(fromUrl)) {
  state.code = fromUrl.toLowerCase();
  if (store.get('name')) connect();
  else render();
} else render();
