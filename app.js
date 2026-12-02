/* =====================================================================
 * Trapdoor Blitz: Castle Edition (v2.0.0)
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
 
  var APP_VERSION = '2.0.0';
  var L = window.TrapdoorLogic;
  var N = window.TrapdoorNet;
  // index.html's startup check names the missing file; just stop here.
  if (!L || !N) return;
  window.__tbBooted = APP_VERSION;
 
  var START_COUNTDOWN_MS = 3000;  // "3, 2, 1" before a match / after a pause
  var NEW_HALL_LEAD_MS = 1700;    // extra beat to show "A new hall opens!"
  var RESOLVE_GRACE_MS = 400;     // host waits this long past the deadline for late writes
  var FALL_AT_MS = 1700;          // when used doors collapse during the reveal
  var ROOM_TTL_MS = 6 * 60 * 60 * 1000;
  var EMOTES = [['👑', 'Huzzah!'], ['😂', 'Ha ha!'], ['😱', 'Mercy!'], ['🔥', 'Feel my wrath!'], ['🤝', 'Well fought!']];
 
  function diag(kind, msg) { if (window.TB_DIAG) window.TB_DIAG.add(kind, msg); }
  function alarm(title, msg) { if (window.TB_ALERT) window.TB_ALERT(title, msg); }
 
  // ------------------------------------------------------------ boot
  var params = new URLSearchParams(location.search);
  var configured = !/YOUR_/.test(FIREBASE_CONFIG.apiKey + FIREBASE_CONFIG.databaseURL);
  var forceLocal = params.get('local') === '1';
  var useLocal = !configured || forceLocal;
  var net = useLocal ? new N.LocalNet() : new N.FirebaseNet(FIREBASE_CONFIG);
  diag('boot', 'app ' + APP_VERSION + ', mode ' + net.mode + ', db ' + FIREBASE_CONFIG.databaseURL +
       ', firebase sdk ' + (typeof firebase !== 'undefined' ? firebase.SDK_VERSION : 'missing'));
  var netReady;
  try {
    netReady = net.init();
  } catch (e) {
    netReady = Promise.reject(e);
  }
  netReady = netReady.then(function () { diag('net', 'init ok'); }, function (e) {
    diag('net', 'init failed: ' + (e && e.message));
    showError(e.message, true);
    alarm('Database setup failed', e.message);
    throw e;
  });
  netReady.catch(function () {}); // handled above; stop "unhandled rejection" noise
 
  // Firebase queues writes forever while offline, which looks like "nothing
  // happens". Track the connection so we can say so.
  var dbConnected = useLocal;
  var everConnected = useLocal;
  netReady.then(function () {
    net.onConnectionChange(function (c) {
      dbConnected = c;
      if (c) everConnected = true;
      diag('net', c ? 'connected to database' : 'not connected to database');
    });
    if (!useLocal) {
      setTimeout(function () {
        if (!everConnected) {
          var m = 'Can’t reach the Firebase database after 8 seconds. In Brave, tap the lion icon and turn Shields off for this site, then reload. Also check that databaseURL in app.js matches the address on your Firebase Realtime Database page.';
          diag('net', 'never connected after 8s');
          if (!roomCode) showError(m, true);
        }
      }, 8000);
    }
  }).catch(function () {});
 
  window.TB_EXTRA_REPORT = function () {
    return 'mode=' + net.mode + ' connected=' + dbConnected + ' everConnected=' + everConnected +
      ' room=' + roomCode + ' db=' + FIREBASE_CONFIG.databaseURL +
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
 
  // ------------------------------------------------------------ state
  var roomCode = null;
  var room = null;
  var unsubRoom = null;
  var hostTimer = { key: null, t: null };
  var migrateTimer = null;
 
  var sel = { round: 0, claim: null, trap: null };
  var mode = 'claim';
  var shownRound = 0;          // board drawn for this round number
  var shownHall = null;        // board (hall) number currently built
  var shownReveal = 0;         // reveal animation played for this round number
  var shownMatch = null;       // matchId whose result effects already played
  var lastTick = null;
  var displayedScores = {};    // what the HUD currently shows
  var seenEmote = {};
  var revealTimers = [];
 
  // ------------------------------------------------------------ dom
  var $ = function (id) { return document.getElementById(id); };
  var els = {
    name: $('input-name'), code: $('input-code'), homeError: $('home-error'), busyNote: $('busy-note'),
    modeNote: $('mode-note'),
    lobbyCode: $('lobby-code'), copyHint: $('copy-hint'), playerList: $('player-list'),
    ready: $('btn-ready'), lobbyHint: $('lobby-hint'), lobbyCrowns: $('lobby-crowns'),
    board: $('board'), status: $('status-line'), countdown: $('overlay-countdown'), hall: $('hall-banner'),
    timer: $('hud-timer'), fill: $('timer-fill'), round: $('hud-round'),
    meName: $('hud-me-name'), meScore: $('hud-me-score'), meStreak: $('hud-me-streak'),
    oppName: $('hud-opp-name'), oppScore: $('hud-opp-score'), oppStreak: $('hud-opp-streak'),
    modeClaim: $('mode-claim'), modeTrap: $('mode-trap'),
    modeClaimVal: $('mode-claim-val'), modeTrapVal: $('mode-trap-val'),
    emotes: $('emotes'), emoteMe: $('emote-me'), emoteOpp: $('emote-opp'),
    banner: $('banner'), toast: $('toast'), app: $('app')
  };
  $('build-tag').textContent = 'v' + APP_VERSION + (useLocal ? ' · local' : '');
 
  function show(screen) {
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
    toastTimer = setTimeout(function () { els.toast.hidden = true; }, 2400);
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
    return (id && r.players && r.players[id] && r.players[id].name) || 'Foe';
  }
  function allOnline(r) {
    var ids = seatIds(r);
    return ids.length === 2 && ids.every(function (id) { return r.players[id].online; });
  }
  function getName() {
    return els.name.value.trim().replace(/\s+/g, ' ').slice(0, 14);
  }
  function blankStats() { return { sprung: 0, hit: 0, clash: 0, crowns: 0, best: 0 }; }
  function usedOf(rd) { return (rd && typeof rd.used === 'string' && rd.used.length === L.TILE_COUNT) ? rd.used : L.freshUsed(); }
  function crownOf(rd) { return rd && typeof rd.crown === 'number' ? rd.crown : null; }
 
  // ------------------------------------------------------------ home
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
 
  els.code.addEventListener('input', function () {
    var v = L.normalizeRoomCode(els.code.value);
    if (v !== els.code.value) els.code.value = v;
  });
  els.code.addEventListener('keydown', function (e) { if (e.key === 'Enter') joinRoom(); });
  els.name.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') (urlRoom ? joinRoom : createRoom)();
  });
 
  $('btn-create').addEventListener('click', function () { diag('ui', 'Create Room tapped'); createRoom(); });
  $('btn-join').addEventListener('click', function () { diag('ui', 'Join Room tapped'); joinRoom(); });
 
  function requireName() {
    var n = getName();
    if (!n) { showError('Enter thy name first.'); els.name.focus(); return null; }
    store('tb-name', n);
    return n;
  }
 
  var busyTimer = null;
  function busy(on, btn, slowMsg) {
    $('btn-create').disabled = on;
    $('btn-join').disabled = on;
    $('btn-create').classList.remove('working');
    $('btn-join').classList.remove('working');
    clearTimeout(busyTimer);
    els.busyNote.textContent = '';
    if (on) {
      if (btn) btn.classList.add('working');
      busyTimer = setTimeout(function () { els.busyNote.textContent = slowMsg || 'Still knocking on the castle gates…'; }, 3000);
    }
  }
 
  function failed(what, e) {
    var m = friendly(e);
    diag(what, 'failed: ' + ((e && e.message) || e));
    showError(m, true);
    alarm(what + ' failed', m);
  }
 
  function createRoom() {
    var name = requireName();
    if (!name) return;
    showError('');
    busy(true, $('btn-create'));
    diag('create', 'start');
    netReady.then(function () {
      diag('create', 'network ready, claiming a room code');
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
      failed('Create Room', e);
    });
  }
 
  function joinRoom() {
    var name = requireName();
    if (!name) return;
    var code = L.normalizeRoomCode(els.code.value);
    if (code.length !== 4) { showError('Room codes are 4 characters.'); els.code.focus(); return; }
    showError('');
    busy(true, $('btn-join'));
    var full = false;
    netReady.then(function () {
      return withTimeout(net.get('rooms/' + code), 10000, 'finding the room');
    }).then(function (existing) {
      if (!existing || !existing.players) throw new Error('Room ' + code + ' not found.');
      // Keep a listener open so the transaction runs against fresh data.
      var warm = net.on('rooms/' + code, function () {});
      return withTimeout(net.transaction('rooms/' + code + '/players', function (ps) {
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
      }), 10000, 'joining the room').then(function (res) {
        warm();
        if (!res.committed) throw new Error(full ? 'Room ' + code + ' is full.' : 'Could not join room.');
        enterRoom(code);
      }, function (e) { warm(); throw e; });
    }).then(function () {
      busy(false);
    }, function (e) {
      busy(false);
      var m = (e && e.message) || '';
      if (/not found|is full/.test(m)) { showError(m); diag('join', m); }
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
    shownRound = 0; shownReveal = 0; shownMatch = null; shownHall = null;
    seenEmote = {};
    var url = new URL(location.href);
    url.searchParams.set('room', code);
    history.replaceState(null, '', url.toString());
    diag('room', 'entered ' + code);
 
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
    clearReveal();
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
    if (!r) { teardown(); toast('The room was closed.'); return; }
    if (!r.players || !r.players[myId]) { teardown(); toast('You left the room.'); return; }
    room = r;
 
    if (r.hostId === myId) hostTick(r);
    else watchHost(r);
 
    if (r.status === 'lobby') renderLobby(r);
    else if (r.status === 'playing' && r.round) renderGame(r);
    else if (r.status === 'over') renderResult(r);
    renderEmotes(r);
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
 
  // A new round keeps the same hall (board) with its fallen doors, unless too
  // few doors are left standing; then a fresh hall is built.
  function newRound(n, lead, prev) {
    var t = now();
    var values, used, fresh, hall;
    var prevUsed = prev ? (typeof prev.usedNext === 'string' ? prev.usedNext : usedOf(prev)) : null;
    if (!prev || L.needsNewBoard(prevUsed)) {
      values = L.generateBoard();
      used = L.freshUsed();
      fresh = true;
      hall = ((prev && prev.hall) || 0) + 1;
      if (prev) lead += NEW_HALL_LEAD_MS;
    } else {
      values = prev.values;
      used = prevUsed;
      fresh = false;
      hall = prev.hall || 1;
    }
    return {
      n: n, phase: 'choose', values: values, used: used, crown: L.pickCrown(used),
      fresh: fresh, hall: hall, startAt: t + lead, deadline: t + lead + L.ROUND_MS
    };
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
        cur.scores = {}; cur.stats = {}; cur.streaks = {};
        ids.forEach(function (id) { cur.scores[id] = 0; cur.stats[id] = blankStats(); cur.streaks[id] = 0; });
        cur.round = newRound(1, START_COUNTDOWN_MS, null);
        cur.winner = null;
        cur.rematch = null;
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
        var ids = seatIds(cur);
        var used = usedOf(cur.round);
        cur.streaks = cur.streaks || {};
        var out = L.resolveRound(cur.round.values, ids, moves || {}, {
          used: used, crown: crownOf(cur.round), streaks: cur.streaks
        });
        cur.scores = cur.scores || {};
        cur.stats = cur.stats || {};
        ids.forEach(function (id) {
          var p = out.perPlayer[id];
          var st = cur.stats[id] || blankStats();
          cur.scores[id] = (cur.scores[id] || 0) + p.delta;
          if (p.trapped) st.sprung = (st.sprung || 0) + 1;
          if (p.outcome === 'trapped') st.hit = (st.hit || 0) + 1;
          if (p.outcome === 'clash') st.clash = (st.clash || 0) + 1;
          if (p.crown) st.crowns = (st.crowns || 0) + 1;
          cur.streaks[id] = p.outcome === 'claim' ? p.streak : 0;
          st.best = Math.max(st.best || 0, cur.streaks[id]);
          cur.stats[id] = st;
        });
        cur.round.phase = 'reveal';
        cur.round.result = out.perPlayer;
        cur.round.fallen = out.fallen.length ? out.fallen : null;
        cur.round.usedNext = L.markUsed(used, out.fallen);
        cur.round.revealEnd = now() + L.REVEAL_MS;
        cur.winner = L.checkWinner(cur.scores) || null;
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
      if (cur.winner) {
        cur.status = 'over';
        cur.endedAt = now();
        cur.wins = cur.wins || {};
        cur.wins[cur.winner] = (cur.wins[cur.winner] || 0) + 1;
        return cur;
      }
      if (!allOnline(cur)) {
        if (cur.round.phase === 'paused') return;
        cur.round.phase = 'paused';
        return cur;
      }
      cur.round = newRound(n + 1, cur.round.phase === 'paused' ? START_COUNTDOWN_MS : 0, cur.round);
      return cur;
    }).then(function () {
      net.remove('moves/' + code + '/r' + n);
    }).catch(function (e) { diag('host', 'advance failed: ' + (e && e.message)); });
  }
 
  // ------------------------------------------------------------ lobby
  function crownsLine(r, opp) {
    var w = r.wins || {};
    var a = w[myId] || 0, b = (opp && w[opp]) || 0;
    if (!a && !b) return '';
    return '👑 Crowns won: You ' + a + ' · ' + b + ' ' + playerName(r, opp);
  }
 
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
        '</span><span class="pname">' + esc(p.name) + (mine ? ' (you)' : '') + (id === r.hostId ? ' ♛' : '') +
        '</span>' + tag + '</li>';
    });
    if (ids.length < 2) html += '<li class="empty">Waiting for a challenger…</li>';
    els.playerList.innerHTML = html;
 
    var me = r.players[myId];
    els.ready.textContent = me.ready ? 'Ready ✓ (tap to cancel)' : "I'm Ready";
    els.ready.classList.toggle('is-ready', !!me.ready);
 
    var opp = oppId(r);
    var hint;
    if (!opp) hint = 'Share the invite link. The match starts when both players are ready.';
    else if (!r.players[opp].online) hint = playerName(r, opp) + ' went offline…';
    else if (me.ready && r.players[opp].ready) hint = 'Both ready. To arms!';
    else if (me.ready) hint = 'Waiting for ' + playerName(r, opp) + ' to ready up…';
    else hint = 'Tap Ready when thou art set.';
    els.lobbyHint.textContent = hint;
    els.lobbyCrowns.textContent = crownsLine(r, opp);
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
 
  // ------------------------------------------------------------ game board
  function tileHTML(i, v) {
    return '<button class="tile" role="gridcell" data-i="' + i + '" data-v="' + v + '" style="--i:' + i + '">' +
      '<span class="door">' +
        '<svg class="crown-ic" viewBox="0 0 24 24"><use href="#i-crown"/></svg>' +
        '<span class="coin">' + v + '</span><span class="x2">×2</span>' +
        '<svg class="ic ic-claim" viewBox="0 0 24 24"><use href="#i-sword"/></svg>' +
        '<svg class="ic ic-trap" viewBox="0 0 24 24"><use href="#i-skull"/></svg>' +
      '</span><span class="marks"></span></button>';
  }
 
  function buildBoard(rd) {
    var html = '';
    for (var i = 0; i < L.TILE_COUNT; i++) html += tileHTML(i, rd.values[i]);
    els.board.innerHTML = html;
    els.board.classList.remove('fresh');
    void els.board.offsetWidth;
    els.board.classList.add('fresh');
    shownHall = rd.hall || 1;
  }
 
  // Reset per-round decorations and show which doors have fallen.
  function dressBoard(rd) {
    var used = usedOf(rd);
    var crown = crownOf(rd);
    var tiles = els.board.children;
    for (var i = 0; i < tiles.length; i++) {
      var t = tiles[i];
      var gone = L.isUsed(used, i);
      var v = rd.values[i];
      t.className = 'tile' + (gone ? ' fallen' : '') + (i === crown && !gone ? ' crown' : '');
      t.disabled = gone;
      if (t.getAttribute('data-v') !== String(v)) {
        t.setAttribute('data-v', v);
        t.querySelector('.coin').textContent = v;
      }
      var label = gone ? 'Fallen door' : 'Door worth ' + L.tileValue(rd.values, i, crown) + ' gold' + (i === crown ? ', crown door' : '');
      t.setAttribute('aria-label', label);
      t.querySelector('.marks').innerHTML = '';
      var extra = t.querySelectorAll('.badge-clash, .float');
      for (var k = 0; k < extra.length; k++) extra[k].remove();
    }
  }
 
  function tileEl(i) { return els.board.children[i]; }
 
  function paintSelection() {
    var tiles = els.board.children;
    for (var i = 0; i < tiles.length; i++) {
      tiles[i].classList.toggle('my-claim', sel.claim === i);
      tiles[i].classList.toggle('my-trap', sel.trap === i);
    }
    var rd = room && room.round;
    els.modeClaimVal.textContent = sel.claim === null || !rd ? '—' : L.tileValue(rd.values, sel.claim, crownOf(rd));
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
        els.status.textContent = 'Set! Change thy mind until the sand runs out';
      } else {
        els.status.textContent = m === 'claim' ? 'Choose a door to CLAIM' : 'Now set a TRAP on another door';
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
    if (L.isUsed(usedOf(room.round), i)) return;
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
    var p = (sel.claim === null && sel.trap === null) ? net.remove(path) : net.set(path, { claim: sel.claim, trap: sel.trap });
    if (p && p.catch) p.catch(function (e) { diag('move', 'write failed: ' + (e && e.message)); });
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
 
  function setStreaks(r, opp) {
    [[myId, els.meStreak], [opp, els.oppStreak]].forEach(function (pair) {
      var s = (r.streaks && pair[0] && r.streaks[pair[0]]) || 0;
      var el = pair[1];
      if (s >= L.STREAK_FROM - 1) {
        el.hidden = false;
        el.textContent = '🔥 ' + s;
        el.title = 'Hot streak: next safe claim earns +' + L.STREAK_BONUS;
      } else el.hidden = true;
    });
  }
 
  function clearReveal() {
    revealTimers.forEach(clearTimeout);
    revealTimers = [];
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
      shownRound = 0; shownReveal = 0; shownHall = null;
    }
 
    if (shownRound !== rd.n) {
      shownRound = rd.n;
      clearReveal();
      sel = { round: rd.n, claim: null, trap: null };
      mode = 'claim';
      lastTick = null;
      var newHall = rd.fresh || shownHall !== (rd.hall || 1) || els.board.children.length !== L.TILE_COUNT;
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
      var c = crownOf(rd);
      if (c !== null) {
        revealTimers.push(setTimeout(function () { FX.burstAt(tileEl(c), 'spark', 14); }, newHall ? 700 : 150));
      }
    }
 
    var oppOnline = opp && r.players[opp].online;
    if (rd.phase === 'paused' || !oppOnline) {
      els.banner.hidden = false;
      els.banner.textContent = playerName(r, opp) + ' disconnected. Waiting for them to return…';
    } else {
      els.banner.hidden = true;
    }
 
    if (rd.phase === 'reveal' && shownReveal !== rd.n) {
      shownReveal = rd.n;
      playReveal(r, ids, opp);
    } else if (rd.phase !== 'reveal') {
      setScores(r, ids);
      setStreaks(r, opp);
    }
  }
 
  function chip(who, kind) {
    return '<span class="mark ' + who + ' ' + kind + '"><svg viewBox="0 0 24 24"><use href="#i-' +
      (kind === 'trap' ? 'skull' : 'sword') + '"/></svg>' + (who === 'me' ? 'You' : 'Foe') + '</span>';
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
    els.status.textContent = 'The doors are revealed!';
 
    function mark(i, who, kind) {
      if (i === null) return;
      tileEl(i).querySelector('.marks').insertAdjacentHTML('beforeend', chip(who, kind));
    }
    if (oClaim !== null) tileEl(oClaim).classList.add('opp-claim');
    if (oTrap !== null) tileEl(oTrap).classList.add('opp-trap');
    mark(mClaim, 'me', 'claim');
    mark(mTrap, 'me', 'trap');
    mark(oClaim, 'opp', 'claim');
    mark(oTrap, 'opp', 'trap');
 
    revealTimers.push(setTimeout(function () {
      if (!room || !room.round || room.round.n !== rd.n) return;
      var boom = false, clash = false, scored = false, big = false;
      function outcome(p, claim) {
        if (claim === null) return;
        var t = tileEl(claim);
        if (p.outcome === 'clash') {
          clash = true;
        } else if (p.outcome === 'trapped') {
          boom = true;
          t.classList.add('boom');
          floatText(t, '−' + L.TRAP_PENALTY, 'minus');
          FX.burstAt(t, 'fire', 46);
          FX.burstAt(t, 'smoke', 12);
        } else if (p.outcome === 'claim') {
          scored = true;
          if (p.crown || p.bonus) big = true;
          t.classList.add('scored');
          floatText(t, '+' + p.delta + (p.crown ? ' 👑' : '') + (p.bonus ? ' 🔥' : ''), 'plus');
          FX.burstAt(t, 'gold', p.crown ? 40 : 10 + p.delta * 3);
        }
      }
      outcome(mine, mClaim);
      outcome(theirs, oClaim);
      if (clash) {
        var b = document.createElement('span');
        b.className = 'badge-clash';
        b.textContent = 'CLASH!';
        tileEl(mClaim).appendChild(b);
        FX.burstAt(tileEl(mClaim), 'steel', 50);
        Sound.clash();
        if (navigator.vibrate) navigator.vibrate([30, 30, 30]);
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
        Sound.score(big);
      }
      setScores(room, ids);
      setStreaks(room, opp);
      els.status.textContent = summary(mine, theirs, playerName(r, opp));
    }, 500));
 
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
 
  function summary(me, them, oppName) {
    if (me.outcome === 'clash') return 'CLASH! Nobody scores';
    function part(who, p) {
      if (p.outcome === 'trapped') return who + ' fell in a trap −' + L.TRAP_PENALTY;
      if (p.outcome === 'claim') return who + ' +' + p.delta + (p.crown ? ' crown!' : '') + (p.bonus ? ' streak!' : '');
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
 
  // ------------------------------------------------------------ emotes
  els.emotes.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-e]');
    if (!b || !roomCode || els.emotes.classList.contains('cooldown')) return;
    net.set('rooms/' + roomCode + '/emotes/' + myId, { e: +b.dataset.e, t: now() });
    els.emotes.classList.add('cooldown');
    setTimeout(function () { els.emotes.classList.remove('cooldown'); }, 1800);
  });
 
  function renderEmotes(r) {
    var em = r.emotes || {};
    var opp = oppId(r);
    [[myId, els.emoteMe], [opp, els.emoteOpp]].forEach(function (pair) {
      var id = pair[0], el = pair[1];
      var x = id && em[id];
      if (!x || !EMOTES[x.e]) return;
      if (x.t === seenEmote[id] || now() - x.t > 5000) return;
      seenEmote[id] = x.t;
      if (r.status !== 'playing') return;
      el.innerHTML = '<span class="em">' + EMOTES[x.e][0] + '</span>' + esc(EMOTES[x.e][1]);
      el.hidden = false;
      el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
      clearTimeout(el._t);
      el._t = setTimeout(function () { el.hidden = true; }, 2400);
      Sound.emote();
    });
  }
 
  // ------------------------------------------------------------ animation loop
  // Timer bar, countdown overlay, local lock, ticks.
  function frame() {
    requestAnimationFrame(frame);
    if (!room || room.status !== 'playing' || !room.round) return;
    var rd = room.round;
    var t = now();
    var fill = 1, label = '', cls = '';
 
    if (rd.phase === 'choose') {
      if (t < rd.startAt) {
        var c = Math.ceil((rd.startAt - t) / 1000);
        if (c <= 3) {
          if (els.countdown.hidden || els.countdown.dataset.c !== String(c)) {
            els.countdown.hidden = false;
            els.countdown.dataset.c = c;
            els.countdown.innerHTML = '<span class="pop">' + c + '</span>';
            Sound.tick(false);
          }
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
      var rr = Math.max(0, rd.revealEnd - t);
      fill = rr / L.REVEAL_MS;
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
    clearReveal();
    els.countdown.hidden = true;
    els.hall.hidden = true;
    var opp = oppId(r);
    var win = r.winner === myId;
    var title = $('result-title');
    title.textContent = win ? 'VICTORY' : 'DEFEAT';
    title.className = 'result-title ' + (win ? 'win' : 'lose');
    document.querySelector('.result-card').classList.toggle('lost', !win);
    $('result-eyebrow').textContent = win ? 'Thou hast outwitted ' + playerName(r, opp) : playerName(r, opp) + ' claims the crown';
    $('res-me-name').textContent = playerName(r, myId);
    $('res-opp-name').textContent = playerName(r, opp);
    $('res-me-score').textContent = (r.scores && r.scores[myId]) || 0;
    $('res-opp-score').textContent = (r.scores && r.scores[opp]) || 0;
    $('res-crowns').textContent = crownsLine(r, opp);
    var st = (r.stats && r.stats[myId]) || blankStats();
    $('stat-traps').textContent = st.sprung || 0;
    $('stat-hit').textContent = st.hit || 0;
    $('stat-clash').textContent = st.clash || 0;
    $('stat-crowns').textContent = st.crowns || 0;
    $('stat-streak').textContent = st.best || 0;
    $('stat-rounds').textContent = r.round ? r.round.n : 0;
 
    var rb = $('btn-rematch');
    var oppHere = opp && r.players[opp].online;
    rb.disabled = !oppHere || !!r.rematch;
    rb.textContent = !oppHere ? 'Thy foe has left' : r.rematch ? 'Starting…' : 'Rematch';
 
    var key = 'end-' + r.matchId;
    if (shownMatch !== key) {
      shownMatch = key;
      (win ? Sound.win : Sound.lose)();
      if (win) {
        FX.confetti(110);
        setTimeout(function () { FX.burstAt($('result-crown'), 'gold', 50); }, 500);
      }
    }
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
  $('btn-help').addEventListener('click', function () { helpModal.hidden = false; });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { helpModal.hidden = true; diagModal.hidden = true; }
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
    netReady.then(function () {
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
      return withTimeout(net.get('rooms/TEST'), 8000, 'read');
    }).then(function (v) {
      read(true, 'Rules allow reading rooms');
      stage = 'write';
      if (v && v.players) return 'skip';
      return withTimeout(net.set('rooms/TEST', { probe: true, createdAt: now() }), 8000, 'write');
    }).then(function (s) {
      write(true, s === 'skip' ? 'Skipped (test room in use)' : 'Rules allow creating rooms');
      if (s !== 'skip') net.remove('rooms/TEST').catch(function () {});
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
    netReady.then(function () {
      return net.get('rooms/' + urlRoom + '/players/' + myId);
    }).then(function (p) {
      if (p) enterRoom(urlRoom);
    }).catch(function () {});
  }
 
  // Exposed for automated tests only.
  window.__tb = { net: net, get room() { return room; }, get myId() { return myId; }, get sel() { return sel; } };
})();
 