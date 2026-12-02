/* =====================================================================
 * Trapdoor Blitz
 * =====================================================================
 *
 * FIREBASE SETUP (about 5 minutes, full steps in README.md):
 *   1. https://console.firebase.google.com → Add project.
 *   2. Build → Realtime Database → Create database (any region).
 *   3. Project settings → General → Your apps → Web app (</>) → Register.
 *   4. Copy the config values it shows into FIREBASE_CONFIG below.
 *      `databaseURL` is required (it's on the Realtime Database page).
 *   5. Paste the security rules from README.md into Realtime Database → Rules.
 *
 * Until the placeholders below are replaced the game runs in LOCAL TEST
 * MODE: rooms work between two tabs of the same browser, no network.
 * You can also force local mode on a configured build with ?local=1.
 * ===================================================================== */
var FIREBASE_CONFIG = {
  apiKey: "AIzaSyBBA3tORcLMZere37C_jHx6KfLlXuNgk2w",
  authDomain: "fun-blitz.firebaseapp.com",
  databaseURL: "https://fun-blitz-default-rtdb.firebaseio.com",
  projectId: "fun-blitz",
  storageBucket: "fun-blitz.firebasestorage.app",
  messagingSenderId: "155043024065",
  appId: "1:155043024065:web:d8593c902d034e433ed840",
  measurementId: "G-FPHZ6HL5KC"
};
 
