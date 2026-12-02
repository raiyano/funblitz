/*
 * Trapdoor Blitz — pure game rules.
 * No DOM, no network. Used by app.js in the browser and by tests in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TrapdoorLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
 
  var GRID = 5;
  var TILE_COUNT = GRID * GRID;
  var TARGET_SCORE = 25;
  var TRAP_PENALTY = 3;
  var ROUND_MS = 6000;
  var REVEAL_MS = 3000;
  var MIN_VALUE = 1;
  var MAX_VALUE = 5;
 
  /** 25 random tile values between +1 and +5. rng() must return [0, 1). */
  function generateBoard(rng) {
    rng = rng || Math.random;
    var values = [];
    for (var i = 0; i < TILE_COUNT; i++) {
      values.push(MIN_VALUE + Math.floor(rng() * (MAX_VALUE - MIN_VALUE + 1)));
    }
    return values;
  }
 
  function isTile(i) {
    return typeof i === 'number' && i >= 0 && i < TILE_COUNT && Math.floor(i) === i;
  }
 
  /** Drop invalid indexes and a trap that sits on the player's own claim. */
  function sanitizeMove(move) {
    var claim = move && isTile(move.claim) ? move.claim : null;
    var trap = move && isTile(move.trap) ? move.trap : null;
    if (claim !== null && trap === claim) trap = null;
    return { claim: claim, trap: trap };
  }
 
  /**
   * Resolve one round.
   * values: array of 25 tile values
   * ids: [idA, idB]
   * moves: { [id]: { claim, trap } } (a missing player simply did nothing)
   * Returns { perPlayer: { [id]: { claim, trap, delta, outcome, trapped } }, clash: bool }
   * outcome: 'claim' | 'trapped' | 'clash' | 'none'
   * trapped: true if THIS player's trap caught the opponent.
   */
  function resolveRound(values, ids, moves) {
    var a = ids[0], b = ids[1];
    var ma = sanitizeMove(moves && moves[a]);
    var mb = sanitizeMove(moves && moves[b]);
    var res = {};
    res[a] = { claim: ma.claim, trap: ma.trap, delta: 0, outcome: 'none', trapped: false };
    res[b] = { claim: mb.claim, trap: mb.trap, delta: 0, outcome: 'none', trapped: false };
 
    var clash = ma.claim !== null && ma.claim === mb.claim;
    if (clash) {
      res[a].outcome = 'clash';
      res[b].outcome = 'clash';
      return { perPlayer: res, clash: true };
    }
 
    function score(me, mine, theirs, them) {
      if (mine.claim === null) return;
      if (theirs.trap !== null && mine.claim === theirs.trap) {
        res[me].delta = -TRAP_PENALTY;
        res[me].outcome = 'trapped';
        res[them].trapped = true;
      } else {
        res[me].delta = values[mine.claim];
        res[me].outcome = 'claim';
      }
    }
    score(a, ma, mb, b);
    score(b, mb, ma, a);
    return { perPlayer: res, clash: false };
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
    GRID: GRID,
    TILE_COUNT: TILE_COUNT,
    TARGET_SCORE: TARGET_SCORE,
    TRAP_PENALTY: TRAP_PENALTY,
    ROUND_MS: ROUND_MS,
    REVEAL_MS: REVEAL_MS,
    generateBoard: generateBoard,
    sanitizeMove: sanitizeMove,
    resolveRound: resolveRound,
    checkWinner: checkWinner,
    generateRoomCode: generateRoomCode,
    normalizeRoomCode: normalizeRoomCode
  };
});
 