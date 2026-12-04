// Trapdoor Blitz Arcade (8.10): three sister games played against a computer knight.
//   ⛏️ Treasure Hunt: dig doors to find a hidden chest, using hot/warm/cold clues.
//   🐉 Dragon's Hoard: push your luck. Open doors to grow a pile, bank it before you wake a dragon.
//   🎭 Memory Duel: flip two doors a turn to find matching pairs.
// The rules (ArcadeLogic) are pure and tested in Node; the screens use window.TB_API from app.js.
(function (root) {
  'use strict';

  // ---------------------------------------------------------------- rules
  var Logic = (function () {
    function rng0(r) { return r || Math.random; }
    function shuffle(a, r) { r = rng0(r); a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

    // Treasure Hunt: a 5x5 field, one chest. A dug door tells you how far the chest is.
    var HUNT_N = 5;
    function dist(a, b) { return Math.abs(Math.floor(a / HUNT_N) - Math.floor(b / HUNT_N)) + Math.abs(a % HUNT_N - b % HUNT_N); }
    function clue(i, chest) { var d = dist(i, chest); return d === 0 ? 'chest' : d === 1 ? 'hot' : d === 2 ? 'warm' : 'cold'; }
    function clueOk(c, d) { return c === 'chest' ? d === 0 : c === 'hot' ? d === 1 : c === 'warm' ? d === 2 : d >= 3; }
    /** Doors that could still hold the chest, given every clue so far ({ i: clue }). */
    function huntCandidates(dug) {
      var out = [];
      for (var i = 0; i < HUNT_N * HUNT_N; i++) {
        if (dug[i]) continue;
        var ok = Object.keys(dug).every(function (k) { return clueOk(dug[k], dist(+k, i)); });
        if (ok) out.push(i);
      }
      return out;
    }
    /** The computer knight's dig: a clever guess most of the time, a wild one now and then. */
    function huntBot(dug, smart, r) {
      r = rng0(r);
      var cands = huntCandidates(dug);
      var open = []; for (var i = 0; i < HUNT_N * HUNT_N; i++) if (!dug[i]) open.push(i);
      var pool = r() < smart && cands.length ? cands : open;
      return pool[Math.floor(r() * pool.length)];
    }

    // Dragon's Hoard: 9 doors a turn, 2 hide dragons. Bank your pile or keep opening.
    var HOARD_DOORS = 9, HOARD_DRAGONS = 2, HOARD_TARGET = 30;
    function hoardRow(r) {
      r = rng0(r);
      var row = [];
      for (var i = 0; i < HOARD_DOORS; i++) row.push(i < HOARD_DRAGONS ? 0 : 1 + Math.floor(r() * 5));
      return shuffle(row, r);   // 0 = a dragon
    }
    /** Should the computer knight bank? It gets bolder when it's behind. */
    function hoardBotBanks(pile, opened, mine, theirs) {
      if (mine + pile >= HOARD_TARGET) return true;
      var want = theirs - mine >= 10 ? 12 : 8;
      return pile >= want || opened >= 4;
    }

    // Memory Duel: 16 doors, 8 pairs.
    var MEM_ICONS = ['🤺', '🗡️', '🔮', '🏹', '⚗️', '🦇', '🦁', '🌿', '🥷', '🔧', '🐲', '👑'];
    function memDeck(r) {
      var icons = shuffle(MEM_ICONS, r).slice(0, 8);
      return shuffle(icons.concat(icons), r);
    }
    /** The bot remembers each door it has seen with some chance; it plays a known pair if it can. */
    function memBot(deck, gone, seen, r) {
      r = rng0(r);
      var open = []; for (var i = 0; i < deck.length; i++) if (!gone[i]) open.push(i);
      var known = Object.keys(seen).map(Number).filter(function (i) { return !gone[i]; });
      for (var a = 0; a < known.length; a++) for (var b = a + 1; b < known.length; b++) {
        if (deck[known[a]] === deck[known[b]]) return [known[a], known[b]];
      }
      var unknown = open.filter(function (i) { return !seen[i]; });
      var first = (unknown.length ? unknown : open)[Math.floor(r() * (unknown.length || open.length))];
      var match = known.filter(function (i) { return i !== first && deck[i] === deck[first]; })[0];
      if (match !== undefined) return [first, match];
      var rest = open.filter(function (i) { return i !== first && !seen[i]; });
      if (!rest.length) rest = open.filter(function (i) { return i !== first; });
      return [first, rest[Math.floor(r() * rest.length)]];
    }

    var GAMES = {
      hunt: { id: 'hunt', name: 'Treasure Hunt', icon: '⛏️', win: 12, desc: 'Take turns digging doors. Each dig says 🔥 hot (1 step from the chest), ♨️ warm (2) or ❄️ cold (3+). First to find the chest wins.' },
      hoard: { id: 'hoard', name: 'Dragon’s Hoard', icon: '🐉', win: 15, desc: 'Open doors to grow your pile of gold, then bank it. Wake a dragon and you lose the pile! First to bank 30 wins.' },
      memory: { id: 'memory', name: 'Memory Duel', icon: '🎭', win: 12, desc: 'Flip two doors a turn. Find a matching pair to keep it and go again. Most pairs wins.' }
    };
    return { GAMES: GAMES, HUNT_N: HUNT_N, dist: dist, clue: clue, huntCandidates: huntCandidates, huntBot: huntBot,
      HOARD_DOORS: HOARD_DOORS, HOARD_DRAGONS: HOARD_DRAGONS, HOARD_TARGET: HOARD_TARGET, hoardRow: hoardRow, hoardBotBanks: hoardBotBanks,
      MEM_ICONS: MEM_ICONS, memDeck: memDeck, memBot: memBot, shuffle: shuffle };
  })();

  if (typeof module !== 'undefined' && module.exports) { module.exports = Logic; return; }
  root.ArcadeLogic = Logic;

  // ---------------------------------------------------------------- screens
  var api = root.TB_API;
  if (!api || !document.getElementById('arcade')) return;
  var $ = function (id) { return document.getElementById(id); };
  var G = Logic.GAMES;
  var game = null, busy = false, timers = [];
  function later(f, ms) { timers.push(setTimeout(f, ms)); }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; busy = false; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function stats() { var p = api.profile(); p.arcade = p.arcade || {}; return p.arcade; }

  function open(id) {
    clearTimers();
    game = { id: id, me: 0, bot: 0, turn: 'me', over: false };
    $('ar-title').innerHTML = api.ic(G[id].icon) + ' ' + esc(G[id].name);
    $('ar-rules').textContent = G[id].desc;
    $('arcade').hidden = false;
    document.body.classList.add('in-arcade');
    ({ hunt: startHunt, hoard: startHoard, memory: startMemory })[id]();
    api.sound('hall');
  }
  function close() { clearTimers(); game = null; $('arcade').hidden = true; document.body.classList.remove('in-arcade'); }
  function scores(extra) {
    $('ar-score').innerHTML = '<span class="ar-me' + (game.turn === 'me' && !game.over ? ' on' : '') + '">You <b>' + game.me + '</b></span>' +
      '<span class="ar-vs">' + (extra || 'vs') + '</span><span class="ar-bot' + (game.turn === 'bot' && !game.over ? ' on' : '') + '">Sir Botsworth <b>' + game.bot + '</b></span>';
  }
  function say(t) { $('ar-msg').textContent = t; }
  function buttons(html) { $('ar-btns').innerHTML = html || ''; }
  function finish(won, draw) {
    game.over = true;
    var gold = won ? G[game.id].win : draw ? 5 : 2;
    var st = stats(); st[game.id] = st[game.id] || { w: 0, p: 0 }; st[game.id].p++; if (won) st[game.id].w++;
    api.addGold(gold);
    if (won && api.won) api.won(game.id);
    say((won ? '🏆 You win! ' : draw ? '🤝 A draw! ' : '😅 Sir Botsworth wins this time. ') + '+' + gold + ' 🪙');
    api.sound(won ? 'win' : 'lose');
    if (won) api.burst($('ar-board'));
    buttons('<button class="btn primary" data-ar="again">Play again</button><button class="btn ghost" data-ar="menu">Arcade</button>');
    scores();
  }

  // ---- Treasure Hunt
  function startHunt() {
    var N = Logic.HUNT_N;
    game.chest = Math.floor(Math.random() * N * N);
    game.dug = {};
    game.turn = 'me';
    $('ar-board').className = 'ar-board hunt';
    $('ar-board').innerHTML = Array.apply(null, Array(N * N)).map(function (_, i) { return '<button class="ar-t" data-i="' + i + '"></button>'; }).join('');
    say('Your dig! Tap a door.');
    buttons(''); scores('🔍');
  }
  var CLUE = { hot: ['🔥', 'Hot! The chest is 1 step away'], warm: ['♨️', 'Warm: 2 steps away'], cold: ['❄️', 'Cold: 3 or more steps away'], chest: ['💰', 'The chest!'] };
  function dig(i, who) {
    var c = Logic.clue(i, game.chest);
    game.dug[i] = c;
    var t = $('ar-board').children[i];
    t.className = 'ar-t dug ' + c + ' by-' + who;
    t.innerHTML = '<span>' + CLUE[c][0] + '</span>';
    t.disabled = true;
    api.sound(c === 'chest' ? 'chest' : 'creak');
    if (c === 'chest') { if (who === 'me') game.me = 1; else game.bot = 1; finish(who === 'me'); return true; }
    return false;
  }
  function huntTap(i) {
    if (game.turn !== 'me' || game.dug[i] || busy) return;
    if (dig(i, 'me')) return;
    say(CLUE[game.dug[i]][1] + '. Sir Botsworth is digging…');
    game.turn = 'bot'; scores('🔍');
    busy = true;
    later(function () {
      busy = false;
      if (!game || game.over) return;
      var j = Logic.huntBot(game.dug, 0.65);
      if (dig(j, 'bot')) return;
      game.turn = 'me'; scores('🔍');
      say('He found ' + CLUE[game.dug[j]][1].toLowerCase() + '. Your dig!');
    }, 1100);
  }

  // ---- Dragon's Hoard
  function startHoard() {
    game.turn = 'me';
    newHoardTurn();
  }
  function newHoardTurn() {
    game.row = Logic.hoardRow();
    game.open = {};
    game.pile = 0; game.opened = 0;
    $('ar-board').className = 'ar-board hoard';
    $('ar-board').innerHTML = game.row.map(function (_, i) { return '<button class="ar-t" data-i="' + i + '"></button>'; }).join('');
    scores('🎯 ' + Logic.HOARD_TARGET);
    if (game.turn === 'me') { say('Your turn: open a door. Pile: 0'); buttons('<button class="btn primary" data-ar="bank" disabled>Bank 0 🪙</button>'); }
    else { say('Sir Botsworth is opening doors…'); buttons(''); later(botHoardStep, 900); }
  }
  function openHoard(i) {
    var v = game.row[i], t = $('ar-board').children[i];
    game.open[i] = 1; game.opened++;
    t.disabled = true;
    if (!v) {
      t.className = 'ar-t dragon'; t.innerHTML = '<span>' + api.ic('🐉') + '</span>';
      api.sound('lose');
      var who = game.turn;
      say((who === 'me' ? 'ROAR! A dragon! You lose your pile of ' : 'ROAR! Sir Botsworth woke a dragon and lost ') + game.pile + '.');
      game.pile = 0;
      busy = true;
      later(function () { busy = false; if (!game || game.over) return; game.turn = who === 'me' ? 'bot' : 'me'; newHoardTurn(); }, 1400);
      return false;
    }
    t.className = 'ar-t gold'; t.innerHTML = '<span>' + v + '</span>';
    game.pile += v;
    api.sound('coins');
    return true;
  }
  function bank() {
    var who = game.turn;
    game[who] += game.pile;
    api.sound('chest');
    scores('🎯 ' + Logic.HOARD_TARGET);
    if (game[who] >= Logic.HOARD_TARGET) { finish(who === 'me'); return; }
    say((who === 'me' ? 'Banked ' : 'Sir Botsworth banked ') + game.pile + '!');
    busy = true;
    later(function () { busy = false; if (!game || game.over) return; game.turn = who === 'me' ? 'bot' : 'me'; newHoardTurn(); }, 1000);
  }
  function hoardTap(i) {
    if (game.turn !== 'me' || game.open[i] || busy || game.over) return;
    if (openHoard(i)) {
      say('Pile: ' + game.pile + '. Open another, or bank it?');
      buttons('<button class="btn primary" data-ar="bank">Bank ' + game.pile + ' 🪙</button>');
    } else buttons('');
  }
  function botHoardStep() {
    if (!game || game.over || game.turn !== 'bot') return;
    if (game.opened && Logic.hoardBotBanks(game.pile, game.opened, game.bot, game.me)) { bank(); return; }
    var closed = []; for (var i = 0; i < game.row.length; i++) if (!game.open[i]) closed.push(i);
    if (openHoard(closed[Math.floor(Math.random() * closed.length)])) { say('Sir Botsworth’s pile: ' + game.pile + '…'); later(botHoardStep, 800); }
  }

  // ---- Memory Duel
  function startMemory() {
    game.deck = Logic.memDeck();
    game.gone = {}; game.seen = {}; game.flip = [];
    game.turn = 'me';
    $('ar-board').className = 'ar-board memory';
    $('ar-board').innerHTML = game.deck.map(function (_, i) { return '<button class="ar-t" data-i="' + i + '"><span class="back"></span></button>'; }).join('');
    say('Your turn: flip two doors.');
    buttons(''); scores('🎭');
  }
  function show(i) { var t = $('ar-board').children[i]; t.classList.add('up'); t.innerHTML = '<span>' + api.ic(game.deck[i]) + '</span>'; api.sound('spin'); }
  function hide(i) { var t = $('ar-board').children[i]; t.classList.remove('up'); t.innerHTML = '<span class="back"></span>'; }
  function pairDone(a, b, who) {
    var same = game.deck[a] === game.deck[b];
    if (Math.random() < 0.6) game.seen[a] = 1;   // the bot half-remembers what it saw
    if (Math.random() < 0.6) game.seen[b] = 1;
    if (same) {
      game.gone[a] = game.gone[b] = 1;
      [a, b].forEach(function (i) { var t = $('ar-board').children[i]; t.className = 'ar-t up got by-' + who; t.disabled = true; });
      game[who]++;
      api.sound('chest');
      scores('🎭');
      if (Object.keys(game.gone).length === game.deck.length) { finish(game.me > game.bot, game.me === game.bot); return; }
      say(who === 'me' ? 'A pair! Go again.' : 'Sir Botsworth found a pair and goes again…');
      if (who === 'bot') later(botMemory, 1000);
    } else {
      busy = true;
      later(function () {
        busy = false; hide(a); hide(b);
        if (!game || game.over) return;
        game.turn = who === 'me' ? 'bot' : 'me'; scores('🎭');
        if (game.turn === 'bot') { say('Sir Botsworth’s turn…'); later(botMemory, 700); } else say('Your turn: flip two doors.');
      }, 1000);
    }
  }
  function memTap(i) {
    if (game.turn !== 'me' || busy || game.gone[i] || game.flip.indexOf(i) !== -1 || game.over) return;
    show(i); game.flip.push(i);
    if (game.flip.length === 2) { var f = game.flip; game.flip = []; pairDone(f[0], f[1], 'me'); }
  }
  function botMemory() {
    if (!game || game.over || game.turn !== 'bot') return;
    var mv = Logic.memBot(game.deck, game.gone, game.seen);
    show(mv[0]);
    later(function () { show(mv[1]); later(function () { pairDone(mv[0], mv[1], 'bot'); }, 700); }, 600);
  }

  // ---------------------------------------------------------------- wiring
  $('ar-board').addEventListener('click', function (e) {
    var t = e.target.closest('.ar-t');
    if (!t || !game || game.over) return;
    var i = +t.dataset.i;
    ({ hunt: huntTap, hoard: hoardTap, memory: memTap })[game.id](i);
  });
  $('ar-btns').addEventListener('click', function (e) {
    var b = e.target.closest('[data-ar]');
    if (!b || b.disabled) return;
    var a = b.dataset.ar;
    if (a === 'bank' && game && game.turn === 'me' && game.pile > 0 && !busy) { buttons(''); bank(); }
    else if (a === 'again') open(game.id);
    else if (a === 'menu') { close(); menu(); }
  });
  $('ar-close').addEventListener('click', close);
  function menu() {
    var st = stats();
    $('arcade-list').innerHTML = Object.keys(G).map(function (k) {
      var g = G[k], s = st[k];
      return '<button class="wide-tile ar-pick" data-game="' + k + '"><span class="wt-ic">' + g.icon + '</span><span class="wt-t"><b>' + esc(g.name) + '</b><small>' + esc(g.desc) + '</small>' +
        '<small class="ar-rec">' + (s ? 'Won ' + s.w + ' of ' + s.p : 'New!') + ' · win +' + g.win + ' 🪙</small></span><span class="wt-go">▶</span></button>';
    }).join('');
    $('modal-arcade').hidden = false;
  }
  $('arcade-list').addEventListener('click', function (e) {
    var b = e.target.closest('[data-game]');
    if (!b) return;
    $('modal-arcade').hidden = true;
    open(b.dataset.game);
  });
  $('btn-arcade').addEventListener('click', menu);
  root.__arcade = { open: open, get game() { return game; }, close: close };
})(typeof window !== 'undefined' ? window : this);
