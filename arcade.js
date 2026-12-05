// Trapdoor Blitz Arcade (8.10, polished in 9.0): three sister games played against a computer knight.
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
    function hoardBotBanks(pile, opened, mine, theirs, diff) {
      if (mine + pile >= HOARD_TARGET) return true;
      if (diff === 'easy') return pile >= 5 || opened >= 2;
      if (diff === 'hard') {
        // Plays the odds: keeps going while the next door is likely safe, and bolder when behind.
        var risk = HOARD_DRAGONS / (HOARD_DOORS - opened);
        var lead = mine - theirs;
        if (theirs >= HOARD_TARGET - 6 && mine + pile < HOARD_TARGET) return false;
        return pile >= (lead < -8 ? 16 : 11) || risk > 0.34;
      }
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

    // Bot difficulty: how often the bot thinks, how well it remembers, and what a win pays.
    var DIFFS = {
      easy: { id: 'easy', name: 'Easy', icon: '🐣', bot: 'Squire Bumble', smart: 0.3, mem: 0.3, pay: 0.6 },
      normal: { id: 'normal', name: 'Normal', icon: '⚔️', bot: 'Sir Botsworth', smart: 0.65, mem: 0.6, pay: 1 },
      hard: { id: 'hard', name: 'Hard', icon: '🐉', bot: 'Lord Ironclaw', smart: 0.95, mem: 0.95, pay: 1.6 }
    };
    var GAMES = {
      hunt: { id: 'hunt', name: 'Treasure Hunt', icon: '⛏️', win: 12, desc: 'Take turns digging doors. Each dig says 🔥 hot (1 step from the chest), ♨️ warm (2) or ❄️ cold (3+). First to find the chest wins.' },
      hoard: { id: 'hoard', name: 'Dragon’s Hoard', icon: '🐉', win: 15, desc: 'Open doors to grow your pile of gold, then bank it. Wake a dragon and you lose the pile! First to bank 30 wins.' },
      memory: { id: 'memory', name: 'Memory Duel', icon: '🎭', win: 12, desc: 'Flip two doors a turn. Find a matching pair to keep it and go again. Most pairs wins.' }
    };

    // ---- online duels (8.18): one shared state per game; only the player whose turn it is writes a move.
    // Keys are 'k' + door so the database keeps them as objects (not arrays). win: -1 playing, 0/1 a player, 2 a draw.
    function onNew(g, r, first) {
      r = rng0(r); first = first ? 1 : 0;
      if (g === 'hunt') return { chest: Math.floor(r() * HUNT_N * HUNT_N), dug: {}, by: {}, turn: first, first: first, win: -1 };
      if (g === 'hoard') return { row: hoardRow(r), open: {}, pile: 0, sc: [0, 0], turn: first, first: first, win: -1, bust: 0 };
      return { deck: memDeck(r), gone: {}, flip: [], miss: null, sc: [0, 0], turn: first, first: first, win: -1 };
    }
    function fixState(s) {
      ['dug', 'by', 'open', 'gone'].forEach(function (k) { s[k] = s[k] || {}; });
      s.flip = s.flip || []; s.sc = s.sc || [0, 0]; s.sc[0] = s.sc[0] || 0; s.sc[1] = s.sc[1] || 0;
      return s;
    }
    /** Applies player `who`'s move to a copy of the state. Returns null for a move that isn't allowed. */
    function onMove(g, s0, who, mv, r) {
      var s = fixState(JSON.parse(JSON.stringify(s0)));
      if (s.win !== -1 || s.turn !== who) return null;
      s.last = { who: who };
      if (g === 'hunt') {
        var i = mv.i;
        if (!(i >= 0 && i < HUNT_N * HUNT_N) || s.dug['k' + i]) return null;
        var c = clue(i, s.chest);
        s.dug['k' + i] = c; s.by['k' + i] = who; s.last.a = c === 'chest' ? 'chest' : 'dig'; s.last.c = c;
        if (c === 'chest') s.win = who; else s.turn = 1 - who;
        return s;
      }
      if (g === 'hoard') {
        if (mv.next) { if (!s.bust) return null; s.row = hoardRow(r); s.open = {}; s.pile = 0; s.bust = 0; s.last.a = 'row'; return s; }
        if (s.bust) return null;
        if (mv.bank) {
          if (!(s.pile > 0)) return null;
          s.sc[who] += s.pile; s.last.a = 'bank'; s.last.n = s.pile;
          if (s.sc[who] >= HOARD_TARGET) { s.win = who; return s; }
          s.turn = 1 - who; s.row = hoardRow(r); s.open = {}; s.pile = 0;
          return s;
        }
        var j = mv.i;
        if (!(j >= 0 && j < s.row.length) || s.open['k' + j]) return null;
        s.open['k' + j] = 1;
        if (!s.row[j]) { s.last.a = 'dragon'; s.last.n = s.pile; s.pile = 0; s.bust = 1; s.turn = 1 - who; return s; }
        s.pile += s.row[j]; s.last.a = 'gold';
        return s;
      }
      // memory
      var k = mv.i;
      if (!(k >= 0 && k < s.deck.length) || s.gone['k' + k] !== undefined || s.flip.indexOf(k) !== -1) return null;
      s.miss = null;
      s.flip.push(k); s.last.a = 'flip';
      if (s.flip.length === 2) {
        var a = s.flip[0], b = s.flip[1]; s.flip = [];
        if (s.deck[a] === s.deck[b]) {
          s.gone['k' + a] = who; s.gone['k' + b] = who; s.sc[who]++; s.last.a = 'pair';
          if (Object.keys(s.gone).length === s.deck.length) s.win = s.sc[0] > s.sc[1] ? 0 : s.sc[1] > s.sc[0] ? 1 : 2;
        } else { s.miss = [a, b]; s.turn = 1 - who; s.last.a = 'miss'; }
      }
      return s;
    }
    return { GAMES: GAMES, HUNT_N: HUNT_N, dist: dist, clue: clue, huntCandidates: huntCandidates, huntBot: huntBot,
      HOARD_DOORS: HOARD_DOORS, HOARD_DRAGONS: HOARD_DRAGONS, HOARD_TARGET: HOARD_TARGET, hoardRow: hoardRow, hoardBotBanks: hoardBotBanks,
      DIFFS: DIFFS, MEM_ICONS: MEM_ICONS, memDeck: memDeck, memBot: memBot, shuffle: shuffle, onNew: onNew, onMove: onMove, fixState: fixState };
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
  function diff() { var d = stats().diff; return Logic.DIFFS[d] || Logic.DIFFS.normal; }
  function BN() { return diff().bot; }
  function stats() { var p = api.profile(); p.arcade = p.arcade || {}; return p.arcade; }

  function open(id) {
    clearTimers();
    game = { id: id, me: 0, bot: 0, turn: 'me', over: false };
    $('ar-title').innerHTML = api.ic(G[id].icon) + ' ' + esc(G[id].name);
    prep(id);
    ({ hunt: startHunt, hoard: startHoard, memory: startMemory })[id]();
    api.sound('hall');
  }
  /** 9.0: shared setup for a fresh table: rules folded away once you know the game, no leftovers. */
  function prep(id) {
    var st = stats()[id];
    $('ar-rules').textContent = G[id].desc;
    $('ar-rules').hidden = !!(st && st.p >= 1);
    $('ar-result').hidden = true; $('ar-result').className = 'ar-result';
    $('ar-extra').innerHTML = ''; $('ar-extra').className = 'ar-extra';
    $('ar-turn').hidden = true;
    $('arcade').className = 'arcade g-' + id;
    $('arcade').hidden = false;
    document.body.classList.add('in-arcade');
  }
  /** Who's up: a big coloured banner, with a "thinking" dot animation for the other side. */
  function turnBanner(who, name) {
    var t = $('ar-turn');
    if (!who) { t.hidden = true; return; }
    t.hidden = false;
    t.className = 'ar-turn ' + who;
    t.innerHTML = who === 'me' ? '⚔️ <b>Your turn</b>' : (game && game.online ? '⏳ ' : '🤖 ') + '<b>' + esc(name) + '</b> is thinking<i class="dots"><i>.</i><i>.</i><i>.</i></i>';
  }
  function scoreCard(cls, av, name, val, on, bar) {
    return '<div class="ar-pl ' + cls + (on ? ' on' : '') + '"><span class="ar-av">' + api.ic(av) + '</span><span class="ar-pn"><small>' + esc(name) + '</small><b>' + val + '</b></span>' +
      (bar !== undefined ? '<span class="ar-bar"><i style="width:' + Math.min(100, Math.round(bar * 100)) + '%"></i></span>' : '') + '</div>';
  }
  /** A small "+N" that floats up from a door. */
  function floatAt(el, text, cls) {
    if (!el) return;
    var f = document.createElement('span');
    f.className = 'ar-float ' + (cls || '');
    f.textContent = text;
    el.appendChild(f);
    setTimeout(function () { f.remove(); }, 1100);
  }
  /** Result card over the board. */
  function resultCard(kind, line, gold, extra) {
    var r = $('ar-result');
    r.className = 'ar-result ' + kind;
    r.innerHTML = '<span class="arr-ic">' + (kind === 'win' ? '🏆' : kind === 'draw' ? '🤝' : '😅') + '</span><b>' + (kind === 'win' ? 'YOU WIN!' : kind === 'draw' ? 'A DRAW' : 'SO CLOSE!') + '</b>' +
      '<small>' + esc(line) + '</small><span class="arr-gold">+' + gold + ' 🪙</span>' + (extra ? '<span class="arr-x">' + extra + '</span>' : '');
    r.hidden = false;
  }
  function close() { clearTimers(); olLeave(); game = null; $('arcade').hidden = true; document.body.classList.remove('in-arcade'); }
  function scores(extra) {
    var hoard = game.id === 'hoard', T = Logic.HOARD_TARGET;
    $('ar-score').innerHTML = scoreCard('ar-me', api.heroIcon ? api.heroIcon() : '🛡️', 'You', game.me, game.turn === 'me' && !game.over, hoard ? game.me / T : undefined) +
      '<span class="ar-vs">' + (extra || 'vs') + '</span>' +
      scoreCard('ar-bot', diff().icon, BN(), game.bot, game.turn === 'bot' && !game.over, hoard ? game.bot / T : undefined);
    turnBanner(game.over ? null : game.turn, BN());
  }
  function say(t) { $('ar-msg').textContent = t; }
  function buttons(html) { $('ar-btns').innerHTML = html || ''; }
  function finish(won, draw) {
    game.over = true;
    var gold = won ? Math.round(G[game.id].win * diff().pay) : draw ? 5 : 2;
    var st = stats(); st[game.id] = st[game.id] || { w: 0, p: 0 }; st[game.id].p++; if (won) st[game.id].w++;
    var gs = st[game.id];
    gs.run = won ? (gs.run || 0) + 1 : 0;
    gs.best = Math.max(gs.best || 0, gs.run);
    if (api.save) api.save();
    api.addGold(gold);
    if (won && api.won) api.won(game.id);
    say((won ? '🏆 You win! ' : draw ? '🤝 A draw! ' : '😅 ' + BN() + ' wins this time. ') + '+' + gold + ' 🪙');
    api.sound(won ? 'win' : 'lose');
    if (won) api.burst($('ar-board'));
    resultCard(won ? 'win' : draw ? 'draw' : 'lose', 'You ' + game.me + ' · ' + BN() + ' ' + game.bot, gold,
      won && gs.run > 1 ? '🔥 ' + gs.run + ' wins in a row!' : won ? '🏅 Record: ' + gs.w + ' of ' + gs.p : 'Wins so far: ' + gs.w + ' of ' + gs.p);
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
    huntHints();
  }
  /** 9.0: doors the clues have ruled out fade away (not on Hard), and a counter says how many are left. */
  function huntHints(dugK, hard) {
    var dug = {};
    if (dugK) Object.keys(dugK).forEach(function (k) { dug[+String(k).replace('k', '')] = dugK[k]; });
    else Object.keys(game.dug || {}).forEach(function (k) { dug[k] = game.dug[k]; });
    var cands = Logic.huntCandidates(dug), show = hard === undefined ? diff().id !== 'hard' : !hard;
    var tiles = $('ar-board').children;
    for (var i = 0; i < tiles.length; i++) {
      var out = show && !dug[i] && cands.indexOf(i) === -1 && Object.keys(dug).length > 0;
      tiles[i].classList.toggle('out', out);
    }
    $('ar-extra').className = 'ar-extra hunt';
    $('ar-extra').innerHTML = '<span class="lg hot">🔥 1 step</span><span class="lg warm">♨️ 2 steps</span><span class="lg cold">❄️ 3+</span>' +
      (show && Object.keys(dug).length ? '<span class="lg left">🧭 Chest could be behind <b>' + cands.length + '</b> door' + (cands.length === 1 ? '' : 's') + '</span>' : '');
  }
  var CLUE = { hot: ['🔥', 'Hot! The chest is 1 step away'], warm: ['♨️', 'Warm: 2 steps away'], cold: ['❄️', 'Cold: 3 or more steps away'], chest: ['💰', 'The chest!'] };
  function dig(i, who) {
    var c = Logic.clue(i, game.chest);
    game.dug[i] = c;
    var t = $('ar-board').children[i];
    var prev = $('ar-board').querySelector('.last'); if (prev) prev.classList.remove('last');
    t.className = 'ar-t dug last ' + c + ' by-' + who;
    t.innerHTML = '<span>' + CLUE[c][0] + '</span>';
    t.disabled = true;
    api.sound(c === 'chest' ? 'chest' : 'creak');
    if (c !== 'chest') huntHints();
    if (c === 'chest') { if (who === 'me') game.me = 1; else game.bot = 1; finish(who === 'me'); return true; }
    return false;
  }
  function huntTap(i) {
    if (game.turn !== 'me' || game.dug[i] || busy) return;
    if (dig(i, 'me')) return;
    say(CLUE[game.dug[i]][1] + '. ' + BN() + ' is digging…');
    game.turn = 'bot'; scores('🔍');
    busy = true;
    later(function () {
      busy = false;
      if (!game || game.over) return;
      var j = Logic.huntBot(game.dug, diff().smart);
      if (dig(j, 'bot')) return;
      game.turn = 'me'; scores('🔍');
      say(BN() + ' found ' + CLUE[game.dug[j]][1].toLowerCase() + '. Your dig!');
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
    hoardMeter(0, 0, game.turn === 'me' ? game.me : game.bot);
    if (game.turn === 'me') { say('Your turn: open a door. Pile: 0'); buttons('<button class="btn primary" data-ar="bank" disabled>Bank 0 🪙</button>'); }
    else { say(BN() + ' is opening doors…'); buttons(''); later(botHoardStep, 900); }
  }
  /** 9.0: the pile, the chance the next door hides a dragon, and how far a bank would take you. */
  function hoardMeter(pile, opened, banked) {
    var left = Logic.HOARD_DOORS - opened, risk = left > 0 ? Logic.HOARD_DRAGONS / left : 1, pct = Math.round(risk * 100);
    var lvl = pct < 25 ? 'low' : pct < 40 ? 'mid' : 'high';
    var after = banked + pile, need = Logic.HOARD_TARGET - after;
    $('ar-extra').className = 'ar-extra hoard';
    $('ar-extra').innerHTML = '<div class="hm-pile"><span class="hm-coins">' + (pile ? Array(Math.min(8, Math.ceil(pile / 3)) + 1).join('<i></i>') : '') + '</span><b>💰 ' + pile + '</b><small>in the pile</small></div>' +
      '<div class="hm-risk ' + lvl + '"><small>🐉 Next door</small><span class="hm-bar"><i style="width:' + pct + '%"></i></span><b>' + pct + '% dragon</b></div>' +
      '<div class="hm-goal"><small>Bank now</small><b>' + (need <= 0 ? '🏆 WIN!' : after + '/' + Logic.HOARD_TARGET) + '</b></div>';
  }
  function openHoard(i) {
    var v = game.row[i], t = $('ar-board').children[i];
    game.open[i] = 1; game.opened++;
    t.disabled = true;
    if (!v) {
      t.className = 'ar-t dragon'; t.innerHTML = '<span>' + api.ic('🐉') + '</span>';
      api.sound('lose');
      if (api.buzz) api.buzz([30, 40, 60]);
      $('ar-stage').classList.remove('shake'); void $('ar-stage').offsetWidth; $('ar-stage').classList.add('shake');
      if (game.pile) floatAt(t, '−' + game.pile, 'bad');
      var who = game.turn;
      say((who === 'me' ? 'ROAR! A dragon! You lose your pile of ' : 'ROAR! ' + BN() + ' woke a dragon and lost ') + game.pile + '.');
      game.pile = 0;
      busy = true;
      later(function () { busy = false; if (!game || game.over) return; game.turn = who === 'me' ? 'bot' : 'me'; newHoardTurn(); }, 1400);
      return false;
    }
    t.className = 'ar-t gold'; t.innerHTML = '<span>' + v + '</span>';
    game.pile += v;
    api.sound('coins');
    floatAt(t, '+' + v);
    hoardMeter(game.pile, game.opened, game.turn === 'me' ? game.me : game.bot);
    return true;
  }
  function bank() {
    var who = game.turn;
    game[who] += game.pile;
    api.sound('chest');
    scores('🎯 ' + Logic.HOARD_TARGET);
    if (game[who] >= Logic.HOARD_TARGET) { finish(who === 'me'); return; }
    say((who === 'me' ? 'Banked ' : BN() + ' banked ') + game.pile + '!');
    floatAt($('ar-score').querySelector(who === 'me' ? '.ar-me' : '.ar-bot'), '+' + game.pile);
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
    if (game.opened && Logic.hoardBotBanks(game.pile, game.opened, game.bot, game.me, diff().id)) { bank(); return; }
    var closed = []; for (var i = 0; i < game.row.length; i++) if (!game.open[i]) closed.push(i);
    if (openHoard(closed[Math.floor(Math.random() * closed.length)])) { say(BN() + '’s pile: ' + game.pile + '…'); later(botHoardStep, 800); }
  }

  // ---- Memory Duel
  function startMemory() {
    game.deck = Logic.memDeck();
    game.gone = {}; game.seen = {}; game.flip = [];
    game.turn = 'me';
    $('ar-board').className = 'ar-board memory';
    $('ar-board').innerHTML = game.deck.map(function (_, i) { return '<button class="ar-t" data-i="' + i + '"><span class="back"></span></button>'; }).join('');
    game.combo = 0;
    say('Your turn: flip two doors.');
    buttons(''); scores('🎭');
    memExtra();
    if (diff().id === 'easy') {
      // A quick peek at every door to start (Easy only).
      busy = true;
      later(function () { for (var i = 0; i < game.deck.length; i++) show(i, true); say('👀 Quick, remember them!'); }, 300);
      later(function () { for (var i = 0; i < game.deck.length; i++) hide(i); busy = false; if (game && !game.over) say('Your turn: flip two doors.'); }, 2100);
    }
  }
  function memExtra() {
    var left = (game.deck.length - Object.keys(game.gone).length) / 2;
    $('ar-extra').className = 'ar-extra memory';
    $('ar-extra').innerHTML = '<span class="lg">🎴 <b>' + left + '</b> pair' + (left === 1 ? '' : 's') + ' left</span>' +
      (game.combo > 1 ? '<span class="lg combo">🔥 ' + game.combo + ' in a row!</span>' : '');
  }
  function show(i, quiet) { var t = $('ar-board').children[i]; t.classList.add('up'); t.innerHTML = '<span>' + api.ic(game.deck[i]) + '</span>'; if (!quiet) api.sound('spin'); }
  function hide(i) { var t = $('ar-board').children[i]; t.classList.remove('up'); t.innerHTML = '<span class="back"></span>'; }
  function pairDone(a, b, who) {
    var same = game.deck[a] === game.deck[b];
    if (Math.random() < diff().mem) game.seen[a] = 1;   // the bot half-remembers what it saw
    if (Math.random() < diff().mem) game.seen[b] = 1;
    if (same) {
      game.gone[a] = game.gone[b] = 1;
      [a, b].forEach(function (i) { var t = $('ar-board').children[i]; t.className = 'ar-t up got by-' + who; t.disabled = true; });
      game[who]++;
      game.combo = (game.combo || 0) + 1;
      api.sound('chest');
      scores('🎭');
      floatAt($('ar-board').children[b], game.combo > 1 ? '×' + game.combo + '!' : '+1');
      memExtra();
      if (Object.keys(game.gone).length === game.deck.length) { finish(game.me > game.bot, game.me === game.bot); return; }
      say(who === 'me' ? (game.combo > 1 ? '🔥 ' + game.combo + ' pairs in a row! Go again.' : 'A pair! Go again.') : BN() + ' found a pair and goes again…');
      if (who === 'bot') later(botMemory, 1000);
    } else {
      busy = true;
      game.combo = 0;
      [a, b].forEach(function (i) { var t = $('ar-board').children[i]; t.classList.add('miss'); });
      later(function () {
        busy = false; hide(a); hide(b);
        [a, b].forEach(function (i) { $('ar-board').children[i].classList.remove('miss'); });
        memExtra();
        if (!game || game.over) return;
        game.turn = who === 'me' ? 'bot' : 'me'; scores('🎭');
        if (game.turn === 'bot') { say(BN() + '’s turn…'); later(botMemory, 700); } else say('Your turn: flip two doors.');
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

  // ---------------------------------------------------------------- online duels with a friend (8.18)
  // rooms/{code}/arcade = { g, p0: {id, n}, p1: {id, n}, s: state, v: version, gone: {id: true} }
  var ol = null;   // { code, seat, room, off }
  var olFx = {};   // one-off timers keyed by version
  function olPath() { return 'rooms/' + ol.code + '/arcade'; }
  function olLink(code) { return location.origin + location.pathname + '?arcade=' + code + (/[?&]local=1/.test(location.search) ? '&local=1' : ''); }
  function olWatch(code, seat) {
    ol = { code: code, seat: seat, room: null, off: null, seenV: -1, paid: {} };
    var net = api.net();
    try { net.onDisconnectSet('rooms/' + code + '/arcade/gone/' + api.myId(), true); } catch (e) {}
    ol.off = net.on('rooms/' + code + '/arcade', function (r) { if (!ol || ol.code !== code) return; ol.room = r; olRender(); });
    $('arcade').hidden = false;
    document.body.classList.add('in-arcade');
  }
  function olLeave() {
    if (!ol) return;
    var net = api.net(), code = ol.code;
    if (ol.off) ol.off();
    net.set('rooms/' + code + '/arcade/gone/' + api.myId(), true).catch(function () {});
    try { net.cancelOnDisconnect('rooms/' + code + '/arcade/gone/' + api.myId()); } catch (e) {}
    ol = null;
  }
  function host(id) {
    var net = api.net(), code = '', tries = 0;
    api.ready().then(function attempt() {
      code = '';
      for (var i = 0; i < 4; i++) code += 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)];
      return net.transaction('rooms/' + code, function (cur) {
        if (cur) return;
        return { arcade: { g: id, p0: { id: api.myId(), n: api.name() }, s: Logic.onNew(id, null, 0), v: 0, t: net.serverNow() } };
      }).then(function (res) { if (!res.committed) { if (++tries < 5) return attempt(); throw new Error('No free code'); } });
    }).then(function () {
      $('modal-arcade').hidden = true;
      clearTimers(); game = { id: id, online: true, over: false };
      $('ar-title').innerHTML = api.ic(G[id].icon) + ' ' + esc(G[id].name) + ' <small class="ar-online-tag">online</small>';
      prep(id);
      olWatch(code, 0);
      api.sound('hall');
    }, function (e) { api.toast('Could not open an online table: ' + ((e && e.message) || e)); });
  }
  function join(raw) {
    var code = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (code.length !== 4) { api.toast('Codes are 4 letters.'); return; }
    var net = api.net(), why = '', warm = null;
    api.ready().then(function () {
      warm = net.on('rooms/' + code + '/arcade', function () {});   // Firebase: have the table cached before the transaction
      return net.get('rooms/' + code + '/arcade');
    }).then(function () {
      return net.transaction('rooms/' + code + '/arcade', function (a) {
        if (!a || !a.p0) { why = 'No arcade table with code ' + code + '.'; return; }
        if (a.p0.id === api.myId()) return a;
        if (a.p1 && a.p1.id !== api.myId()) { why = 'That table already has two players.'; return; }
        a.p1 = { id: api.myId(), n: api.name() };
        return a;
      });
    }).then(function (res) {
      if (warm) warm();
      if (!res.committed) { api.toast(why || 'Could not join ' + code + '.'); return; }
      var a = res.value, seat = a.p0.id === api.myId() ? 0 : 1;
      $('modal-arcade').hidden = true;
      clearTimers(); game = { id: a.g, online: true, over: false };
      $('ar-title').innerHTML = api.ic(G[a.g].icon) + ' ' + esc(G[a.g].name) + ' <small class="ar-online-tag">online</small>';
      prep(a.g);
      olWatch(code, seat);
      api.sound('hall');
    }, function (e) { if (warm) warm(); api.toast('Could not join: ' + ((e && e.message) || e)); });
  }
  function olSend(mv) {
    if (!ol || !ol.room) return;
    var seat = ol.seat, net = api.net();
    net.transaction(olPath(), function (a) {
      if (!a || !a.s || !a.p1) return;
      var ns = Logic.onMove(a.g, a.s, seat, mv);
      if (!ns) return;
      a.s = ns; a.v = (a.v || 0) + 1;
      return a;
    }).catch(function () { api.toast('The move didn’t reach your friend. Check your connection.'); });
  }
  function olRematch() {
    var net = api.net();
    net.transaction(olPath(), function (a) {
      if (!a || !a.s || a.s.win === -1) return;
      a.s = Logic.onNew(a.g, null, 1 - (a.s.first || 0)); a.round = (a.round || 0) + 1; a.v = (a.v || 0) + 1;
      return a;
    }).catch(function () {});
  }
  function olRender() {
    var a = ol.room, me = ol.seat;
    if (!a || !a.s) { say('This table is gone.'); buttons('<button class="btn ghost" data-ar="menu">Arcade</button>'); return; }
    var s = Logic.fixState(a.s), g = a.g, them = me ? a.p0 : a.p1, gone = a.gone || {};
    game.id = g; game.over = s.win !== -1;
    var themName = them ? them.n || 'Friend' : 'Waiting…', myTurn = s.turn === me && s.win === -1 && !!a.p1;
    var mine = g === 'hunt' ? (s.win === me ? 1 : 0) : s.sc[me], theirs = g === 'hunt' ? (s.win === 1 - me ? 1 : 0) : s.sc[1 - me];
    var T = Logic.HOARD_TARGET, hb = g === 'hoard';
    $('ar-score').innerHTML = scoreCard('ar-me', api.heroIcon ? api.heroIcon() : '🛡️', 'You', mine, myTurn, hb ? mine / T : undefined) +
      '<span class="ar-vs">' + ({ hunt: '🔍', hoard: '🎯 ' + T, memory: '🎭' })[g] + '</span>' +
      scoreCard('ar-bot', '👤', themName, theirs, !myTurn && s.win === -1 && !!a.p1, hb ? theirs / T : undefined);
    $('arcade').classList.add('g-' + g);
    turnBanner(s.win !== -1 || !a.p1 ? null : myTurn ? 'me' : 'bot', themName);
    if (s.win === -1) $('ar-result').hidden = true;
    var fresh = a.v !== ol.seenV; ol.seenV = a.v;
    if (fresh && s.last) api.sound(({ dig: 'creak', chest: 'chest', gold: 'coins', dragon: 'lose', bank: 'chest', flip: 'spin', pair: 'chest', miss: 'spin' })[s.last.a] || 'tap');
    var board = $('ar-board');
    if (g === 'hunt') {
      board.className = 'ar-board hunt';
      board.innerHTML = Array.apply(null, Array(Logic.HUNT_N * Logic.HUNT_N)).map(function (_, i) {
        var c = s.dug['k' + i];
        return c ? '<button class="ar-t dug ' + c + ' by-' + (s.by['k' + i] === me ? 'me' : 'bot') + '" data-i="' + i + '" disabled><span>' + CLUE[c][0] + '</span></button>'
                 : '<button class="ar-t" data-i="' + i + '"></button>';
      }).join('');
      huntHints(s.dug, false);
    } else if (g === 'hoard') {
      board.className = 'ar-board hoard';
      board.innerHTML = s.row.map(function (v, i) {
        if (!s.open['k' + i]) return '<button class="ar-t" data-i="' + i + '"></button>';
        return v ? '<button class="ar-t gold" disabled><span>' + v + '</span></button>' : '<button class="ar-t dragon" disabled><span>' + api.ic('🐉') + '</span></button>';
      }).join('');
      hoardMeter(s.pile || 0, Object.keys(s.open).length, s.sc[s.turn] || 0);
      if (s.bust && s.turn === me && s.win === -1 && !olFx['row' + a.v]) { olFx['row' + a.v] = 1; setTimeout(function () { if (ol) olSend({ next: 1 }); }, 1400); }
    } else {
      board.className = 'ar-board memory';
      if (s.miss && fresh) { olFx.missUntil = Date.now() + 1200; setTimeout(function () { if (ol) olRender(); }, 1250); }
      var showMiss = s.miss && Date.now() < (olFx.missUntil || 0);
      board.innerHTML = s.deck.map(function (ic, i) {
        var who = s.gone['k' + i];
        if (who !== undefined) return '<button class="ar-t up got by-' + (who === me ? 'me' : 'bot') + '" disabled><span>' + api.ic(ic) + '</span></button>';
        if (s.flip.indexOf(i) !== -1 || (showMiss && s.miss.indexOf(i) !== -1)) return '<button class="ar-t up" data-i="' + i + '"><span>' + api.ic(ic) + '</span></button>';
        return '<button class="ar-t" data-i="' + i + '"><span class="back"></span></button>';
      }).join('');
    }
    var other = them && gone[them.id];
    if (!a.p1) {
      say('Waiting for a friend… Table code: ' + ol.code);
      buttons('<div class="ar-code" id="ar-code">' + ol.code + '</div><button class="btn primary" data-ar="share">Send the link</button><button class="btn ghost" data-ar="menu">Cancel</button>');
      return;
    }
    if (s.win !== -1) {
      var won = s.win === me, draw = s.win === 2, key = (a.round || 0) + ':' + a.v;
      if (!ol.paid[a.round || 0]) {
        ol.paid[a.round || 0] = key;
        var gold = won ? G[g].win : draw ? 5 : 2, st = stats(); st.online = st.online || { w: 0, p: 0 }; st.online.p++; if (won) st.online.w++;
        api.addGold(gold); if (won && api.won) api.won(g);
        api.sound(won ? 'win' : 'lose'); if (won) api.burst(board);
        ol.gold = gold;
      }
      say((won ? '🏆 You beat ' + themName + '! ' : draw ? '🤝 A draw! ' : '😅 ' + themName + ' wins this time. ') + '+' + (ol.gold || 0) + ' 🪙');
      resultCard(won ? 'win' : draw ? 'draw' : 'lose', 'You ' + mine + ' · ' + themName + ' ' + theirs, ol.gold || 0, '👥 Online duel');
      buttons(other ? '<button class="btn ghost" data-ar="menu">Arcade</button>' : '<button class="btn primary" data-ar="rematch">Rematch</button><button class="btn ghost" data-ar="menu">Arcade</button>');
      return;
    }
    if (other) { say(themName + ' left the table.'); buttons('<button class="btn ghost" data-ar="menu">Arcade</button>'); board.querySelectorAll('.ar-t').forEach(function (t) { t.disabled = true; }); return; }
    var L = s.last || {}, by = L.who === me ? 'You' : themName, pre = '';
    if (g === 'hunt' && L.c) pre = by + ' found ' + CLUE[L.c][1].toLowerCase() + '. ';
    if (g === 'hoard' && L.a === 'dragon') pre = 'ROAR! ' + by + ' woke a dragon and lost ' + (L.n || 0) + '. ';
    if (g === 'hoard' && L.a === 'bank') pre = by + ' banked ' + L.n + '. ';
    if (g === 'memory' && L.a === 'pair') pre = by + ' found a pair! ';
    if (myTurn) {
      say(pre + (g === 'hunt' ? 'Your dig!' : g === 'hoard' ? (s.bust ? 'New doors coming…' : 'Your turn. Pile: ' + s.pile) : 'Your turn: flip two doors.'));
      buttons(g === 'hoard' && !s.bust ? '<button class="btn primary" data-ar="olbank"' + (s.pile > 0 ? '' : ' disabled') + '>Bank ' + s.pile + ' 🪙</button>' : '');
    } else {
      say(pre + themName + '’s turn…' + (g === 'hoard' && !s.bust ? ' Their pile: ' + s.pile : ''));
      buttons('');
    }
  }
  function olShare() {
    var link = olLink(ol.code), text = 'Play ' + G[game.id].name + ' with me in Trapdoor Blitz! Table code ' + ol.code + ': ' + link;
    if (navigator.share) navigator.share({ title: 'Trapdoor Blitz Arcade', text: text, url: link }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { api.toast('Link copied. Send it to a friend!'); }, function () { api.toast('Table code: ' + ol.code); });
    else api.toast('Table code: ' + ol.code);
  }

  // ---------------------------------------------------------------- wiring
  $('ar-board').addEventListener('click', function (e) {
    var t = e.target.closest('.ar-t');
    if (!t || !game || game.over) return;
    var i = +t.dataset.i;
    if (ol) { if (!t.disabled && ol.room && ol.room.s && ol.room.s.turn === ol.seat) olSend({ i: i }); return; }
    ({ hunt: huntTap, hoard: hoardTap, memory: memTap })[game.id](i);
  });
  $('ar-btns').addEventListener('click', function (e) {
    var b = e.target.closest('[data-ar]');
    if (!b || b.disabled) return;
    var a = b.dataset.ar;
    if (a === 'olbank') { olSend({ bank: 1 }); return; }
    if (a === 'rematch') { olRematch(); return; }
    if (a === 'share') { olShare(); return; }
    if (a === 'bank' && game && game.turn === 'me' && game.pile > 0 && !busy) { buttons(''); bank(); }
    else if (a === 'again') open(game.id);
    else if (a === 'menu') { close(); menu(); }
  });
  $('ar-close').addEventListener('click', close);
  $('ar-help').addEventListener('click', function () { var r = $('ar-rules'); r.hidden = !r.hidden; api.sound('tap'); });
  function menu() {
    var st = stats();
    var tag = { hunt: 'Find the hidden chest', hoard: 'Push your luck', memory: 'Match the pairs' };
    var dd = diff();
    $('arcade-list').innerHTML = '<p class="eyebrow ar-dh">Bot difficulty</p><div class="ar-diff" role="radiogroup" aria-label="Bot difficulty">' + Object.keys(Logic.DIFFS).map(function (k) {
      var d = Logic.DIFFS[k];
      return '<button role="radio" aria-checked="' + (k === dd.id) + '" class="ar-d d-' + k + (k === dd.id ? ' on' : '') + '" data-diff="' + k + '"><span>' + d.icon + '</span><b>' + d.name + '</b><small>' + (d.pay === 1 ? 'Normal pay' : (d.pay > 1 ? '+' : '') + Math.round((d.pay - 1) * 100) + '% gold') + '</small></button>';
    }).join('') + '</div><p class="ar-foe">You face <b>' + esc(dd.bot) + '</b></p>' + '<div class="ar-cards">' + Object.keys(G).map(function (k, n) {
      var g = G[k], s = st[k];
      return '<div class="ar-pick ar-card g-' + k + '" style="--n:' + n + '"><span class="arc-ic">' + api.ic(g.icon) + '</span><b>' + esc(g.name) + '</b>' +
        '<small>' + tag[k] + '</small><span class="arc-rec">' + (s ? '🏆 ' + s.w + '/' + s.p + (s.best > 1 ? ' · 🔥' + s.best : '') : '✨ New') + '</span>' +
        (s && s.p ? '<span class="arc-wr" title="Win rate"><i style="width:' + Math.round(100 * s.w / s.p) + '%"></i></span>' : '') +
        '<button class="arc-btn bot" data-game="' + k + '">🤖 vs Bot</button><button class="arc-btn friend" data-host="' + k + '">👥 vs Friend</button>' +
        '<button class="arc-how" data-how="' + k + '" aria-label="How to play ' + esc(g.name) + '">?</button></div>';
    }).join('') + '</div>' +
      '<p class="arc-rule" id="arc-rule">Tap ? on a game to see how it works. Wins pay gold!</p>' +
      '<div class="ar-online" id="ar-online"><b>👥 Got a friend’s code?</b>' +
      '<div class="ar-joinrow"><input id="ar-join-code" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="CODE" aria-label="Friend’s table code"><button class="btn primary sm" data-join>Join</button></div></div>';
    $('modal-arcade').hidden = false;
  }
  $('arcade-list').addEventListener('click', function (e) {
    var df = e.target.closest('[data-diff]');
    if (df) { stats().diff = df.dataset.diff; if (api.save) api.save(); api.sound('tap'); menu(); return; }
    var hw = e.target.closest('[data-how]');
    if (hw) { var gg = G[hw.dataset.how], r = $('arc-rule'); r.innerHTML = '<b>' + gg.icon + ' ' + esc(gg.name) + ':</b> ' + esc(gg.desc) + ' Win: +' + Math.round(gg.win * diff().pay) + ' 🪙'; r.classList.remove('pop'); void r.offsetWidth; r.classList.add('pop'); api.sound('tap'); return; }
    var h = e.target.closest('[data-host]');
    if (h) { host(h.dataset.host); return; }
    if (e.target.closest('[data-join]')) { join($('ar-join-code').value); return; }
    var b = e.target.closest('[data-game]');
    if (!b) return;
    $('modal-arcade').hidden = true;
    open(b.dataset.game);
  });
  $('btn-arcade').addEventListener('click', menu);
  $('arcade-list').addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'ar-join-code') join(e.target.value); });
  root.__arcadeJoin = join;
  var inv = new URLSearchParams(location.search).get('arcade');
  if (inv) setTimeout(function () { join(inv); }, 900);
  root.__arcade = { open: open, get game() { return game; }, close: close, host: host, join: join, get online() { return ol; } };
})(typeof window !== 'undefined' ? window : this);