(function () {
  'use strict';
 
  var L = window.TrapdoorLogic;
  var START_COUNTDOWN_MS = 3000;  // "3, 2, 1" before a match / after a pause
  var RESOLVE_GRACE_MS = 400;     // host waits this long past the deadline for late writes
  var ROOM_TTL_MS = 6 * 60 * 60 * 1000;
 
  // ------------------------------------------------------------ boot
  var params = new URLSearchParams(location.search);
  var configured = !/YOUR_/.test(FIREBASE_CONFIG.apiKey + FIREBASE_CONFIG.databaseURL);
  var forceLocal = params.get('local') === '1';
  var useLocal = !configured || forceLocal;
  var net = useLocal ? new TrapdoorNet.LocalNet() : new TrapdoorNet.FirebaseNet(FIREBASE_CONFIG);
  var netReady = net.init().catch(function (e) {
    showError(e.message);
    throw e;
  });
 
  // Show any unexpected script error on screen instead of failing silently.
  window.addEventListener('error', function (e) {
    var el = document.getElementById('home-error');
    if (el && e && e.message) el.textContent = 'Error: ' + e.message;
  });
  window.addEventListener('unhandledrejection', function (e) {
    var el = document.getElementById('home-error');
    var m = e && e.reason && (e.reason.message || String(e.reason));
    if (el && m) el.textContent = 'Error: ' + m;
  });
 
  // Firebase queues writes forever while offline, which looks like "nothing
  // happens". Tell the player if we can't reach the database.
  var dbConnected = useLocal;
  if (!useLocal) {
    netReady.then(function () {
      net.onConnectionChange(function (c) { dbConnected = c; });
      setTimeout(function () {
        if (!dbConnected && !roomCode) {
          showError('Can\u2019t reach the Firebase database. Check databaseURL in app.js, and turn off ad/tracker blockers (e.g. Brave Shields) for this site.');
        }
      }, 6000);
    }).catch(function () {});
  }
 
  function withTimeout(p, ms) {
    return Promise.race([p, new Promise(function (_, rej) {
      setTimeout(function () {
        rej(new Error(dbConnected
          ? 'The database didn\u2019t answer. Check that the security rules from README.md are published.'
          : 'Can\u2019t reach the Firebase database. Check databaseURL in app.js, and turn off ad/tracker blockers (e.g. Brave Shields) for this site.'));
      }, ms);
    })]);
  }
 
  // One id per tab (sessionStorage), so a reload keeps your seat and two tabs
  // are two different players.
  var myId = sessionStorage.getItem('tb-id');
  if (!myId) {
    myId = 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    sessionStorage.setItem('tb-id', myId);
  }
 
  // ------------------------------------------------------------ state
  var roomCode = null;
  var room = null;
  var unsubRoom = null;
  var hostTimer = { key: null, t: null };
  var migrateTimer = null;
 
  var sel = { round: 0, claim: null, trap: null };
  var mode = 'claim';
  var shownRound = 0;          // board drawn for this round number
  var shownReveal = 0;         // reveal animation played for this round number
  var shownMatch = null;       // matchId whose result sounds already played
  var lastTick = null;
  var displayedScores = {};    // what the HUD currently shows
 
  // ------------------------------------------------------------ dom
  var $ = function (id) { return document.getElementById(id); };
  var els = {
    name: $('input-name'), code: $('input-code'), homeError: $('home-error'),
    modeNote: $('mode-note'),
    lobbyCode: $('lobby-code'), copyHint: $('copy-hint'), playerList: $('player-list'),
    ready: $('btn-ready'), lobbyHint: $('lobby-hint'),
    board: $('board'), status: $('status-line'), countdown: $('overlay-countdown'),
    timer: $('hud-timer'), fill: $('timer-fill'), round: $('hud-round'),
    meName: $('hud-me-name'), meScore: $('hud-me-score'),
    oppName: $('hud-opp-name'), oppScore: $('hud-opp-score'),
    modeClaim: $('mode-claim'), modeTrap: $('mode-trap'),
    modeClaimVal: $('mode-claim-val'), modeTrapVal: $('mode-trap-val'),
    banner: $('banner'), toast: $('toast'), app: $('app')
  };
 
  function show(screen) {
    document.querySelectorAll('.screen').forEach(function (s) {
      s.classList.toggle('active', s.id === 'screen-' + screen);
    });
  }
 
  function showError(msg) { els.homeError.textContent = msg || ''; }
 
  var toastTimer = null;
  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.hidden = true; }, 2400);
  }
 
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
 
  // ------------------------------------------------------------ audio
  // Everything is synthesized with the Web Audio API; no files.
  var Sound = (function () {
    var ctx = null;
    function get() {
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    // iOS only allows audio after a user gesture: prime on first touch.
    function unlock() {
      var c = get();
      if (!c) return;
      var b = c.createBuffer(1, 1, 22050);
      var s = c.createBufferSource();
      s.buffer = b; s.connect(c.destination); s.start(0);
    }
    ['pointerdown', 'touchend', 'keydown'].forEach(function (ev) {
      window.addEventListener(ev, unlock, { passive: true });
    });
 
    function tone(type, f0, f1, dur, vol, delay) {
      var c = get(); if (!c) return;
      var t = c.currentTime + (delay || 0);
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination);
      o.start(t); o.stop(t + dur + 0.05);
    }
 
    function explosion() {
      var c = get(); if (!c) return;
      var t = c.currentTime;
      var len = Math.floor(c.sampleRate * 0.9);
      var buf = c.createBuffer(1, len, c.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
      var src = c.createBufferSource();
      src.buffer = buf;
      var lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2400, t);
      lp.frequency.exponentialRampToValueAtTime(90, t + 0.8);
      var g = c.createGain();
      g.gain.setValueAtTime(0.9, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
      src.connect(lp); lp.connect(g); g.connect(c.destination);
      src.start(t);
      tone('sine', 140, 38, 0.55, 0.8);           // sub thump
      tone('sawtooth', 220, 55, 0.4, 0.18, 0.02); // angry buzz
      tone('square', 110, 70, 0.3, 0.08, 0.1);
    }
 
    return {
      tap: function (kind) { tone('triangle', kind === 'trap' ? 330 : 660, kind === 'trap' ? 220 : 880, 0.08, 0.12); },
      tick: function (last) { tone('square', last ? 1320 : 990, null, 0.06, 0.06); },
      lock: function () { tone('sine', 520, 260, 0.15, 0.15); },
      score: function () { tone('triangle', 660, null, 0.1, 0.15); tone('triangle', 990, null, 0.16, 0.15, 0.08); },
      clash: function () { tone('square', 300, 600, 0.12, 0.12); tone('square', 600, 300, 0.12, 0.12, 0.1); },
      explosion: explosion,
      go: function () { tone('sawtooth', 440, 880, 0.18, 0.12); },
      win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone('triangle', f, null, 0.25, 0.18, i * 0.12); }); },
      lose: function () { [392, 330, 262, 196].forEach(function (f, i) { tone('sawtooth', f, null, 0.28, 0.1, i * 0.16); }); }
    };
  })();
 
  // ------------------------------------------------------------ helpers
  function now() { return net.serverNow(); }
 
  function seatIds(r) {
    var ps = (r && r.players) || {};
    return Object.keys(ps).sort(function (a, b) {
      return (ps[a].seat || 0) - (ps[b].seat || 0) || (ps[a].joinedAt || 0) - (ps[b].joinedAt || 0);
    });
  }
  function oppId(r) {
    return seatIds(r).filter(function (id) { return id !== myId; })[0] || null;
  }
  function playerName(r, id) {
    return (id && r.players && r.players[id] && r.players[id].name) || 'Opponent';
  }
  function allOnline(r) {
    var ids = seatIds(r);
    return ids.length === 2 && ids.every(function (id) { return r.players[id].online; });
  }
  function getName() {
    var n = els.name.value.trim().replace(/\s+/g, ' ').slice(0, 14);
    return n;
  }
  function blankStats() { return { sprung: 0, hit: 0, clash: 0 }; }
 
  // ------------------------------------------------------------ home
  els.name.value = localStorage.getItem('tb-name') || '';
  var urlRoom = L.normalizeRoomCode(params.get('room'));
  if (urlRoom) {
    els.code.value = urlRoom;
    $('btn-join').classList.replace('secondary', 'primary');
    $('btn-create').classList.replace('primary', 'ghost');
    $('btn-join').textContent = 'Join ' + urlRoom;
  }
  if (useLocal) {
    els.modeNote.innerHTML = configured
      ? '<b>Local test mode</b> (?local=1): rooms work between tabs of this browser only.'
      : '<b>Local test mode</b>: Firebase isn’t configured yet, so rooms work between tabs of this browser only. See README.';
  }
 
  els.code.addEventListener('input', function () {
    var v = L.normalizeRoomCode(els.code.value);
    if (v !== els.code.value) els.code.value = v;
  });
  els.code.addEventListener('keydown', function (e) { if (e.key === 'Enter') joinRoom(); });
  els.name.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') (urlRoom ? joinRoom : createRoom)();
  });
 
  $('btn-create').addEventListener('click', function () { createRoom(); });
  $('btn-join').addEventListener('click', function () { joinRoom(); });
 
  function requireName() {
    var n = getName();
    if (!n) { showError('Enter a display name first.'); els.name.focus(); return null; }
    localStorage.setItem('tb-name', n);
    return n;
  }
 
  function busy(on) {
    $('btn-create').disabled = on;
    $('btn-join').disabled = on;
  }
 
  function createRoom() {
    var name = requireName();
    if (!name) return;
    showError('');
    busy(true);
    netReady.then(function () {
      var attempt = 0;
      function tryCode() {
        attempt++;
        var code = L.generateRoomCode();
        var t = now();
        return net.transaction('rooms/' + code, function (cur) {
          if (cur && cur.createdAt && t - cur.createdAt < ROOM_TTL_MS) return; // taken
          var players = {};
          players[myId] = { name: name, ready: false, online: true, seat: 0, joinedAt: t };
          return { code: code, hostId: myId, createdAt: t, status: 'lobby', players: players };
        }).then(function (res) {
          if (res.committed) return code;
          if (attempt >= 8) throw new Error('Could not find a free room code. Try again.');
          return tryCode();
        });
      }
      return withTimeout(tryCode(), 10000);
    }).then(function (code) {
      return net.remove('moves/' + code).then(function () { enterRoom(code); });
    }).catch(function (e) {
      showError(friendly(e));
    }).then(function () { busy(false); });
  }
 
  function joinRoom() {
    var name = requireName();
    if (!name) return;
    var code = L.normalizeRoomCode(els.code.value);
    if (code.length !== 4) { showError('Room codes are 4 characters.'); els.code.focus(); return; }
    showError('');
    busy(true);
    var full = false;
    netReady.then(function () {
      return withTimeout(net.get('rooms/' + code), 10000);
    }).then(function (existing) {
      if (!existing || !existing.players) throw new Error('Room ' + code + ' not found.');
      // Keep a listener open so the transaction runs against fresh data.
      var warm = net.on('rooms/' + code, function () {});
      return net.transaction('rooms/' + code + '/players', function (ps) {
        ps = ps || {};
        var t = now();
        if (ps[myId]) {
          ps[myId].name = name;
          ps[myId].online = true;
          return ps;
        }
        var ids = Object.keys(ps);
        if (ids.length >= 2) { full = true; return; }
        var taken = ids.map(function (id) { return ps[id].seat; });
        ps[myId] = { name: name, ready: false, online: true, seat: taken.indexOf(0) === -1 ? 0 : 1, joinedAt: t };
        full = false;
        return ps;
      }).then(function (res) {
        warm();
        if (!res.committed) throw new Error(full ? 'Room ' + code + ' is full.' : 'Could not join room.');
        enterRoom(code);
      });
    }).catch(function (e) {
      showError(friendly(e));
    }).then(function () { busy(false); });
  }
 
  function friendly(e) {
    var m = (e && e.message) || String(e);
    if (/permission/i.test(m)) return 'Database refused the request. Check the security rules in README.md.';
    return m;
  }
 
  // ------------------------------------------------------------ room lifecycle
  function enterRoom(code) {
    roomCode = code;
    room = null;
    shownRound = 0; shownReveal = 0; shownMatch = null;
    var url = new URL(location.href);
    url.searchParams.set('room', code);
    history.replaceState(null, '', url.toString());
 
    var onlinePath = 'rooms/' + code + '/players/' + myId + '/online';
    net.onDisconnectSet(onlinePath, false);
    net.onConnectionChange(function (connected) {
      if (connected && roomCode === code) {
        net.onDisconnectSet(onlinePath, false);
        net.set(onlinePath, true);
      }
    });
 
    show('lobby');
    els.lobbyCode.textContent = code;
    if (unsubRoom) unsubRoom();
    unsubRoom = net.on('rooms/' + code, onRoom);
  }
 
  function leaveRoom() {
    var code = roomCode;
    var r = room;
    teardown();
    if (!code) return;
    net.cancelOnDisconnect('rooms/' + code + '/players/' + myId + '/online');
    var others = r ? seatIds(r).filter(function (id) { return id !== myId; }) : [];
    var anyoneLeft = others.some(function (id) { return r.players[id].online; });
    if (!anyoneLeft) {
      net.remove('rooms/' + code);
      net.remove('moves/' + code);
    } else if (r && r.status === 'lobby') {
      net.remove('rooms/' + code + '/players/' + myId);
    } else {
      net.set('rooms/' + code + '/players/' + myId + '/online', false);
    }
  }
 
  function teardown() {
    if (unsubRoom) unsubRoom();
    unsubRoom = null;
    clearTimeout(hostTimer.t);
    hostTimer = { key: null, t: null };
    clearTimeout(migrateTimer); migrateTimer = null;
    roomCode = null;
    room = null;
    var url = new URL(location.href);
    url.searchParams.delete('room');
    history.replaceState(null, '', url.toString());
    urlRoom = '';
    $('btn-join').textContent = 'Join Room';
    $('btn-join').classList.replace('primary', 'secondary');
    $('btn-create').classList.replace('ghost', 'primary');
    els.code.value = '';
    els.banner.hidden = true;
    show('home');
  }
 
  $('btn-leave-lobby').addEventListener('click', leaveRoom);
  $('btn-leave-result').addEventListener('click', leaveRoom);
 
  function onRoom(r) {
    if (!roomCode) return;
    if (!r) { teardown(); toast('Room closed.'); return; }
    if (!r.players || !r.players[myId]) { teardown(); toast('You left the room.'); return; }
    room = r;
 
    if (r.hostId === myId) hostTick(r);
    else watchHost(r);
 
    if (r.status === 'lobby') renderLobby(r);
    else if (r.status === 'playing') renderGame(r);
    else if (r.status === 'over') renderResult(r);
  }
 
  // If the host drops, the other player takes over the timers.
  function watchHost(r) {
    var host = r.players[r.hostId];
    var hostGone = !host || !host.online;
    if (!hostGone) { clearTimeout(migrateTimer); migrateTimer = null; return; }
    if (migrateTimer) return;
    migrateTimer = setTimeout(function () {
      migrateTimer = null;
      if (!roomCode) return;
      net.transaction('rooms/' + roomCode, function (cur) {
        if (!cur) return;
        var h = cur.players && cur.players[cur.hostId];
        if (h && h.online) return;
        if (!cur.players || !cur.players[myId]) return;
        cur.hostId = myId;
        return cur;
      });
    }, r.status === 'lobby' ? 300 : 2500);
  }
 
  // ------------------------------------------------------------ host authority
  // Only the host decides when rounds start, resolve and advance. Every
  // deadline is stored as server time, so all clients render the same clock.
  function schedule(key, at, fn) {
    if (hostTimer.key === key) return;
    clearTimeout(hostTimer.t);
    hostTimer = { key: key, t: setTimeout(function () { hostTimer.key = null; fn(); }, Math.max(0, at - now())) };
  }
 
  function hostTick(r) {
    clearTimeout(migrateTimer); migrateTimer = null;
    var ids = seatIds(r);
    if (r.status === 'lobby') {
      if (ids.length === 2 && allOnline(r) && ids.every(function (id) { return r.players[id].ready; })) {
        schedule('start', now() + 600, startMatch);
      } else if (hostTimer.key === 'start') {
        clearTimeout(hostTimer.t); hostTimer.key = null;
      }
      return;
    }
    if (r.status === 'over') {
      if (r.rematch && ids.length === 2) schedule('rematch-' + r.rematch + r.matchId, now(), startMatch);
      return;
    }
    var rd = r.round;
    if (!rd) return;
    if (rd.phase === 'choose') schedule('resolve-' + rd.n, rd.deadline + RESOLVE_GRACE_MS, function () { resolve(rd.n); });
    else if (rd.phase === 'reveal') schedule('advance-' + rd.n, rd.revealEnd, function () { advance(rd.n); });
    else if (rd.phase === 'paused' && allOnline(r)) schedule('resume-' + rd.n, now() + 500, function () { advance(rd.n); });
  }
 
  function newRound(n, lead) {
    var t = now();
    return { n: n, phase: 'choose', values: L.generateBoard(), startAt: t + lead, deadline: t + lead + L.ROUND_MS };
  }
 
  function startMatch() {
    var code = roomCode;
    if (!code) return;
    net.remove('moves/' + code).then(function () {
      return net.transaction('rooms/' + code, function (cur) {
        if (!cur || !cur.players) return;
        var ids = seatIds(cur);
        if (ids.length !== 2) return;
        var ok = (cur.status === 'lobby' && ids.every(function (id) { return cur.players[id].ready; })) ||
                 (cur.status === 'over' && cur.rematch);
        if (!ok) return;
        cur.status = 'playing';
        cur.matchId = now();
        cur.scores = {}; cur.stats = {};
        ids.forEach(function (id) { cur.scores[id] = 0; cur.stats[id] = blankStats(); });
        cur.round = newRound(1, START_COUNTDOWN_MS);
        cur.winner = null;
        cur.rematch = null;
        return cur;
      });
    });
  }
 
  function resolve(n) {
    var code = roomCode;
    if (!code) return;
    net.get('moves/' + code + '/r' + n).then(function (moves) {
      return net.transaction('rooms/' + code, function (cur) {
        if (!cur || cur.status !== 'playing' || !cur.round) return;
        if (cur.round.n !== n || cur.round.phase !== 'choose') return;
        var ids = seatIds(cur);
        var out = L.resolveRound(cur.round.values, ids, moves || {});
        cur.scores = cur.scores || {};
        cur.stats = cur.stats || {};
        ids.forEach(function (id) {
          var p = out.perPlayer[id];
          var st = cur.stats[id] || blankStats();
          cur.scores[id] = (cur.scores[id] || 0) + p.delta;
          if (p.trapped) st.sprung++;
          if (p.outcome === 'trapped') st.hit++;
          if (p.outcome === 'clash') st.clash++;
          cur.stats[id] = st;
        });
        cur.round.phase = 'reveal';
        cur.round.result = out.perPlayer;
        cur.round.revealEnd = now() + L.REVEAL_MS;
        cur.winner = L.checkWinner(cur.scores) || null;
        return cur;
      });
    });
  }
 
  function advance(n) {
    var code = roomCode;
    if (!code) return;
    net.transaction('rooms/' + code, function (cur) {
      if (!cur || cur.status !== 'playing' || !cur.round || cur.round.n !== n) return;
      if (cur.round.phase !== 'reveal' && cur.round.phase !== 'paused') return;
      if (cur.winner) {
        cur.status = 'over';
        cur.endedAt = now();
        return cur;
      }
      if (!allOnline(cur)) {
        if (cur.round.phase === 'paused') return;
        cur.round.phase = 'paused';
        return cur;
      }
      cur.round = newRound(n + 1, cur.round.phase === 'paused' ? START_COUNTDOWN_MS : 0);
      return cur;
    }).then(function () {
      net.remove('moves/' + code + '/r' + n);
    });
  }
 
  // ------------------------------------------------------------ lobby
  function renderLobby(r) {
    show('lobby');
    els.lobbyCode.textContent = r.code || roomCode;
    var ids = seatIds(r);
    var html = '';
    ids.forEach(function (id) {
      var p = r.players[id];
      var mine = id === myId;
      var tag = !p.online ? '<span class="tag off">Offline</span>'
        : p.ready ? '<span class="tag ready">Ready</span>'
        : '<span class="tag">Not ready</span>';
      html += '<li class="' + (mine ? 'me' : 'opp') + '"><span class="avatar">' + esc((p.name || '?')[0].toUpperCase()) +
        '</span><span class="pname">' + esc(p.name) + (mine ? ' (you)' : '') + (id === r.hostId ? ' ★' : '') +
        '</span>' + tag + '</li>';
    });
    if (ids.length < 2) html += '<li class="empty">Waiting for player 2…</li>';
    els.playerList.innerHTML = html;
 
    var me = r.players[myId];
    els.ready.textContent = me.ready ? 'Ready ✓ (tap to cancel)' : "I'm Ready";
    els.ready.classList.toggle('is-ready', !!me.ready);
 
    var opp = oppId(r);
    var hint;
    if (!opp) hint = 'Share the invite link. The match starts when both players are ready.';
    else if (!r.players[opp].online) hint = playerName(r, opp) + ' went offline…';
    else if (me.ready && r.players[opp].ready) hint = 'Both ready. Starting…';
    else if (me.ready) hint = 'Waiting for ' + playerName(r, opp) + ' to ready up…';
    else hint = 'Tap Ready when you’re set.';
    els.lobbyHint.textContent = hint;
  }
 
  els.ready.addEventListener('click', function () {
    if (!room || !roomCode) return;
    var me = room.players[myId];
    net.set('rooms/' + roomCode + '/players/' + myId + '/ready', !me.ready);
  });
 
  $('btn-copy').addEventListener('click', function () {
    var url = new URL(location.origin + location.pathname);
    url.searchParams.set('room', roomCode);
    if (forceLocal) url.searchParams.set('local', '1');
    copyText(url.toString()).then(function (ok) {
      els.copyHint.textContent = ok ? 'Invite link copied!' : url.toString();
      setTimeout(function () { els.copyHint.innerHTML = '&nbsp;'; }, ok ? 2200 : 8000);
    });
  });
 
  function copyText(text) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0'; ta.style.fontSize = '16px';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      return ok;
    }
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallback(); });
    }
    return Promise.resolve(fallback());
  }
 
  // ------------------------------------------------------------ game
  function buildBoard(values) {
    var html = '';
    for (var i = 0; i < L.TILE_COUNT; i++) {
      html += '<button class="tile" role="gridcell" data-i="' + i + '" data-v="' + values[i] +
        '" style="--i:' + i + '" aria-label="Tile worth ' + values[i] + '"><span class="val">+' + values[i] + '</span></button>';
    }
    els.board.innerHTML = html;
    els.board.classList.remove('fresh');
    void els.board.offsetWidth;
    els.board.classList.add('fresh');
  }
 
  function tileEl(i) { return els.board.children[i]; }
 
  function paintSelection() {
    var tiles = els.board.children;
    for (var i = 0; i < tiles.length; i++) {
      tiles[i].classList.toggle('my-claim', sel.claim === i);
      tiles[i].classList.toggle('my-trap', sel.trap === i);
    }
    var vals = room && room.round ? room.round.values : [];
    els.modeClaimVal.textContent = sel.claim === null ? '—' : '+' + vals[sel.claim];
    els.modeTrapVal.textContent = sel.trap === null ? '—' : '✓';
    setMode(mode);
  }
 
  function setMode(m) {
    mode = m;
    els.modeClaim.classList.toggle('active', m === 'claim');
    els.modeTrap.classList.toggle('active', m === 'trap');
    els.modeClaim.setAttribute('aria-pressed', m === 'claim');
    els.modeTrap.setAttribute('aria-pressed', m === 'trap');
    if (!isLocked()) {
      els.status.className = 'status-line ' + m;
      if (sel.claim !== null && sel.trap !== null) {
        els.status.textContent = 'Set! Change your mind until 0';
      } else {
        els.status.textContent = m === 'claim' ? 'Tap a tile to CLAIM' : 'Tap a different tile to TRAP';
      }
    }
  }
 
  els.modeClaim.addEventListener('click', function () { setMode('claim'); });
  els.modeTrap.addEventListener('click', function () { setMode('trap'); });
 
  function isLocked() {
    if (!room || room.status !== 'playing' || !room.round) return true;
    var rd = room.round;
    var t = now();
    return rd.phase !== 'choose' || t < rd.startAt || t >= rd.deadline;
  }
 
  els.board.addEventListener('click', function (e) {
    var tile = e.target.closest('.tile');
    if (!tile || isLocked()) return;
    var i = +tile.dataset.i;
    if (mode === 'claim') {
      if (sel.claim === i) sel.claim = null;
      else {
        if (sel.trap === i) sel.trap = null;
        sel.claim = i;
        if (sel.trap === null) mode = 'trap';
      }
      Sound.tap('claim');
    } else {
      if (sel.trap === i) sel.trap = null;
      else {
        if (sel.claim === i) sel.claim = null;
        sel.trap = i;
        if (sel.claim === null) mode = 'claim';
      }
      Sound.tap('trap');
    }
    if (navigator.vibrate) navigator.vibrate(8);
    paintSelection();
    sendMove();
  });
 
  function sendMove() {
    if (!roomCode || !room || !room.round) return;
    var path = 'moves/' + roomCode + '/r' + room.round.n + '/' + myId;
    if (sel.claim === null && sel.trap === null) net.remove(path);
    else net.set(path, { claim: sel.claim, trap: sel.trap });
  }
 
  function setScores(r, ids, adjust) {
    var me = myId, opp = ids.filter(function (id) { return id !== myId; })[0];
    [[me, els.meScore], [opp, els.oppScore]].forEach(function (pair) {
      var id = pair[0], el = pair[1];
      var v = ((r.scores && r.scores[id]) || 0) - ((adjust && adjust[id]) || 0);
      var prev = displayedScores[id];
      if (prev !== v) {
        el.textContent = v;
        if (prev !== undefined) {
          el.classList.remove('bump', 'drop');
          void el.offsetWidth;
          el.classList.add(v > prev ? 'bump' : 'drop');
        }
        displayedScores[id] = v;
      }
    });
  }
 
  function renderGame(r) {
    show('game');
    var ids = seatIds(r);
    var opp = oppId(r);
    var rd = r.round;
    els.meName.textContent = playerName(r, myId);
    els.oppName.textContent = playerName(r, opp);
    els.round.textContent = 'Round ' + rd.n;
 
    if (r.matchId !== shownMatch) {
      shownMatch = r.matchId;
      displayedScores = {};
      shownRound = 0; shownReveal = 0;
    }
 
    if (shownRound !== rd.n) {
      shownRound = rd.n;
      sel = { round: rd.n, claim: null, trap: null };
      mode = 'claim';
      lastTick = null;
      buildBoard(rd.values);
      els.board.classList.remove('locked');
      paintSelection();
    }
 
    var oppOnline = opp && r.players[opp].online;
    if (rd.phase === 'paused' || !oppOnline) {
      els.banner.hidden = false;
      els.banner.textContent = playerName(r, opp) + ' disconnected. Waiting for them to come back…';
    } else {
      els.banner.hidden = true;
    }
 
    if (rd.phase === 'reveal' && shownReveal !== rd.n) {
      shownReveal = rd.n;
      playReveal(r, ids, opp);
    } else if (rd.phase !== 'reveal') {
      setScores(r, ids);
    }
  }
 
  function playReveal(r, ids, opp) {
    var rd = r.round;
    var res = rd.result || {};
    var mine = res[myId] || {};
    var theirs = res[opp] || {};
    var mClaim = mine.claim == null ? null : mine.claim;
    var mTrap = mine.trap == null ? null : mine.trap;
    var oClaim = theirs.claim == null ? null : theirs.claim;
    var oTrap = theirs.trap == null ? null : theirs.trap;
 
    // Hold the old scores for a beat, then count them in with the effects.
    var adjust = {};
    adjust[myId] = mine.delta || 0;
    adjust[opp] = theirs.delta || 0;
    setScores(r, ids, adjust);
 
    sel.claim = mClaim; sel.trap = mTrap;
    els.board.classList.add('locked');
    paintSelection();
    els.status.className = 'status-line locked';
    els.status.textContent = 'Reveal!';
 
    function mark(i, who, text) {
      if (i === null) return;
      var t = tileEl(i);
      var m = document.createElement('span');
      m.className = 'mark ' + who;
      m.textContent = text;
      t.appendChild(m);
    }
    if (oClaim !== null) tileEl(oClaim).classList.add('opp-claim');
    if (oTrap !== null) tileEl(oTrap).classList.add('opp-trap');
    mark(mClaim, 'me', 'YOU');
    mark(mTrap, 'me', 'YOU');
    mark(oClaim, 'opp', 'OPP');
    mark(oTrap, 'opp', 'OPP');
 
    setTimeout(function () {
      if (!room || room.round.n !== rd.n) return;
      var boom = false, clash = false, scored = false;
      function outcome(p, claim) {
        if (claim === null) return;
        var t = tileEl(claim);
        if (p.outcome === 'clash') {
          clash = true;
        } else if (p.outcome === 'trapped') {
          boom = true;
          t.classList.add('boom');
          floatText(t, '−3', 'minus');
        } else if (p.outcome === 'claim') {
          scored = true;
          t.classList.add('scored');
          floatText(t, '+' + p.delta, 'plus');
        }
      }
      outcome(mine, mClaim);
      outcome(theirs, oClaim);
      if (clash) {
        var b = document.createElement('span');
        b.className = 'badge-clash';
        b.textContent = 'CLASH!';
        tileEl(mClaim).appendChild(b);
        Sound.clash();
      }
      if (boom) {
        els.app.classList.remove('shake');
        document.body.classList.remove('flash');
        void els.app.offsetWidth;
        els.app.classList.add('shake');
        document.body.classList.add('flash');
        setTimeout(function () { els.app.classList.remove('shake'); document.body.classList.remove('flash'); }, 650);
        Sound.explosion();
        if (navigator.vibrate) navigator.vibrate([60, 40, 120]);
      } else if (scored && !clash) {
        Sound.score();
      }
      setScores(room, ids);
      els.status.textContent = summary(mine, theirs, playerName(r, opp));
    }, 500);
  }
 
  function summary(me, them, oppName) {
    if (me.outcome === 'clash') return 'CLASH! Nobody scores';
    function part(who, p) {
      if (p.outcome === 'trapped') return who + ' hit a trap −3';
      if (p.outcome === 'claim') return who + ' +' + p.delta;
      return who + ' no claim';
    }
    return part('You', me) + ' · ' + part(oppName, them);
  }
 
  function floatText(tile, text, cls) {
    var f = document.createElement('span');
    f.className = 'float ' + cls;
    f.textContent = text;
    tile.appendChild(f);
    setTimeout(function () { f.remove(); }, 1500);
  }
 
  // Animation loop: timer bar, countdown overlay, local lock, ticks.
  function frame() {
    requestAnimationFrame(frame);
    if (!room || room.status !== 'playing' || !room.round) return;
    var rd = room.round;
    var t = now();
    var fill = 1, label = '', cls = '';
 
    if (rd.phase === 'choose') {
      if (t < rd.startAt) {
        var c = Math.ceil((rd.startAt - t) / 1000);
        if (els.countdown.hidden || els.countdown.dataset.c !== String(c)) {
          els.countdown.hidden = false;
          els.countdown.dataset.c = c;
          els.countdown.innerHTML = '<span class="pop">' + c + '</span>';
          Sound.tick(false);
        }
        els.board.classList.add('locked');
        label = (L.ROUND_MS / 1000).toFixed(1);
      } else {
        if (!els.countdown.hidden) {
          els.countdown.hidden = true;
          Sound.go();
        }
        var left = rd.deadline - t;
        if (left > 0) {
          els.board.classList.remove('locked');
          fill = left / L.ROUND_MS;
          label = (left / 1000).toFixed(1);
          cls = left < 2000 ? 'danger' : left < 3500 ? 'warn' : '';
          var sec = Math.ceil(left / 1000);
          if (sec <= 3 && lastTick !== sec) { lastTick = sec; Sound.tick(sec === 1); }
        } else {
          fill = 0;
          label = '0.0';
          cls = 'danger';
          if (!els.board.classList.contains('locked')) {
            els.board.classList.add('locked');
            els.status.className = 'status-line locked';
            els.status.textContent = 'Locked in! Revealing…';
            Sound.lock();
          }
        }
      }
    } else if (rd.phase === 'reveal') {
      els.countdown.hidden = true;
      var r = Math.max(0, rd.revealEnd - t);
      fill = r / L.REVEAL_MS;
      label = '0.0';
      cls = 'reveal';
    } else {
      els.countdown.hidden = true;
      fill = 0; label = '--';
    }
    els.fill.style.transform = 'scaleX(' + Math.max(0, Math.min(1, fill)).toFixed(4) + ')';
    els.fill.className = 'timer-fill ' + cls;
    els.timer.textContent = label;
    els.timer.classList.toggle('urgent', cls === 'danger' && rd.phase === 'choose' && label !== '0.0');
  }
  requestAnimationFrame(frame);
 
  // ------------------------------------------------------------ result
  function renderResult(r) {
    show('result');
    els.countdown.hidden = true;
    var opp = oppId(r);
    var win = r.winner === myId;
    var title = $('result-title');
    title.textContent = win ? 'VICTORY' : 'DEFEAT';
    title.className = 'result-title ' + (win ? 'win' : 'lose');
    $('result-eyebrow').textContent = win ? 'You outsmarted ' + playerName(r, opp) : playerName(r, opp) + ' takes it';
    $('res-me-name').textContent = playerName(r, myId);
    $('res-opp-name').textContent = playerName(r, opp);
    $('res-me-score').textContent = (r.scores && r.scores[myId]) || 0;
    $('res-opp-score').textContent = (r.scores && r.scores[opp]) || 0;
    var st = (r.stats && r.stats[myId]) || blankStats();
    $('stat-traps').textContent = st.sprung || 0;
    $('stat-hit').textContent = st.hit || 0;
    $('stat-clash').textContent = st.clash || 0;
    $('stat-rounds').textContent = r.round ? r.round.n : 0;
 
    var rb = $('btn-rematch');
    var oppHere = opp && r.players[opp].online;
    rb.disabled = !oppHere || !!r.rematch;
    rb.textContent = !oppHere ? 'Opponent left' : r.rematch ? 'Starting…' : 'Rematch';
 
    var key = 'end-' + r.matchId;
    if (shownMatch !== key) {
      shownMatch = key;
      (win ? Sound.win : Sound.lose)();
    }
  }
 
  $('btn-rematch').addEventListener('click', function () {
    if (!roomCode) return;
    $('btn-rematch').disabled = true;
    net.set('rooms/' + roomCode + '/rematch', myId);
  });
 
  // ------------------------------------------------------------ how to play
  var modal = $('modal-help');
  $('btn-help').addEventListener('click', function () { modal.hidden = false; });
  modal.addEventListener('click', function (e) {
    if (e.target.hasAttribute('data-close')) modal.hidden = true;
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') modal.hidden = true; });
 
  // ------------------------------------------------------------ mobile hardening
  // touch-action: manipulation (CSS) removes double-tap zoom; these stop
  // pinch-zoom gestures on iOS Safari, which ignores user-scalable=no.
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (ev) {
    document.addEventListener(ev, function (e) { e.preventDefault(); }, { passive: false });
  });
  document.addEventListener('dblclick', function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener('touchmove', function (e) {
    if (e.touches.length > 1) e.preventDefault();
  }, { passive: false });
 
  // ------------------------------------------------------------ resume a room after reload
  // If this tab was already seated in the room in the URL, drop straight back in.
  if (urlRoom && els.name.value) {
    netReady.then(function () {
      return net.get('rooms/' + urlRoom + '/players/' + myId);
    }).then(function (p) {
      if (p) enterRoom(urlRoom);
    }).catch(function () {});
  }
 
  // Exposed for automated tests only.
  window.__tb = { net: net, get room() { return room; }, get myId() { return myId; }, get sel() { return sel; } };
})();
 