/*
 * Trapdoor Blitz: Castle Edition. Pure game rules.
 * No DOM, no network. Used by app.js in the browser and by tests in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TrapdoorLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
 
  var VERSION = '3.0.0';
  var MAX_PLAYERS = 4;
  var ROUND_MS = 9000;
  var REVEAL_MS = 3800;
  var MIN_VALUE = 1;
  var MAX_VALUE = 5;
  var CROWN_MULT = 2;        // the golden crown door pays double
  var CHEST_VALUE = 10;      // treasure chest: only there for one round
  var CHEST_CHANCE = 0.35;
  var MYSTERY_MIN = -2;      // mystery door rolls -2..+8 when claimed
  var MYSTERY_MAX = 8;
  var STREAK_FROM = 3;       // 3rd safe claim in a row and onward earns +1
  var STREAK_BONUS = 1;
  var CARD_EVERY = 3;        // every 3rd round, everyone draws a power-up card
  var MAX_CARDS = 3;
 
  var MODES = {
    classic: { id: 'classic', name: 'Classic', desc: 'First to 25 gold', target: 25, penalty: 3 },
    quick:   { id: 'quick', name: 'Quick Skirmish', desc: 'First to 15 gold', target: 15, penalty: 3 },
    sudden:  { id: 'sudden', name: 'Sudden Death', desc: 'Traps cost 6! First to 25', target: 25, penalty: 6 },
    bo3:     { id: 'bo3', name: 'Best of 3', desc: 'Win 2 games to 15 gold', target: 15, penalty: 3, bestOf: 3 }
  };
  var MODE_IDS = ['classic', 'quick', 'sudden', 'bo3'];
 
  var CARDS = {
    shield: { id: 'shield', name: 'Shield', desc: 'Traps can’t hurt thy claim this round' },
    scout:  { id: 'scout', name: 'Scout', desc: 'Reveal a rival’s trap and any cursed doors' },
    double: { id: 'double', name: 'Double Trap', desc: 'Set a second trap this round' }
  };
  var CARD_IDS = ['shield', 'scout', 'double'];
 
  function rngOr(rng) { return rng || Math.random; }
  function randInt(rng, lo, hi) { return lo + Math.floor(rngOr(rng)() * (hi - lo + 1)); }
 
  function sizeFor(players) { return players > 2 ? 36 : 25; }
  function gridOf(size) { return Math.round(Math.sqrt(size)); }
 
  /** Board values only (kept for old callers/tests). */
  function generateBoard(rng, size) {
    var values = [];
    for (var i = 0; i < (size || 25); i++) values.push(randInt(rng, MIN_VALUE, MAX_VALUE));
    return values;
  }
 
  /**
   * A hall: values (1..5) and kinds, one char per door:
   * 'n' normal, 'm' mystery (shows "?"), 'c' cursed (looks normal, pays negative).
   */
  function generateHall(players, rng) {
    var size = sizeFor(players);
    var values = generateBoard(rng, size);
    var kinds = [];
    for (var i = 0; i < size; i++) kinds.push('n');
    var spots = [];
    for (i = 0; i < size; i++) spots.push(i);
    function take() { return spots.splice(Math.floor(rngOr(rng)() * spots.length), 1)[0]; }
    var mysteries = players > 2 ? 3 : 2;
    for (i = 0; i < mysteries; i++) kinds[take()] = 'm';
    kinds[take()] = 'c';
    return { values: values, kinds: kinds.join('') };
  }
 
  /** "used" is a string with '0' (standing) and '1' (fallen) per door. */
  function freshUsed(size) { return new Array((size || 25) + 1).join('0'); }
  function isUsed(used, i) { return !!used && used.charAt(i) === '1'; }
  function activeTiles(used) {
    var out = [];
    for (var i = 0; i < used.length; i++) if (!isUsed(used, i)) out.push(i);
    return out;
  }
  function markUsed(used, list) {
    var a = used.split('');
    list.forEach(function (i) { if (i >= 0 && i < a.length) a[i] = '1'; });
    return a.join('');
  }
  /** A fresh hall is needed when too few doors stand for everyone to play. */
  function minActive(players) { return players * 2 + 4; }
  function needsNewBoard(used, players) { return activeTiles(used).length < minActive(players || 2); }
 
  /** Crown (double) and chest (10 gold, one round only) on standing normal doors. */
  function pickSpecials(used, kinds, rng) {
    var normal = activeTiles(used).filter(function (i) { return !kinds || kinds.charAt(i) === 'n'; });
    var crown = null, chest = null;
    if (normal.length) crown = normal.splice(Math.floor(rngOr(rng)() * normal.length), 1)[0];
    if (normal.length && rngOr(rng)() < CHEST_CHANCE) chest = normal[Math.floor(rngOr(rng)() * normal.length)];
    return { crown: crown, chest: chest };
  }
  function pickCrown(used, rng) { return pickSpecials(used, null, rng).crown; }
 
  function isTile(i, size) {
    return typeof i === 'number' && i >= 0 && i < size && Math.floor(i) === i;
  }
 
  function cardList(s) { return s ? String(s).split(',').filter(function (c) { return CARDS[c]; }) : []; }
  function cardString(list) { return list.length ? list.join(',') : null; }
 
  /** Drop invalid or fallen doors, traps on the player's own claim, and cards they don't hold. */
  function sanitizeMove(move, used, size, owned) {
    size = size || (used ? used.length : 25);
    function ok(i) { return isTile(i, size) && !isUsed(used, i); }
    var card = move && move.card && owned && owned.indexOf(move.card) !== -1 ? move.card : null;
    var claim = move && ok(move.claim) ? move.claim : null;
    var trap = move && ok(move.trap) ? move.trap : null;
    var trap2 = card === 'double' && move && ok(move.trap2) ? move.trap2 : null;
    if (claim !== null && trap === claim) trap = null;
    if (claim !== null && trap2 === claim) trap2 = null;
    if (trap2 !== null && trap2 === trap) trap2 = null;
    if (trap === null && trap2 !== null) { trap = trap2; trap2 = null; }
    return { claim: claim, trap: trap, trap2: trap2, card: card };
  }
 
  /** Gold a safe claim pays (a mystery door needs its roll). */
  function doorValue(rd, i, roll) {
    var kinds = rd.kinds || '';
    if (i === rd.chest) return CHEST_VALUE;
    if (kinds.charAt(i) === 'm') return roll;
    if (kinds.charAt(i) === 'c') return -rd.values[i];
    return rd.values[i] * (i === rd.crown ? CROWN_MULT : 1);
  }
  /** What a door shows ("?" = null for mystery; cursed doors look normal). */
  function shownValue(rd, i) {
    var kinds = rd.kinds || '';
    if (i === rd.chest) return CHEST_VALUE;
    if (kinds.charAt(i) === 'm') return null;
    return rd.values[i] * (i === rd.crown ? CROWN_MULT : 1);
  }
  function tileValue(values, i, crown) { return values[i] * (i === crown ? CROWN_MULT : 1); }
 
  /**
   * Resolve one round for 2-4 players.
   * rd: { values, kinds, used, crown, chest }
   * ids: player ids taking part
   * moves: { [id]: { claim, trap, trap2, card } }
   * opts: { streaks: {id:n}, cards: {id:'shield,scout'}, penalty, rng }
   * Returns {
   *   perPlayer: { [id]: { claim, trap, trap2, card, delta, outcome, caught, trappedBy, shielded,
   *                        crown, chest, cursed, roll, bonus, streak } },
   *   fallen: [doors that collapse], clashes: [doors claimed by 2+ players]
   * }
   * outcome: 'claim' | 'cursed' | 'trapped' | 'clash' | 'none'
   * caught: how many players THIS player's traps caught.
   */
  function resolveRound(rd, ids, moves, opts) {
    opts = opts || {};
    var size = rd.values.length;
    var used = rd.used || freshUsed(size);
    var penalty = opts.penalty || 3;
    var streaks = opts.streaks || {};
    var cards = opts.cards || {};
    var res = {};
    var m = {};
    ids.forEach(function (id) {
      m[id] = sanitizeMove(moves && moves[id], used, size, cardList(cards[id]));
      res[id] = { claim: m[id].claim, trap: m[id].trap, trap2: m[id].trap2, card: m[id].card,
                  delta: 0, outcome: 'none', caught: 0, trappedBy: [], shielded: false,
                  crown: false, chest: false, cursed: false, roll: null, bonus: 0, streak: 0 };
    });
 
    var fallen = [], claimCount = {};
    function fall(i) { if (i !== null && fallen.indexOf(i) === -1) fallen.push(i); }
    ids.forEach(function (id) {
      fall(m[id].claim); fall(m[id].trap); fall(m[id].trap2);
      if (m[id].claim !== null) claimCount[m[id].claim] = (claimCount[m[id].claim] || 0) + 1;
    });
    var clashes = Object.keys(claimCount).filter(function (k) { return claimCount[k] > 1; }).map(Number);
 
    ids.forEach(function (id) {
      var c = m[id].claim;
      var r = res[id];
      if (c === null) return;
      if (claimCount[c] > 1) { r.outcome = 'clash'; return; }
      var trappers = ids.filter(function (o) { return o !== id && (m[o].trap === c || m[o].trap2 === c); });
      if (trappers.length && m[id].card === 'shield') {
        r.shielded = true;
      } else if (trappers.length) {
        r.outcome = 'trapped';
        r.delta = -penalty;
        r.trappedBy = trappers;
        trappers.forEach(function (o) { res[o].caught++; });
        return;
      }
      var roll = null;
      if ((rd.kinds || '').charAt(c) === 'm' && c !== rd.chest) roll = randInt(opts.rng, MYSTERY_MIN, MYSTERY_MAX);
      var base = doorValue(rd, c, roll);
      r.roll = roll;
      r.crown = c === rd.crown;
      r.chest = c === rd.chest;
      r.cursed = (rd.kinds || '').charAt(c) === 'c' && c !== rd.chest;
      if (r.cursed || base <= 0) {
        r.outcome = r.cursed ? 'cursed' : 'claim';
        r.delta = base;
        r.streak = 0;
        return;
      }
      var s = (streaks[id] || 0) + 1;
      r.bonus = s >= STREAK_FROM ? STREAK_BONUS : 0;
      r.delta = base + r.bonus;
      r.outcome = 'claim';
      r.streak = s;
    });
    return { perPlayer: res, fallen: fallen, clashes: clashes };
  }
 
  /** Remove the cards players used; every CARD_EVERY rounds deal a new one. Returns { id: 'a,b' }. */
  function nextCards(cards, perPlayer, ids, roundN, rng) {
    var out = {};
    ids.forEach(function (id) {
      var list = cardList(cards && cards[id]);
      var used = perPlayer && perPlayer[id] && perPlayer[id].card;
      if (used && list.indexOf(used) !== -1) list.splice(list.indexOf(used), 1);
      if (roundN % CARD_EVERY === 0 && list.length < MAX_CARDS) list.push(CARD_IDS[Math.floor(rngOr(rng)() * CARD_IDS.length)]);
      out[id] = cardString(list);
    });
    return out;
  }
 
  /**
   * Who won, given { [id]: score }. Returns an id, or null if nobody yet.
   * Reaching the target wins; if several cross it in the same round the
   * highest score wins; a tie at the top keeps playing (sudden death).
   */
  function checkWinner(scores, target) {
    target = target || 25;
    var ids = Object.keys(scores).filter(function (id) { return scores[id] >= target; });
    if (!ids.length) return null;
    ids.sort(function (x, y) { return scores[y] - scores[x]; });
    return ids.length > 1 && scores[ids[0]] === scores[ids[1]] ? null : ids[0];
  }
 
  /** Majority vote; a tie picks randomly among the tied modes. */
  function tallyVotes(picks, rng) {
    var count = {};
    Object.keys(picks || {}).forEach(function (id) {
      var v = picks[id];
      if (MODES[v]) count[v] = (count[v] || 0) + 1;
    });
    var best = 0;
    MODE_IDS.forEach(function (k) { best = Math.max(best, count[k] || 0); });
    var tied = best ? MODE_IDS.filter(function (k) { return (count[k] || 0) === best; }) : MODE_IDS.slice();
    return { mode: tied[Math.floor(rngOr(rng)() * tied.length)], tied: tied, count: count };
  }
 
  /** Computer knight: likes big doors, traps where rivals are likely to go. */
  function botMove(rd, cards, rng) {
    rng = rngOr(rng);
    var used = rd.used || freshUsed(rd.values.length);
    var open = activeTiles(used);
    if (!open.length) return {};
    function worth(i) {
      if (i === rd.chest) return CHEST_VALUE;
      if ((rd.kinds || '').charAt(i) === 'm') return 3;
      return rd.values[i] * (i === rd.crown ? CROWN_MULT : 1);
    }
    function weighted(list, pow) {
      var tot = 0, w = list.map(function (i) { var x = Math.pow(worth(i) + 0.5, pow); tot += x; return x; });
      var r = rng() * tot;
      for (var k = 0; k < list.length; k++) { r -= w[k]; if (r <= 0) return list[k]; }
      return list[list.length - 1];
    }
    var claim = weighted(open, 1.6);
    var rest = open.filter(function (i) { return i !== claim; });
    var mv = { claim: claim };
    if (rest.length) {
      var byWorth = rest.slice().sort(function (a, b) { return worth(b) - worth(a); }).slice(0, 5);
      mv.trap = byWorth[Math.floor(rng() * byWorth.length)];
      var owned = cardList(cards);
      if (owned.indexOf('double') !== -1 && rng() < 0.5) {
        var more = byWorth.filter(function (i) { return i !== mv.trap; });
        if (more.length) { mv.card = 'double'; mv.trap2 = more[Math.floor(rng() * more.length)]; }
      } else if (owned.indexOf('shield') !== -1 && rng() < 0.35) {
        mv.card = 'shield';
      }
    }
    return mv;
  }
 
  // ---------------------------------------------------------- progression
  var TITLES = [[0, 'Squire'], [2, 'Knight'], [5, 'Baron'], [10, 'Earl'], [18, 'Duke'], [30, 'King']];
  var COLORS = [
    { id: 'azure', name: 'Azure', hex: '#2f5fa8', wins: 0 },
    { id: 'crimson', name: 'Crimson', hex: '#a3242a', wins: 0 },
    { id: 'emerald', name: 'Emerald', hex: '#2f7a3a', wins: 1 },
    { id: 'purpure', name: 'Purpure', hex: '#7b2d8e', wins: 3 },
    { id: 'sable', name: 'Sable', hex: '#3a3430', wins: 6 },
    { id: 'gold', name: 'Royal Gold', hex: '#b8862a', wins: 10 }
  ];
  var CRESTS = [
    { id: 'plain', name: 'Plain', wins: 0 },
    { id: 'cross', name: 'Cross', wins: 0 },
    { id: 'chevron', name: 'Chevron', wins: 2 },
    { id: 'star', name: 'Star', wins: 4 },
    { id: 'tower', name: 'Tower', wins: 7 },
    { id: 'crown', name: 'Crown', wins: 12 }
  ];
  function titleFor(wins) {
    var t = TITLES[0][1];
    TITLES.forEach(function (x) { if (wins >= x[0]) t = x[1]; });
    return t;
  }
 
  var CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
  function generateRoomCode(rng) {
    var s = '';
    for (var i = 0; i < 4; i++) s += CODE_ALPHABET[Math.floor(rngOr(rng)() * CODE_ALPHABET.length)];
    return s;
  }
  function normalizeRoomCode(raw) {
    return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  }
 
  return {
    VERSION: VERSION, MAX_PLAYERS: MAX_PLAYERS, ROUND_MS: ROUND_MS, REVEAL_MS: REVEAL_MS,
    CROWN_MULT: CROWN_MULT, CHEST_VALUE: CHEST_VALUE, STREAK_FROM: STREAK_FROM, STREAK_BONUS: STREAK_BONUS,
    CARD_EVERY: CARD_EVERY, MAX_CARDS: MAX_CARDS, MYSTERY_MIN: MYSTERY_MIN, MYSTERY_MAX: MYSTERY_MAX,
    MODES: MODES, MODE_IDS: MODE_IDS, CARDS: CARDS, CARD_IDS: CARD_IDS,
    TITLES: TITLES, COLORS: COLORS, CRESTS: CRESTS, titleFor: titleFor,
    sizeFor: sizeFor, gridOf: gridOf,
    generateBoard: generateBoard, generateHall: generateHall,
    freshUsed: freshUsed, isUsed: isUsed, activeTiles: activeTiles, markUsed: markUsed,
    minActive: minActive, needsNewBoard: needsNewBoard,
    pickSpecials: pickSpecials, pickCrown: pickCrown,
    cardList: cardList, cardString: cardString, nextCards: nextCards,
    doorValue: doorValue, shownValue: shownValue, tileValue: tileValue,
    sanitizeMove: sanitizeMove, resolveRound: resolveRound,
    checkWinner: checkWinner, tallyVotes: tallyVotes, botMove: botMove,
    generateRoomCode: generateRoomCode, normalizeRoomCode: normalizeRoomCode
  };
});
 