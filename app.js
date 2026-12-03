/* =====================================================================
 * Trapdoor Blitz: Castle Edition (v3.2.0)
 * =====================================================================
 *
 * FIREBASE SETUP (full steps in README.md):
 *   1. https://console.firebase.google.com → Add project.
 *   2. Build → Realtime Database → Create database (any region).
 *   3. Project settings → General → Your apps → Web app (</>) → Register.
 *   4. Copy the config values it shows into FIREBASE_CONFIG below.
 *      `databaseURL` is required (it's on the Realtime Database page).
 *   5. Paste the security rules from README.md into Realtime Database → Rules.
 *
 * With YOUR_ placeholders the game runs in LOCAL TEST MODE (two tabs of the
 * same browser). You can also force local mode with ?local=1.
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
 
  var APP_VERSION = '3.2.0';
  var L = window.TrapdoorLogic;
  var N = window.TrapdoorNet;
  // index.html's startup check names the missing file; just stop here.
  if (!L || !N) return;
  window.__tbBooted = APP_VERSION;
 
  var START_COUNTDOWN_MS = 3000;  // "3, 2, 1" before a match / after a pause
  var NEW_HALL_LEAD_MS = 1700;    // extra beat to show "A new hall opens!"
  var RESOLVE_GRACE_MS = 400;     // host waits this long past the deadline for late writes
  var FALL_AT_MS = 2000;          // when used doors collapse during the reveal
  var VOTE_MS = 12000;            // time to vote for a mode
  var NEXT_GAME_MS = 5000;        // pause between games of a Best of 3
  var LONG_PRESS_MS = 380;        // press and hold a door to trap it
  var ROOM_TTL_MS = 6 * 60 * 60 * 1000;
  var EMOTES = [['👑', 'Huzzah!'], ['😂', 'Ha ha!'], ['😱', 'Mercy!'], ['🔥', 'Feel my wrath!'], ['🤝', 'Well fought!']];
  var BOT_NAMES = ['Sir Botsworth', 'Lady Gearwyn', 'Sir Clank', 'Dame Cogsley', 'Sir Rivet'];
  var CARD_ICON = { shield: '🛡️', scout: '👁️', double: '☠️', rush: '✨' };
  var NEAR_WIN = 5;               // "close to victory" glow when this near the target
  var MODE_ICON = { classic: '⚔️', quick: '⚡', sudden: '💀', bo3: '🏆', chaos: '🌀', marathon: '🏃' };
 
  function diag(kind, msg) { if (window.TB_DIAG) window.TB_DIAG.add(kind, msg); }
  function alarm(title, msg) { if (window.TB_ALERT) window.TB_ALERT(title, msg); }
 
  // ------------------------------------------------------------ boot
  var params = new URLSearchParams(location.search);
  var configured = !/YOUR_/.test(FIREBASE_CONFIG.apiKey + FIREBASE_CONFIG.databaseURL);
  var forceLocal = params.get('local') === '1';
  var useLocal = !configured || forceLocal;
  // mainNet: online rooms. soloNet: games against the computer, which run
  // entirely in this browser (no internet needed).
  var mainNet = useLocal ? new N.LocalNet() : new N.FirebaseNet(FIREBASE_CONFIG);
  var soloNet = useLocal ? mainNet : null;
  var net = mainNet;
  diag('boot', 'app ' + APP_VERSION + ', mode ' + mainNet.mode + ', db ' + FIREBASE_CONFIG.databaseURL +
       ', firebase sdk ' + (typeof firebase !== 'undefined' ? firebase.SDK_VERSION : 'missing'));
  var mainReady;
  try { mainReady = mainNet.init(); } catch (e) { mainReady = Promise.reject(e); }
  mainReady = mainReady.then(function () { diag('net', 'init ok'); }, function (e) {
    diag('net', 'init failed: ' + (e && e.message));
    showError(e.message, true);
    alarm('Database setup failed', e.message);
    throw e;
  });
  mainReady.catch(function () {});
  var netReady = mainReady;
 
  function getSoloNet() {
    if (!soloNet) { soloNet = new N.LocalNet(); soloNet.init(); }
    return soloNet;
  }
  function useNet(solo) {
    net = solo ? getSoloNet() : mainNet;
    netReady = solo ? Promise.resolve() : mainReady;
  }
 
  // Firebase queues writes forever while offline, which looks like "nothing
  // happens". Track the connection so we can say so.
  var dbConnected = useLocal;
  var everConnected = useLocal;
  mainReady.then(function () {
    mainNet.onConnectionChange(function (c) {
      dbConnected = c;
      if (c) everConnected = true;
      diag('net', c ? 'connected to database' : 'not connected to database');
    });
    if (!useLocal) {
      setTimeout(function () {
        if (!everConnected) {
          var m = 'Can’t reach the Firebase database after 8 seconds. In Brave, tap the lion icon and turn Shields off for this site, then reload. You can still Play vs Computer.';
          diag('net', 'never connected after 8s');
          if (!roomCode) showError(m, true);
        }
      }, 8000);
    }
  }).catch(function () {});
 
  window.TB_EXTRA_REPORT = function () {
    return 'mode=' + mainNet.mode + ' connected=' + dbConnected + ' everConnected=' + everConnected +
      ' room=' + roomCode + ' solo=' + (net !== mainNet) + ' db=' + FIREBASE_CONFIG.databaseURL +
      ' sdk=' + (typeof firebase !== 'undefined' ? firebase.SDK_VERSION : 'missing') +
      ' screen=' + innerWidth + 'x' + innerHeight;
  };
 
  function withTimeout(p, ms, what) {
    return Promise.race([p, new Promise(function (_, rej) {
      setTimeout(function () {
        rej(new Error(!dbConnected
          ? 'Can’t reach the Firebase database (' + what + ' timed out). In Brave, turn Shields off for this site and reload.'
          : 'The database didn’t answer (' + what + ' timed out). Check that the security rules from README.md are published.'));
      }, ms);
    })]);
  }
 
  // One id per tab (sessionStorage), so a reload keeps your seat and two tabs
  // are two different players.
  var myId = null;
  try { myId = sessionStorage.getItem('tb-id'); } catch (e) {}
  if (!myId) {
    myId = 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    try { sessionStorage.setItem('tb-id', myId); } catch (e) {}
  }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
 
  // ------------------------------------------------------------ progression (saved in this browser)
  var profile = (function () {
    var p = {};
    try { p = JSON.parse(store('tb-profile') || '{}') || {}; } catch (e) { p = {}; }
    return { wins: p.wins || 0, games: p.games || 0, color: p.color || 'azure', crest: p.crest || 'cross', seen: p.seen || {},
             deeds: p.deeds || {}, botLevel: p.botLevel || 'normal', quest: p.quest || null, coached: !!p.coached };
  })();
  function saveProfile() { store('tb-profile', JSON.stringify(profile)); }
  function deedCount() { return Object.keys(profile.deeds).length; }
  function unlocked(item) { return profile.wins >= (item.wins || 0) && deedCount() >= (item.deeds || 0); }
  function lockText(item) { return item.deeds ? '🔒 ' + item.deeds + ' deeds' : '🔒 ' + item.wins + ' wins'; }
  function deedById(id) { return L.DEEDS.filter(function (d) { return d.id === id; })[0]; }

  /** Record deeds; returns the ones that are new. Tells the player about crests they unlock. */
  function earnDeeds(list, quiet) {
    var before = deedCount();
    var fresh = list.filter(function (id) { return deedById(id) && !profile.deeds[id]; });
    if (!fresh.length) return [];
    fresh.forEach(function (id) { profile.deeds[id] = Date.now(); });
    saveProfile();
    var crests = L.CRESTS.filter(function (c) { return c.deeds && c.deeds > before && c.deeds <= deedCount(); });
    var d = deedById(fresh[0]);
    if (quiet) return fresh;
    toast('🏅 Deed done: ' + d.icon + ' ' + d.name + (fresh.length > 1 ? ' (+' + (fresh.length - 1) + ' more)' : '') +
      (crests.length ? ' · New crest: ' + crests[0].name + '!' : ''));
    Sound.card();
    return fresh;
  }
  function colorHex(id) { for (var i = 0; i < L.COLORS.length; i++) if (L.COLORS[i].id === id) return L.COLORS[i].hex; return L.COLORS[0].hex; }
 
  /** Heraldic shield as inline SVG: color fill, sheen, gold rim and crest. */
  function shieldSVG(hex, crest, cls) {
    var c = crest && crest !== 'plain' ? '<use href="#c-' + crest + '" x="6.5" y="5.5" width="11" height="11" fill="url(#g-gold)"/>' : '';
    return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-shield" fill="' + hex + '"/>' +
      '<use href="#i-shield" fill="url(#g-sheen)"/>' + c +
      '<use href="#i-shield" fill="none" stroke="url(#g-gold)" stroke-width="1.1"/></svg>';
  }
 
  // ------------------------------------------------------------ state
  var roomCode = null;
  var room = null;
  var unsubRoom = null;
  var hostTimer = { key: null, t: null };
  var botTimers = {};
  var migrateTimer = null;
 
  var sel = { round: 0, claim: null, trap: null, trap2: null, card: null };
  var mode = 'claim';
  var shownRound = 0;          // board drawn for this round number
  var shownHall = null;        // hall (board) currently built
  var shownReveal = 0;         // reveal animation played for this round number
  var shownMatch = null;       // matchId whose result effects already played
  var hudKey = '';             // which players the HUD was built for
  var lastTick = null;
  var displayedScores = {};    // what the HUD currently shows
  var seenEmote = {};
  var revealTimers = [];
  var myCardsBefore = null;
  var voteSpinIdx = -1;
  var recorded = {};           // matchIds already counted in the profile
  var botMem = {};             // host only: what the computer knights learned about the humans
  var matchTrack = { id: null, worstGap: 0, nearSeen: {} };  // per-match notes for deeds and the HUD
 
  // ------------------------------------------------------------ dom
  var $ = function (id) { return document.getElementById(id); };
  var els = {
    name: $('input-name'), code: $('input-code'), homeError: $('home-error'), busyNote: $('busy-note'),
    modeNote: $('mode-note'),
    lobbyCode: $('lobby-code'), copyHint: $('copy-hint'), playerList: $('player-list'), seatCount: $('seat-count'),
    ready: $('btn-ready'), addBot: $('btn-add-bot'), lobbyHint: $('lobby-hint'), lobbyCrowns: $('lobby-crowns'),
    modeGrid: $('mode-grid'), voteFill: $('vote-fill'), voteBanner: $('vote-banner'), voteSub: $('vote-sub'),
    board: $('board'), boardFrame: $('board-frame'), status: $('status-line'), countdown: $('overlay-countdown'), hall: $('hall-banner'),
    timer: $('hud-timer'), fill: $('timer-fill'), round: $('hud-round'), target: $('hud-target'), players: $('hud-players'),
    modeClaim: $('mode-claim'), modeTrap: $('mode-trap'),
    modeClaimVal: $('mode-claim-val'), modeTrapVal: $('mode-trap-val'),
    cards: $('cards'), emotes: $('emotes'), emoteToggle: $('emote-toggle'),
    banner: $('banner'), toast: $('toast'), app: $('app')
  };
  $('build-tag').textContent = 'v' + APP_VERSION + (useLocal ? ' · local' : '');
 
  // Keep the phone screen awake while a battle is on.
  var wakeLock = null;
  function keepAwake(on) {
    if (!('wakeLock' in navigator)) return;
    if (on && !wakeLock) {
      navigator.wakeLock.request('screen').then(function (l) {
        wakeLock = l;
        l.addEventListener('release', function () { if (wakeLock === l) wakeLock = null; });
      }).catch(function () {});
    } else if (!on && wakeLock) { wakeLock.release().catch(function () {}); wakeLock = null; }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && document.body.getAttribute('data-screen') !== 'home') keepAwake(true);
  });

  function show(screen) {
    if (document.body.getAttribute('data-screen') === screen) return;
    keepAwake(screen !== 'home');
    document.body.setAttribute('data-screen', screen);
    document.querySelectorAll('.screen').forEach(function (s) {
      s.classList.toggle('active', s.id === 'screen-' + screen);
    });
  }
  show('home');
 
  function showError(msg, offerCheck) {
    els.homeError.textContent = msg || '';
    if (msg && offerCheck) {
      var b = document.createElement('button');
      b.className = 'diag-link';
      b.textContent = 'Run connection check';
      b.addEventListener('click', openDiag);
      els.homeError.appendChild(document.createTextNode(' '));
      els.homeError.appendChild(b);
    }
  }
 
  var toastTimer = null;
  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.hidden = true; }, 2600);
  }
 
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
 
  // ------------------------------------------------------------ audio
  // Everything is synthesized with the Web Audio API; no sound files.
  var Sound = (function () {
    var ctx = null, master = null;
    var muted = store('tb-muted') === '1';
    function get() {
      if (muted) return null;
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { ctx = new AC(); } catch (e) { return null; }
        var comp = ctx.createDynamicsCompressor();
        master = ctx.createGain();
        master.gain.value = 0.9;
        master.connect(comp); comp.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    // iOS only allows audio after a user gesture: prime on first touch.
    function unlock() {
      var c = get();
      if (!c) return;
      var s = c.createBufferSource();
      s.buffer = c.createBuffer(1, 1, 22050); s.connect(master); s.start(0);
    }
    ['pointerdown', 'touchend', 'keydown'].forEach(function (ev) {
      window.addEventListener(ev, unlock, { passive: true });
    });
 
    function tone(type, f0, f1, dur, vol, delay, lp) {
      var c = get(); if (!c) return;
      var t = c.currentTime + (delay || 0);
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      var out = g;
      if (lp) { var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; g.connect(f); out = f; }
      o.connect(g); out.connect(master);
      o.start(t); o.stop(t + dur + 0.05);
    }
    function noise(dur, vol, f0, f1, delay, type) {
      var c = get(); if (!c) return;
      var t = c.currentTime + (delay || 0);
      var len = Math.floor(c.sampleRate * dur);
      var buf = c.createBuffer(1, len, c.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
      var src = c.createBufferSource(); src.buffer = buf;
      var f = c.createBiquadFilter(); f.type = type || 'lowpass';
      f.frequency.setValueAtTime(f0, t);
      if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      var g = c.createGain(); g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t);
    }
    // lute-like pluck
    function pluck(f, vol, delay) {
      tone('triangle', f, null, 0.45, vol || 0.16, delay, 2400);
      tone('sine', f * 2, null, 0.25, (vol || 0.16) * 0.35, delay);
    }
    function bell(f, vol, delay) {
      tone('sine', f, null, 0.7, vol, delay);
      tone('sine', f * 2.76, null, 0.35, vol * 0.4, delay);
      tone('sine', f * 5.4, null, 0.18, vol * 0.2, delay);
    }
    function horn(notes, step, vol) {
      notes.forEach(function (f, i) {
        tone('sawtooth', f, null, step * 1.25, vol, i * step, 1300);
        tone('sawtooth', f * 1.005, null, step * 1.25, vol * 0.6, i * step, 900);
      });
    }
 
    return {
      get muted() { return muted; },
      toggle: function () {
        muted = !muted; store('tb-muted', muted ? '1' : '0');
        if (muted && ctx) ctx.suspend(); else if (ctx) ctx.resume();
        return muted;
      },
      tap: function (kind) { kind === 'trap' ? pluck(294, 0.18) : pluck(587, 0.16); },
      tick: function (last) {
        tone('sine', last ? 180 : 130, 55, 0.18, 0.5);
        noise(0.06, 0.25, 1800, 400, 0, 'bandpass');
      },
      lock: function () { tone('square', 140, 70, 0.12, 0.12, 0, 800); noise(0.12, 0.3, 900, 200); },
      score: function (big) {
        bell(1320, 0.12); bell(1760, 0.1, 0.09);
        if (big) { bell(2093, 0.1, 0.18); bell(2637, 0.08, 0.26); }
      },
      clash: function () {
        noise(0.3, 0.45, 5000, 2500, 0, 'bandpass');
        tone('sine', 1510, null, 0.6, 0.12); tone('sine', 2230, null, 0.45, 0.08); tone('square', 3100, null, 0.12, 0.04);
      },
      explosion: function () {
        tone('sine', 120, 35, 0.6, 0.85);
        noise(0.9, 0.8, 1800, 80);
        tone('sawtooth', 95, 45, 0.5, 0.12, 0.04, 500); // creaking hinge
      },
      collapse: function () { noise(0.6, 0.3, 500, 80, 0); tone('sine', 70, 40, 0.4, 0.3, 0.05); },
      go: function () { horn([392, 587], 0.16, 0.09); },
      hall: function () { horn([196, 262, 294], 0.22, 0.08); },
      emote: function () { pluck(880, 0.1); pluck(1175, 0.08, 0.07); },
      win: function () { horn([523, 523, 659, 784, 1047], 0.14, 0.09); bell(2093, 0.08, 0.75); },
      card: function () { pluck(784, 0.12); pluck(988, 0.12, 0.08); pluck(1319, 0.12, 0.16); },
      chest: function () { bell(1047, 0.12); bell(1319, 0.11, 0.08); bell(1568, 0.1, 0.16); bell(2093, 0.1, 0.24); bell(2637, 0.08, 0.34); },
      cursed: function () { tone('sawtooth', 220, 110, 0.7, 0.1, 0, 700); tone('sawtooth', 233, 104, 0.7, 0.08, 0.02, 700); noise(0.5, 0.25, 700, 120); },
      shield: function () { tone('sine', 660, 990, 0.25, 0.12); bell(1760, 0.08, 0.05); },
      scout: function () { tone('sine', 520, 1040, 0.3, 0.1); tone('sine', 780, 1560, 0.3, 0.06, 0.05); },
      near: function () { tone('sine', 98, 60, 0.18, 0.22); tone('sine', 98, 60, 0.18, 0.18, 0.26); },
      spin: function () { tone('triangle', 900, null, 0.05, 0.08); },
      press: function () { tone('sine', 200, 420, 0.32, 0.06); },
      lose: function () { [392, 349, 311, 262].forEach(function (f, i) { tone('triangle', f, null, 0.45, 0.13, i * 0.22, 1500); }); }
    };
  })();
 
  var soundBtn = $('btn-sound');
  soundBtn.textContent = Sound.muted ? '🔇' : '🔊';
  soundBtn.addEventListener('click', function () { soundBtn.textContent = Sound.toggle() ? '🔇' : '🔊'; });
 
  // ------------------------------------------------------------ particles
  // One canvas for torch embers and bursts (gold coins, fire, steel sparks,
  // dust, confetti). Capped pixel ratio and particle counts keep phones smooth.
  var FX = (function () {
    var cv = $('fx');
    var ctx = cv && cv.getContext && cv.getContext('2d');
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var W = 0, H = 0, dpr = 1;
    var parts = [];
    var embers = [];
    var emberTarget = 0;
    var MAX_PARTS = 260;
    function rand(a, b) { return b === undefined ? Math.random() * a : a + Math.random() * (b - a); }
    function resize() {
      if (!ctx) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = innerWidth; H = innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      emberTarget = reduce ? 0 : Math.round(Math.max(14, Math.min(38, W * H / 15000)));
    }
    function spawnEmber(e, init) {
      var side = Math.random() < 0.5;
      e.x = side ? rand(0, W * 0.3) : rand(W * 0.7, W);
      if (Math.random() < 0.3) e.x = rand(W);
      e.y = init ? rand(H) : H + 10;
      e.vy = -rand(14, 46); e.vx = rand(-6, 6);
      e.r = rand(0.7, 2.1); e.life = 0; e.max = rand(5, 10); e.ph = rand(6.28);
      return e;
    }
    function burst(x, y, kind, n) {
      if (!ctx) return;
      var i, p;
      n = Math.min(n || 24, MAX_PARTS - parts.length);
      if (reduce) n = Math.min(n, 8);
      for (i = 0; i < n; i++) {
        var a = rand(Math.PI * 2), s;
        p = { x: x, y: y, life: 0, rot: rand(6.28), vr: rand(-10, 10), g: 0, drag: 0.98 };
        if (kind === 'gold') {
          s = rand(120, 340); a = rand(-Math.PI * 0.95, -Math.PI * 0.05);
          p.shape = 'coin'; p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s; p.g = 700; p.max = rand(0.8, 1.3); p.size = rand(3.5, 6.5);
        } else if (kind === 'spark') {
          s = rand(60, 220);
          p.shape = 'spark'; p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s; p.g = 200; p.max = rand(0.35, 0.7); p.size = rand(1.2, 2.2);
          p.color = 'rgba(255,225,140,'; p.drag = 0.94;
        } else if (kind === 'fire') {
          s = rand(80, 380);
          p.shape = i % 3 ? 'spark' : 'ember'; p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s - 80; p.g = 350; p.max = rand(0.5, 1.1);
          p.size = rand(1.6, 3.4); p.color = i % 2 ? 'rgba(255,140,40,' : 'rgba(255,70,30,';
        } else if (kind === 'ember') {
          s = rand(40, 160);
          p.shape = 'spark'; p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s - 40; p.g = 250; p.max = rand(0.3, 0.6);
          p.size = rand(1.2, 2.2); p.color = 'rgba(255,110,50,'; p.drag = 0.94;
        } else if (kind === 'curse') {
          s = rand(40, 240);
          p.shape = i % 3 ? 'spark' : 'ember'; p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s - 60; p.g = -40; p.max = rand(0.6, 1.2);
          p.size = rand(1.4, 3); p.color = i % 2 ? 'rgba(190,90,255,' : 'rgba(90,255,150,'; p.drag = 0.95;
        } else if (kind === 'smoke') {
          s = rand(10, 50);
          p.shape = 'smoke'; p.vx = Math.cos(a) * s; p.vy = -rand(20, 60); p.max = rand(0.9, 1.6); p.size = rand(8, 16); p.drag = 0.96;
        } else if (kind === 'steel') {
          s = rand(150, 480);
          p.shape = 'spark'; p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s; p.g = 500; p.max = rand(0.3, 0.65); p.size = rand(1.2, 2.4);
          p.color = i % 2 ? 'rgba(220,235,255,' : 'rgba(255,240,190,'; p.drag = 0.95;
        } else if (kind === 'dust') {
          s = rand(15, 70);
          p.shape = 'dust'; p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s * 0.4 + 20; p.g = 160; p.max = rand(0.6, 1.1); p.size = rand(1.2, 3);
          p.color = Math.random() < 0.5 ? '#6b5440' : '#3e3026';
        } else if (kind === 'confetti') {
          p.x = rand(W); p.y = rand(-H * 0.4, -10);
          p.shape = 'confetti'; p.vx = rand(-40, 40); p.vy = rand(60, 160); p.g = 40; p.max = rand(3, 5); p.size = rand(5, 9);
          p.color = ['#e8c25a', '#fff1b8', '#a3242a', '#2f5fa8', '#7b2d8e'][i % 5]; p.drag = 0.995;
        }
        parts.push(p);
      }
    }
    var last = 0, slow = 0;
    function loop(ts) {
      requestAnimationFrame(loop);
      if (!ctx || document.hidden) { last = ts; return; }
      var dt = Math.min(0.05, (ts - (last || ts)) / 1000);
      last = ts;
      // Drop ambient embers on slow devices.
      if (dt > 0.034) { if (++slow > 40 && emberTarget > 6) { emberTarget = Math.round(emberTarget * 0.6); slow = 0; } } else slow = Math.max(0, slow - 1);
      while (embers.length < emberTarget) embers.push(spawnEmber({}, true));
      if (embers.length > emberTarget) embers.length = emberTarget;
      if (!embers.length && !parts.length) { ctx.clearRect(0, 0, W, H); return; }
      ctx.clearRect(0, 0, W, H);
 
      var i, e, p, k, a;
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < embers.length; i++) {
        e = embers[i];
        e.life += dt;
        if (e.life > e.max || e.y < -10) { spawnEmber(e, false); continue; }
        e.ph += dt * 2.2;
        e.x += (e.vx + Math.sin(e.ph) * 10) * dt; e.y += e.vy * dt;
        a = Math.min(1, e.life * 2) * (1 - e.life / e.max);
        ctx.fillStyle = 'rgba(255,120,30,' + (a * 0.18).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 3.2, 0, 6.283); ctx.fill();
        ctx.fillStyle = 'rgba(255,200,110,' + (a * 0.9).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, 6.283); ctx.fill();
      }
      for (k = parts.length - 1; k >= 0; k--) {
        p = parts[k];
        p.life += dt;
        if (p.life >= p.max) { parts.splice(k, 1); continue; }
        p.vx *= p.drag; p.vy = p.vy * p.drag + p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        a = 1 - p.life / p.max;
        if (p.shape === 'spark') {
          ctx.strokeStyle = p.color + a.toFixed(3) + ')';
          ctx.lineWidth = p.size;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); ctx.stroke();
        } else if (p.shape === 'ember') {
          ctx.fillStyle = p.color + (a * 0.85).toFixed(3) + ')';
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.6 + a), 0, 6.283); ctx.fill();
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      for (k = 0; k < parts.length; k++) {
        p = parts[k];
        a = 1 - p.life / p.max;
        if (p.shape === 'coin') {
          var sx = Math.abs(Math.cos(p.rot)) * p.size + 0.6;
          ctx.fillStyle = Math.cos(p.rot) > 0 ? '#f2cf6a' : '#b8862a';
          ctx.globalAlpha = Math.min(1, a * 1.6);
          ctx.beginPath(); ctx.ellipse(p.x, p.y, sx, p.size, 0, 0, 6.283); ctx.fill();
          ctx.fillStyle = 'rgba(255,250,220,.8)';
          ctx.beginPath(); ctx.ellipse(p.x - sx * 0.3, p.y - p.size * 0.3, sx * 0.3, p.size * 0.3, 0, 0, 6.283); ctx.fill();
        } else if (p.shape === 'smoke') {
          ctx.globalAlpha = a * 0.35;
          ctx.fillStyle = '#2a2420';
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - a), 0, 6.283); ctx.fill();
        } else if (p.shape === 'dust') {
          ctx.globalAlpha = a;
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x, p.y, p.size, p.size);
        } else if (p.shape === 'confetti') {
          ctx.globalAlpha = Math.min(1, a * 3);
          ctx.fillStyle = p.color;
          ctx.save(); ctx.translate(p.x + Math.sin(p.rot) * 8, p.y); ctx.rotate(p.rot);
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, (p.size / 2) * Math.abs(Math.cos(p.rot * 1.3)) + 1);
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
    }
    if (ctx) {
      resize();
      window.addEventListener('resize', resize);
      requestAnimationFrame(loop);
    }
    function at(el) {
      var r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    return {
      burstAt: function (el, kind, n) { if (!el) return; var c = at(el); burst(c.x, c.y, kind, n); },
      burst: burst,
      confetti: function (n) { burst(0, 0, 'confetti', n || 120); }
    };
  })();
 
  // ------------------------------------------------------------ helpers
  function now() { return net.serverNow(); }
  function isSolo() { return net !== mainNet || !!(room && room.solo); }
 
  function seatIds(r) {
    var ps = (r && r.players) || {};
    return Object.keys(ps).sort(function (a, b) {
      return (ps[a].seat || 0) - (ps[b].seat || 0) || (ps[a].joinedAt || 0) - (ps[b].joinedAt || 0);
    });
  }
  /** Players still taking part (not walked away mid-match). */
  function activeIds(r) { return seatIds(r).filter(function (id) { return !r.players[id].left; }); }
  function humanIds(r) { return activeIds(r).filter(function (id) { return !r.players[id].bot; }); }
  function botIds(r) { return activeIds(r).filter(function (id) { return r.players[id].bot; }); }
  function others(r) { return activeIds(r).filter(function (id) { return id !== myId; }); }
  function playerName(r, id) { return (id && r.players && r.players[id] && r.players[id].name) || 'Knight'; }
  function shortName(r, id) { return id === myId ? 'You' : playerName(r, id).replace(/^(Sir|Lady|Dame|Lord) /, '').slice(0, 5); }
  function allOnline(r) {
    var ids = activeIds(r);
    return ids.length >= 2 && ids.every(function (id) { return r.players[id].bot || r.players[id].online; });
  }
  function modeOf(r) { return L.MODES[r && r.mode] || L.MODES.classic; }
  function getName() { return els.name.value.trim().replace(/\s+/g, ' ').slice(0, 14); }
  function blankStats() { return { sprung: 0, hit: 0, clash: 0, treasure: 0, best: 0, cursed: 0, haul: 0 }; }
  function usedOf(rd) { return (rd && typeof rd.used === 'string' && rd.used.length === rd.values.length) ? rd.used : L.freshUsed(rd.values.length); }
  function myCards(r) { return L.cardList(r && r.cards && r.cards[myId]); }
 
  /** Each player's banner color; a color already taken by an earlier seat falls to the next free one. */
  function looks(r) {
    var taken = {}, out = {};
    seatIds(r).forEach(function (id) {
      var p = r.players[id];
      var c = p.color;
      if (!c || taken[c] || !L.COLORS.some(function (x) { return x.id === c; })) {
        c = L.COLORS.filter(function (x) { return !taken[x.id]; })[0].id;
      }
      taken[c] = 1;
      out[id] = { hex: colorHex(c), crest: p.crest || 'plain' };
    });
    return out;
  }
 
  function myPlayerRecord(name, seat, t) {
    return { name: name, ready: false, online: true, seat: seat, joinedAt: t,
             color: profile.color, crest: profile.crest, title: L.titleFor(profile.wins) };
  }
 
  // ------------------------------------------------------------ home + armory
  els.name.value = store('tb-name') || '';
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
 
  function renderProfile() {
    var title = L.titleFor(profile.wins);
    $('pc-shield').innerHTML = shieldSVG(colorHex(profile.color), profile.crest);
    $('pc-title').textContent = title + (getName() ? ' ' + getName() : '');
    $('pc-sub').textContent = profile.wins + (profile.wins === 1 ? ' win' : ' wins') + ' · tap to change banner';
    $('armory-shield').innerHTML = shieldSVG(colorHex(profile.color), profile.crest);
    $('armory-rank').textContent = title;
    $('armory-stats').textContent = profile.wins + ' wins of ' + profile.games + ' matches';
    var next = L.TITLES.filter(function (t) { return t[0] > profile.wins; })[0];
    $('armory-next').textContent = next ? 'Next title: ' + next[1] + ' at ' + next[0] + ' wins' : 'Thou art King. Long may thou reign!';
    $('swatches').innerHTML = L.COLORS.map(function (c) {
      var open = unlocked(c);
      return '<button class="swatch' + (c.id === profile.color ? ' on' : '') + (open ? '' : ' locked') + '" data-color="' + c.id + '"' +
        (open ? '' : ' disabled') + ' style="--c:' + c.hex + '"><span class="dot"></span><small>' +
        (open ? c.name : lockText(c)) + '</small></button>';
    }).join('');
    $('crests').innerHTML = L.CRESTS.map(function (c) {
      var open = unlocked(c);
      return '<button class="swatch crest-opt' + (c.id === profile.crest ? ' on' : '') + (open ? '' : ' locked') + '" data-crest="' + c.id + '"' +
        (open ? '' : ' disabled') + '>' + shieldSVG(colorHex(profile.color), c.id) + '<small>' +
        (open ? c.name : lockText(c)) + '</small></button>';
    }).join('');
    $('deeds-count').textContent = deedCount() + '/' + L.DEEDS.length;
    $('deeds').innerHTML = L.DEEDS.map(function (d) {
      var got = !!profile.deeds[d.id];
      return '<li class="deed' + (got ? ' got' : '') + '"><span class="deed-ic">' + (got ? d.icon : '🔒') + '</span>' +
        '<span><b>' + esc(d.name) + '</b><small>' + esc(d.desc) + '</small></span></li>';
    }).join('');
  }
  renderProfile();
  renderQuest();
  els.name.addEventListener('input', renderProfile);
  $('btn-armory').addEventListener('click', function () { renderProfile(); $('modal-armory').hidden = false; });
  $('modal-armory').addEventListener('click', function (e) {
    var b = e.target.closest('.swatch');
    if (!b || b.disabled) return;
    if (b.dataset.color) profile.color = b.dataset.color;
    if (b.dataset.crest) profile.crest = b.dataset.crest;
    saveProfile();
    renderProfile();
    Sound.tap('claim');
  });
 
  els.code.addEventListener('input', function () {
    var v = L.normalizeRoomCode(els.code.value);
    if (v !== els.code.value) els.code.value = v;
  });
  els.code.addEventListener('keydown', function (e) { if (e.key === 'Enter') joinRoom(); });
  els.name.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { els.name.blur(); (urlRoom ? joinRoom : createRoom)(); }
  });
 
  $('btn-create').addEventListener('click', function () { diag('ui', 'Create Room tapped'); createRoom(false); });
  $('btn-solo').addEventListener('click', function () { diag('ui', 'Play vs Computer tapped'); createRoom(true); });
  $('btn-join').addEventListener('click', function () { diag('ui', 'Join Room tapped'); joinRoom(); });
 
  function requireName() {
    var n = getName();
    if (!n) { showError('Enter thy name first.'); els.name.focus(); return null; }
    store('tb-name', n);
    return n;
  }
 
  var busyTimer = null;
  function busy(on, btn) {
    ['btn-create', 'btn-join', 'btn-solo'].forEach(function (id) { $(id).disabled = on; $(id).classList.remove('working'); });
    clearTimeout(busyTimer);
    els.busyNote.textContent = '';
    if (on) {
      if (btn) btn.classList.add('working');
      busyTimer = setTimeout(function () { els.busyNote.textContent = 'Still knocking on the castle gates…'; }, 3000);
    }
  }
 
  function failed(what, e) {
    var m = friendly(e);
    diag(what, 'failed: ' + ((e && e.message) || e));
    showError(m, true);
    alarm(what + ' failed', m);
  }
 
  function createRoom(solo) {
    var name = requireName();
    if (!name) return;
    showError('');
    useNet(solo);
    busy(true, $(solo ? 'btn-solo' : 'btn-create'));
    diag('create', 'start' + (solo ? ' (solo)' : ''));
    netReady.then(function () {
      var attempt = 0;
      function tryCode() {
        attempt++;
        var code = L.generateRoomCode();
        var t = now();
        return net.transaction('rooms/' + code, function (cur) {
          if (cur && cur.createdAt && t - cur.createdAt < ROOM_TTL_MS) return; // taken
          var players = {};
          players[myId] = myPlayerRecord(name, 0, t);
          var nr = { code: code, hostId: myId, createdAt: t, status: 'lobby', players: players };
          nr.botLevel = profile.botLevel;
          if (solo) {
            nr.solo = true;
            var bid = 'bot' + Math.random().toString(36).slice(2, 7);
            players[bid] = botRecord(players, 1, t);
          }
          return nr;
        }).then(function (res) {
          diag('create', 'code ' + code + ' committed=' + res.committed);
          if (res.committed) return code;
          if (attempt >= 8) throw new Error('Could not find a free room code. Try again.');
          return tryCode();
        });
      }
      return withTimeout(tryCode(), 12000, 'creating the room');
    }).then(function (code) {
      return withTimeout(net.remove('moves/' + code), 8000, 'clearing old moves').then(function () { enterRoom(code); });
    }).then(function () {
      busy(false);
    }, function (e) {
      busy(false);
      useNet(false);
      failed(solo ? 'Play vs Computer' : 'Create Room', e);
    });
  }
 
  function joinRoom() {
    var name = requireName();
    if (!name) return;
    var code = L.normalizeRoomCode(els.code.value);
    if (code.length !== 4) { showError('Room codes are 4 characters.'); els.code.focus(); return; }
    showError('');
    useNet(false);
    busy(true, $('btn-join'));
    var why = '';
    netReady.then(function () {
      return withTimeout(net.get('rooms/' + code), 10000, 'finding the room');
    }).then(function (existing) {
      if (!existing || !existing.players) throw new Error('Room ' + code + ' not found.');
      var seated = !!existing.players[myId];
      if (!seated && existing.status !== 'lobby') throw new Error('Room ' + code + ' is already mid-battle. Wait for the next one.');
      var warm = net.on('rooms/' + code, function () {});
      return withTimeout(net.transaction('rooms/' + code + '/players', function (ps) {
        ps = ps || {};
        var t = now();
        if (ps[myId]) {
          ps[myId].name = name;
          ps[myId].online = true;
          ps[myId].left = null;
          return ps;
        }
        var ids = Object.keys(ps);
        if (ids.length >= L.MAX_PLAYERS) { why = 'Room ' + code + ' is full (4 knights).'; return; }
        var taken = ids.map(function (id) { return ps[id].seat; });
        var seat = 0;
        while (taken.indexOf(seat) !== -1) seat++;
        ps[myId] = myPlayerRecord(name, seat, t);
        why = '';
        return ps;
      }), 10000, 'joining the room').then(function (res) {
        warm();
        if (!res.committed) throw new Error(why || 'Could not join room.');
        enterRoom(code);
      }, function (e) { warm(); throw e; });
    }).then(function () {
      busy(false);
    }, function (e) {
      busy(false);
      var m = (e && e.message) || '';
      if (/not found|is full|mid-battle/.test(m)) { showError(m); diag('join', m); }
      else failed('Join Room', e);
    });
  }
 
  function friendly(e) {
    var m = (e && e.message) || String(e);
    if (/permission/i.test(m)) return 'The database refused the request (permission denied). Publish the security rules from README.md in Firebase → Realtime Database → Rules.';
    return m;
  }
 
  // ------------------------------------------------------------ room lifecycle
  function enterRoom(code) {
    roomCode = code;
    room = null;
    botMem = {};
    shownRound = 0; shownReveal = 0; shownMatch = null; shownHall = null; hudKey = '';
    seenEmote = {};
    var url = new URL(location.href);
    url.searchParams.set('room', code);
    if (net !== mainNet) url.searchParams.delete('room');
    history.replaceState(null, '', url.toString());
    diag('room', 'entered ' + code + (net !== mainNet ? ' (solo)' : ''));
 
    var onlinePath = 'rooms/' + code + '/players/' + myId + '/online';
    var myNet = net;
    myNet.onDisconnectSet(onlinePath, false);
    myNet.onConnectionChange(function (connected) {
      if (connected && roomCode === code && net === myNet) {
        myNet.onDisconnectSet(onlinePath, false);
        myNet.set(onlinePath, true);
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
    var n = net;
    teardown();
    if (!code) return;
    n.cancelOnDisconnect('rooms/' + code + '/players/' + myId + '/online');
    var humansLeft = r ? humanIds(r).filter(function (id) { return id !== myId && r.players[id].online; }) : [];
    if (!humansLeft.length) {
      n.remove('rooms/' + code);
      n.remove('moves/' + code);
    } else if (r && r.status === 'lobby') {
      n.remove('rooms/' + code + '/players/' + myId);
    } else {
      var u = {};
      u['players/' + myId + '/online'] = false;
      u['players/' + myId + '/left'] = true;
      n.update('rooms/' + code, u);
    }
  }
 
  function clearBots() {
    Object.keys(botTimers).forEach(function (k) { clearTimeout(botTimers[k]); });
    botTimers = {};
  }
 
  function teardown() {
    if (unsubRoom) unsubRoom();
    unsubRoom = null;
    clearTimeout(hostTimer.t);
    hostTimer = { key: null, t: null };
    clearTimeout(migrateTimer); migrateTimer = null;
    clearBots();
    clearReveal();
    roomCode = null;
    room = null;
    useNet(false);
    var url = new URL(location.href);
    url.searchParams.delete('room');
    history.replaceState(null, '', url.toString());
    urlRoom = '';
    $('btn-join').textContent = 'Join Room';
    $('btn-join').classList.replace('primary', 'secondary');
    $('btn-create').classList.replace('ghost', 'primary');
    els.code.value = '';
    els.banner.hidden = true;
    renderProfile();
    renderQuest();
    show('home');
  }
 
  $('btn-leave-lobby').addEventListener('click', leaveRoom);
  $('btn-leave-result').addEventListener('click', leaveRoom);
 
  function onRoom(r) {
    if (!roomCode) return;
    if (!r) { teardown(); toast('The room was closed.'); return; }
    if (!r.players || !r.players[myId]) { teardown(); toast('You left the room.'); return; }
    room = r;
 
    if (r.hostId === myId) hostTick(r);
    else watchHost(r);
 
    if (r.status === 'lobby') renderLobby(r);
    else if (r.status === 'vote') renderVote(r);
    else if (r.status === 'playing' && r.round) renderGame(r);
    else if (r.status === 'over') renderResult(r);
    renderEmotes(r);
  }
 
  // If the host drops, the first online human takes over the timers and bots.
  function watchHost(r) {
    var host = r.players[r.hostId];
    var hostGone = !host || !host.online || host.left;
    if (!hostGone) { clearTimeout(migrateTimer); migrateTimer = null; return; }
    var heir = humanIds(r).filter(function (id) { return r.players[id].online && id !== r.hostId; })[0];
    if (heir !== myId || migrateTimer) return;
    migrateTimer = setTimeout(function () {
      migrateTimer = null;
      if (!roomCode) return;
      net.transaction('rooms/' + roomCode, function (cur) {
        if (!cur || !cur.players || !cur.players[myId]) return;
        var h = cur.players[cur.hostId];
        if (h && h.online && !h.left) return;
        cur.hostId = myId;
        return cur;
      });
    }, r.status === 'lobby' ? 300 : 2500);
  }
 
  // ------------------------------------------------------------ host authority
  // Only the host decides when votes and rounds start, resolve and advance,
  // and plays for the computer knights. Deadlines are server time.
  function schedule(key, at, fn) {
    if (hostTimer.key === key) return;
    clearTimeout(hostTimer.t);
    hostTimer = { key: key, t: setTimeout(function () { hostTimer.key = null; fn(); }, Math.max(0, at - now())) };
  }
 
  function hostTick(r) {
    clearTimeout(migrateTimer); migrateTimer = null;
    var ids = activeIds(r);
    if (r.status === 'lobby') {
      var humans = humanIds(r);
      if (ids.length >= 2 && humans.every(function (id) { return r.players[id].ready && r.players[id].online; })) {
        schedule('vote', now() + 700, startVote);
      } else if (hostTimer.key === 'vote') {
        clearTimeout(hostTimer.t); hostTimer.key = null;
      }
      return;
    }
    if (r.status === 'vote') {
      var v = r.vote || {};
      if (v.result) {
        schedule('start-' + v.n, v.revealEnd, function () { startMatch(v.result, false); });
      } else {
        var picks = v.picks || {};
        var allIn = humanIds(r).every(function (id) { return picks[id]; });
        schedule(allIn ? 'tally-now-' + v.n : 'tally-' + v.n, allIn ? now() + 400 : v.deadline, tallyVote);
      }
      return;
    }
    if (r.status === 'over') {
      if (r.interlude) schedule('next-' + r.matchId, r.nextAt, function () { startMatch(r.mode, true); });
      else if (r.rematch && ids.length >= 2) schedule('rematch-' + r.rematch + r.matchId, now() + 200, startVote);
      return;
    }
    var rd = r.round;
    if (!rd) return;
    if (rd.phase === 'choose') {
      scheduleBots(r);
      schedule('resolve-' + rd.n, rd.deadline + RESOLVE_GRACE_MS, function () { resolve(rd.n); });
    } else if (rd.phase === 'reveal') schedule('advance-' + rd.n, rd.revealEnd, function () { advance(rd.n); });
    else if (rd.phase === 'paused' && allOnline(r)) schedule('resume-' + rd.n, now() + 500, function () { advance(rd.n); });
  }
 
  // ------------------------------------------------------------ computer knights
  function botRecord(ps, seat, t) {
    var usedNames = Object.keys(ps).map(function (id) { return ps[id].name; });
    var name = BOT_NAMES.filter(function (n) { return usedNames.indexOf(n) === -1; })[0] || 'Sir Bot';
    var crests = ['tower', 'star', 'chevron', 'crown'];
    return { name: name, bot: true, ready: true, online: true, seat: seat, joinedAt: t,
             color: null, crest: crests[seat % crests.length], title: 'Automaton' };
  }
 
  function addBot() {
    if (!room || !roomCode || room.status !== 'lobby') return;
    net.transaction('rooms/' + roomCode + '/players', function (ps) {
      ps = ps || {};
      var ids = Object.keys(ps);
      if (ids.length >= L.MAX_PLAYERS) return;
      var taken = ids.map(function (id) { return ps[id].seat; });
      var seat = 0;
      while (taken.indexOf(seat) !== -1) seat++;
      ps['bot' + Math.random().toString(36).slice(2, 7)] = botRecord(ps, seat, now());
      return ps;
    });
    Sound.card();
  }
  els.addBot.addEventListener('click', addBot);
  els.playerList.addEventListener('click', function (e) {
    var b = e.target.closest('[data-kick]');
    if (!b || !room || room.hostId !== myId || room.status !== 'lobby') return;
    net.remove('rooms/' + roomCode + '/players/' + b.dataset.kick);
  });
 
  function scheduleBots(r) {
    var rd = r.round;
    botIds(r).forEach(function (id) {
      var key = rd.n + '-' + id + '-' + r.matchId;
      if (botTimers[key]) return;
      var span = Math.max(500, rd.deadline - rd.startAt - 2500);
      var at = rd.startAt + 1200 + Math.random() * span;
      var code = roomCode;
      botTimers[key] = setTimeout(function () {
        if (!room || roomCode !== code || !room.round || room.round.n !== rd.n || room.round.phase !== 'choose') return;
        var mv = L.botMove(room.round, room.cards && room.cards[id], null, { level: room.botLevel, memory: botMem });
        net.set('moves/' + code + '/r' + rd.n + '/' + id, mv);
      }, Math.max(0, at - now()));
    });
  }
 
  // Hard knights remember how often the humans go for (or trap) the richest doors.
  function learn(cur, per) {
    if (!botIds(cur).length) return;
    var rd = cur.round;
    humanIds(cur).forEach(function (id) {
      var p = per[id];
      if (!p) return;
      function ema(k, hit) { botMem[k] = typeof botMem[k] === 'number' ? botMem[k] * 0.7 + (hit ? 0.3 : 0) : (hit ? 0.8 : 0.2); }
      if (p.claim != null) ema('claimTop', L.worthRank(rd, p.claim) < 4);
      if (p.trap != null) ema('trapTop', L.worthRank(rd, p.trap) < 4);
    });
  }

  function renderBotLevel(r) {
    var hasBots = botIds(r).length > 0;
    var box = $('bot-level');
    box.hidden = !hasBots;
    if (!hasBots) return;
    var lv = L.BOT_LEVELS[r.botLevel] ? r.botLevel : 'normal';
    var isHost = r.hostId === myId;
    var btns = box.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('on', btns[i].dataset.lv === lv);
      btns[i].disabled = !isHost;
    }
  }
  $('bot-level').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-lv]');
    if (!b || !room || room.hostId !== myId || room.status !== 'lobby') return;
    profile.botLevel = b.dataset.lv;
    saveProfile();
    net.set('rooms/' + roomCode + '/botLevel', b.dataset.lv);
    Sound.tap('claim');
  });

  // ------------------------------------------------------------ vote → match
  function startVote() {
    var code = roomCode;
    if (!code) return;
    net.transaction('rooms/' + code, function (cur) {
      if (!cur || !cur.players) return;
      var ids = activeIds(cur);
      if (ids.length < 2) return;
      var ok = (cur.status === 'lobby' && humanIds(cur).every(function (id) { return cur.players[id].ready; })) ||
               (cur.status === 'over' && cur.rematch);
      if (!ok) return;
      // A rematch drops anyone who walked away.
      seatIds(cur).forEach(function (id) { if (cur.players[id].left) delete cur.players[id]; });
      cur.status = 'vote';
      cur.vote = { n: ((cur.vote && cur.vote.n) || 0) + 1, deadline: now() + VOTE_MS };
      cur.rematch = null;
      return cur;
    }).catch(function (e) { diag('host', 'startVote failed: ' + (e && e.message)); });
  }
 
  function tallyVote() {
    var code = roomCode;
    if (!code) return;
    net.transaction('rooms/' + code, function (cur) {
      if (!cur || cur.status !== 'vote' || !cur.vote || cur.vote.result) return;
      var t = L.tallyVotes(cur.vote.picks || {});
      cur.vote.result = t.mode;
      cur.vote.tied = t.tied;
      cur.vote.revealEnd = now() + (t.tied.length > 1 ? 3400 : 2200);
      return cur;
    }).catch(function (e) { diag('host', 'tally failed: ' + (e && e.message)); });
  }
 
  // A new round keeps the same hall with its fallen doors, unless too few
  // doors are left standing; then a fresh hall is built.
  function newRound(n, lead, prev, players, mode) {
    mode = mode || L.MODES.classic;
    var t = now();
    var values, kinds, used, fresh, hall;
    var prevUsed = prev ? (typeof prev.usedNext === 'string' ? prev.usedNext : usedOf(prev)) : null;
    if (!prev || L.needsNewBoard(prevUsed, players)) {
      var h = L.generateHall(players, null, mode.mysteries);
      values = h.values; kinds = h.kinds;
      used = L.freshUsed(values.length);
      fresh = true;
      hall = ((prev && prev.hall) || 0) + 1;
      if (prev) lead += NEW_HALL_LEAD_MS;
    } else {
      values = prev.values; kinds = prev.kinds;
      used = prevUsed;
      fresh = false;
      hall = prev.hall || 1;
    }
    var sp = L.pickSpecials(used, kinds, null, mode.chest);
    return {
      n: n, phase: 'choose', values: values, kinds: kinds, used: used, crown: sp.crown, chest: sp.chest,
      fresh: fresh, hall: hall, startAt: t + lead, deadline: t + lead + L.ROUND_MS
    };
  }
 
  function startMatch(modeId, nextGame) {
    var code = roomCode;
    if (!code) return;
    net.remove('moves/' + code).then(function () {
      return net.transaction('rooms/' + code, function (cur) {
        if (!cur || !cur.players) return;
        var ids = activeIds(cur);
        if (ids.length < 2) return;
        if (nextGame ? !(cur.status === 'over' && cur.interlude) : !(cur.status === 'vote' && cur.vote && cur.vote.result === modeId)) return;
        var mode = L.MODES[modeId] || L.MODES.classic;
        cur.status = 'playing';
        cur.mode = mode.id;
        cur.matchId = now();
        cur.scores = {}; cur.stats = {}; cur.streaks = {}; cur.cards = {};
        ids.forEach(function (id) { cur.scores[id] = 0; cur.stats[id] = blankStats(); cur.streaks[id] = 0; });
        if (mode.bestOf) {
          if (!nextGame || !cur.series) cur.series = { wins: {}, game: 1 };
          else cur.series.game = (cur.series.game || 1) + 1;
        } else cur.series = null;
        cur.round = newRound(1, START_COUNTDOWN_MS, null, ids.length, mode);
        cur.chron = null;
        cur.winner = null; cur.rematch = null; cur.interlude = null; cur.nextAt = null; cur.final = null;
        return cur;
      });
    }).catch(function (e) { diag('host', 'startMatch failed: ' + (e && e.message)); });
  }
 
  function resolve(n) {
    var code = roomCode;
    if (!code) return;
    net.get('moves/' + code + '/r' + n).then(function (moves) {
      return net.transaction('rooms/' + code, function (cur) {
        if (!cur || cur.status !== 'playing' || !cur.round) return;
        if (cur.round.n !== n || cur.round.phase !== 'choose') return;
        var ids = activeIds(cur);
        var used = usedOf(cur.round);
        cur.streaks = cur.streaks || {};
        cur.cards = cur.cards || {};
        var mode = modeOf(cur);
        var out = L.resolveRound(cur.round, ids, moves || {}, {
          streaks: cur.streaks, cards: cur.cards, penalty: mode.penalty
        });
        learn(cur, out.perPlayer);
        cur.scores = cur.scores || {};
        cur.stats = cur.stats || {};
        ids.forEach(function (id) {
          var p = out.perPlayer[id];
          var st = cur.stats[id] || blankStats();
          cur.scores[id] = (cur.scores[id] || 0) + p.delta;
          st.sprung = (st.sprung || 0) + p.caught;
          if (p.outcome === 'trapped') st.hit = (st.hit || 0) + 1;
          if (p.outcome === 'clash') st.clash = (st.clash || 0) + 1;
          if (p.outcome === 'cursed') st.cursed = (st.cursed || 0) + 1;
          if (p.crown || p.chest) st.treasure = (st.treasure || 0) + 1;
          st.haul = Math.max(st.haul || 0, p.delta);
          if (p.outcome === 'claim' && p.delta > 0) st.safe = (st.safe || 0) + 1;
          if (p.card) st.cards = (st.cards || 0) + 1;
          cur.streaks[id] = p.outcome === 'claim' ? p.streak : 0;
          st.best = Math.max(st.best || 0, cur.streaks[id]);
          cur.stats[id] = st;
        });
        cur.cards = L.nextCards(cur.cards, out.perPlayer, ids, n, null, mode.cardEvery);
        cur.chron = cur.chron || {};
        cur.chron['r' + n] = {};
        ids.forEach(function (id) { cur.chron['r' + n][id] = cur.scores[id]; });
        cur.round.phase = 'reveal';
        cur.round.result = out.perPlayer;
        cur.round.clashes = out.clashes.length ? out.clashes : null;
        cur.round.fallen = out.fallen.length ? out.fallen : null;
        cur.round.usedNext = L.markUsed(used, out.fallen);
        cur.round.revealEnd = now() + L.REVEAL_MS;
        var sc = {};
        ids.forEach(function (id) { sc[id] = cur.scores[id]; });
        cur.winner = L.checkWinner(sc, mode.target) || null;
        return cur;
      });
    }).catch(function (e) { diag('host', 'resolve failed: ' + (e && e.message)); });
  }
 
  function advance(n) {
    var code = roomCode;
    if (!code) return;
    net.transaction('rooms/' + code, function (cur) {
      if (!cur || cur.status !== 'playing' || !cur.round || cur.round.n !== n) return;
      if (cur.round.phase !== 'reveal' && cur.round.phase !== 'paused') return;
      var mode = modeOf(cur);
      if (cur.winner) {
        cur.status = 'over';
        cur.endedAt = now();
        if (mode.bestOf) {
          cur.series = cur.series || { wins: {}, game: 1 };
          cur.series.wins = cur.series.wins || {};
          cur.series.wins[cur.winner] = (cur.series.wins[cur.winner] || 0) + 1;
          if (cur.series.wins[cur.winner] < Math.ceil(mode.bestOf / 2)) {
            cur.interlude = true;
            cur.nextAt = now() + NEXT_GAME_MS;
            return cur;
          }
        }
        cur.final = true;
        cur.wins = cur.wins || {};
        cur.wins[cur.winner] = (cur.wins[cur.winner] || 0) + 1;
        return cur;
      }
      if (!allOnline(cur)) {
        if (cur.round.phase === 'paused') return;
        cur.round.phase = 'paused';
        return cur;
      }
      cur.round = newRound(n + 1, cur.round.phase === 'paused' ? START_COUNTDOWN_MS : 0, cur.round, activeIds(cur).length, mode);
      return cur;
    }).then(function () {
      net.remove('moves/' + code + '/r' + n);
    }).catch(function (e) { diag('host', 'advance failed: ' + (e && e.message)); });
  }
 
  // ------------------------------------------------------------ lobby
  function crownsLine(r) {
    var w = r.wins || {};
    var ids = activeIds(r).filter(function (id) { return w[id]; });
    if (!ids.length) return '';
    return '👑 Crowns won: ' + ids.map(function (id) { return shortName(r, id) + ' ' + w[id]; }).join(' · ');
  }
 
  function renderLobby(r) {
    show('lobby');
    var solo = !!r.solo;
    $('code-card').classList.toggle('solo', solo);
    $('code-label').textContent = solo ? 'Battle against the computer' : 'Room code';
    els.lobbyCode.textContent = solo ? '⚔' : (r.code || roomCode);
    $('btn-copy').hidden = solo;
    var ids = seatIds(r);
    var lk = looks(r);
    var isHost = r.hostId === myId;
    els.playerList.innerHTML = ids.map(function (id) {
      var p = r.players[id];
      var mine = id === myId;
      var lvName = (L.BOT_LEVELS[r.botLevel] || L.BOT_LEVELS.normal).name;
      var tag = p.bot ? '<span class="tag bot">CPU <i>' + lvName + '</i></span>'
        : !p.online ? '<span class="tag off">Offline</span>'
        : p.ready ? '<span class="tag ready">Ready</span>'
        : '<span class="tag">Not ready</span>';
      var kick = p.bot && isHost ? '<button class="kick" data-kick="' + esc(id) + '" aria-label="Remove ' + esc(p.name) + '">✕</button>' : '';
      return '<li class="' + (mine ? 'me' : 'opp') + '"><span class="avatar">' + shieldSVG(lk[id].hex, lk[id].crest) + '</span>' +
        '<span class="pname">' + esc(p.name) + (mine ? ' (you)' : '') + (id === r.hostId ? ' ♛' : '') +
        '<small>' + esc(p.title || 'Squire') + '</small></span>' + tag + kick + '</li>';
    }).join('') + (ids.length < 2 ? '<li class="empty">Waiting for a challenger…</li>' : '');
    els.seatCount.textContent = ids.length + '/' + L.MAX_PLAYERS;
    els.addBot.hidden = !isHost || ids.length >= L.MAX_PLAYERS;
    renderBotLevel(r);
 
    var me = r.players[myId];
    els.ready.textContent = me.ready ? 'Ready ✓ (tap to cancel)' : "I'm Ready";
    els.ready.classList.toggle('is-ready', !!me.ready);
 
    var humans = humanIds(r);
    var waiting = humans.filter(function (id) { return id !== myId && !r.players[id].ready; });
    var hint;
    if (ids.length < 2) hint = solo ? 'Add a computer knight to begin.' : 'Share the invite link, or add a computer knight.';
    else if (humans.some(function (id) { return !r.players[id].online; })) hint = 'Someone went offline…';
    else if (me.ready && !waiting.length) hint = 'All ready. To the vote!';
    else if (me.ready) hint = 'Waiting for ' + waiting.map(function (id) { return playerName(r, id); }).join(', ') + '…';
    else hint = 'Tap Ready when thou art set. Up to 4 knights can play.';
    els.lobbyHint.textContent = hint;
    els.lobbyCrowns.textContent = crownsLine(r);
  }
 
  els.ready.addEventListener('click', function () {
    if (!room || !roomCode) return;
    var me = room.players[myId];
    net.set('rooms/' + roomCode + '/players/' + myId + '/ready', !me.ready);
    Sound.tap(me.ready ? 'trap' : 'claim');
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
    if (navigator.share && /Mobi|Android/i.test(navigator.userAgent) && window.isSecureContext) {
      return navigator.share({ title: 'Trapdoor Blitz', text: 'Join my Trapdoor Blitz room!', url: text })
        .then(function () { return true; }, function () { return fallback(); });
    }
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallback(); });
    }
    return Promise.resolve(fallback());
  }
 
  // ------------------------------------------------------------ vote
  var voteBuiltFor = null;
  function renderVote(r) {
    show('vote');
    var v = r.vote || {};
    if (voteBuiltFor !== v.n + '-' + roomCode) {
      voteBuiltFor = v.n + '-' + roomCode;
      voteSpinIdx = -1;
      els.voteBanner.hidden = true;
      els.modeGrid.innerHTML = L.MODE_IDS.map(function (k, i) {
        var m = L.MODES[k];
        return '<button class="mode-card" data-mode="' + k + '" style="--i:' + i + '"><span class="mc-icon">' + MODE_ICON[k] + '</span>' +
          '<b>' + m.name + '</b><small>' + m.desc + '</small><span class="voters"></span></button>';
      }).join('');
      Sound.hall();
    }
    var picks = v.picks || {};
    var lk = looks(r);
    var cards = els.modeGrid.children;
    for (var i = 0; i < cards.length; i++) {
      var k = cards[i].dataset.mode;
      var who = activeIds(r).filter(function (id) { return picks[id] === k; });
      cards[i].classList.toggle('mine', picks[myId] === k);
      cards[i].querySelector('.voters').innerHTML = who.map(function (id) {
        return '<i style="background:' + lk[id].hex + '">' + esc(shortName(r, id).charAt(0)) + '</i>';
      }).join('');
      cards[i].disabled = !!v.result;
    }
    var humans = humanIds(r);
    var left = humans.filter(function (id) { return !picks[id]; }).length;
    els.voteSub.textContent = v.result ? 'The votes are counted!'
      : left ? (picks[myId] ? 'Waiting for ' + left + ' more vote' + (left > 1 ? 's' : '') + '…' : 'Tap a mode to vote. Majority wins, a tie is settled by fate.')
      : 'All votes are in!';
  }
  els.modeGrid.addEventListener('click', function (e) {
    var b = e.target.closest('.mode-card');
    if (!b || !room || room.status !== 'vote' || (room.vote && room.vote.result)) return;
    net.set('rooms/' + roomCode + '/vote/picks/' + myId, b.dataset.mode);
    Sound.tap('claim');
    FX.burstAt(b, 'spark', 12);
    if (navigator.vibrate) navigator.vibrate(10);
  });
 
  function voteFrame(r) {
    var v = r.vote || {};
    var t = now();
    if (!v.result) {
      els.voteFill.style.transform = 'scaleX(' + Math.max(0, Math.min(1, (v.deadline - t) / VOTE_MS)).toFixed(4) + ')';
      return;
    }
    els.voteFill.style.transform = 'scaleX(0)';
    var tied = v.tied || [v.result];
    var dur = tied.length > 1 ? 3400 : 2200;
    var el = t - (v.revealEnd - dur);
    var cards = els.modeGrid.children;
    var spinFor = tied.length > 1 ? dur - 1300 : 0;
    var idx;
    if (el < spinFor) {
      // fate's wheel: hop between the tied modes, slowing down
      var step = Math.floor(Math.pow(el / spinFor, 0.6) * spinFor / 110);
      idx = L.MODE_IDS.indexOf(tied[step % tied.length]);
    } else idx = L.MODE_IDS.indexOf(v.result);
    if (idx !== voteSpinIdx) {
      voteSpinIdx = idx;
      for (var i = 0; i < cards.length; i++) {
        cards[i].classList.toggle('spin', i === idx && el < spinFor);
        cards[i].classList.toggle('chosen', i === idx && el >= spinFor);
        cards[i].classList.toggle('dim', el >= spinFor && i !== idx);
      }
      if (el < spinFor) Sound.spin();
      else {
        els.voteBanner.textContent = (tied.length > 1 ? 'Fate decides: ' : '') + L.MODES[v.result].name + '!';
        els.voteBanner.hidden = false;
        Sound.go();
        FX.burstAt(cards[idx], 'gold', 30);
      }
    }
  }
 
  // ------------------------------------------------------------ game board
  function tileHTML(i) {
    return '<button class="tile" role="gridcell" data-i="' + i + '" style="--i:' + i + '">' +
      '<span class="door">' +
        '<svg class="crown-ic" viewBox="0 0 24 24"><use href="#i-crown"/></svg>' +
        '<svg class="chest-ic" viewBox="0 0 24 24"><use href="#i-chest"/></svg>' +
        '<span class="coin"></span><span class="x2"></span>' +
        '<svg class="ic ic-claim" viewBox="0 0 24 24"><use href="#i-sword"/></svg>' +
        '<svg class="ic ic-trap" viewBox="0 0 24 24"><use href="#i-skull"/></svg>' +
        '<svg class="ic ic-eye" viewBox="0 0 24 24"><use href="#i-eye"/></svg>' +
      '</span><span class="marks"></span></button>';
  }
 
  function buildBoard(rd) {
    var size = rd.values.length;
    var html = '';
    for (var i = 0; i < size; i++) html += tileHTML(i);
    els.board.innerHTML = html;
    els.board.style.setProperty('--grid', L.gridOf(size));
    els.board.classList.toggle('big', size > 25);
    els.board.classList.remove('fresh');
    void els.board.offsetWidth;
    els.board.classList.add('fresh');
    shownHall = rd.hall || 1;
  }
 
  // Reset per-round decorations, specials, and which doors have fallen.
  function dressBoard(rd) {
    var used = usedOf(rd);
    var kinds = rd.kinds || '';
    var tiles = els.board.children;
    for (var i = 0; i < tiles.length; i++) {
      var t = tiles[i];
      var gone = L.isUsed(used, i);
      var shown = L.shownValue(rd, i);
      var mystery = kinds.charAt(i) === 'm' && i !== rd.chest;
      var v = rd.values[i];
      t.className = 'tile' + (gone ? ' fallen' : '') + (!gone && i === rd.crown ? ' crown' : '') +
        (!gone && i === rd.chest ? ' chest' : '') + (!gone && mystery ? ' mystery' : '');
      t.setAttribute('data-v', i === rd.chest ? 10 : v);
      t.disabled = gone;
      t.querySelector('.coin').textContent = mystery ? '?' : i === rd.chest ? '10' : v;
      t.querySelector('.x2').textContent = i === rd.crown ? '×2' : '';
      t.setAttribute('aria-label', gone ? 'Fallen door' : mystery ? 'Mystery door' : 'Door worth ' + shown + ' gold' +
        (i === rd.crown ? ', crown door' : '') + (i === rd.chest ? ', treasure chest' : ''));
      t.querySelector('.marks').innerHTML = '';
      var extra = t.querySelectorAll('.badge-clash, .float, .ripple');
      for (var k = 0; k < extra.length; k++) extra[k].remove();
    }
  }
 
  function tileEl(i) { return els.board.children[i]; }
 
  function paintSelection() {
    var tiles = els.board.children;
    for (var i = 0; i < tiles.length; i++) {
      var c = sel.claim === i, tr = sel.trap === i || sel.trap2 === i;
      if (tiles[i].classList.contains('my-claim') !== c) tiles[i].classList.toggle('my-claim', c);
      if (tiles[i].classList.contains('my-trap') !== tr) tiles[i].classList.toggle('my-trap', tr);
    }
    var rd = room && room.round;
    var sv = sel.claim === null || !rd ? null : L.shownValue(rd, sel.claim);
    els.modeClaimVal.textContent = sel.claim === null ? '—' : sv === null ? '?' : sv;
    els.modeTrapVal.textContent = sel.trap === null ? '—' : sel.trap2 !== null ? '✓✓' : '✓';
    renderCards();
    setMode(mode);
    coachPick();
  }
 
  // First-game tips: a small bubble above the board for the first rounds.
  function coach(text) {
    var c = $('coach');
    if (profile.coached || !text) { c.hidden = true; return; }
    if (c.dataset.t !== text) { c.dataset.t = text; c.querySelector('span').textContent = text; c.style.animation = 'none'; void c.offsetWidth; c.style.animation = ''; }
    c.hidden = false;
  }
  function coachPick() {
    if (profile.coached) { $('coach').hidden = true; return; }
    if (!room || !room.round || room.round.phase !== 'choose') return;
    if (sel.claim === null) coach('👆 Tap a door to CLAIM its gold');
    else if (sel.trap === null) coach('💀 Now tap another door to TRAP it. A rival who claims it loses gold!');
    else coach('✓ All set! Change thy mind until the sand runs out.');
  }

  function setMode(m) {
    mode = m;
    els.modeClaim.classList.toggle('active', m === 'claim');
    els.modeTrap.classList.toggle('active', m === 'trap');
    els.modeClaim.setAttribute('aria-pressed', m === 'claim');
    els.modeTrap.setAttribute('aria-pressed', m === 'trap');
    if (!isLocked()) {
      els.status.className = 'status-line ' + m;
      var needTrap2 = sel.card === 'double' && sel.trap !== null && sel.trap2 === null;
      if (sel.claim !== null && sel.trap !== null && !needTrap2) {
        els.status.textContent = 'Set! Change thy mind until the sand runs out';
      } else if (needTrap2 && m === 'trap') {
        els.status.textContent = 'Double Trap: set thy second trap';
      } else {
        els.status.textContent = m === 'claim' ? 'Tap a door to CLAIM' : 'Tap another door to TRAP (or hold any door)';
      }
    }
  }
 
  els.modeClaim.addEventListener('click', function () { setMode('claim'); Sound.tap('claim'); });
  els.modeTrap.addEventListener('click', function () { setMode('trap'); Sound.tap('trap'); });
 
  function isLocked() {
    if (!room || room.status !== 'playing' || !room.round) return true;
    var rd = room.round;
    var t = now();
    return rd.phase !== 'choose' || t < rd.startAt || t >= rd.deadline;
  }
 
  function placeClaim(i) {
    if (sel.claim === i) { sel.claim = null; return; }
    if (sel.trap === i) sel.trap = null;
    if (sel.trap2 === i) sel.trap2 = null;
    sel.claim = i;
    if (sel.trap === null) mode = 'trap';
  }
  function placeTrap(i) {
    if (sel.claim === i) sel.claim = null;
    if (sel.trap === i) { sel.trap = sel.trap2; sel.trap2 = null; return; }
    if (sel.trap2 === i) { sel.trap2 = null; return; }
    if (sel.trap === null) sel.trap = i;
    else if (sel.card === 'double') sel.trap2 = i;
    else sel.trap = i;
    if (sel.claim === null && (sel.card !== 'double' || sel.trap2 !== null)) mode = 'claim';
  }
 
  function tapFeedback(tile, kind, x, y) {
    var r = tile.getBoundingClientRect();
    var rp = document.createElement('span');
    rp.className = 'ripple ' + kind;
    rp.style.left = ((x || r.left + r.width / 2) - r.left) + 'px';
    rp.style.top = ((y || r.top + r.height / 2) - r.top) + 'px';
    tile.appendChild(rp);
    setTimeout(function () { rp.remove(); }, 600);
    FX.burstAt(tile, kind === 'trap' ? 'ember' : 'spark', 6);
    if (navigator.vibrate) navigator.vibrate(kind === 'trap' ? [6, 30, 12] : 8);
  }
 
  function onTileAction(tile, action, x, y) {
    if (!tile || isLocked()) return;
    var i = +tile.dataset.i;
    if (L.isUsed(usedOf(room.round), i)) return;
    if (action === 'trap') { placeTrap(i); Sound.tap('trap'); }
    else { placeClaim(i); Sound.tap('claim'); }
    tapFeedback(tile, action, x, y);
    paintSelection();
    sendMove();
  }
 
  // Tap = current mode; press and hold = trap.
  var press = { t: null, tile: null, fired: false };
  function endPress() {
    clearTimeout(press.t);
    if (press.tile) press.tile.classList.remove('charging');
    press.t = null; press.tile = null;
  }
  els.board.addEventListener('pointerdown', function (e) {
    var tile = e.target.closest('.tile');
    endPress();
    press.fired = false;
    if (!tile || tile.disabled || isLocked()) return;
    press.tile = tile;
    tile.classList.add('charging');
    var x = e.clientX, y = e.clientY;
    press.t = setTimeout(function () {
      press.fired = true;
      var t = press.tile;
      endPress();
      onTileAction(t, 'trap', x, y);
    }, LONG_PRESS_MS);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { els.board.addEventListener(ev, endPress); });
  els.board.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  els.board.addEventListener('click', function (e) {
    if (press.fired) { press.fired = false; return; }
    onTileAction(e.target.closest('.tile'), mode, e.clientX, e.clientY);
  });
 
  function sendMove() {
    if (!roomCode || !room || !room.round) return;
    var path = 'moves/' + roomCode + '/r' + room.round.n + '/' + myId;
    var mv = { claim: sel.claim, trap: sel.trap, trap2: sel.card === 'double' ? sel.trap2 : null, card: sel.card };
    var empty = mv.claim === null && mv.trap === null && !mv.card;
    var p = empty ? net.remove(path) : net.set(path, mv);
    if (p && p.catch) p.catch(function (e) { diag('move', 'write failed: ' + (e && e.message)); });
  }
 
  // ------------------------------------------------------------ cards
  function renderCards() {
    var list = room ? myCards(room) : [];
    var html = list.map(function (c, i) {
      var on = sel.card === c && list.indexOf(c) === i;
      var off = sel.card && !on;
      return '<button class="pcard ' + c + (on ? ' on' : '') + '" data-c="' + c + '" ' + (off ? 'disabled ' : '') +
        'aria-label="' + L.CARDS[c].name + ': ' + L.CARDS[c].desc + '"><span>' + CARD_ICON[c] + '</span><b>' + L.CARDS[c].name + '</b></button>';
    }).join('');
    if (!list.length) html = '<span class="no-cards">Cards every ' + ((room && modeOf(room).cardEvery) || L.CARD_EVERY) + ' rounds</span>';
    if (els.cards.innerHTML !== html) els.cards.innerHTML = html;
  }
  els.cards.addEventListener('click', function (e) {
    var b = e.target.closest('.pcard');
    if (!b || b.disabled || isLocked()) return;
    var c = b.dataset.c;
    if (sel.card === c) {
      if (c === 'scout') return;              // a scout can't be taken back
      sel.card = null; sel.trap2 = null;
      paintSelection(); sendMove();
      return;
    }
    if (c === 'scout') { useScout(); return; }
    sel.card = c;
    Sound[c === 'shield' ? 'shield' : 'card']();
    FX.burstAt(b, 'spark', 14);
    if (c === 'double') { mode = 'trap'; toast('Double Trap! Set two traps this round.'); }
    else if (c === 'rush') toast('Gold Rush! A safe claim pays double this round.');
    else toast('Shield raised! Traps can’t hurt thy claim this round.');
    paintSelection(); sendMove();
  });
 
  function useScout() {
    var rd = room.round;
    var code = roomCode;
    net.get('moves/' + code + '/r' + rd.n).then(function (moves) {
      if (!room || !room.round || room.round.n !== rd.n || isLocked()) return;
      var traps = [];
      Object.keys(moves || {}).forEach(function (id) {
        if (id === myId) return;
        [moves[id].trap, moves[id].trap2].forEach(function (i) {
          if (typeof i === 'number' && !L.isUsed(usedOf(rd), i)) traps.push(i);
        });
      });
      var cursed = (rd.kinds || '').indexOf('c');
      if (!traps.length && (cursed === -1 || L.isUsed(usedOf(rd), cursed))) {
        toast('No rival traps set yet. Try thy Scout again in a moment.');
        return;
      }
      sel.card = 'scout';
      Sound.scout();
      if (traps.length) {
        var t = traps[Math.floor(Math.random() * traps.length)];
        tileEl(t).classList.add('scouted');
        FX.burstAt(tileEl(t), 'spark', 16);
      }
      if (cursed !== -1 && !L.isUsed(usedOf(rd), cursed)) tileEl(cursed).classList.add('cursed-seen');
      toast(traps.length ? 'Scout: a rival trap is marked with an eye!' : 'Scout: no traps yet, but the cursed door is revealed.');
      paintSelection(); sendMove();
    }).catch(function (e) { diag('scout', 'failed: ' + (e && e.message)); });
  }
 
  // ------------------------------------------------------------ HUD
  function buildHud(r) {
    var ids = activeIds(r);
    var lk = looks(r);
    var key = ids.join(',') + '|' + ids.map(function (id) { return lk[id].hex + lk[id].crest; }).join('');
    if (key === hudKey) return;
    hudKey = key;
    els.players.style.setProperty('--n', ids.length);
    els.players.innerHTML = ids.map(function (id) {
      return '<div class="hp' + (id === myId ? ' me' : '') + '" data-id="' + esc(id) + '">' +
        '<span class="hp-shield">' + shieldSVG(lk[id].hex, lk[id].crest) + '<span class="hp-score">0</span></span>' +
        '<span class="hp-name">' + esc(shortName(r, id) === 'You' ? 'You' : playerName(r, id)) + '</span>' +
        '<span class="hp-tags"><span class="streak" hidden></span><span class="hp-cards" hidden></span><span class="hp-off" hidden>offline</span></span>' +
        '<span class="emote-bubble" hidden></span></div>';
    }).join('');
    displayedScores = {};
  }
  function hpEl(id) { return els.players.querySelector('.hp[data-id="' + id + '"]'); }
 
  function countTo(el, from, to) {
    var start = performance.now();
    (function step(ts) {
      var k = Math.min(1, (ts - start) / 550);
      el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(step);
    })(start);
  }
 
  function setScores(r, adjust) {
    activeIds(r).forEach(function (id) {
      var hp = hpEl(id);
      if (!hp) return;
      var el = hp.querySelector('.hp-score');
      var v = ((r.scores && r.scores[id]) || 0) - ((adjust && adjust[id]) || 0);
      var prev = displayedScores[id];
      if (prev !== v) {
        if (prev === undefined) el.textContent = v;
        else {
          countTo(el, prev, v);
          hp.classList.remove('bump', 'drop');
          void hp.offsetWidth;
          hp.classList.add(v > prev ? 'bump' : 'drop');
        }
        displayedScores[id] = v;
      }
    });
  }
 
  function setTags(r) {
    activeIds(r).forEach(function (id) {
      var hp = hpEl(id);
      if (!hp) return;
      var s = (r.streaks && r.streaks[id]) || 0;
      var st = hp.querySelector('.streak');
      st.hidden = s < L.STREAK_FROM - 1;
      st.textContent = '🔥' + s;
      var n = L.cardList(r.cards && r.cards[id]).length;
      var c = hp.querySelector('.hp-cards');
      c.hidden = !n || id === myId;
      c.textContent = '🂠' + n;
      var p = r.players[id];
      hp.querySelector('.hp-off').hidden = p.bot || p.online;
      hp.classList.toggle('offline', !p.bot && !p.online);
      // Close to victory: the shield glows, and everyone hears about it once.
      var sc = (r.scores && r.scores[id]) || 0, target = modeOf(r).target;
      var near = r.status === 'playing' && sc >= target - NEAR_WIN && sc < target;
      hp.classList.toggle('near', near);
      if (near && matchTrack.id === r.matchId && !matchTrack.nearSeen[id]) {
        matchTrack.nearSeen[id] = 1;
        revealTimers.push(setTimeout(function () {
          toast(id === myId ? '⚔ Thou art ' + (target - sc) + ' gold from victory!' : '⚠ ' + playerName(r, id) + ' is ' + (target - sc) + ' gold from victory!');
          Sound.near();
        }, 1300));
      }
    });
  }

  /** Lowest point of (my score − best rival score) this match, for the Comeback deed. */
  function trackGap(r) {
    if (matchTrack.id !== r.matchId || !r.scores) return;
    var mine = r.scores[myId] || 0, best = -Infinity;
    activeIds(r).forEach(function (id) { if (id !== myId) best = Math.max(best, r.scores[id] || 0); });
    if (best > -Infinity) matchTrack.worstGap = Math.min(matchTrack.worstGap, mine - best);
  }
 
  function clearReveal() {
    revealTimers.forEach(clearTimeout);
    revealTimers = [];
  }
 
  function renderGame(r) {
    show('game');
    var rd = r.round;
    var md = modeOf(r);
    buildHud(r);
    els.round.textContent = (r.series ? 'Game ' + r.series.game + ' · ' : '') + 'Round ' + rd.n;
    els.target.textContent = md.name + ' · ' + md.target;
 
    if (matchTrack.id !== r.matchId) matchTrack = { id: r.matchId, worstGap: 0, nearSeen: {} };
    if (r.matchId !== shownMatch) {
      shownMatch = r.matchId;
      displayedScores = {};
      shownRound = 0; shownReveal = 0; shownHall = null;
      myCardsBefore = null;
    }
 
    if (shownRound !== rd.n) {
      shownRound = rd.n;
      clearReveal();
      sel = { round: rd.n, claim: null, trap: null, trap2: null, card: null };
      setModeQuiet('claim');
      lastTick = null;
      var newHall = rd.fresh || shownHall !== (rd.hall || 1) || els.board.children.length !== rd.values.length;
      if (newHall) buildBoard(rd);
      else els.board.classList.remove('fresh');
      dressBoard(rd);
      els.board.classList.add('locked');
      paintSelection();
      els.status.className = 'status-line locked';
      els.status.textContent = newHall && rd.n > 1 ? 'A new hall opens…' : 'Get ready…';
      if (newHall && rd.n > 1) {
        els.hall.textContent = 'A new hall opens!';
        els.hall.hidden = false;
        Sound.hall();
        revealTimers.push(setTimeout(function () { els.hall.hidden = true; }, 1900));
      }
      [rd.crown, rd.chest].forEach(function (c, k) {
        if (typeof c !== 'number') return;
        revealTimers.push(setTimeout(function () {
          FX.burstAt(tileEl(c), k ? 'gold' : 'spark', k ? 16 : 14);
          if (k) Sound.chest();
        }, (newHall ? 700 : 150) + k * 250));
      });
      // Freshly dealt cards
      var mine = myCards(r);
      if (myCardsBefore !== null && mine.length > myCardsBefore) {
        var got = mine[mine.length - 1];
        revealTimers.push(setTimeout(function () {
          toast('New card: ' + L.CARDS[got].name + '! ' + L.CARDS[got].desc + '.');
          Sound.card();
          var last = els.cards.lastElementChild;
          if (last) { last.classList.add('dealt'); FX.burstAt(last, 'gold', 12); }
        }, 400));
      }
      myCardsBefore = mine.length;
    }
 
    var away = activeIds(r).filter(function (id) { var p = r.players[id]; return !p.bot && !p.online; });
    if (rd.phase === 'paused' || away.length) {
      els.banner.hidden = false;
      els.banner.textContent = (away.length ? away.map(function (id) { return playerName(r, id); }).join(', ') + ' disconnected. ' : '') + 'Waiting for them to return…';
    } else {
      els.banner.hidden = true;
    }
 
    if (rd.phase === 'reveal' && shownReveal !== rd.n) {
      shownReveal = rd.n;
      playReveal(r);
    } else if (rd.phase !== 'reveal') {
      setScores(r);
      setTags(r);
    }
    renderCards();
  }
  function setModeQuiet(m) { mode = m; }
 
  function chip(r, id, kind, lk) {
    var icon = kind === 'trap' ? 'skull' : kind === 'shield' ? 'shield' : 'sword';
    return '<span class="mark ' + kind + (id === myId ? ' me' : '') + '" style="--c:' + lk[id].hex + '"><svg viewBox="0 0 24 24"><use href="#i-' +
      icon + '"/></svg>' + esc(shortName(r, id)) + '</span>';
  }
 
  function playReveal(r) {
    var rd = r.round;
    var res = rd.result || {};
    var ids = activeIds(r);
    var lk = looks(r);
    var me = res[myId] || {};
 
    // Hold the old scores for a beat, then count them in with the effects.
    var adjust = {};
    ids.forEach(function (id) { adjust[id] = (res[id] && res[id].delta) || 0; });
    setScores(r, adjust);
 
    sel.claim = me.claim == null ? null : me.claim;
    sel.trap = me.trap == null ? null : me.trap;
    sel.trap2 = me.trap2 == null ? null : me.trap2;
    els.board.classList.add('locked');
    els.boardFrame.classList.remove('hurry');
    paintSelection();
    els.status.className = 'status-line locked';
    els.status.textContent = 'The doors are revealed!';
    if (!profile.coached) {
      if (rd.n === 1) coach('Every door that was claimed or trapped falls away for good. Crowns pay ×2!');
      else { coach('Thou knowest the way. Good luck, knight!'); profile.coached = true; saveProfile(); revealTimers.push(setTimeout(function () { $('coach').hidden = true; }, 3000)); }
    }
 
    ids.forEach(function (id, k) {
      var p = res[id];
      if (!p) return;
      function mark(i, kind) {
        if (i == null || !tileEl(i)) return;
        var t = tileEl(i);
        t.classList.add(kind === 'trap' ? 'rv-trap' : 'rv-claim');
        t.querySelector('.marks').insertAdjacentHTML('beforeend', chip(r, id, kind, lk));
        var m = t.querySelector('.marks').lastElementChild;
        if (m) m.style.animationDelay = (k * 0.08) + 's';
      }
      mark(p.claim, 'claim'); mark(p.trap, 'trap'); mark(p.trap2, 'trap');
    });
 
    revealTimers.push(setTimeout(function () {
      if (!room || !room.round || room.round.n !== rd.n) return;
      var boom = false, scored = false, big = false, chestWon = false, cursedHit = false;
      ids.forEach(function (id) {
        var p = res[id];
        if (!p || p.claim == null) return;
        var t = tileEl(p.claim);
        if (!t) return;
        if (p.outcome === 'trapped') {
          boom = true;
          t.classList.add('boom');
          floatText(t, String(p.delta), 'minus');
          FX.burstAt(t, 'fire', 40);
          FX.burstAt(t, 'smoke', 10);
        } else if (p.outcome === 'cursed') {
          cursedHit = true;
          t.classList.add('cursed-hit');
          floatText(t, p.delta + ' cursed!', 'minus');
          FX.burstAt(t, 'curse', 34);
        } else if (p.outcome === 'claim') {
          if (p.shielded) { floatText(t, '🛡 blocked!', 'plus', 0.25); FX.burstAt(t, 'steel', 20); }
          if (p.delta > 0) {
            scored = true;
            if (p.crown || p.bonus || p.chest || (p.roll || 0) >= 6) big = true;
            if (p.chest) chestWon = true;
            t.classList.add('scored');
            floatText(t, (p.roll != null ? '? ' : '') + '+' + p.delta + (p.rush ? ' ✨' : '') + (p.crown ? ' 👑' : '') + (p.chest ? ' 💰' : '') + (p.bonus ? ' 🔥' : ''), 'plus');
            if (p.rush) FX.burstAt(t, 'spark', 24);
            FX.burstAt(t, 'gold', p.chest ? 55 : p.crown ? 40 : 8 + p.delta * 3);
          } else {
            floatText(t, '? ' + p.delta, 'minus');
            FX.burstAt(t, 'curse', 16);
          }
        }
      });
      (rd.clashes || []).forEach(function (i) {
        var t = tileEl(i);
        if (!t) return;
        var b = document.createElement('span');
        b.className = 'badge-clash';
        b.textContent = 'CLASH!';
        t.appendChild(b);
        FX.burstAt(t, 'steel', 50);
      });
      if (boom) {
        els.app.classList.remove('shake');
        document.body.classList.remove('flash');
        void els.app.offsetWidth;
        els.app.classList.add('shake');
        document.body.classList.add('flash');
        setTimeout(function () { els.app.classList.remove('shake'); document.body.classList.remove('flash'); }, 650);
        Sound.explosion();
        if (navigator.vibrate) navigator.vibrate(me.outcome === 'trapped' ? [60, 40, 120] : 30);
      } else if (cursedHit) Sound.cursed();
      else if ((rd.clashes || []).length) { Sound.clash(); if (navigator.vibrate) navigator.vibrate([30, 30, 30]); }
      else if (chestWon) Sound.chest();
      else if (scored) Sound.score(big);
      setScores(room, null);
      setTags(room);
      els.status.textContent = summary(r, res, ids);
      trackGap(r);
      var dd = L.roundDeeds(me);
      if (dd.length) revealTimers.push(setTimeout(function () { earnDeeds(dd); }, 900));
    }, 550));
 
    // Every door that was claimed or trapped collapses and stays gone.
    var fallen = rd.fallen || [];
    if (fallen.length && !(room && room.winner)) {
      revealTimers.push(setTimeout(function () {
        if (!room || !room.round || room.round.n !== rd.n) return;
        fallen.forEach(function (i) {
          var t = tileEl(i);
          if (!t) return;
          t.classList.add('falling');
          t.disabled = true;
          FX.burstAt(t, 'dust', 10);
        });
        Sound.collapse();
      }, FALL_AT_MS));
    }
  }
 
  function summary(r, res, ids) {
    var me = res[myId] || {};
    var mine;
    if (me.outcome === 'clash') mine = 'You clashed!';
    else if (me.outcome === 'trapped') mine = 'You fell in a trap ' + me.delta;
    else if (me.outcome === 'cursed') mine = 'Cursed! ' + me.delta;
    else if (me.outcome === 'claim') mine = 'You ' + (me.delta > 0 ? '+' : '') + me.delta + (me.chest ? ' treasure!' : me.crown ? ' crown!' : '') + (me.rush ? ' gold rush!' : '') + (me.shielded ? ' (shielded)' : '');
    else mine = 'You made no claim';
    if (ids.length === 2) {
      var o = ids.filter(function (id) { return id !== myId; })[0];
      var p = res[o] || {};
      var n = playerName(r, o);
      var theirs = p.outcome === 'trapped' ? n + ' trapped ' + p.delta : p.outcome === 'cursed' ? n + ' cursed ' + p.delta
        : p.outcome === 'claim' ? n + ' ' + (p.delta > 0 ? '+' : '') + p.delta : p.outcome === 'clash' ? '' : n + ' no claim';
      return theirs ? mine + ' · ' + theirs : mine;
    }
    var sprung = ids.filter(function (id) { return res[id] && res[id].outcome === 'trapped'; }).length;
    var caught = me.caught || 0;
    return mine + (caught ? ' · thy trap caught ' + caught + '!' : sprung ? ' · ' + sprung + ' trap' + (sprung > 1 ? 's' : '') + ' sprung' : '');
  }
 
  function floatText(tile, text, cls, delay) {
    var f = document.createElement('span');
    f.className = 'float ' + cls;
    f.textContent = text;
    if (delay) f.style.animationDelay = delay + 's';
    tile.appendChild(f);
    setTimeout(function () { f.remove(); }, 1700 + (delay || 0) * 1000);
  }
 
  // ------------------------------------------------------------ emotes
  els.emoteToggle.addEventListener('click', function () {
    els.emotes.hidden = !els.emotes.hidden;
  });
  els.emotes.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-e]');
    if (!b || !roomCode || els.emotes.classList.contains('cooldown')) return;
    net.set('rooms/' + roomCode + '/emotes/' + myId, { e: +b.dataset.e, t: now() });
    els.emotes.hidden = true;
    els.emotes.classList.add('cooldown');
    setTimeout(function () { els.emotes.classList.remove('cooldown'); }, 1800);
  });
 
  function renderEmotes(r) {
    var em = r.emotes || {};
    activeIds(r).forEach(function (id) {
      var x = em[id];
      if (!x || !EMOTES[x.e]) return;
      if (x.t === seenEmote[id] || now() - x.t > 5000) return;
      seenEmote[id] = x.t;
      var hp = hpEl(id);
      if (r.status !== 'playing' || !hp) return;
      var el = hp.querySelector('.emote-bubble');
      el.innerHTML = '<span class="em">' + EMOTES[x.e][0] + '</span>' + esc(EMOTES[x.e][1]);
      el.hidden = false;
      el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
      clearTimeout(el._t);
      el._t = setTimeout(function () { el.hidden = true; }, 2400);
      Sound.emote();
    });
  }
 
  // ------------------------------------------------------------ animation loop
  // Timer bar, countdown overlay, local lock, ticks, vote wheel.
  function frame() {
    requestAnimationFrame(frame);
    if (!room) return;
    if (room.status === 'vote') { voteFrame(room); return; }
    if (room.status !== 'playing' || !room.round) return;
    var rd = room.round;
    var t = now();
    var fill = 1, label = '', cls = '';
 
    if (rd.phase === 'choose') {
      if (t < rd.startAt) {
        var c = Math.ceil((rd.startAt - t) / 1000);
        if (c <= 3 && (els.countdown.hidden || els.countdown.dataset.c !== String(c))) {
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
          if (els.board.classList.contains('locked')) {
            els.board.classList.remove('locked');
            setMode(mode);
          }
          fill = left / L.ROUND_MS;
          label = (left / 1000).toFixed(1);
          cls = left < 2500 ? 'danger' : left < 4500 ? 'warn' : '';
          var sec = Math.ceil(left / 1000);
          if (sec <= 3 && lastTick !== sec) { lastTick = sec; Sound.tick(sec === 1); }
          els.boardFrame.classList.toggle('hurry', left < 3000);
        } else {
          fill = 0;
          label = '0.0';
          cls = 'danger';
          if (!els.board.classList.contains('locked')) {
            els.board.classList.add('locked');
            els.boardFrame.classList.remove('hurry');
            endPress();
            els.status.className = 'status-line locked';
            els.status.textContent = 'Locked in! Revealing…';
            Sound.lock();
          }
        }
      }
    } else if (rd.phase === 'reveal') {
      els.countdown.hidden = true;
      var rr = Math.max(0, rd.revealEnd - t);
      fill = rr / L.REVEAL_MS;
      label = '0.0';
      cls = 'reveal';
    } else {
      els.countdown.hidden = true;
      fill = 0; label = '--';
    }
    els.fill.style.transform = 'scaleX(' + Math.max(0, Math.min(1, fill)).toFixed(4) + ')';
    var fc = 'timer-fill ' + cls;
    if (els.fill.className !== fc) els.fill.className = fc;
    if (els.timer.textContent !== label) els.timer.textContent = label;
    els.timer.classList.toggle('urgent', cls === 'danger' && rd.phase === 'choose' && label !== '0.0');
  }
  requestAnimationFrame(frame);
 
  // ------------------------------------------------------------ result
  var nextGameTimer = null;
  function renderResult(r) {
    show('result');
    $('coach').hidden = true;
    clearReveal();
    els.countdown.hidden = true;
    els.hall.hidden = true;
    var ids = seatIds(r).filter(function (id) { return r.scores && r.scores[id] !== undefined; });
    var lk = looks(r);
    var win = r.winner === myId;
    var md = modeOf(r);
    var interlude = !!r.interlude;
    var title = $('result-title');
    title.textContent = interlude ? (win ? 'GAME WON' : 'GAME LOST') : win ? 'VICTORY' : 'DEFEAT';
    title.className = 'result-title ' + (win ? 'win' : 'lose');
    document.querySelector('.result-card').classList.toggle('lost', !win);
    $('result-eyebrow').textContent = win ? 'Thou hast outwitted them all' : playerName(r, r.winner) + (interlude ? ' takes this game' : ' claims the crown');
    var sl = $('series-line');
    if (r.series) {
      var sw = r.series.wins || {};
      sl.textContent = 'Best of 3 · ' + activeIds(r).map(function (id) { return shortName(r, id) + ' ' + (sw[id] || 0); }).join(' · ');
    } else sl.textContent = md.name;
 
    var medals = ['🥇', '🥈', '🥉', '4th'];
    $('rank-list').innerHTML = ids.slice().sort(function (a, b) { return (r.scores[b] || 0) - (r.scores[a] || 0); }).map(function (id, i) {
      var p = r.players[id];
      return '<li class="' + (id === myId ? 'me' : '') + '" style="--i:' + i + '"><span class="medal">' + medals[i] + '</span>' +
        '<span class="avatar">' + shieldSVG(lk[id].hex, lk[id].crest) + '</span><span class="rn">' + esc(p.name) +
        (id === myId ? ' (you)' : '') + (p.left ? ' <small>left</small>' : '') + '</span><span class="rs">' + (r.scores[id] || 0) + '</span></li>';
    }).join('');
    $('res-crowns').textContent = interlude ? '' : crownsLine(r);
    var st = (r.stats && r.stats[myId]) || blankStats();
    $('stat-traps').textContent = st.sprung || 0;
    $('stat-hit').textContent = st.hit || 0;
    $('stat-clash').textContent = st.clash || 0;
    $('stat-treasure').textContent = st.treasure || 0;
    $('stat-streak').textContent = st.best || 0;
    $('stat-rounds').textContent = r.round ? r.round.n : 0;
    $('highlights').innerHTML = highlights(r, ids, lk);
    $('chronicle').innerHTML = chronicle(r, ids, lk);
 
    var rb = $('btn-rematch');
    var others = humanIds(r).filter(function (id) { return id !== myId && r.players[id].online; });
    var canGo = others.length || botIds(r).length;
    clearInterval(nextGameTimer);
    if (interlude) {
      rb.disabled = true;
      var tickBtn = function () {
        var s = Math.max(0, Math.ceil((r.nextAt - now()) / 1000));
        rb.textContent = 'Next game in ' + s + '…';
      };
      tickBtn();
      nextGameTimer = setInterval(tickBtn, 250);
    } else {
      rb.disabled = !canGo || !!r.rematch;
      rb.textContent = !canGo ? 'Thy rivals have left' : r.rematch ? 'To the vote…' : 'Rematch';
    }
 
    var key = 'end-' + r.matchId;
    if (shownMatch !== key) {
      shownMatch = key;
      (win ? Sound.win : Sound.lose)();
      if (win) {
        FX.confetti(interlude ? 60 : 120);
        setTimeout(function () { FX.burstAt($('result-crown'), 'gold', 50); }, 500);
      }
      recordResult(r);
    }
  }
 
  /** "Hall of fame" lines: who sprung the most traps, the biggest haul, the longest streak. */
  function highlights(r, ids, lk) {
    var st = r.stats || {};
    function best(key) {
      var top = null, v = 0;
      ids.forEach(function (id) { var x = (st[id] && st[id][key]) || 0; if (x > v) { v = x; top = id; } });
      return top ? { id: top, v: v } : null;
    }
    var rows = [
      ['☠️', 'Trap master', best('sprung'), function (v) { return v + ' caught'; }],
      ['✨', 'Biggest haul', best('haul'), function (v) { return '+' + v + ' in one round'; }],
      ['🔥', 'Longest streak', best('best'), function (v) { return v + ' safe in a row'; }],
      ['💰', 'Treasure hunter', best('treasure'), function (v) { return v + ' crown' + (v > 1 ? 's & chests' : ' or chest'); }]
    ].filter(function (x) { return x[2]; }).slice(0, 3);
    return rows.map(function (x, i) {
      var id = x[2].id;
      return '<li style="--i:' + i + '"><span class="hl-ic">' + x[0] + '</span><span class="hl-t"><small>' + x[1] + '</small>' +
        '<b>' + esc(id === myId ? 'You' : playerName(r, id)) + '</b></span><span class="hl-v">' + x[3](x[2].v) + '</span></li>';
    }).join('');
  }

  /** Line chart of everyone's gold, round by round. */
  function chronicle(r, ids, lk) {
    var ch = r.chron || {};
    var ns = Object.keys(ch).map(function (k) { return +k.slice(1); }).filter(function (n) { return n > 0; }).sort(function (a, b) { return a - b; });
    var series = {};
    ids.forEach(function (id) {
      series[id] = [0].concat(ns.map(function (n) { var v = ch['r' + n][id]; return typeof v === 'number' ? v : null; }));
      var fin = (r.scores && r.scores[id]) || 0;
      if (series[id][series[id].length - 1] !== fin) series[id].push(fin);
    });
    var len = Math.max.apply(null, ids.map(function (id) { return series[id].length; }));
    if (len < 3) return '';
    var target = modeOf(r).target;
    var lo = 0, hi = target;
    ids.forEach(function (id) { series[id].forEach(function (v) { if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }); });
    var W = 300, H = 120, P = 8;
    function x(i) { return P + (W - 2 * P) * i / (len - 1); }
    function y(v) { return H - P - (H - 2 * P) * (v - lo) / ((hi - lo) || 1); }
    var lines = ids.slice().sort(function (a) { return a === myId ? 1 : -1; }).map(function (id) {
      var pts = [], last = 0;
      series[id].forEach(function (v, i) { if (v == null) v = last; last = v; pts.push(x(i).toFixed(1) + ',' + y(v).toFixed(1)); });
      var end = pts[pts.length - 1].split(',');
      return '<polyline pathLength="1" points="' + pts.join(' ') + '" stroke="' + lk[id].hex + '" class="' + (id === myId ? 'me' : '') + '"/>' +
        '<circle cx="' + end[0] + '" cy="' + end[1] + '" r="' + (id === myId ? 4.5 : 3.5) + '" fill="' + lk[id].hex + '"/>';
    }).join('');
    return '<p class="eyebrow">Chronicle of the battle</p><svg viewBox="0 0 ' + W + ' ' + H + '" class="chart" role="img" aria-label="Gold per round">' +
      '<line x1="' + P + '" x2="' + (W - P) + '" y1="' + y(target).toFixed(1) + '" y2="' + y(target).toFixed(1) + '" class="goal"/>' +
      '<line x1="' + P + '" x2="' + (W - P) + '" y1="' + y(0).toFixed(1) + '" y2="' + y(0).toFixed(1) + '" class="zero"/>' +
      '<text x="' + (W - P) + '" y="' + (y(target) - 3).toFixed(1) + '" text-anchor="end">' + target + ' to win</text>' + lines + '</svg>' +
      '<div class="chart-x"><span>Start</span><span>Round ' + (len - 1) + '</span></div>';
  }

  // ------------------------------------------------------------ daily quest
  function questState(add) {
    var res = L.questProgress(profile.quest, L.dayKey(), add);
    profile.quest = res.q;
    saveProfile();
    return res;
  }
  function renderQuest() {
    var res = questState(null);
    var q = res.q, qu = res.quest;
    $('quest-text').textContent = qu.icon + ' ' + qu.text;
    $('quest-prog').textContent = q.done ? 'Done ✓' : q.have + '/' + qu.need;
    $('quest-fill').style.transform = 'scaleX(' + (q.have / qu.need).toFixed(3) + ')';
    $('quest-card').classList.toggle('done', q.done);
    var alive = q.lastDone && L.dayGap(q.lastDone, q.day) <= 1;
    $('quest-streak').textContent = alive && q.streak ? '🔥 ' + q.streak + '-day streak' : 'New quest every day';
  }
  var questDone = {};
  function recordQuest(r) {
    if (questDone[r.matchId]) return null;
    questDone[r.matchId] = 1;
    var st = (r.stats && r.stats[myId]) || {};
    var res = questState({
      wins: r.winner === myId ? 1 : 0, matches: 1, gold: Math.max(0, (r.scores && r.scores[myId]) || 0),
      sprung: st.sprung || 0, treasure: st.treasure || 0, safe: st.safe || 0, cards: st.cards || 0
    });
    if (!res.just) return null;
    if (res.q.streak >= 3) earnDeeds(['devoted'], true);
    return res;
  }

  function recordResult(r) {
    var note = $('unlock-note');
    note.hidden = true;
    var qr = recordQuest(r);
    if (qr) {
      note.innerHTML = '<span>📅 Daily quest complete! ' + qr.quest.icon + ' ' + esc(qr.quest.text) + '</span>' +
        (qr.q.streak > 1 ? '<small>🔥 ' + qr.q.streak + '-day streak</small>' : '<small>Come back tomorrow for a new one</small>');
      note.hidden = false;
      Sound.chest();
    }
    if (!r.final || recorded[r.matchId]) return;
    recorded[r.matchId] = 1;
    var before = profile.wins;
    var beforeDeeds = deedCount();
    var oldTitle = L.titleFor(before);
    profile.games++;
    if (r.winner === myId) profile.wins++;
    saveProfile();
    var mySt = (r.stats && r.stats[myId]) || {};
    var newDeeds = earnDeeds(L.matchDeeds({
      won: r.winner === myId, mode: r.mode, rounds: r.round ? r.round.n : 0, players: activeIds(r).length,
      hardBot: r.botLevel === 'hard' && botIds(r).length > 0, humans: humanIds(r).length, solo: !!r.solo,
      hit: mySt.hit || 0, cursed: mySt.cursed || 0,
      worstGap: matchTrack.id === r.matchId ? matchTrack.worstGap : 0,
      series: !!(modeOf(r).bestOf && r.winner === myId), games: profile.games
    }), true);
    var news = [];
    L.CRESTS.forEach(function (c) {
      if (c.deeds && c.deeds > beforeDeeds && c.deeds <= deedCount()) news.push('Unlocked: ' + c.name + ' crest');
    });
    if (L.titleFor(profile.wins) !== oldTitle) news.push('New title: ' + L.titleFor(profile.wins) + '!');
    L.COLORS.concat(L.CRESTS).forEach(function (x) {
      if (!x.deeds && x.wins > before && x.wins <= profile.wins) news.push('Unlocked: ' + x.name + (L.COLORS.indexOf(x) !== -1 ? ' banner' : ' crest'));
    });
    if (news.length || newDeeds.length) {
      note.innerHTML = (qr ? note.innerHTML : '') + (news.length ? '<span>🎉 ' + esc(news.join(' · ')) + '</span>' : '') +
        (newDeeds.length ? '<span class="deed-chips">' + newDeeds.map(function (id) {
          var d = deedById(id);
          return '<i>' + d.icon + ' ' + esc(d.name) + '</i>';
        }).join('') + '</span>' : '') + '<small>New in the Armory</small>';
      note.hidden = false;
      Sound.chest();
    }
    if (roomCode) net.update('rooms/' + roomCode + '/players/' + myId, { title: L.titleFor(profile.wins) });
  }
 
  $('btn-rematch').addEventListener('click', function () {
    if (!roomCode) return;
    $('btn-rematch').disabled = true;
    net.set('rooms/' + roomCode + '/rematch', myId);
  });
 
  // ------------------------------------------------------------ modals
  function wireModal(m) {
    m.addEventListener('click', function (e) {
      if (e.target.hasAttribute('data-close')) m.hidden = true;
    });
  }
  var helpModal = $('modal-help');
  var diagModal = $('modal-diag');
  wireModal(helpModal);
  wireModal(diagModal);
  wireModal($('modal-armory'));
  $('btn-help').addEventListener('click', function () { helpModal.hidden = false; });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { helpModal.hidden = true; diagModal.hidden = true; $('modal-armory').hidden = true; }
  });
 
  // ------------------------------------------------------------ connection check
  // Step-by-step test of everything Create Room needs, with a copyable report.
  var diagRunning = false;
  $('btn-diag').addEventListener('click', openDiag);
  window.TB_OPEN_DIAG = openDiag;
  $('btn-diag-copy').addEventListener('click', function () {
    var b = this;
    window.TB_DIAG.copy(window.TB_DIAG.report(), function (ok) {
      b.textContent = ok ? 'Copied! Paste it to Claude' : 'Copy failed, take a screenshot';
      setTimeout(function () { b.textContent = 'Copy report'; }, 3000);
    });
  });
 
  function openDiag() {
    diagModal.hidden = false;
    if (diagRunning) return;
    diagRunning = true;
    var list = $('diag-list');
    list.innerHTML = '';
    function row(label) {
      var li = document.createElement('li');
      li.innerHTML = '<span class="s wait">…</span><span><b></b><span class="d"></span></span>';
      li.querySelector('b').textContent = label;
      list.appendChild(li);
      return function (ok, detail) {
        var s = li.querySelector('.s');
        s.className = 's ' + (ok === null ? 'wait' : ok ? 'ok' : 'bad');
        s.textContent = ok === null ? '…' : ok ? '✓' : '✗';
        li.querySelector('.d').textContent = detail || '';
        if (ok !== null) diag('check', (ok ? 'OK ' : 'FAIL ') + label + (detail ? ': ' + detail : ''));
      };
    }
    var files = row('Game files');
    var versions = [L.VERSION, N.VERSION, APP_VERSION, window.TB_BUILD];
    var same = versions.every(function (v) { return v === APP_VERSION; });
    files(same, same ? 'All version ' + APP_VERSION : 'Mixed versions: logic ' + L.VERSION + ', net ' + N.VERSION + ', app ' + APP_VERSION + ', page ' + window.TB_BUILD + '. Re-upload all files.');
 
    if (useLocal) {
      row('Mode')(true, 'Local test mode: rooms only work between tabs of this browser.');
      diagRunning = false;
      return;
    }
    var sdk = row('Firebase library');
    var hasSdk = typeof firebase !== 'undefined' && !!firebase.database;
    sdk(hasSdk, hasSdk ? 'Version ' + firebase.SDK_VERSION : 'Blocked or failed to download. In Brave, turn Shields off for this site.');
    row('Database address')(/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(firebaseio\.com|firebasedatabase\.app)\/?$/.test(FIREBASE_CONFIG.databaseURL), FIREBASE_CONFIG.databaseURL);
    if (!hasSdk) { diagRunning = false; return; }
 
    var conn = row('Connected to database');
    var read = row('Read test');
    var write = row('Write test');
    var stage = 'conn';
    mainReady.then(function () {
      return new Promise(function (res, rej) {
        var started = Date.now();
        (function wait() {
          if (dbConnected) return res();
          if (Date.now() - started > 9000) return rej(new Error('No connection after 9 seconds. Brave Shields, an ad blocker, a firewall, or a wrong databaseURL can cause this.'));
          setTimeout(wait, 250);
        })();
      });
    }).then(function () {
      conn(true, 'Live connection OK');
      stage = 'read';
      return withTimeout(mainNet.get('rooms/TEST'), 8000, 'read');
    }).then(function (v) {
      read(true, 'Rules allow reading rooms');
      stage = 'write';
      if (v && v.players) return 'skip';
      return withTimeout(mainNet.set('rooms/TEST', { probe: true, createdAt: now() }), 8000, 'write');
    }).then(function (s) {
      write(true, s === 'skip' ? 'Skipped (test room in use)' : 'Rules allow creating rooms');
      if (s !== 'skip') mainNet.remove('rooms/TEST').catch(function () {});
    }).catch(function (e) {
      var m = friendly(e);
      if (stage === 'conn') { conn(false, m); read(false, 'Skipped'); write(false, 'Skipped'); }
      else if (stage === 'read') { read(false, m); write(false, 'Skipped'); }
      else write(false, m);
    }).then(function () { diagRunning = false; });
  }
 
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
  if (urlRoom && els.name.value) {
    mainReady.then(function () {
      return mainNet.get('rooms/' + urlRoom + '/players/' + myId);
    }).then(function (p) {
      if (p) { useNet(false); enterRoom(urlRoom); }
    }).catch(function () {});
  }
 
  // Exposed for automated tests only.
  window.__tb = { get net() { return net; }, get room() { return room; }, get myId() { return myId; }, get sel() { return sel; }, profile: profile };
})();
 