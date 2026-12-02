/*
 * Trapdoor Blitz: Castle Edition. Pure game rules.
 * No DOM, no network. Used by app.js in the browser and by tests in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TrapdoorLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
 
  var VERSION = '2.0.0';
  var GRID = 5;
  var TILE_COUNT = GRID * GRID;
  var TARGET_SCORE = 25;
  var TRAP_PENALTY = 3;
  var ROUND_MS = 6000;
  var REVEAL_MS = 3200;
  var MIN_VALUE = 1;
  var MAX_VALUE = 5;
  var CROWN_MULT = 2;        // the golden crown tile is worth double
  var STREAK_FROM = 3;       // 3rd safe claim in a row and onward earns +1
  var STREAK_BONUS = 1;
  var MIN_ACTIVE = 7;        // fewer standing tiles than this: a fresh hall is built
 
  /** 25 random tile values between +1 and +5. rng() must return [0, 1). */
  function generateBoard(rng) {
    rng = rng || Math.random;
    var values = [];
    for (var i = 0; i < TILE_COUNT; i++) {
      values.push(MIN_VALUE + Math.floor(rng() * (MAX_VALUE - MIN_VALUE + 1)));
    }
    return values;
  }
 
  /** "used" is a 25-char string of '0' (standing) and '1' (fallen). */
  function freshUsed() { return new Array(TILE_COUNT + 1).join('0'); }
 
  function isUsed(used, i) { return !!used && used.charAt(i) === '1'; }
 
  function activeTiles(used) {
    var out = [];
    for (var i = 0; i < TILE_COUNT; i++) if (!isUsed(used, i)) out.push(i);
    return out;
  }
 
  function markUsed(used, list) {
    var a = (used || freshUsed()).split('');
    list.forEach(function (i) { if (isTile(i)) a[i] = '1'; });
    return a.join('');
  }
 
  /** Pick the crown tile among standing tiles (or null). */
  function pickCrown(used, rng) {
    rng = rng || Math.random;
    var act = activeTiles(used);
    return act.length ? act[Math.floor(rng() * act.length)] : null;
  }
 
  function needsNewBoard(used) { return activeTiles(used).length < MIN_ACTIVE; }
 
  function isTile(i) {
    return typeof i === 'number' && i >= 0 && i < TILE_COUNT && Math.floor(i) === i;
  }
 
  /** Drop invalid or fallen tiles, and a trap that sits on the player's own claim. */
  function sanitizeMove(move, used) {
    var claim = move && isTile(move.claim) && !isUsed(used, move.claim) ? move.claim : null;
    var trap = move && isTile(move.trap) && !isUsed(used, move.trap) ? move.trap : null;
    if (claim !== null && trap === claim) trap = null;
    return { claim: claim, trap: trap };
  }
 
  function tileValue(values, i, crown) {
    return values[i] * (i === crown ? CROWN_MULT : 1);
  }
 
  /**
   * Resolve one round.
   * values: array of 25 tile values
   * ids: [idA, idB]
   * moves: { [id]: { claim, trap } } (a missing player simply did nothing)
   * opts: { used, crown, streaks: { [id]: n } }  (all optional)
   * Returns {
   *   perPlayer: { [id]: { claim, trap, delta, outcome, trapped, crown, bonus, streak } },
   *   clash: bool,
   *   fallen: [tile indexes that collapse after this round]
   * }
   * outcome: 'claim' | 'trapped' | 'clash' | 'none'
   * trapped: true if THIS player's trap caught the opponent.
   * streak: the player's safe-claim streak AFTER this round.
   */
  function resolveRound(values, ids, moves, opts) {
    opts = opts || {};
    var used = opts.used || null;
    var crown = isTile(opts.crown) ? opts.crown : null;
    var streaks = opts.streaks || {};
    var a = ids[0], b = ids[1];
    var ma = sanitizeMove(moves && moves[a], used);
    var mb = sanitizeMove(moves && moves[b], used);
    var res = {};
    function blank(id, m) {
      return { claim: m.claim, trap: m.trap, delta: 0, outcome: 'none', trapped: false,
               crown: false, bonus: 0, streak: 0, prevStreak: streaks[id] || 0 };
    }
    res[a] = blank(a, ma);
    res[b] = blank(b, mb);
 
    var fallen = [];
    [ma.claim, ma.trap, mb.claim, mb.trap].forEach(function (i) {
      if (i !== null && fallen.indexOf(i) === -1) fallen.push(i);
    });
 
    var clash = ma.claim !== null && ma.claim === mb.claim;
    if (clash) {
      res[a].outcome = 'clash';
      res[b].outcome = 'clash';
      return { perPlayer: res, clash: true, fallen: fallen };
    }
 
    function score(me, mine, theirs, them) {
      if (mine.claim === null) return;
      if (theirs.trap !== null && mine.claim === theirs.trap) {
        res[me].delta = -TRAP_PENALTY;
        res[me].outcome = 'trapped';
        res[them].trapped = true;
      } else {
        var s = (streaks[me] || 0) + 1;
        var bonus = s >= STREAK_FROM ? STREAK_BONUS : 0;
        res[me].crown = mine.claim === crown;
        res[me].bonus = bonus;
        res[me].delta = tileValue(values, mine.claim, crown) + bonus;
        res[me].outcome = 'claim';
        res[me].streak = s;
      }
    }
    score(a, ma, mb, b);
    score(b, mb, ma, a);
    return { perPlayer: res, clash: false, fallen: fallen };
  }
 
  /**
   * Who won, given { [id]: score }. Returns an id, or null if nobody yet.
   * Reaching the target first wins; if both cross it in the same round,
   * the higher score wins; an exact tie keeps playing (sudden death).
   */
  function checkWinner(scores) {
    var ids = Object.keys(scores);
    var over = ids.filter(function (id) { return scores[id] >= TARGET_SCORE; });
    if (over.length === 0) return null;
    if (over.length === 1) return over[0];
    over.sort(function (x, y) { return scores[y] - scores[x]; });
    return scores[over[0]] === scores[over[1]] ? null : over[0];
  }
 
  var CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
 
  function generateRoomCode(rng) {
    rng = rng || Math.random;
    var s = '';
    for (var i = 0; i < 4; i++) s += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)];
    return s;
  }
 
  function normalizeRoomCode(raw) {
    return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  }
 
  return {
    VERSION: VERSION,
    GRID: GRID,
    TILE_COUNT: TILE_COUNT,
    TARGET_SCORE: TARGET_SCORE,
    TRAP_PENALTY: TRAP_PENALTY,
    ROUND_MS: ROUND_MS,
    REVEAL_MS: REVEAL_MS,
    CROWN_MULT: CROWN_MULT,
    STREAK_FROM: STREAK_FROM,
    STREAK_BONUS: STREAK_BONUS,
    MIN_ACTIVE: MIN_ACTIVE,
    generateBoard: generateBoard,
    freshUsed: freshUsed,
    isUsed: isUsed,
    activeTiles: activeTiles,
    markUsed: markUsed,
    pickCrown: pickCrown,
    needsNewBoard: needsNewBoard,
    tileValue: tileValue,
    sanitizeMove: sanitizeMove,
    resolveRound: resolveRound,
    checkWinner: checkWinner,
    generateRoomCode: generateRoomCode,
    normalizeRoomCode: normalizeRoomCode
  };
});
 