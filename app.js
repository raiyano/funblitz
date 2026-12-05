/* =====================================================================
 * Trapdoor Blitz: Castle Edition (v9.2.0)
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
 
  var APP_VERSION = '9.2.0';
  var L = window.TrapdoorLogic;
  var N = window.TrapdoorNet;
  // index.html's startup check names the missing file; just stop here.
  if (!L || !N) return;
  window.__tbBooted = APP_VERSION;
 
  var START_COUNTDOWN_MS = 7000;  // 9.0: a longer beat before a match (VS card, then 3, 2, 1) / after a pause
  var NEW_HALL_LEAD_MS = 1700;    // extra beat to show "A new hall opens!"
  var RESOLVE_GRACE_MS = 400;     // host waits this long past the deadline for late writes
  var FALL_AT_MS = 2000;          // when used doors collapse during the reveal
  var VOTE_MS = 20000;            // 9.0: more time to vote for a mode
  var ROUND_GAP_MS = 2000;       // 9.2: a short "get ready" before every round
  var NEXT_GAME_MS = 8000;        // pause between games of a Best of 3
  var LONG_PRESS_MS = 380;        // press and hold a door to trap it
  var ROOM_TTL_MS = 6 * 60 * 60 * 1000;
  var EMOTES = [['👑', 'Huzzah!'], ['😂', 'Ha ha!'], ['😱', 'Mercy!'], ['🔥', 'Feel my wrath!'], ['🤝', 'Well fought!']]
    .concat(L.HERO_IDS.map(function (id) { return L.HERO_EMOTE[id]; }));   // 5+: one per hero
  var BOT_NAMES = ['Sir Botsworth', 'Lady Gearwyn', 'Sir Clank', 'Dame Cogsley', 'Sir Rivet'];
  var CARD_ICON = { shield: '🛡️', scout: '🔭', double: '🪤', rush: '✨' };
  var NEAR_WIN = 5;               // "close to victory" glow when this near the target
  // Short lines for the vote cards (the help window has the full rules).
  var MODE_SHORT = { classic: 'First to 25', turns: 'No timer', reverse: 'Lowest gold wins', quick: 'First to 15', speed: '4-second rounds', sudden: 'Traps cost 6', bo3: 'Win 2 games',
    chaos: 'Mystery doors galore', marathon: 'First to 40', ctf: 'Grab 2 rival flags', royale: 'The board shrinks',
    raid: 'Everyone vs a giant boss', teams: '2 vs 2, shared gold', tourney: '1 vs 1 bracket',
    hardcore: 'One life: one trap and you’re out', arena: '1 vs 1 on a tiny board',
    fog: 'Fog hides half the gold', escort: 'Walk the King to safety', siege: 'Storm an enemy castle together' };
  // 9.0: one clear line on how to win each mode, a tip, and an accent colour for its arena.
  var MODE_HOW = {
    classic:  { goal: 'First to 25 gold wins', tip: 'Claim one door, trap another. Watch what rivals like to grab.', c: '#e8c25a' },
    quick:    { goal: 'First to 15 gold wins', tip: 'Short and sharp: big doors early can win it fast.', c: '#ffd34d' },
    turns:    { goal: 'No timer. Lock in when ready. First to 15', tip: 'Take your time, then tap 🔒 Lock in.', c: '#9fd6a0' },
    speed:    { goal: '4-second rounds! First to 15', tip: 'Trust your gut: tap fast, hold a door to trap it.', c: '#ff9a3a' },
    reverse:  { goal: 'LOWEST gold after 8 rounds wins', tip: 'Grab small doors. Clashes cost nothing here.', c: '#6ed0ff' },
    sudden:   { goal: 'Traps cost 6! First to 25', tip: 'Every trap hurts twice as much. Play safe doors.', c: '#ff5a48' },
    bo3:      { goal: 'Win 2 games (each to 15)', tip: 'Lose one? You still have the series.', c: '#e8c25a' },
    chaos:    { goal: 'Mystery doors and a chest every round. First to 25', tip: '❓ doors pay −2 to +8. The 🧰 chest pays 10.', c: '#c779db' },
    fog:      { goal: 'Fog hides half the gold. First to 25', tip: 'Foggy doors could be anything. Rivals can’t see them either.', c: '#b8c6d6' },
    marathon: { goal: 'First to 40 gold wins', tip: 'A long game: a steady streak beats one big grab.', c: '#9fd6a0' },
    ctf:      { goal: 'Claim 2 rival flag doors (or reach 30)', tip: '🚩 Trap your OWN flag to guard it.', c: '#ff6a5a' },
    escort:   { goal: 'Claim the 👑 King’s door 3 times (or reach 25)', tip: 'Every escort pays +4. Rivals will trap him!', c: '#ffd34d' },
    royale:   { goal: 'The board shrinks. Richest knight at the end wins', tip: 'Edge doors close every 3 rounds. Grab them first.', c: '#ff7a3a' },
    hardcore: { goal: 'One trap and you’re OUT. Last knight standing wins', tip: 'Never claim the obvious big door.', c: '#ff3b5a' },
    arena:    { goal: '1 vs 1 on a 3×3 board. First to 15', tip: 'Tiny board, so guess what they’ll trap.', c: '#ff9a3a' },
    raid:     { goal: 'Team up: drain the boss’s HP before it hoards 25', tip: 'The boss traps the richest doors. Spread out!', c: '#9fd6a0' },
    siege:    { goal: 'Team up: smash the walls before the archers hoard 30', tip: 'Gold you claim breaks the walls.', c: '#b8c6d6' },
    teams:    { goal: '2 vs 2, shared gold. First team to 40', tip: 'You can see your ally’s pick. Don’t take the same door!', c: '#6ea3ef' },
    tourney:  { goal: '1 vs 1 bouts to 15. Win them all to be Champion', tip: 'Between bouts, wait in the Hall and call the winners.', c: '#e8c25a' }
  };
  var MODE_ICON = { classic: '⚔️', turns: '🐢', reverse: '🌊', quick: '⚡', sudden: '💀', bo3: '🏆', chaos: '🌀', marathon: '🏃', teams: '🤝', tourney: '🏟️', raid: '🐲', speed: '⏱️', royale: '🔥', ctf: '🚩', hardcore: '❤️', arena: '🥊', fog: '🌫️', escort: '👑', siege: '🏰' };
 
  function diag(kind, msg) { if (window.TB_DIAG) window.TB_DIAG.add(kind, msg); }
  function alarm(title, msg) { if (window.TB_ALERT) window.TB_ALERT(title, msg); }
 
  // ------------------------------------------------------------ boot
  var params = new URLSearchParams(location.search);
  // Older / low-memory phones get a lighter look: fewer particles, no glow loops.
  var LITE = params.get('lite') === '1' || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
    (navigator.deviceMemory && navigator.deviceMemory <= 2) || document.documentElement.classList.contains('slow-net');
  try { var perfPick = localStorage.getItem('tb-perf'); } catch (e) { perfPick = null; }
  if ((LITE && perfPick !== 'off') || perfPick === 'on') document.documentElement.classList.add('lite');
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
 
  // Auto-reconnect: a small banner while the connection is down; a nudge when the phone wakes up.
  var netDownAt = 0;
  function netBanner(up, was) {
    var b = document.getElementById('net-banner');
    if (!b || useLocal) return;
    if (!up && everConnected) {
      netDownAt = netDownAt || Date.now();
      b.textContent = '📡 Connection lost. Reconnecting…';
      b.className = 'net-banner down'; b.hidden = false;
    } else if (up && netDownAt) {
      netDownAt = 0;
      b.textContent = '✅ Back online!';
      b.className = 'net-banner up';
      setTimeout(function () { if (!netDownAt) b.hidden = true; }, 1800);
    }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || useLocal || !everConnected) return;
    if (!dbConnected) { diag('net', 'woke up offline: reconnecting'); mainNet.reconnect && mainNet.reconnect(); }
  });
  window.addEventListener('online', function () { if (!useLocal && !dbConnected && mainNet.reconnect) mainNet.reconnect(); });
  // Firebase queues writes forever while offline, which looks like "nothing
  // happens". Track the connection so we can say so.
  var dbConnected = useLocal;
  var everConnected = useLocal;
  mainReady.then(function () {
    mainNet.onConnectionChange(function (c) {
      var was = dbConnected;
      dbConnected = c;
      netBanner(c, was);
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
             deeds: p.deeds || {}, botLevel: p.botLevel || ((p.games || 0) < 3 ? 'easy' : 'normal'), quest: p.quest || null, coached: !!p.coached,
             hero: L.HEROES[p.hero] ? p.hero : 'squire', map: p.map || 'hall',
             purse: p.purse || 0, owned: p.owned || { skin: { oak: 1 }, fall: { dust: 1 }, dance: { confetti: 1 } },
             equip: p.equip || { skin: 'oak', fall: 'dust', dance: 'confetti' },
             climb: p.climb || { best: 0, stars: {} }, fc: p.fc || null, friends: p.friends || [] };
  })();
  profile.owned.look = profile.owned.look || { none: 1 };
  profile.ladder = profile.ladder || {};
  profile.drills = profile.drills || {};
  profile.daily = profile.daily || {};
  profile.showcase = profile.showcase || [];
  // Knight level (unlocks modes). Older players start with credit for the battles they already fought.
  if (typeof profile.xp !== 'number') profile.xp = (profile.games || 0) * 30 + (profile.wins || 0) * 15;
  // 8.20: the level curve is longer now. Old saves keep the level they had.
  if (!profile.prog820) { profile.xp = L.migrateXP(profile.xp); profile.prog820 = 1; }
  profile.unlocks = profile.unlocks || { map: {}, event: {}, hz: {} };
  profile.talents = profile.talents || {};      // { hero: { swift: 1, mighty: 1 } }
  profile.cardUp = profile.cardUp || {};        // { shield: 1, ... }
  profile.loadouts = profile.loadouts || [];    // up to 3 saved { hero, look, dance, fall }
  profile.prestige = profile.prestige || {};    // { hero: stars }
  profile.gear = profile.gear || {};            // { items: {id: count}, lv: {id: level}, eq: {slot: id}, mats: {mat: n} }
  ['items', 'lv', 'eq', 'mats'].forEach(function (k) { profile.gear[k] = profile.gear[k] || {}; });
  function talentsOf(hero) { return Object.keys((profile.talents || {})[hero] || {}).join(',') || null; }
  function cardUpList() { return Object.keys(profile.cardUp || {}).join(',') || null; }
  var allHook = forceLocal && /[?&]all=1/.test(location.search);   // test hook: everything open
  // 8.20: the game's tester (one Google account, matched by a SHA-256 hash of its address) gets everything open too.
  var TESTER_HASH = 'bd22a64e6a12b6311a0fd181a21f9a554f7a3f8aef6b8a5422154a9af81feb68';
  var unlockAll = allHook || localStorage.getItem('tb-tester') === TESTER_HASH;
  function myLevel() { return unlockAll ? 99 : L.knightLevel(profile.xp); }
  /** A player's knight level as the host sees it (computer knights have everything). */
  function klOf(p, r) { return !p ? 1 : p.bot || friendRoom(r) ? 99 : (+p.kl || 1); }
  /** 8.20: a room with two or more real players (friends playing together, not vs the computer or the story):
   *  every mode, hall, hero power and card is open there, whatever each player's level. */
  function friendRoom(r) {
    if (!r || r.solo || typeof r.campaign === 'number' || !r.players) return false;
    return Object.keys(r.players).filter(function (id) { var p = r.players[id]; return p && !p.bot && !p.spectator; }).length >= 2;
  }
  /** Tester: own every item and gear piece, every floor open, plenty of gold and gems to try purchases. */
  function testerGrant() {
    ['skin', 'fall', 'dance', 'look'].forEach(function (k) { profile.owned[k] = profile.owned[k] || {}; L.SHOP[k].forEach(function (x) { profile.owned[k][x.id] = 1; }); });
    L.GEAR.forEach(function (g) { if (!profile.gear.items[g.id]) profile.gear.items[g.id] = 1; });
    Object.keys(L.MATS).forEach(function (k) { profile.gear.mats[k] = Math.max(profile.gear.mats[k] || 0, 99); });
    profile.climb.best = L.CAMPAIGN.length - 1;
    profile.purse = Math.max(profile.purse || 0, 50000); profile.gems = Math.max(profile.gems || 0, 5000);
    saveProfile();
  }
  function roomLv() { return friendRoom(room) ? 99 : myLevel(); }
  if (unlockAll && !allHook) testerGrant();
  // 9.0: the lobby no longer shows the hero and battlefield pickers (heroes live in the Heroes tab).
  // The all-open test hook keeps them so older browser tests can still set halls and hazards.
  if (allHook) document.body.classList.add('test-hook');
  /** Can this player use their hero power in this match? */
  function powerOn(r, id) {
    var p = r && r.players && r.players[id];
    return !!p && !modeOf(r).noPowers && L.hasPower(p.hero) && L.heroOpen(p.hero, klOf(p, r));
  }
  function owns(kind, id) { return unlockAll || (typeof room !== 'undefined' && friendRoom(room)) || !L.unlockCost(kind, id) || !!(profile.unlocks[kind] && profile.unlocks[kind][id]); }
  profile.equip.look = profile.equip.look || 'none';
  function saveProfile() { profile._t = Date.now(); store('tb-profile', JSON.stringify(profile)); if (typeof Account !== 'undefined') Account.push(); if (typeof Recovery !== 'undefined') Recovery.later(); }
  /** Equipped hero skin id, or null for the classic look. */
  function mySkin() { return profile.equip.look && profile.equip.look !== 'none' ? profile.equip.look : null; }
  function skinIc(id) { var x = id && L.shopItem('look', id); return x && x.id !== 'none' ? '<i class="skin-ic" title="' + x.name + '">' + x.icon + '</i>' : ''; }
  if (!profile.fc) { profile.fc = L.friendCode(); saveProfile(); }
  // Local test mode only: give this tab its own friend code (tabs share one profile).
  if (forceLocal && params.get('fc')) profile.fc = L.normalizeFriendCode(params.get('fc'));
  function deedCount() { return Object.keys(profile.deeds).length; }
  function unlocked(item) { return unlockAll || (profile.wins >= (item.wins || 0) && deedCount() >= (item.deeds || 0) && myLevel() >= (item.lv || 0)); }
  function lockText(item) { return item.deeds ? '🔒 ' + item.deeds + ' deeds' : item.lv ? '🔒 Lv ' + item.lv : '🔒 ' + item.wins + ' wins'; }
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
  // 8.21: a field pattern in a second color, and a choice of rim.
  var SHIELD_D = 'M12 1.5 21 4.6v6.6c0 5.6-3.8 9.6-9 11.3C6.8 20.8 3 16.8 3 11.2V4.6z', shieldN = 0;
  var PAT_SVG = {
    pale: '<rect x="12" y="0" width="12" height="24"/>', fess: '<rect x="0" y="12" width="24" height="12"/>',
    quarter: '<rect x="12" y="0" width="12" height="12"/><rect x="0" y="12" width="12" height="12"/>',
    bend: '<polygon points="0,1 3,0 24,19 24,23 21,24 0,5"/>', chevron: '<polygon points="2,21 12,11 22,21 22,16 12,6 2,16"/>',
    barry: '<rect x="0" y="5" width="24" height="3"/><rect x="0" y="11" width="24" height="3"/><rect x="0" y="17" width="24" height="3"/>',
    bordure: '<path d="' + SHIELD_D + '" fill="none" stroke-width="5" stroke="currentColor"/>',
    checky: '<rect x="0" y="0" width="6" height="6"/><rect x="12" y="0" width="6" height="6"/><rect x="6" y="6" width="6" height="6"/><rect x="18" y="6" width="6" height="6"/><rect x="0" y="12" width="6" height="6"/><rect x="12" y="12" width="6" height="6"/><rect x="6" y="18" width="6" height="6"/><rect x="18" y="18" width="6" height="6"/>',
    saltire: '<polygon points="0,2 2,0 24,22 22,24"/><polygon points="22,0 24,2 2,24 0,22"/>',
    gyrony: '<polygon points="12,12 12,0 0,0"/><polygon points="12,12 24,12 24,0"/><polygon points="12,12 12,24 24,24"/><polygon points="12,12 0,12 0,24"/>'
  };
  function rimHex(id) { var x = L.RIMS.filter(function (k) { return k.id === id; })[0]; return x && x.hex ? x.hex : 'url(#g-gold)'; }
  function shieldSVG(hex, crest, cls, o) {
    o = o || {};
    var c = crest && crest !== 'plain' ? '<use href="#c-' + crest + '" x="6.5" y="5.5" width="11" height="11" fill="url(#g-gold)"/>' : '';
    var pat = '';
    if (o.pat && PAT_SVG[o.pat]) {
      var id = 'shc' + (++shieldN), h2 = o.hex2 || '#e8d8a0';
      pat = '<clipPath id="' + id + '"><path d="' + SHIELD_D + '"/></clipPath><g clip-path="url(#' + id + ')" fill="' + h2 + '" color="' + h2 + '">' + PAT_SVG[o.pat] + '</g>';
    }
    return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true"><use href="#b-shield" fill="' + hex + '"/>' + pat +
      '<use href="#b-shield" fill="url(#g-sheen)"/>' + c +
      '<use href="#b-shield" fill="none" stroke="' + rimHex(o.rim) + '" stroke-width="' + (o.rim && o.rim !== 'gold' ? 1.4 : 1.1) + '"/></svg>';
  }
  function myShield() { return { pat: profile.pat || 'none', hex2: colorHex(profile.color2 || 'gold'), rim: profile.rim || 'gold' }; }
 
  // ------------------------------------------------------------ state
  var roomCode = null;
  var room = null;
  var liveRoom = null;         // the room as the network sees it (room can be a replay)
  var unsubRoom = null;
  var hostTimer = { key: null, t: null };
  var botTimers = {};
  var migrateTimer = null;
 
  var sel = { round: 0, claim: null, trap: null, trap2: null, card: null, ab: null };
  var replay = { on: false };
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
    cards: $('cards'), emotes: $('emotes'), emoteToggle: $('emote-toggle'), abil: $('btn-ability'),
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
    if (Sound) Sound.setMood(screen === 'game' ? 'battle' : 'menu');
    if (screen !== 'game') document.body.classList.remove('wx-fog', 'wx-rain', 'wx-storm');
    document.body.setAttribute('data-from', document.body.getAttribute('data-screen') || '');
    document.body.setAttribute('data-screen', screen);
    if (typeof updatePresence === 'function') updatePresence();
    document.querySelectorAll('.screen').forEach(function (s) {
      s.classList.toggle('active', s.id === 'screen-' + screen);
    });
  }
  show('home');

  // Offline caching for fast repeat loads (skipped in local test mode).
  if ('serviceWorker' in navigator && !forceLocal && /^https:|^http:\/\/localhost/.test(location.href)) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }

  // ------------------------------------------------------------ home tabs
  var curTab = 'play';
  function setTab(t) {
    curTab = t;
    document.querySelectorAll('#tabbar .tab').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === t); });
    document.querySelectorAll('#screen-home .tab-panel').forEach(function (p) { p.classList.toggle('on', p.dataset.panel === t); });
    if (t === 'friends') { hostFriends(true); frTab = null; renderFriends(); }
    var sc = document.querySelector('#screen-home');
    if (sc) sc.scrollTop = 0;
  }
  $('tabbar').addEventListener('click', function (e) {
    var b = e.target.closest('.tab');
    if (!b) return;
    if (b.dataset.tab !== curTab) { Sound.tap('claim'); buzz(6); }
    setTab(b.dataset.tab);
  });
 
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
 
  // ------------------------------------------------------------ hand-drawn icons (sprite in index.html, built by tools/icons.py)
  var ICO = window.TB_ICONS || {};
  function icoId(e) { e = String(e || '').trim(); return ICO[e] || ICO[e + '\uFE0F'] || ICO[e.replace(/\uFE0F/g, '')] || null; }
  function ic(e, cls) {
    var id = icoId(e);
    return id ? '<svg class="ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 64 64" aria-hidden="true"><use href="#i-' + id + '"/></svg>' : esc(e);
  }
  // Icon spots: wherever one of these holds just an emoji we have a drawing for, the drawing replaces it.
  var ICO_SEL = '.tab > span, .sp-face, .lo-ic, .gs-ic, .gi-ic, .gm-ic, .wt-ic, .bc-ic, .hc-ic, .mc-icon, .tl-ic, .pw-ic, .hl-ic, .fl-ic, .story-face, .hero-ic, .lc-ic, .boss-face, #lu-list li > span, ' +
    '#btn-ability > span, #cards button > span, #btn-settings, .lp-ic, .rw-ic, .adv-ic';
  function paintIcon(el) {
    if (!el || el.nodeType !== 1 || el.children.length) return;
    var t = el.textContent.trim(), id = t && icoId(t);
    if (id) { el.innerHTML = ic(t); el.setAttribute('data-ic', id); }
  }
  function paintIcons(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.matches(ICO_SEL)) paintIcon(root);
    var l = root.querySelectorAll(ICO_SEL);
    for (var i = 0; i < l.length; i++) paintIcon(l[i]);
  }
  // 8.20: the gold coin looks the same everywhere: every 🪙 in any text becomes the drawn coin.
  var COIN = '\uD83E\uDE99', COIN_SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, OPTION: 1, SELECT: 1, TITLE: 1, INPUT: 1 };
  function coinText(t) {
    var p = t.parentNode;
    if (!p || p.nodeType !== 1 || COIN_SKIP[p.nodeName] || p.closest('svg')) return;
    var parts = t.nodeValue.split(COIN);
    if (parts.length < 2) return;
    var f = document.createDocumentFragment();
    parts.forEach(function (part, i) {
      if (i) { var sp = document.createElement('span'); sp.className = 'coin-i'; sp.innerHTML = ic(COIN); f.appendChild(sp); }
      if (part) f.appendChild(document.createTextNode(part));
    });
    p.replaceChild(f, t);
  }
  function paintCoins(root) {
    if (!root) return;
    if (root.nodeType === 3) { if (root.nodeValue.indexOf(COIN) !== -1) coinText(root); return; }
    if (root.nodeType !== 1 || COIN_SKIP[root.nodeName] || (root.textContent || '').indexOf(COIN) === -1) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), l = [], n;
    while ((n = w.nextNode())) if (n.nodeValue.indexOf(COIN) !== -1) l.push(n);
    l.forEach(coinText);
  }
  if (window.MutationObserver && !/[?&]emoji=1/.test(location.search)) {
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) {
        var m = ms[i];
        if (m.type === 'characterData') { paintCoins(m.target); continue; }
        if (m.target.nodeType === 1 && m.target.matches(ICO_SEL)) paintIcon(m.target);
        for (var j = 0; j < m.addedNodes.length; j++) { if (m.addedNodes[j].nodeType === 1) paintIcons(m.addedNodes[j]); paintCoins(m.addedNodes[j]); }
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
    paintIcons(document.body); paintCoins(document.body);
  } else ic = function (e) { return esc(e); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
 
  // ------------------------------------------------------------ audio
  // Everything is synthesized with the Web Audio API; no sound files.
  var Sound = (function () {
    var ctx = null, master = null, musicBus = null, sfxBus = null, verb = null, bus = null;
    var muted = store('tb-muted') === '1';
    var musicOn = store('tb-music') !== '0';
    var musicVol = Math.max(0, Math.min(1, parseFloat(store('tb-mvol') || '0.6')));
    var sfxVol = Math.max(0, Math.min(1, parseFloat(store('tb-svol') || '0.7')));
    var voiceVol = Math.max(0, Math.min(1, parseFloat(store('tb-vvol') || '0.7')));   // 8.21: roars, crowds, hero calls
    var hallMusic = store('tb-hallmusic') !== '0', hallId = null, tenseUntil = 0, voiceBus = null;
    var trackId = store('tb-track') || 'piano';   // the piano is the menu theme for new players
    function get() {
      if (muted) return null;
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { ctx = new AC(); } catch (e) { return null; }
        var comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -20; comp.ratio.value = 4;
        // A gentle shelf takes the edge off every high sound.
        var soft = ctx.createBiquadFilter(); soft.type = 'highshelf'; soft.frequency.value = 3500; soft.gain.value = -9;
        master = ctx.createGain(); master.gain.value = 0.8;
        master.connect(soft); soft.connect(comp); comp.connect(ctx.destination);
        sfxBus = ctx.createGain(); sfxBus.gain.value = sfxVol; sfxBus.connect(master);
        voiceBus = ctx.createGain(); voiceBus.gain.value = voiceVol; voiceBus.connect(master);
        musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(master);
        // Soft hall echo for the music: a filtered feedback delay.
        verb = ctx.createDelay(1); verb.delayTime.value = 0.33;
        var fb = ctx.createGain(); fb.gain.value = 0.38;
        var vf = ctx.createBiquadFilter(); vf.type = 'lowpass'; vf.frequency.value = 1600;
        var wet = ctx.createGain(); wet.gain.value = 0.45;
        verb.connect(vf); vf.connect(fb); fb.connect(verb); vf.connect(wet); wet.connect(musicBus);
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    // iOS only allows audio after a user gesture: prime on first touch.
    function unlock() {
      var c = get();
      if (!c) return;
      startMusic();
      if (ambKind !== 'off' && !amb) startAmb();
      var s = c.createBufferSource();
      s.buffer = c.createBuffer(1, 1, 22050); s.connect(master); s.start(0);
    }
    ['pointerdown', 'touchend', 'keydown'].forEach(function (ev) {
      window.addEventListener(ev, unlock, { passive: true });
    });

    function tone(type, f0, f1, dur, vol, delay, lp, attack) {
      var c = get(); if (!c) return;
      var t = c.currentTime + (delay || 0);
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      var a = attack || 0.012;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, a + 0.02));
      var out = g;
      if (lp) { var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; g.connect(f); out = f; }
      o.connect(g); out.connect(bus || sfxBus);
      if (bus === musicBus && verb) out.connect(verb);
      o.start(t); o.stop(t + Math.max(dur, a + 0.02) + 0.05);
      return o;
    }
    var noiseBuf = null;
    function noise(dur, vol, f0, f1, delay, type) {
      var c = get(); if (!c) return;
      var t = c.currentTime + (delay || 0);
      if (!noiseBuf) {
        var len = Math.floor(c.sampleRate * 1.5);
        noiseBuf = c.createBuffer(1, len, c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      var src = c.createBufferSource(); src.buffer = noiseBuf;
      var f = c.createBiquadFilter(); f.type = type || 'lowpass';
      f.frequency.setValueAtTime(f0, t);
      if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(bus || sfxBus);
      src.start(t, Math.random() * 0.3); src.stop(t + dur + 0.05);
    }
    // Old wooden trapdoor hinge: a low, slow wobble (no screech).
    function creak(delay, vol) {
      var c = get(); if (!c) return;
      var t = c.currentTime + (delay || 0), dur = 0.5;
      var o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
      o.type = 'triangle';
      var curve = new Float32Array(16);
      var base = 90 + Math.random() * 30;
      for (var i = 0; i < curve.length; i++) curve[i] = base * (1 + 0.35 * Math.sin(i / 2.3) * (i / curve.length));
      o.frequency.setValueCurveAtTime(curve, t, dur);
      f.type = 'lowpass'; f.frequency.value = 700;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(f); f.connect(g); g.connect(sfxBus);
      o.start(t); o.stop(t + dur + 0.05);
    }
    // Coins: soft, round pings.
    function coins(n, delay) {
      for (var i = 0; i < n; i++) {
        var f = 1500 + Math.random() * 900, d = (delay || 0) + i * 0.06 + Math.random() * 0.03;
        tone('sine', f, null, 0.22, 0.045, d);
        tone('sine', f * 2.01, null, 0.1, 0.012, d);
      }
    }
    // A distant, warm crowd.
    function cheer() {
      [[500, 0.12], [900, 0.08]].forEach(function (b, k) {
        for (var i = 0; i < 4; i++) noise(1 + Math.random() * 0.6, b[1] * (0.6 + Math.random() * 0.5), b[0], b[0] * 1.4, i * 0.2 + k * 0.05, 'bandpass');
      });
    }
    function pluck(f, vol, delay) {
      tone('triangle', f, null, 0.5, vol || 0.12, delay, 2000);
      tone('sine', f * 2, null, 0.25, (vol || 0.12) * 0.3, delay);
    }
    function bell(f, vol, delay) {
      tone('sine', f, null, 0.9, vol, delay);
      tone('sine', f * 2.76, null, 0.3, vol * 0.25, delay);
    }
    // A warm "horn": soft triangles through a low filter.
    function horn(notes, step, vol) {
      notes.forEach(function (f, i) {
        tone('triangle', f, null, step * 1.4, vol, i * step, 1400, 0.03);
        tone('sine', f / 2, null, step * 1.4, vol * 0.5, i * step, 0, 0.03);
      });
    }

    // ---- music: several calm pieces, each a little generative loop.
    // A piece: tempo (seconds per step), steps per bar, bars of { bass, chord, mel }, and a voice style.
    function hz(n) { return 440 * Math.pow(2, (n - 69) / 12); }
    function bars(spec) {
      return spec.map(function (b) {
        return { bass: hz(b[0]), chord: b[1].map(hz), mel: b[2].map(function (n) { return n ? hz(n) : 0; }) };
      });
    }
    var TRACKS = {
      candle: { name: 'Candlelight Harp', icon: '🕯️', beat: 0.3, steps: 8, voice: 'harp', bars: bars([
        [50, [62, 66, 69], [74, 0, 76, 0, 78, 0, 76, 0]],
        [47, [59, 62, 66], [74, 0, 71, 0, 0, 0, 69, 0]],
        [43, [55, 59, 62], [71, 0, 74, 0, 76, 0, 74, 0]],
        [45, [57, 61, 64], [73, 0, 0, 0, 69, 0, 0, 0]]
      ]) },
      garden: { name: 'Moonlit Garden', icon: '🌙', beat: 0.42, steps: 8, voice: 'bell', bars: bars([
        [45, [57, 64, 69], [76, 0, 0, 79, 0, 0, 81, 0]],
        [41, [53, 60, 65], [79, 0, 0, 0, 76, 0, 0, 0]],
        [43, [55, 62, 67], [74, 0, 0, 76, 0, 0, 79, 0]],
        [45, [57, 64, 69], [76, 0, 0, 0, 0, 0, 0, 0]]
      ]) },
      chapel: { name: 'Quiet Chapel', icon: '⛪', beat: 0.55, steps: 8, voice: 'pad', bars: bars([
        [38, [50, 57, 62], [69, 0, 0, 0, 67, 0, 0, 0]],
        [36, [48, 55, 60], [64, 0, 0, 0, 67, 0, 0, 0]],
        [41, [53, 60, 65], [69, 0, 0, 0, 72, 0, 0, 0]],
        [43, [55, 62, 67], [71, 0, 0, 0, 69, 0, 0, 0]]
      ]) },
      hearth: { name: 'Hearthside Waltz', icon: '🔥', beat: 0.32, steps: 6, voice: 'lute', bars: bars([
        [45, [57, 60, 64], [69, 0, 72, 71, 0, 69]],
        [41, [53, 57, 60], [69, 0, 65, 64, 0, 0]],
        [48, [55, 60, 64], [67, 0, 72, 71, 0, 67]],
        [40, [56, 59, 64], [68, 0, 71, 0, 0, 0]]
      ]) },
      piano: { name: 'Castle Piano', icon: '🎹', beat: 0.36, steps: 8, voice: 'piano', bars: bars([
        [48, [60, 64, 67], [76, 0, 74, 72, 0, 67, 72, 0]],
        [45, [57, 60, 64], [72, 0, 71, 69, 0, 64, 69, 0]],
        [41, [53, 57, 60], [69, 0, 72, 77, 0, 76, 74, 0]],
        [43, [55, 59, 62], [74, 0, 0, 71, 0, 0, 0, 0]]
      ]) },
      morvane: { name: 'Morvane’s Theme', icon: '🕸️', beat: 0.5, steps: 8, voice: 'piano', bars: bars([
        [45, [57, 60, 64], [69, 0, 72, 0, 71, 0, 68, 0]],
        [41, [53, 57, 60], [69, 0, 65, 0, 64, 0, 0, 0]],
        [38, [50, 53, 57], [62, 0, 65, 0, 69, 0, 68, 0]],
        [40, [52, 56, 59], [68, 0, 0, 0, 64, 0, 0, 0]]
      ]) },
      ember: { name: 'Ember’s Flight', icon: '🐉', beat: 0.27, steps: 8, voice: 'flute', bars: bars([
        [50, [62, 66, 69], [74, 76, 78, 81, 0, 78, 76, 0]],
        [55, [62, 67, 71], [79, 0, 78, 76, 0, 74, 0, 0]],
        [52, [64, 67, 71], [76, 78, 79, 83, 0, 81, 79, 0]],
        [57, [61, 64, 69], [81, 0, 0, 0, 78, 0, 0, 0]]
      ]) },
      meadow: { name: 'Morning Meadow', icon: '🌾', beat: 0.28, steps: 8, voice: 'flute', bars: bars([
        [43, [55, 59, 62], [74, 76, 79, 0, 76, 0, 74, 0]],
        [48, [55, 60, 64], [72, 0, 74, 76, 0, 0, 72, 0]],
        [40, [52, 55, 59], [71, 0, 74, 0, 79, 0, 76, 0]],
        [50, [54, 57, 62], [74, 0, 0, 0, 0, 0, 0, 0]]
      ]) }
    };
    // 8.21: each hall has its own battle theme.
    var HALL_TRACKS = {
      hall: { name: 'Great Hall March', icon: '🏰', beat: 0.3, steps: 8, voice: 'lute', bars: bars([
        [43, [55, 59, 62], [67, 0, 67, 71, 74, 0, 71, 0]],
        [48, [60, 64, 67], [72, 0, 71, 69, 67, 0, 0, 0]],
        [45, [57, 60, 64], [69, 0, 72, 69, 66, 0, 67, 0]],
        [50, [54, 57, 62], [69, 0, 0, 0, 62, 0, 0, 0]]
      ]) },
      dungeon: { name: 'Dungeon Drums', icon: '⛓️', beat: 0.34, steps: 8, voice: 'pad', bars: bars([
        [40, [52, 55, 59], [64, 0, 0, 63, 64, 0, 0, 0]],
        [36, [48, 52, 55], [60, 0, 0, 0, 59, 0, 0, 0]],
        [38, [50, 53, 57], [62, 0, 0, 60, 62, 0, 65, 0]],
        [35, [47, 51, 54], [63, 0, 0, 0, 0, 0, 0, 0]]
      ]) },
      tower: { name: 'Tower Winds', icon: '🗼', beat: 0.26, steps: 8, voice: 'flute', bars: bars([
        [50, [62, 65, 69], [74, 77, 81, 0, 79, 77, 76, 0]],
        [46, [58, 62, 65], [77, 0, 74, 0, 70, 0, 0, 0]],
        [48, [60, 64, 67], [76, 79, 84, 0, 83, 81, 79, 0]],
        [45, [57, 61, 64], [81, 0, 0, 0, 76, 0, 0, 0]]
      ]) },
      moat: { name: 'Moat Waltz', icon: '🌊', beat: 0.3, steps: 6, voice: 'harp', bars: bars([
        [41, [53, 57, 60], [72, 0, 69, 0, 65, 0]],
        [46, [58, 62, 65], [70, 0, 74, 0, 77, 0]],
        [48, [55, 60, 64], [76, 0, 72, 0, 67, 0]],
        [41, [53, 57, 60], [65, 0, 0, 0, 0, 0]]
      ]) }
    };
    var TRACK_IDS = Object.keys(TRACKS);
    var cur = TRACKS[trackId] || TRACKS.candle, playing = trackId === 'shuffle' ? TRACK_IDS[Math.floor(Math.random() * TRACK_IDS.length)] : trackId;
    if (TRACKS[playing]) cur = TRACKS[playing];
    var mood = 'menu', step = 0, nextAt = 0, seqTimer = null, loops = 0;
    function voiceNote(v, f, len, d, accent) {
      if (v === 'harp') { tone('triangle', f, null, len * 3, 0.07 * accent, d, 2200); tone('sine', f * 2, null, len, 0.015, d); }
      else if (v === 'bell') { tone('sine', f, null, len * 4, 0.06 * accent, d); tone('sine', f * 3, null, len, 0.01, d); }
      else if (v === 'pad') { tone('sine', f, null, len * 3, 0.05 * accent, d, 0, 0.35); tone('triangle', f * 1.003, null, len * 3, 0.03, d, 1200, 0.4); }
      else if (v === 'piano') { tone('triangle', f, null, len * 2.6, 0.075 * accent, d, 2600, 0.004); tone('sine', f * 2, null, len * 1.2, 0.018 * accent, d, 0, 0.004); tone('sine', f / 2, null, len * 2, 0.02, d, 0, 0.004); }
      else if (v === 'lute') { tone('triangle', f, null, len * 1.6, 0.08 * accent, d, 1800); }
      else { tone('sine', f, null, len * 1.8, 0.06 * accent, d, 0, 0.06); tone('sine', f * 2, null, len, 0.008, d, 0, 0.06); }
    }
    var heat = 0;
    // Ambience: soft rain or castle wind under everything (Settings).
    var ambKind = store('tb-amb') || 'off', amb = null;
    function stopAmb() { if (!amb) return; try { amb.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4); var a = amb; setTimeout(function () { try { a.src.stop(); } catch (e) {} }, 1500); } catch (e) {} clearInterval(amb.iv); amb = null; }
    function startAmb() {
      stopAmb();
      if (ambKind === 'off') return;
      var c = get(); if (!c) return;
      noise(0.01, 0.0001, 100);   // makes the shared noise buffer
      var src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      var f = c.createBiquadFilter(), g = c.createGain();
      if (ambKind === 'rain') { f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.6; }
      else { f.type = 'lowpass'; f.frequency.value = 320; }
      g.gain.value = 0.0001; g.gain.setTargetAtTime(ambKind === 'rain' ? 0.05 : 0.06, c.currentTime, 1.2);
      src.connect(f); f.connect(g); g.connect(master); src.start();
      var iv = setInterval(function () {
        if (muted || !ctx) return;
        var keep = bus; bus = sfxBus;
        if (ambKind === 'rain') { if (Math.random() < 0.7) tone('sine', 1800 + Math.random() * 1600, 900, 0.05, 0.008, Math.random() * 0.8, 0, 0.002); }
        else {
          // wind swells, a torch crackles, now and then a far-off door creaks
          g.gain.setTargetAtTime(0.03 + Math.random() * 0.05, ctx.currentTime, 1.5);
          if (Math.random() < 0.5) noise(0.05, 0.012, 3000, 1800, Math.random(), 'highpass');
          if (Math.random() < 0.06) creak(Math.random(), 0.03);
        }
        bus = keep;
      }, 900);
      amb = { src: src, g: g, iv: iv };
    }
    var lastT = null;
    function schedule() {
      var c = get();
      if (!c || !musicOn) return;
      var menuCur = cur, tense = mood === 'battle' && Date.now() < tenseUntil;
      if (mood === 'battle' && hallMusic && HALL_TRACKS[hallId]) cur = HALL_TRACKS[hallId];
      if (cur !== lastT) { lastT = cur; step = 0; }
      var beat = cur.beat * (mood === 'battle' ? 0.88 : 1) * (mood === 'battle' ? [1, 0.92, 0.82][heat] : 1) * (tense ? 0.78 : 1);
      if (nextAt < c.currentTime) nextAt = c.currentTime + 0.05;
      bus = musicBus;
      while (nextAt < c.currentTime + 0.5) {
        var n = cur.steps, bar = cur.bars[Math.floor(step / n) % cur.bars.length], k = step % n, d = nextAt - c.currentTime;
        if (k === 0) {
          tone('sine', bar.bass, null, beat * n, 0.12, d, 300, 0.15);
          if (cur.voice === 'pad' || cur.voice === 'bell') bar.chord.forEach(function (f) { tone('sine', f, null, beat * n, 0.022, d, 900, 0.5); });
        }
        if (cur.voice !== 'pad' && cur.voice !== 'bell') {
          var arp = bar.chord[k % bar.chord.length];
          if (cur.voice !== 'lute' || k % 3) tone('triangle', arp, null, beat * 2.2, 0.03, d, 1400);
          else tone('triangle', bar.bass * 2, null, beat * 1.5, 0.05, d, 600);
        }
        // Dynamic music: drums join in as the battle gets close, and get busier at the end.
        if (mood === 'battle' && heat) {
          if (k % 2 === 0) noise(0.09, 0.05 + heat * 0.02, 220, 50, d);
          if (heat === 2 && k % 2 === 1) noise(0.04, 0.02, 4000, 2500, d, 'highpass');
          if (heat === 2 && k === 0) tone('sawtooth', bar.bass, null, beat * n, 0.018, d, 500, 0.3);
        }
        // 8.21: the last 5 seconds of a round: a heartbeat and a rising string.
        if (tense) {
          if (k % 2 === 0) { tone('sine', 62, 45, 0.12, 0.16, d, 0, 0.005); tone('sine', 58, 42, 0.1, 0.11, d + 0.14, 0, 0.005); }
          if (k === 0) tone('sawtooth', bar.chord[2] * 2, bar.chord[2] * 2.12, beat * n, 0.012, d, 1800, 0.2);
        }
        var m = bar.mel[k];
        // Every other pass the melody rests, so it never nags.
        var rest = (Math.floor(step / (n * cur.bars.length)) % 2) === 1;
        if (m && !rest) voiceNote(cur.voice, m, beat, d, 1);
        else if (m && rest && Math.random() < 0.35) voiceNote(cur.voice, m / 2, beat, d, 0.6);
        nextAt += beat;
        step++;
        if (step % (n * cur.bars.length * 4) === 0 && trackId === 'shuffle' && cur === menuCur) {
          loops++;
          var next = TRACK_IDS[(TRACK_IDS.indexOf(playing) + 1) % TRACK_IDS.length];
          playing = next; cur = menuCur = TRACKS[next]; step = 0; lastT = cur;
        }
      }
      bus = null;
      cur = menuCur;
    }
    function level() { return musicVol * (mood === 'battle' ? 0.6 : 0.9); }
    function startMusic() {
      var c = get();
      if (!c || !musicOn || seqTimer) return;
      nextAt = c.currentTime + 0.1;
      seqTimer = setInterval(schedule, 150);
      musicBus.gain.setTargetAtTime(level(), c.currentTime, 0.8);
    }
    function stopMusic() {
      clearInterval(seqTimer); seqTimer = null;
      if (ctx && musicBus) musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
    }
    function pickTrack(id) {
      trackId = TRACKS[id] || id === 'shuffle' ? id : 'shuffle';
      store('tb-track', trackId);
      playing = trackId === 'shuffle' ? TRACK_IDS[Math.floor(Math.random() * TRACK_IDS.length)] : trackId;
      if (ctx && musicBus && seqTimer) {
        // Fade out, swap, fade back in.
        musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
        setTimeout(function () { cur = TRACKS[playing]; step = 0; if (ctx) { nextAt = ctx.currentTime + 0.1; musicBus.gain.setTargetAtTime(level(), ctx.currentTime, 0.5); } }, 450);
      } else { cur = TRACKS[playing]; step = 0; }
    }

    // One sound at a time, by importance: a big moment (a trap, a win) silences
    // the small ones for a beat, repeats of the same sound are merged, and the
    // music dips while an effect plays, so every sound can be told apart.
    var PRI = { roar: 5, power: 3, crowd: 1, win: 5, lose: 5, explosion: 4, dragon: 4, storm: 4, chest: 4, cursed: 4, collapse: 3, clash: 3, slay: 3, steal: 3, frost: 3, vigil: 3,
      score: 2, card: 2, shield: 2, scout: 2, splat: 2, go: 2, hall: 2, creak: 1, coins: 1, cheer: 1, emote: 1, whoosh: 1, near: 1, lock: 1 };
    var HOLD = { 5: 1400, 4: 700, 3: 450, 2: 250, 1: 0 };
    var busyPri = 0, busyUntil = 0, lastAt = {};
    function gate(name, fn) {
      return function () {
        var p = PRI[name] || 0, t = Date.now();
        if (p) {
          if (t - (lastAt[name] || 0) < 160) return;            // merge repeats
          if (t < busyUntil && p < busyPri) return;              // a bigger sound is playing
          lastAt[name] = t;
          if (p >= 2) { busyPri = p; busyUntil = t + HOLD[p]; duck(HOLD[p]); }
        }
        return fn.apply(null, arguments);
      };
    }
    function duck(ms) {
      if (!ctx || !musicBus || !seqTimer) return;
      musicBus.gain.setTargetAtTime(level() * 0.35, ctx.currentTime, 0.05);
      musicBus.gain.setTargetAtTime(level(), ctx.currentTime + ms / 1000 + 0.2, 0.5);
    }
    function voiced(fn) { return function () { var k = bus; bus = voiceBus; try { return fn.apply(null, arguments); } finally { bus = k; } }; }
    // A big dragon roar for boss fights: a growl that swells, then breath.
    function roar() {
      tone('sawtooth', 120, 55, 1.3, 0.12, 0, 420, 0.15);
      tone('sawtooth', 127, 58, 1.3, 0.08, 0.02, 380, 0.15);
      tone('square', 64, 40, 1.4, 0.06, 0.05, 260, 0.2);
      noise(1.6, 0.22, 900, 140, 0.05);
      noise(1.2, 0.1, 2500, 600, 0.5, 'bandpass');
    }
    // A friendly crowd: cheers for gold, a gasp for a trap.
    function crowd(kind) {
      if (kind === 'gasp') { noise(0.5, 0.1, 700, 1400, 0, 'bandpass'); noise(0.6, 0.06, 400, 300, 0.1, 'bandpass'); return; }
      cheer();
      for (var i = 0; i < 6; i++) tone('triangle', 500 + Math.random() * 500, 700 + Math.random() * 700, 0.18, 0.012, 0.1 + Math.random() * 0.6, 1600);
      if (kind === 'big') for (var j = 0; j < 8; j++) noise(0.05, 0.05, 3000, 1500, 0.2 + j * 0.11 + Math.random() * 0.04, 'bandpass');   // clapping
    }
    // 8.21: every hero power has its own sound.
    var POWER = {
      vigil: function () { bell(659, 0.07); bell(988, 0.05, 0.14); tone('sine', 1319, null, 0.6, 0.02, 0.3); },
      steal: function () { noise(0.15, 0.08, 2500, 900, 0, 'bandpass'); tone('sine', 900, 1400, 0.08, 0.04, 0.12); coins(2, 0.18); },
      freeze: function () { [1568, 1976, 2349, 2794].forEach(function (f, i) { tone('sine', f, f * 0.98, 0.7, 0.025, i * 0.06); }); noise(0.5, 0.04, 6000, 3000, 0, 'highpass'); },
      arrow: function () { noise(0.22, 0.09, 900, 3200, 0, 'bandpass'); tone('triangle', 180, 90, 0.08, 0.1, 0.22, 600); },
      transmute: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone('sine', f, f * 1.5, 0.15, 0.04, i * 0.05); }); noise(0.3, 0.04, 1500, 400, 0.15, 'bandpass'); },
      drain: function () { tone('sine', 300, 90, 0.8, 0.08, 0, 700); tone('triangle', 310, 85, 0.8, 0.04, 0.05, 500); },
      aegis: function () { horn([392, 523, 659], 0.1, 0.05); bell(1047, 0.04, 0.3); },
      vines: function () { for (var i = 0; i < 5; i++) noise(0.1, 0.05, 700 + i * 120, 300, i * 0.07, 'bandpass'); tone('triangle', 196, 247, 0.4, 0.05, 0, 900); },
      shadow: function () { tone('sine', 440, 110, 0.5, 0.05, 0, 900); noise(0.5, 0.05, 400, 1500, 0.05, 'bandpass'); },
      turret: function () { [0, 0.09, 0.18].forEach(function (d) { noise(0.05, 0.1, 2500, 800, d, 'bandpass'); tone('square', 160, 90, 0.05, 0.03, d, 800); }); },
      lullaby: function () { [784, 659, 587, 523].forEach(function (f, i) { tone('sine', f, null, 0.5, 0.04, i * 0.18); tone('sine', f / 2, null, 0.5, 0.015, i * 0.18); }); },
      haggle: function () { pluck(523, 0.08); pluck(659, 0.08, 0.1); coins(3, 0.2); bell(1319, 0.03, 0.3); },
      reflect: function () { tone('sine', 1760, 880, 0.12, 0.05); tone('sine', 880, 1760, 0.2, 0.05, 0.12); bell(1568, 0.03, 0.18); },
      plunder: function () { horn([294, 392, 330], 0.12, 0.05); noise(0.3, 0.05, 800, 400, 0.3, 'bandpass'); coins(4, 0.35); }
    };
    var api = {
      power: function (id) { if (POWER[id]) POWER[id](); },
      roar: voiced(roar),
      crowd: voiced(crowd),
      get voiceVol() { return voiceVol; },
      setVoiceVol: function (v) {
        voiceVol = v; store('tb-vvol', String(v));
        if (voiceBus) voiceBus.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
      },
      get hallMusic() { return hallMusic; },
      setHallMusic: function (on) { hallMusic = !!on; store('tb-hallmusic', on ? '1' : '0'); },
      setHall: function (id) { hallId = id || null; },
      tense: function () { tenseUntil = Date.now() + 400; },
      HALL_TRACKS: HALL_TRACKS,
      get muted() { return muted; },
      get music() { return musicOn; },
      get track() { return trackId; },
      get playing() { return playing; },
      get musicVol() { return musicVol; },
      get sfxVol() { return sfxVol; },
      TRACKS: TRACKS,
      pickTrack: pickTrack,
      setMusicVol: function (v) {
        musicVol = v; store('tb-mvol', String(v));
        if (ctx && musicBus && seqTimer) musicBus.gain.setTargetAtTime(level(), ctx.currentTime, 0.1);
      },
      setSfxVol: function (v) {
        sfxVol = v; store('tb-svol', String(v));
        if (sfxBus) sfxBus.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
      },
      toggle: function () {
        muted = !muted; store('tb-muted', muted ? '1' : '0');
        if (muted && ctx) { stopMusic(); ctx.suspend(); } else if (ctx) { ctx.resume(); startMusic(); }
        return muted;
      },
      toggleMusic: function () {
        musicOn = !musicOn; store('tb-music', musicOn ? '1' : '0');
        if (musicOn) startMusic(); else stopMusic();
        return musicOn;
      },
      setHeat: function (h) { heat = Math.max(0, Math.min(2, h | 0)); },
      get heat() { return heat; },
      get ambience() { return ambKind; },
      setAmbience: function (k) { ambKind = k; store('tb-amb', k); if (k === 'off') stopAmb(); else startAmb(); },
      startAmbience: function () { if (ambKind !== 'off' && !amb) startAmb(); },
      setMood: function (m) {
        if (m === mood) return;
        mood = m;
        if (ctx && musicBus && seqTimer) musicBus.gain.setTargetAtTime(level(), ctx.currentTime, 0.8);
      },
      creak: function () { creak(0, 0.12); },
      coins: function (n) { coins(Math.max(2, Math.min(8, n || 3))); },
      cheer: voiced(function () { cheer(); }),
      dragon: voiced(function () { noise(1.0, 0.2, 500, 120); tone('triangle', 150, 60, 0.9, 0.12, 0, 500, 0.05); }),
      slay: function () { bell(523, 0.06); bell(784, 0.06, 0.12); coins(4, 0.15); },
      frost: function () { [1568, 1976, 2349].forEach(function (f, i) { tone('sine', f, null, 0.6, 0.03, i * 0.08); }); },
      steal: function () { noise(0.2, 0.08, 1500, 600, 0, 'bandpass'); coins(3, 0.1); },
      vigil: function () { bell(659, 0.07); bell(988, 0.05, 0.14); },
      soft: function () { tone('sine', 1320, 900, 0.04, 0.025, 0, 0, 0.002); },
      tap: function (kind) { kind === 'trap' ? pluck(220, 0.11) : pluck(440, 0.1); },
      tick: function (last) { tone('sine', last ? 740 : 587, null, 0.12, last ? 0.07 : 0.05, 0, 0, 0.005); },
      lock: function () { tone('sine', 330, 247, 0.18, 0.07); },
      score: function (big) {
        coins(big ? 5 : 2);
        bell(880, 0.06); bell(1109, 0.05, 0.1);
        if (big) { bell(1319, 0.05, 0.2); }
      },
      clash: function () { bell(587, 0.06); bell(622, 0.05, 0.02); noise(0.25, 0.06, 1200, 600, 0, 'bandpass'); },
      explosion: function () { tone('sine', 110, 40, 0.5, 0.35, 0, 0, 0.01); noise(0.6, 0.18, 600, 80); },
      collapse: function () { creak(0, 0.1); noise(0.5, 0.12, 400, 80, 0.12); tone('sine', 70, 40, 0.4, 0.18, 0.18); },
      go: function () { horn([392, 587], 0.16, 0.06); },
      hall: function () { horn([196, 262, 294], 0.22, 0.05); },
      emote: voiced(function () { pluck(659, 0.07); pluck(880, 0.06, 0.07); }),
      storm: function () { noise(1.4, 0.18, 300, 60); tone('sine', 55, 35, 1.2, 0.2, 0.05, 0, 0.02); },
      whoosh: function () { noise(0.35, 0.08, 600, 2200, 0, 'bandpass'); },
      splat: function () { tone('sine', 220, 90, 0.2, 0.12); noise(0.18, 0.08, 900, 200); },
      win: function () { horn([523, 523, 659, 784, 1047], 0.15, 0.06); bell(1047, 0.05, 0.8); cheer(); coins(6, 0.6); },
      card: function () { pluck(587, 0.08); pluck(740, 0.08, 0.08); pluck(880, 0.08, 0.16); },
      chest: function () { [784, 988, 1175, 1568].forEach(function (f, i) { bell(f, 0.06, i * 0.09); }); },
      cursed: function () { tone('triangle', 220, 147, 0.7, 0.07, 0, 700, 0.03); tone('triangle', 233, 139, 0.7, 0.05, 0.03, 600, 0.03); },
      shield: function () { tone('sine', 523, 784, 0.25, 0.07); bell(1047, 0.04, 0.05); },
      scout: function () { tone('sine', 520, 1040, 0.3, 0.06); },
      near: function () { tone('sine', 98, 70, 0.2, 0.12); tone('sine', 98, 70, 0.2, 0.1, 0.26); },
      spin: function () { tone('sine', 880, null, 0.05, 0.04); },
      press: function () { tone('sine', 200, 420, 0.32, 0.04); },
      lose: function () { [392, 349, 330, 262].forEach(function (f, i) { tone('triangle', f, null, 0.6, 0.07, i * 0.25, 1200, 0.03); }); }
    };
    Object.keys(PRI).forEach(function (k) { if (api[k]) api[k] = gate(k, api[k]); });
    return api;
  })();
 
  // ------------------------------------------------------------ castle climb
  // 8.19: the Castle Climb as a winding road from the top of the page down.
  var climbPick = null;
  function renderFloors() {
    var c = profile.climb, hero = L.HEROES[profile.hero] || L.HEROES.knight;
    var html = '<svg class="climb-road" id="climb-road" aria-hidden="true"></svg>';
    L.CAMPAIGN.forEach(function (f, i) {
      var open = i <= c.best && !floorGate(i), st = c.stars[i] || 0, ch = f.chapter || 1, chap = L.CHAPTERS[ch] || {};
      var prev = i ? (L.CAMPAIGN[i - 1].chapter || 1) : 0;
      if (ch !== prev) html += '<li class="chapter-h"><span>' + chap.icon + ' Chapter ' + ch + (floorGate(i) ? ' · 🔒 Lv ' + floorGate(i) : '') + '</span><b>' + esc(chap.name) + '</b><small>' + esc(chap.blurb) + '</small></li>';
      var x = Math.round(50 + 28 * Math.sin(i * 1.1));
      var here = open && !st && i === Math.min(c.best, L.CAMPAIGN.length - 1);
      html += '<li class="floor' + (open ? '' : ' locked') + (st ? ' done' : '') + (f.hearts ? ' bossfight' : '') + (here ? ' here' : '') + (climbPick === i ? ' pick' : '') + (x > 60 ? ' st-l' : '') + '" style="--x:' + x + '%;--i:' + i + '">' +
        '<button data-floor="' + i + '" aria-label="Floor ' + f.id + ': ' + esc(f.name) + (open ? '' : ' (locked)') + '">' +
        (here ? '<span class="fl-you">' + ic(hero.icon) + '</span>' : '') +
        (f.hearts ? '<span class="fl-crown">👑</span>' : '') +
        '<span class="fl-ic">' + (open ? f.icon : '🔒') + '</span><span class="fl-n">' + f.id + '</span></button>' +
        '<span class="fl-st">' + (open ? '★★★'.slice(0, st) + '<em>' + '★★★'.slice(st) + '</em>' : '') + '</span></li>';
    });
    $('floors').innerHTML = html;
    requestAnimationFrame(function () { drawRoad(); });
  }
  function drawRoad(olId, svgId, sel) {
    var ol = $(olId || 'floors'), svg = $(svgId || 'climb-road'); if (!svg || !ol.offsetWidth) return;
    var box = ol.getBoundingClientRect(), pts = [];
    ol.querySelectorAll(sel || 'li.floor button').forEach(function (b) { var r = b.getBoundingClientRect(), li = b.closest('li'); pts.push([r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top + ol.scrollTop, li.classList.contains('done') || li.classList.contains('here') || li.classList.contains('next')]); });
    if (pts.length < 2) return;
    svg.setAttribute('viewBox', '0 0 ' + box.width + ' ' + ol.scrollHeight);
    svg.style.height = ol.scrollHeight + 'px';
    var d = 'M' + pts[0][0] + ' ' + pts[0][1], dd = d, last = 0;
    for (var k = 1; k < pts.length; k++) {
      var a = pts[k - 1], b = pts[k], my = (a[1] + b[1]) / 2, seg = ' C' + a[0] + ' ' + my + ' ' + b[0] + ' ' + my + ' ' + b[0] + ' ' + b[1];
      d += seg; if (b[2]) { dd += seg; last = k; }
    }
    svg.innerHTML = '<path class="road-bed" d="' + d + '"/><path class="road-dash" d="' + d + '"/>' + (last ? '<path class="road-done" d="' + dd + '"/>' : '');
  }
  // 8.20: chapters need a knight level, and every floor asks for gear Might.
  function myMight() { return L.gearMight(profile.gear.eq, profile.gear.lv); }
  function floorGate(i) {
    var need = L.CHAPTER_LEVEL[L.CAMPAIGN[i].chapter || 1] || 1;
    return !unlockAll && myLevel() < need ? need : 0;
  }
  function mightLine(i) { return ''; }
  function mightLineOld(i) {
    var rec = L.floorMight(i), m = myMight(), hs = L.climbHeadStart(m, rec);
    if (!rec) return '';
    return '<i class="cc-might' + (hs ? ' low' : ' ok') + '">⚔️ Might ' + m + ' / ' + rec + (hs ? ' · bosses start +' + hs + ' 🪙' : ' ✓') + '</i>';
  }
  function climbCard(i) {
    var f = L.CAMPAIGN[i], c = profile.climb, st = c.stars[i] || 0, open = i <= c.best && !floorGate(i), card = $('climb-card');
    climbPick = i;
    document.querySelectorAll('#floors li.floor').forEach(function (li, k) { li.classList.toggle('pick', k === i); });
    card.innerHTML = '<span class="cc-ic">' + (open ? f.icon : '🔒') + '</span><span class="cc-t"><small>Floor ' + f.id + (f.hearts ? ' · <b class="fl-boss">BOSS</b>' : '') + '</small><b>' + esc(f.name) + '</b>' +
      '<i>' + (open ? 'vs ' + esc(f.boss.map(function (b) { return b.name; }).join(' & ')) : floorGate(i) && i <= c.best ? 'Chapter ' + (f.chapter || 1) + ' needs knight level ' + floorGate(i) : 'Beat floor ' + i + ' to open this one') + '</i>' + (open ? mightLine(i) : '') +
      (open ? '<em class="cc-st">' + '★★★'.slice(0, st) + '<u>' + '★★★'.slice(st) + '</u></em>' : '') + '</span>' +
      '<span class="cc-btns">' + (open ? '<button class="btn primary sm" id="climb-go">' + (st ? 'Replay' : 'Fight') + ' ⚔</button>' : '') +
      (st ? '<button class="btn ghost sm" id="climb-story" aria-label="Replay story">📖 Story</button>' : '') + '</span>';
    card.hidden = false;
    card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop');
    Sound.tap(open ? 'claim' : 'trap');
  }
  var roarMatch = null;
  function bossIntro(f, go) {
    var o = document.createElement('div');
    o.className = 'boss-intro';
    o.innerHTML = '<div><span>' + f.icon + '</span><b>BOSS BATTLE</b><small>' + esc(f.boss.map(function (b) { return b.name; }).join(' & ')) + '</small></div>';
    document.body.appendChild(o);
    try { Sound.heat && Sound.setHeat && Sound.setHeat(1); } catch (e) {}
    if (Sound.roar) Sound.roar();
    buzz([60, 40, 120]);
    setTimeout(function () { o.remove(); go(); }, 1500);
  }
  $('btn-climb').addEventListener('click', function () {
    $('climb-card').hidden = true; climbPick = null;
    renderFloors(); $('modal-climb').hidden = false;
    setTimeout(function () {
      drawRoad();
      var h = $('floors').querySelector('li.here') || $('floors').querySelectorAll('li.floor')[Math.min(profile.climb.best, L.CAMPAIGN.length - 1)];
      if (h) h.scrollIntoView({ block: 'center' });
    }, 60);
  });
  window.addEventListener('resize', function () { if (!$('modal-climb').hidden) drawRoad(); if (!$('modal-roadmap').hidden) drawRoad('roadmap-list', 'rm-road', 'li.rm-row .rm-lv'); });
  $('floors').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-floor]');
    if (b) climbCard(+b.dataset.floor);
  });
  $('climb-card').addEventListener('click', function (e) {
    var i = climbPick; if (i == null) return;
    if (e.target.closest('#climb-story')) { var sf = L.CAMPAIGN[i]; Story.play(sf, sf.intro.concat(sf.outro)); return; }
    if (!e.target.closest('#climb-go')) return;
    $('modal-climb').hidden = true;
    var f = L.CAMPAIGN[i];
    var start = function () { Story.play(f, f.intro, function () { createRoom(true, i); }, 'Fight! ⚔'); };
    if (f.hearts) bossIntro(f, start); else start();
  });

  /** Story scenes: one speech bubble at a time. Tap Next (or the box) to go on. */
  var Story = (function () {
    var lines = [], at = 0, floor = null, done = null, lastLabel = '', stamped = false;
    function choices() { profile.story = profile.story || {}; return profile.story; }
    function who(key) {
      if (key === 'you') {
        var h = L.HEROES[profile.hero] || L.HEROES.knight;
        return { name: getName() || 'You', icon: h.icon, role: 'You · ' + h.name };
      }
      if (key === 'boss' || key === 'boss2') {
        var b = floor.boss[key === 'boss' ? 0 : 1] || floor.boss[0];
        return { name: b.name, icon: key === 'boss' ? floor.icon : (L.HEROES[b.hero] || L.HEROES.knight).icon, role: floor.hearts ? 'Boss' : 'Floor ' + floor.id };
      }
      return L.CAST[key] || { name: '???', icon: '❔', role: '' };
    }
    function expand(ls) {
      var out = [];
      ls.forEach(function (l) {
        if (l[0] === 'ending') { (floor.endings && floor.endings[L.storyEnding(choices())] || []).forEach(function (x) { out.push(x); }); return; }
        if (l[0] === 'choice') {
          var made = choices()[l[2][0].key];
          var opt = made && l[2].filter(function (o) { return o.v === made; })[0];
          if (opt) { out.push(opt.say); return; }   // already decided: replay what happened
        }
        out.push(l);
      });
      return out;
    }
    function panel(l) {
      var p = $('story-panel'), foe = /^boss|morvane/.test(l[0]);
      p.className = 'story-panel map-' + (floor.map || 'hall') + (floor.hearts ? ' bossy' : '');
      $('sp-face').textContent = foe || l[0] === 'choice' ? floor.icon : who(l[0]).icon;
      $('sp-cap').textContent = 'Floor ' + floor.id + ' · ' + floor.name;
      var st = $('sp-stamp');
      if (floor.hearts && foe && !stamped) {
        stamped = true;
        st.textContent = floor.final ? 'FINAL BOSS' : 'BOSS';
        st.hidden = false; st.classList.remove('go'); void st.offsetWidth; st.classList.add('go');
        p.classList.add('zoom');
        Sound.lose && Sound.lose();
      } else if (!stamped) st.hidden = true;
    }
    function show() {
      var l = lines[at];
      var ch = L.CHAPTERS[floor.chapter || 1];
      $('story-chap').textContent = floor.label || ('Chapter ' + (floor.chapter || 1) + ': ' + ch.name + ' · Floor ' + floor.id);
      panel(l);
      var ln = $('story-line'), box = $('story-choices');
      if (l[0] === 'choice') {
        $('story-face').textContent = '🤔';
        $('story-face').className = 'story-face me';
        $('story-name').textContent = 'Your choice';
        $('story-role').textContent = 'It changes how the story ends';
        ln.textContent = l[1];
        box.innerHTML = l[2].map(function (o, i) { return '<button class="btn ' + (i ? 'ghost' : 'primary') + '" data-opt="' + i + '">' + esc(o.t) + '</button>'; }).join('');
        box.hidden = false;
        $('story-next').hidden = true; $('story-skip').hidden = true;
      } else {
        var w = who(l[0]);
        box.hidden = true;
        $('story-next').hidden = false; $('story-skip').hidden = false;
        $('story-face').textContent = w.icon;
        $('story-face').className = 'story-face' + (l[0] === 'you' ? ' me' : /^boss|morvane/.test(l[0]) ? ' foe' : '');
        $('story-name').textContent = w.name;
        $('story-role').textContent = w.role;
        ln.textContent = l[1];
      }
      ln.classList.remove('in'); void ln.offsetWidth; ln.classList.add('in');
      $('story-dots').innerHTML = lines.map(function (_, i) { return '<i' + (i === at ? ' class="on"' : '') + '></i>'; }).join('');
      $('story-next').textContent = at === lines.length - 1 ? lastLabel : 'Next ▶';
      Sound.spin && Sound.spin();
    }
    function end() {
      if (lines[at] && lines[at][0] === 'choice') return;   // a choice must be made
      // Skipping still asks any choice that's left.
      for (var i = at + 1; i < lines.length; i++) if (lines[i][0] === 'choice') { at = i; show(); return; }
      $('modal-story').hidden = true;
      var d = done; done = null;
      if (d) d();
    }
    function play(f, ls, then, label) {
      if (!f || !ls || !ls.length) { if (then) then(); return; }
      floor = f; stamped = false; lines = expand(ls); at = 0; done = then || null; lastLabel = label || 'Continue ▶';
      $('story-panel').classList.remove('zoom');
      $('modal-story').hidden = false;
      show();
    }
    function next() { if (lines[at][0] === 'choice') return; if (at < lines.length - 1) { at++; show(); } else end(); }
    $('story-choices').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-opt]');
      if (!b) return;
      e.stopPropagation();
      var o = lines[at][2][+b.dataset.opt];
      choices()[o.key] = o.v;
      if (o.gold) { profile.purse += o.gold; toast('+' + o.gold + ' 🪙'); applyCosmetics(); }
      saveProfile();
      lines.splice(at + 1, 0, o.say);
      lines[at] = o.say;
      lines.splice(at + 1, 1);
      show();
    });
    $('story-next').addEventListener('click', function (e) { e.stopPropagation(); next(); });
    $('story-skip').addEventListener('click', function (e) { e.stopPropagation(); end(); });
    document.querySelector('#modal-story .story-box').addEventListener('click', next);
    return { play: play };
  })();

  // ------------------------------------------------------------ shop + cosmetics
  var shopKind = 'daily';
  function applyCosmetics() {
    L.SHOP.skin.forEach(function (x) { document.body.classList.toggle('skin-' + x.id, profile.equip.skin === x.id); });
    $('purse-home').innerHTML = profile.purse + ' ' + ic('🪙');
    $('purse-top').innerHTML = ic('🪙') + '<b>' + (profile.purse > 99999 ? Math.floor(profile.purse / 1000) + 'k' : profile.purse) + '</b>';
    $('purse-top').title = profile.purse + ' gold · ' + (profile.gems || 0) + ' gems';
  }
  function priceOf(kind, x) {
    var d = shopKind === 'daily' ? dealFor(kind, x.id) : null;
    return d ? L.dealPrice(x, d.off) : x.gems ? { gems: x.gems } : { price: x.price || 0 };
  }
  function dealFor(kind, id) { return L.dailyDeals().filter(function (d) { return d.kind === kind && d.id === id; })[0] || null; }
  function canPay(p) { return p.gems ? (profile.gems || 0) >= p.gems : profile.purse >= (p.price || 0); }
  function priceTag(p) { return p.gems ? p.gems + ' 💎' : (p.price || 0) + ' 🪙'; }
  var PV_COL = { dust: ['#cfc4b0', '#8a7f6c'], embers: ['#ff8a2a', '#ffd23a'], sparkle: ['#fff3a0', '#ffffff'], bubbles: ['#9ae6ff', '#e6faff'], goldburst: ['#ffd23a', '#ff9a1a'],
    shadow: ['#9a6aff', '#3a1a6a'], starfall: ['#ffffff', '#8ad0ff'], confetti: ['#ff5a7a', '#5ad0ff'], coins: ['#ffd23a', '#c8901f'], fireworks: ['#ff4a3a', '#5a9aff'],
    balloons: ['#ff6a9a', '#ffd23a'], dragon: ['#5ad05a', '#ffb02a'], lanterns: ['#ff4a2a', '#ffcf6a'], meteor: ['#ff8a2a', '#fff3a0'], phoenix: ['#ff5a1a', '#ffd23a'],
    leaves: ['#d8701a', '#ffb02a'], snow: ['#ffffff', '#bfe6ff'], hearts: ['#ff4a8a', '#ffb0d0'], runes: ['#7a5aff', '#5ae0ff'], bats: ['#3a2a4a', '#9a6aff'], petals: ['#ff9ac0', '#fff0f6'],
    crowns: ['#ffd23a', '#fff3a0'], ghosts: ['#e6eaff', '#9aa6d8'], banners: ['#d8322a', '#ffd23a'] };
  function warePreview(k, x) {
    var col = PV_COL[x.id] || ['#ffd23a', '#ffffff'], st = ' style="--c1:' + col[0] + ';--c2:' + col[1] + '"';
    if (k === 'skin') return '<span class="ware-pv pv-skin"><i class="md skin-' + x.id + '"></i></span>';
    if (k === 'fall') return '<span class="ware-pv pv2 pv-fall"' + st + '><i class="pv-pit"></i><i class="pv-lid"></i><i class="pv-p"></i><i class="pv-p"></i><i class="pv-p"></i><i class="pv-p"></i></span>';
    if (k === 'dance') {
      var b = ''; for (var n = 0; n < 8; n++) b += '<i class="pv-burst" style="--a:' + (n * 45) + 'deg;animation-delay:' + (n % 2 ? 0.2 : 0) + 's"></i>';
      return '<span class="ware-pv pv2 pv-dance"' + st + '>' + b + '<span class="pv-ic">' + ic('🏆') + '</span></span>';
    }
    if (k === 'look') { var h = L.HEROES[profile.hero] || L.HEROES.knight; return '<span class="ware-pv pv2 pv-look"><span class="pv-ic">' + ic(h.icon) + '</span>' + (x.id === 'none' ? '' : '<span class="pv-badge">' + x.icon + '</span>') + '</span>'; }
    return '<span class="ware-pv pv-' + k + ' pv-' + x.id + '">' + ic(x.icon) + '</span>';
  }
  function renderShop() {
    $('purse-shop').innerHTML = '<span class="wal-g">' + profile.purse + ' 🪙</span><span class="wal-m">' + (profile.gems || 0) + ' 💎</span>';
    var tabs = $('shop-tabs').children;
    for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle('on', tabs[i].dataset.k === shopKind);
    var list = shopKind === 'daily' ? L.dailyDeals().map(function (d) { return { kind: d.kind, x: L.shopItem(d.kind, d.id) }; })
      : L.SHOP[shopKind].map(function (x) { return { kind: shopKind, x: x }; });
    var sort = $('shop-sort').value, filt = $('shop-filter').value;
    function cost(o) { var p = priceOf(o.kind, o.x); return p.gems ? p.gems * 20 : p.price || 0; }
    function owned(o) { return !!(profile.owned[o.kind] && profile.owned[o.kind][o.x.id]); }
    if (filt === 'afford') list = list.filter(function (o) { return !owned(o) && !o.x.pass && !(o.x.lv && myLevel() < o.x.lv) && canPay(priceOf(o.kind, o.x)); });
    else if (filt === 'owned') list = list.filter(owned);
    else if (filt === 'new') list = list.filter(function (o) { return !owned(o); });
    if (sort === 'low') list.sort(function (a, b) { return cost(a) - cost(b); });
    else if (sort === 'high') list.sort(function (a, b) { return cost(b) - cost(a); });
    else if (sort === 'rarity') list.sort(function (a, b) { return L.RAR_RANK[L.rarityOf(b.x)] - L.RAR_RANK[L.rarityOf(a.x)]; });
    $('shop-empty').hidden = list.length > 0;
    $('shop-sub').textContent = shopKind === 'daily' ? '⭐ 30% off today. New deals every day.' : '💎 Rare items cost gems. Earn gems by levelling up.';
    var hrs = 24 - new Date().getHours();
    if (shopKind === 'daily') $('shop-sub').textContent = '⭐ 30% off today · new deals in ' + hrs + (hrs > 1 ? ' hours' : ' hour');
    $('shop-grid').innerHTML = list.map(function (o, idx) {
      var feat = shopKind === 'daily' && idx === 0 && !$('shop-sort').value && !$('shop-filter').value;
      var x = o.x, k = o.kind, rar = L.rarityOf(x), p = priceOf(k, x);
      var own = !!(profile.owned[k] && profile.owned[k][x.id]);
      var on = (profile.equip[k] || (k === 'look' ? 'none' : '')) === x.id;
      var lvLock = !own && !unlockAll && x.lv && myLevel() < x.lv, passOnly = !own && x.pass;
      var act = on ? 'Equipped ✓' : own ? 'Equip' : passOnly ? '🎟️ Pass tier ' + x.pass : lvLock ? '🔒 Level ' + x.lv : (shopKind === 'daily' ? '<s>' + priceTag(x.gems ? { gems: x.gems } : { price: x.price }) + '</s> ' : '') + priceTag(p);
      return '<button class="ware rar-' + rar + (feat ? ' feat' : '') + (on ? ' on' : '') + (own ? ' own' : passOnly || lvLock ? ' lvlock' : canPay(p) ? '' : ' poor') + '" data-id="' + x.id + '" data-kind="' + k + '">' +
        (rar !== 'common' ? '<i class="rar-tag">' + L.RARITY[rar].name + '</i>' : '') + (own && !on ? '<i class="own-tag">Owned</i>' : '') +
        warePreview(k, x) + (feat ? '<span class="feat-t"><em>⭐ Deal of the day</em><b>' + esc(x.name) + '</b><span>' + (SHOP_WHAT[k] || ['', ''])[0] + '</span><small>' + act + '</small></span>' : '<b>' + esc(x.name) + '</b><small>' + act + '</small>') + '</button>';
    }).join('');
  }
  $('btn-shop').addEventListener('click', function () { profile.dealsSeen = 1; saveProfile(); renderKingdom(); renderShop(); $('modal-shop').hidden = false; });
  $('shop-sort').addEventListener('change', renderShop);
  $('shop-filter').addEventListener('change', renderShop);
  var gemAsk = null;   // gems are precious: buying with them takes a second tap
  $('shop-tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-k]');
    if (!b) return;
    shopKind = b.dataset.k; renderShop(); Sound.tap('claim');
  });
  var SHOP_WHAT = {
    skin: ['Door skin', 'Changes how every door on the board looks, in every battle you play.'],
    fall: ['Trap effect', 'Plays when a rival falls into one of your traps. Tap the picture to see it.'],
    dance: ['Victory dance', 'Plays on every player’s screen when you win a battle. Tap the picture to see it again.'],
    look: ['Hero look', 'A costume badge shown beside your hero in battles, lobbies and the friends list.']
  };
  function fallKindOf(id) { return { embers: 'fire', sparkle: 'spark', bubbles: 'bubble', goldburst: 'gold', shadow: 'curse', starfall: 'steel', leaves: 'fire', snow: 'bubble', hearts: 'spark', runes: 'curse' }[id] || 'dust'; }
  function shopBuyInfo(kind, x, p) {
    var w = SHOP_WHAT[kind] || ['Item', ''], rar = L.rarityOf(x);
    var o = { kind: (rar !== 'common' ? L.RARITY[rar].name + ' ' : '') + w[0], name: x.icon + ' ' + x.name, desc: w[1], gold: p.price || 0, gems: p.gems || 0, rar: rar,
              pv: '<div class="buy-ware">' + warePreview(kind, x) + '</div>' };
    if (kind === 'dance') o.play = function () { celebrate(x.id, true); };
    if (kind === 'fall') o.play = function () { FX.burstAt($('buy-pv'), fallKindOf(x.id), 30); Sound.tap('trap'); };
    if (kind === 'skin') o.pv = '<div class="buy-doors">' + [0, 1, 2].map(function () { return '<i class="md skin-' + x.id + '"></i>'; }).join('') + '</div>';
    return o;
  }
  $('shop-grid').addEventListener('click', function (e) {
    var b = e.target.closest('.ware');
    if (!b) return;
    var kind = b.dataset.kind;
    var x = L.shopItem(kind, b.dataset.id), p = priceOf(kind, x);
    profile.owned[kind] = profile.owned[kind] || {};
    if (!profile.owned[kind][x.id] && x.pass) { toast('🎟️ ' + x.name + ' is a Season Pass prize at tier ' + x.pass + '.'); Sound.tap('trap'); return; }
    if (!profile.owned[kind][x.id] && x.lv && !unlockAll && myLevel() < x.lv) { toast('🔒 ' + x.name + ' unlocks at knight level ' + x.lv + '. You’re level ' + myLevel() + '.'); Sound.tap('trap'); return; }
    if (!profile.owned[kind][x.id]) {
      if (!confirmBuy(b, shopBuyInfo(kind, x, p))) return;
      if (p.gems) profile.gems -= p.gems; else profile.purse -= p.price || 0;
      profile.owned[kind][x.id] = 1;
      var rar = L.rarityOf(x);
      Sound.coins(8); FX.burstAt(b, rar === 'legendary' ? 'gold' : 'spark', rar === 'common' ? 30 : 60); buzz([20, 30, 20]);
      toast((rar !== 'common' ? L.RARITY[rar].name + '! ' : 'Bought: ') + x.icon + ' ' + x.name + '!');
    } else Sound.tap('claim');
    profile.equip[kind] = x.id;
    saveProfile();
    tut('shop');
    applyCosmetics();
    renderShop();
    if (kind === 'dance') celebrate(x.id, true);
    if (kind === 'fall') FX.burstAt(b, fallKind(), 24);
    if (roomCode && room && room.players && room.players[myId] && kind === 'dance') net.set('rooms/' + roomCode + '/players/' + myId + '/dance', x.id);
    if (roomCode && room && room.players && room.players[myId] && kind === 'look') net.set('rooms/' + roomCode + '/players/' + myId + '/sk', mySkin());
    if (kind === 'look') { renderProfile(); updatePresence(); renderKingdom(); }
  });
  function fallKind() { return { embers: 'fire', sparkle: 'spark', bubbles: 'bubble', goldburst: 'gold', shadow: 'curse', starfall: 'steel', leaves: 'fire', snow: 'bubble', hearts: 'spark', runes: 'curse' }[profile.equip.fall] || 'dust'; }

  /** Victory dance: the winner's choice plays on every screen in the room. */
  function celebrate(kind, preview) {
    var n = preview ? 0.5 : 1;
    if (kind === 'coins') { FX.coinrain(120 * n); Sound.coins(10); }
    else if (kind === 'fireworks') {
      for (var i = 0; i < (preview ? 3 : 7); i++) (function (k) {
        setTimeout(function () {
          var x = innerWidth * (0.15 + Math.random() * 0.7), y = innerHeight * (0.12 + Math.random() * 0.35);
          FX.at(x, y, k % 2 ? 'gold' : 'steel', 40); FX.at(x, y, 'spark', 30);
          Sound.explosion && k < 4 && Sound.coins(3);
        }, k * 380);
      })(i);
    } else if (kind === 'dragon') {
      var d = document.createElement('div');
      d.className = 'dragon-fly';
      d.textContent = '🐉';
      document.body.appendChild(d);
      Sound.dragon();
      var t0 = performance.now();
      (function trail() {
        var k = (performance.now() - t0) / 2600;
        if (k > 1 || !d.isConnected) return;
        var r = d.getBoundingClientRect();
        FX.at(r.left + r.width * 0.15, r.top + r.height * 0.55, 'fire', 6);
        requestAnimationFrame(trail);
      })();
      setTimeout(function () { d.remove(); }, 2700);
      FX.confetti(40 * n);
    } else if (['balloons', 'lanterns', 'meteor', 'bats', 'petals', 'crowns', 'ghosts', 'banners'].indexOf(kind) !== -1) {
      var em = { balloons: ['🎈', '🎈', '🎈', '🎉'], lanterns: ['🏮', '🏮', '✨'], meteor: ['☄️', '☄️', '💫'], bats: ['🦇', '🦇', '🌙'], petals: ['🌸', '🌸', '🌺'],
                 crowns: ['👑', '👑', '🪙'], ghosts: ['👻', '👻', '✨'], banners: ['🚩', '🏳️', '🎺'] }[kind];
      var count = preview ? 8 : 18;
      for (var j = 0; j < count; j++) (function (q) {
        var f = document.createElement('div');
        f.className = 'fly-emoji ' + (kind === 'meteor' || kind === 'crowns' || kind === 'petals' ? 'down' : 'up');
        f.textContent = em[q % em.length];
        f.style.left = (Math.random() * 92) + 'vw';
        f.style.animationDelay = (Math.random() * 1.2) + 's';
        f.style.fontSize = (28 + Math.random() * 26) + 'px';
        document.body.appendChild(f);
        setTimeout(function () { f.remove(); }, 4200);
      })(j);
      if (kind === 'meteor') { Sound.explosion(); setTimeout(function () { FX.burstAt(document.body, 'fire', 40); }, 900); }
      else Sound.chest();
      FX.confetti(30 * n);
    } else if (kind === 'phoenix') {
      var ph = document.createElement('div');
      ph.className = 'dragon-fly phoenix';
      ph.textContent = '🐦‍🔥';
      document.body.appendChild(ph);
      Sound.win && Sound.chest();
      var t1 = performance.now();
      (function trail2() {
        var k = (performance.now() - t1) / 2600;
        if (k > 1 || !ph.isConnected) return;
        var r = ph.getBoundingClientRect();
        FX.at(r.left + r.width * 0.2, r.top + r.height * 0.6, 'gold', 5); FX.at(r.left + r.width * 0.2, r.top + r.height * 0.6, 'fire', 4);
        requestAnimationFrame(trail2);
      })();
      setTimeout(function () { ph.remove(); }, 2700);
      FX.coinrain(60 * n);
    } else FX.confetti(120 * n);
  }

  // ------------------------------------------------------------ friends
  // presence/{code}: who is online and in which room.
  // invites/{code}/{from}: room invites ({ r }) and friend requests ({ k: 'f' }).
  var friendsOk = null;          // null: not checked yet, false: database rules missing
  var friendState = {}, friendSubs = {}, lastInvite = null, seenInvites = {};
  var FULL_RULES = JSON.stringify({ rules: {
    rooms: { $code: { '.read': true, '.write': true, '.validate': '$code.matches(/^[A-HJ-NP-Z2-9]{4}$/)' } },
    moves: { $code: { '.read': true, $round: { $pid: {
      '.write': "!newData.exists() || now < root.child('rooms').child($code).child('round/deadline').val() + 750",
      '.validate': '!newData.exists() || newData.hasChildren()' } }, '.write': '!newData.exists()' } },
    presence: { $fc: { '.read': true, '.write': true } },
    invites: { $fc: { '.read': true, '.write': true } },
    profiles: { $uid: { '.read': 'auth != null && auth.uid === $uid', '.write': 'auth != null && auth.uid === $uid' } },
    recovery: { $code: { '.read': true, '.write': true, '.validate': "$code.matches(/^[A-HJ-NP-Z2-9]{10}$/) && (!newData.exists() || (newData.hasChildren(['p', 'at']) && newData.child('p').isString() && newData.child('p').val().length < 200000))" } },
    errors: { $id: { '.write': '!data.exists()', '.validate': "newData.hasChildren(['m', 't']) && newData.child('m').isString() && newData.child('m').val().length <= 300 && (!newData.child('s').exists() || newData.child('s').val().length <= 500)" } }
  } }, null, 2);
  if (!profile.recent) profile.recent = [];
  function isFriend(fc) { return profile.friends.some(function (f) { return f.fc === fc; }); }
  function friendLink() { return location.origin + location.pathname + '?add=' + profile.fc + '&n=' + encodeURIComponent(getName() || ''); }
  /** Accepts a bare code or a pasted friend link. */
  function codeFrom(raw) {
    var m = String(raw || '').match(/[?&]add=([A-Za-z0-9]+)/);
    return L.normalizeFriendCode(m ? m[1] : raw);
  }
  function presenceNow() {
    var inRoom = roomCode && net === mainNet && room && room.players && room.players[myId] && !room.solo;
    return Object.assign({ n: getName() || 'Knight', r: inRoom && room.status === 'lobby' ? roomCode : null, s: inRoom ? room.status : 'home', t: mainNet.serverNow(),
      c: L.castleCode(profile.castle || {}) }, boardStats());
  }
  /** What friends see on the leaderboard: wins, this season's XP, castle level, hero skin. */
  function boardStats() {
    var sid = L.seasonKey();
    return { w: profile.wins || 0, xp: profile.season && profile.season.id === sid ? profile.season.xp : 0, sid: sid,
      cl: L.castleLevel(profile.castle || {}), sk: mySkin() };
  }
  var presTimer = null;
  function updatePresence() {
    if (!friendsOk) return;
    clearTimeout(presTimer);
    presTimer = setTimeout(function () { mainNet.set('presence/' + profile.fc, presenceNow()).catch(function () {}); }, 300);
  }
  var pendingAdd = null;   // a friend link opened before we could reach the database
  function startFriends() {
    var path = 'presence/' + profile.fc;
    mainNet.set(path, presenceNow()).then(function () {
      friendsOk = true;
      diag('friends', 'presence ok');
      var offline = function () { return Object.assign({ n: getName() || 'Knight', off: 1, c: L.castleCode(profile.castle || {}), t: mainNet.serverNow() }, boardStats()); };
      mainNet.onDisconnectSet(path, offline());
      mainNet.onConnectionChange(function (c) { if (c && friendsOk) { mainNet.onDisconnectSet(path, offline()); updatePresence(); } });
      profile.friends.forEach(function (f) { watchFriend(f.fc); });
      mainNet.on('invites/' + profile.fc, onInvites, function () {});
      if (pendingAdd) { sendFriendRequest(pendingAdd); pendingAdd = null; }
      renderFriends();
    }, function (e) {
      friendsOk = false;
      diag('friends', 'presence refused: ' + (e && e.message));
      renderFriends();
    });
  }
  mainReady.then(function () {
    var tries = 0;
    (function wait() {
      if (dbConnected) return startFriends();
      if (++tries < 40) setTimeout(wait, 500);
    })();
  }).catch(function () {});
  function watchFriend(fc) {
    if (friendSubs[fc] || !friendsOk) return;
    friendSubs[fc] = mainNet.on('presence/' + fc, function (v) {
      friendState[fc] = v;
      var f = profile.friends.filter(function (x) { return x.fc === fc; })[0];
      if (f && v && v.n && f.name !== v.n) { f.name = v.n; saveProfile(); }
      renderFriends();
    }, function () {});
  }
  function sendFriendRequest(fc) {
    if (!friendsOk) { pendingAdd = fc; return; }
    mainNet.set('invites/' + fc + '/' + profile.fc, { k: 'f', n: getName() || 'Knight', t: mainNet.serverNow() }).catch(function () {});
  }
  function onInvites(all) {
    var best = null;
    Object.keys(all || {}).forEach(function (from) {
      var x = all[from];
      if (!x) return;
      if (x.k === 'g') {   // a gear gift from a friend
        mainNet.remove('invites/' + profile.fc + '/' + from).then(function () {
          if (!L.GEAR_BY[x.i]) return;
          profile.gear.items[x.i] = (profile.gear.items[x.i] || 0) + 1; profile.gear.fresh = 1; saveProfile();
          toast('🎁 ' + (x.n || 'A friend') + ' sent you ' + L.GEAR_BY[x.i].name + '!'); Sound.chest(); renderKingdom();
          notify('🎁', (x.n || 'A friend') + ' sent you ' + L.GEAR_BY[x.i].name + '.');
          if (!$('modal-gear').hidden) renderGear();
        }).catch(function () {});
        return;
      }
      if (x.k === 'f') {   // a friend request: add them back so it works both ways
        mainNet.remove('invites/' + profile.fc + '/' + from).catch(function () {});
        if (!isFriend(from) && from !== profile.fc) {
          addFriend(from, x.n, true);
          toast('👥 ' + (x.n || 'A knight') + ' is now your friend!');
          notify('👥', (x.n || 'A knight') + ' is now your friend.');
        }
        return;
      }
      if (seenInvites[from + x.t] || mainNet.serverNow() - x.t > 3 * 60 * 1000) return;
      if (!best || x.t > best.t) best = { from: from, name: x.n, room: x.r, t: x.t };
    });
    if (!best) return;
    seenInvites[best.from + best.t] = 1;
    lastInvite = best;
    mainNet.remove('invites/' + profile.fc + '/' + best.from).catch(function () {});
    if (roomCode === best.room) return;
    $('invite-text').textContent = '👥 ' + best.name + ' invites you to a battle!';
    notify('⚔️', best.name + ' invited you to a battle.');
    notifyInvite(best);
    $('invite-pop').hidden = false;
    Sound.card(); buzz([30, 60, 30]);
    clearTimeout(onInvites._t);
    onInvites._t = setTimeout(function () { $('invite-pop').hidden = true; }, 30000);
  }
  $('invite-no').addEventListener('click', function () { $('invite-pop').hidden = true; });
  // Invite alerts: a phone notification when a friend invites you while the game is in the background.
  function alertsOn() { return store('tb-alerts') === '1' && 'Notification' in window && Notification.permission === 'granted'; }
  function notifyInvite(inv) {
    if (!alertsOn() || !document.hidden || !navigator.serviceWorker) return;
    navigator.serviceWorker.ready.then(function (reg) {
      reg.showNotification('Trapdoor Blitz', { body: '👥 ' + (inv.name || 'A friend') + ' invites you to a battle! Tap to join.', icon: 'icon-192.png', badge: 'icon-192.png',
        tag: 'invite', data: { url: location.origin + location.pathname + '?room=' + inv.room } });
    }).catch(function () {});
  }
  function paintAlerts() {
    var row = $('set-alerts');
    var ok = 'Notification' in window && !!navigator.serviceWorker && !useLocal;
    row.hidden = !ok;
    if (!ok) return;
    row.querySelector('b').textContent = alertsOn() ? 'On' : Notification.permission === 'denied' ? 'Blocked' : 'Off';
  }
  $('set-alerts').addEventListener('click', function () {
    if (alertsOn()) { store('tb-alerts', '0'); paintAlerts(); toast('🔔 Invite alerts off.'); return; }
    if (Notification.permission === 'denied') { toast('🔔 Alerts are blocked. Allow notifications for this site in your browser settings.'); return; }
    Notification.requestPermission().then(function (p) {
      store('tb-alerts', p === 'granted' ? '1' : '0'); paintAlerts();
      toast(p === 'granted' ? '🔔 You’ll get an alert when a friend invites you.' : '🔔 Alerts not allowed.');
    });
  });
  paintAlerts();
  $('invite-join').addEventListener('click', function () {
    $('invite-pop').hidden = true;
    if (lastInvite) joinCode(lastInvite.room);
  });
  function joinCode(code) {
    if (roomCode) leaveRoom();
    els.code.value = code;
    $('modal-friends').hidden = true;
    joinRoom();
  }
  function isOn(v) { return !!v && !v.off; }
  function friendRow(f, v, canInvite) {
    var online = isOn(v);
    var where = !friendsOk ? 'Code ' + f.fc : !online ? 'Offline' : v.r ? (v.r === roomCode ? 'In your room' : 'Waiting in a room') :
      v.s === 'playing' || v.s === 'vote' || v.s === 'over' ? 'In a battle' : 'Online';
    var btn = !online ? '' : canInvite && v.r !== roomCode ? '<button class="btn primary sm" data-invite="' + f.fc + '">Invite</button>'
      : v.r && v.r !== roomCode ? '<button class="btn secondary sm" data-joinroom="' + v.r + '">Join</button>' : '';
    return '<li class="' + (online ? 'is-on' : '') + '"><span class="f-av">' + esc((f.name || '?').charAt(0).toUpperCase()) + '<span class="dot' + (online ? ' on' : '') + '"></span></span>' +
      '<span class="fn"><b>' + esc(f.name || f.fc) + '</b><small>' + esc(where) + '</small></span>' + btn +
      (false && v && v.c ? '<button class="btn secondary sm visit" data-visit="' + f.fc + '" aria-label="Visit castle">🏰</button>' : '') +
      '<button class="kick" data-unfriend="' + f.fc + '" aria-label="Remove friend">✕</button></li>';
  }
  var frTab = null;
  function friendsTab(t) {
    frTab = t;
    document.querySelectorAll('#fr-tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.ft === t); });
    document.querySelectorAll('#friends-body .fr-pane').forEach(function (p) { p.hidden = p.dataset.fp !== t; });
  }
  $('fr-tabs').addEventListener('click', function (e) { var b = e.target.closest('[data-ft]'); if (b) { friendsTab(b.dataset.ft); Sound.tap('claim'); } });
  function renderFriends() {
    $('my-fc').textContent = profile.fc;
    var on = 0;
    var canInvite = roomCode && net === mainNet && room && !room.solo && room.status === 'lobby';
    var list = profile.friends.slice().sort(function (a, b) { return (isOn(friendState[b.fc]) ? 1 : 0) - (isOn(friendState[a.fc]) ? 1 : 0); });
    $('friend-list').innerHTML = list.length ? list.map(function (f) {
      if (isOn(friendState[f.fc])) on++;
      return friendRow(f, friendState[f.fc], canInvite);
    }).join('') : '<li class="empty">No friends yet. Tap <b>➕ Add</b> to send your link or type a friend’s code.</li>';
    $('fr-n').textContent = list.length ? list.length : '';
    $('board-empty').hidden = !!list.length;
    if (!frTab) frTab = list.length ? 'list' : 'add';
    friendsTab(frTab);
    var recent = profile.recent.filter(function (x) { return !isFriend(x.fc) && x.fc !== profile.fc; });
    $('recent-h').hidden = !recent.length;
    $('recent-list').innerHTML = recent.map(function (x) {
      return '<li><span class="f-av">' + esc((x.name || '?').charAt(0).toUpperCase()) + '</span><span class="fn"><b>' + esc(x.name) + '</b><small>Fought ' + ago(x.t) + '</small></span>' +
        '<button class="btn secondary sm" data-addrecent="' + esc(x.fc) + '" data-name="' + esc(x.name) + '">＋ Add</button></li>';
    }).join('');
    renderBoard();
    $('friends-online').textContent = friendsOk && on ? on + ' online' : '';
    $('dot-friends').hidden = !(friendsOk && on);
    var rh = $('friends-rules');
    rh.hidden = friendsOk !== false;
    if (friendsOk === false && !rh.innerHTML) {
      rh.innerHTML = '<b>Friends are switched off in the database.</b> To fix it, open Firebase → Realtime Database → <b>Rules</b>, ' +
        'delete everything there, paste the rules below, and tap Publish. (Adding friends and seeing them online needs the "presence" and "invites" parts, at the top level.)' +
        '<pre>' + esc(FULL_RULES) + '</pre><button class="btn secondary sm" id="btn-copy-rules">📋 Copy rules</button>';
      $('btn-copy-rules').addEventListener('click', function () { copyText(FULL_RULES).then(function (ok) { toast(ok ? 'Rules copied' : 'Copy failed: select the text instead'); }); });
    }
  }
  var boardKind = 'w';
  function renderBoard() {
    var box = $('friend-board');
    if (!box) return;
    box.hidden = !profile.friends.length;
    if (!profile.friends.length) return;
    var sid = L.seasonKey();
    function val(v) { return !v ? 0 : boardKind === 'xp' ? (v.sid === sid ? v.xp || 0 : 0) : (v[boardKind] || 0); }
    var me = Object.assign({ n: getName() || 'You' }, boardStats());
    var rows = [{ me: true, name: 'You', v: val(me), sk: me.sk }].concat(profile.friends.map(function (f) {
      var st = friendState[f.fc];
      return { name: (st && st.n) || f.name || 'Knight', v: val(st), sk: st && st.sk, on: isOn(st) };
    }));
    rows.sort(function (a, b) { return b.v - a.v; });
    var unit = { w: ' wins', xp: ' XP', cl: ' rooms' }[boardKind];
    var tabs = box.querySelectorAll('[data-bk]');
    for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle('on', tabs[i].dataset.bk === boardKind);
    box.querySelector('ol').innerHTML = rows.map(function (r, k) {
      return '<li class="' + (r.me ? 'me' : '') + '"><span class="lb-rank">' + (['🥇', '🥈', '🥉'][k] || (k + 1)) + '</span>' +
        '<span class="lb-name">' + skinIc(r.sk) + esc(r.name) + (r.on ? ' <i class="lb-on"></i>' : '') + '</span><b>' + r.v + '<small>' + unit + '</small></b></li>';
    }).join('');
  }
  $('friend-board').addEventListener('click', function (e) {
    var b = e.target.closest('[data-bk]');
    if (!b) return;
    boardKind = b.dataset.bk; renderBoard(); Sound.tap('claim');
  });
  function ago(t) {
    var m = Math.round((Date.now() - t) / 60000);
    return m < 2 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago';
  }
  function friendErr(msg) {
    if ($('modal-friends').hidden) toast(msg); else { $('friends-error').textContent = msg; }
  }
  function addFriend(raw, name, quiet) {
    var fc = codeFrom(raw);
    $('friends-error').textContent = '';
    if (fc.length !== 6) { friendErr('A friend code has 6 letters and numbers.'); return false; }
    if (fc === profile.fc) { friendErr('That’s your own code! Send it to a friend instead.'); return false; }
    if (isFriend(fc)) { friendErr('Already your friend.'); return false; }
    profile.friends.push({ fc: fc, name: name || '' });
    saveProfile();
    watchFriend(fc);
    if (!quiet) { sendFriendRequest(fc); tut('friend'); }
    renderFriends();
    Sound.card();
    return true;
  }
  /** Remember the humans we just fought, for one-tap friending. */
  function noteRecent(r) {
    Object.keys(r.players || {}).forEach(function (id) {
      var p = r.players[id];
      if (id === myId || p.bot || !p.fc || p.fc === profile.fc) return;
      profile.recent = profile.recent.filter(function (x) { return x.fc !== p.fc; });
      profile.recent.unshift({ fc: p.fc, name: p.name, t: Date.now() });
    });
    profile.recent = profile.recent.slice(0, 8);
    saveProfile();
  }
  /** The friends list lives in the Friends tab on the home screen, and in a window everywhere else. */
  function hostFriends(inTab) {
    var body = $('friends-body'), host = inTab ? $('friends-host') : $('modal-friends').querySelector('.modal-card');
    if (body.parentNode !== host) host.appendChild(body);
  }
  function openFriends() {
    frTab = null; renderFriends(); $('friends-error').textContent = '';
    if (document.body.getAttribute('data-screen') === 'home') { hostFriends(true); setTab('friends'); }
    else { hostFriends(false); $('modal-friends').hidden = false; }
  }
  $('btn-invite').addEventListener('click', openFriends);
  $('btn-add-friend').addEventListener('click', function () {
    if (addFriend($('input-fc').value)) { $('input-fc').value = ''; toast('👥 Friend added!'); friendsTab('list'); }
  });
  $('input-fc').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('btn-add-friend').click(); });
  $('btn-copy-fc').addEventListener('click', function () {
    copyText(profile.fc).then(function (ok) { toast(ok ? '📋 Code copied: ' + profile.fc : profile.fc); });
  });
  $('btn-share-fc').addEventListener('click', function () {
    var url = friendLink(), text = 'Be my friend in Trapdoor Blitz! ⚔️';
    tut('friend');
    if (navigator.share) navigator.share({ title: 'Trapdoor Blitz', text: text, url: url }).catch(function () {});
    else copyText(text + ' ' + url).then(function (ok) { toast(ok ? '📤 Link copied! Paste it to your friend.' : url); });
  });
  function onFriendListClick(e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.unfriend) {
      var gone = b.dataset.unfriend;
      profile.friends = profile.friends.filter(function (f) { return f.fc !== gone; });
      saveProfile();
      if (friendSubs[gone]) { friendSubs[gone](); delete friendSubs[gone]; }
      renderFriends();
    } else if (b.dataset.visit) {
      var fv = friendState[b.dataset.visit] || {};
      var fr = profile.friends.filter(function (x) { return x.fc === b.dataset.visit; })[0] || {};
      visitCastle(fr.name || fv.n, fv.c);
    } else if (b.dataset.addrecent) {
      if (addFriend(b.dataset.addrecent, b.dataset.name)) toast('👥 ' + b.dataset.name + ' is now your friend!');
    } else if (b.dataset.invite) {
      mainNet.set('invites/' + b.dataset.invite + '/' + profile.fc, { n: getName() || 'Knight', r: roomCode, t: mainNet.serverNow() }).then(function () {
        b.textContent = 'Sent ✓'; b.disabled = true; Sound.card();
      }, function () { toast('Could not send the invite.'); });
    } else if (b.dataset.joinroom) joinCode(b.dataset.joinroom);
  }
  $('friend-list').addEventListener('click', onFriendListClick);
  $('recent-list').addEventListener('click', onFriendListClick);
  // Opened a friend's link: befriend them (both ways) and tidy the address bar.
  (function () {
    var add = params.get('add');
    if (!add) return;
    var fc = L.normalizeFriendCode(add), n = (params.get('n') || '').slice(0, 14);
    history.replaceState(null, '', location.pathname + (forceLocal ? '?local=1' + (params.get('fc') ? '&fc=' + params.get('fc') : '') : ''));
    setTimeout(function () {
      if (fc.length === 6 && fc !== profile.fc && !isFriend(fc)) {
        profile.friends.push({ fc: fc, name: n });
        saveProfile();
        sendFriendRequest(fc);
        watchFriend(fc);
        toast('👥 ' + (n || 'A knight') + ' is now your friend!');
        Sound.card();
      }
    }, 400);
  })();

  // ------------------------------------------------------------ settings: sound, music, vibration
  var vibeOn = store('tb-vibe') !== '0';
  function buzz(pattern) { if (vibeOn && navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) {} } }
  function paintSettings() {
    $('set-sound').classList.toggle('on', !Sound.muted);
    $('set-music').classList.toggle('on', Sound.music);
    $('set-vibe').classList.toggle('on', vibeOn);
    $('set-sound').querySelector('b').textContent = Sound.muted ? 'Off' : 'On';
    $('set-music').querySelector('b').textContent = Sound.music ? 'On' : 'Off';
    $('set-vibe').querySelector('b').textContent = vibeOn ? 'On' : 'Off';
    $('set-vibe').hidden = !navigator.vibrate;
    $('set-svol').value = Math.round(Sound.sfxVol * 100);
    $('set-mvol').value = Math.round(Sound.musicVol * 100);
    $('set-vvol').value = Math.round(Sound.voiceVol * 100);
    $('set-hallmusic').classList.toggle('on', Sound.hallMusic); $('set-hallmusic').querySelector('b').textContent = Sound.hallMusic ? 'On' : 'Off';
    var tr = Sound.TRACKS;
    $('set-tracks').innerHTML = ['shuffle'].concat(Object.keys(tr)).map(function (id) {
      var t = id === 'shuffle' ? { icon: '🔀', name: 'Shuffle all' } : tr[id];
      return '<button class="track' + (Sound.track === id ? ' on' : '') + (Sound.music && Sound.playing === id ? ' playing' : '') + '" data-track="' + id + '">' +
        '<span>' + t.icon + '</span><b>' + t.name + '</b></button>';
    }).join('');
    var icon = Sound.muted ? '🔇' : '⚙️';
    document.querySelectorAll('.settings-btn').forEach(function (b) { b.textContent = icon; });
  }
  document.querySelectorAll('.settings-btn').forEach(function (b) {
    b.addEventListener('click', function () { paintSettings(); $('modal-settings').hidden = false; });
  });
  $('set-sound').addEventListener('click', function () { Sound.toggle(); paintSettings(); });
  $('set-music').addEventListener('click', function () { Sound.toggleMusic(); paintSettings(); });
  $('set-svol').addEventListener('input', function () { Sound.setSfxVol(this.value / 100); });
  $('set-svol').addEventListener('change', function () { Sound.tap('claim'); });
  $('set-mvol').addEventListener('input', function () { Sound.setMusicVol(this.value / 100); });
  $('set-vvol').addEventListener('input', function () { Sound.setVoiceVol(this.value / 100); });
  $('set-vvol').addEventListener('change', function () { Sound.crowd('cheer'); });
  $('set-hallmusic').addEventListener('click', function () { Sound.setHallMusic(!Sound.hallMusic); paintSettings(); Sound.tap('claim'); });
  $('set-tracks').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-track]');
    if (!b) return;
    if (!Sound.music) Sound.toggleMusic();
    Sound.pickTrack(b.dataset.track);
    paintSettings();
    tut('music');
  });
  $('set-diag2').addEventListener('click', function () { $('modal-settings').hidden = true; $('btn-diag').click(); });
  $('set-ver').textContent = 'Trapdoor Blitz v' + APP_VERSION;
  $('set-tabs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-st]');
    if (!b) return;
    Array.prototype.forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); });
    document.querySelectorAll('#modal-settings .set-pane').forEach(function (p) { p.hidden = p.dataset.pane !== b.dataset.st; });
    Sound.tap('claim');
  });
  // 8.21: high-contrast mode.
  var hcOn = store('tb-hc') === '1';
  function paintHc() { document.body.classList.toggle('hc', hcOn); $('set-hc').classList.toggle('on', hcOn); $('set-hc').querySelector('b').textContent = hcOn ? 'On' : 'Off'; }
  $('set-hc').addEventListener('click', function () { hcOn = !hcOn; store('tb-hc', hcOn ? '1' : '0'); paintHc(); Sound.tap('claim'); });
  paintHc();
  var simpleOn = store('tb-simple') === '1';
  function paintSimple() {
    document.body.classList.toggle('simple', simpleOn);
    $('set-simple').classList.toggle('on', simpleOn);
    $('set-simple').querySelector('b').textContent = simpleOn ? 'On' : 'Off';
  }
  $('set-simple').addEventListener('click', function () {
    simpleOn = !simpleOn; store('tb-simple', simpleOn ? '1' : '0'); paintSimple(); Sound.tap('claim');
    toast(simpleOn ? '🧸 Simple mode on: bigger buttons and fewer extras.' : 'Simple mode off: everything is back.');
  });
  paintSimple();
  $('set-vibe').addEventListener('click', function () {
    vibeOn = !vibeOn; store('tb-vibe', vibeOn ? '1' : '0'); paintSettings(); buzz(40);
  });
  paintSettings();
 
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
    var MAX_PARTS = LITE ? 110 : 260;
    function rand(a, b) { return b === undefined ? Math.random() * a : a + Math.random() * (b - a); }
    function resize() {
      if (!ctx) return;
      dpr = Math.min(LITE ? 1 : 2, window.devicePixelRatio || 1);
      W = innerWidth; H = innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      emberTarget = reduce ? 0 : Math.round(Math.max(LITE ? 6 : 14, Math.min(LITE ? 14 : 38, W * H / 15000)));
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
        } else if (kind === 'bubble') {
          s = rand(20, 90);
          p.shape = 'bubble'; p.vx = Math.cos(a) * s; p.vy = -rand(30, 110); p.g = -30; p.max = rand(0.8, 1.4); p.size = rand(2.5, 5.5); p.drag = 0.97;
        } else if (kind === 'coinrain') {
          p.x = rand(W); p.y = rand(-H * 0.5, -10);
          p.shape = 'coin'; p.vx = rand(-20, 20); p.vy = rand(80, 220); p.g = 260; p.max = rand(2.4, 3.6); p.size = rand(4, 7);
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
        } else if (p.shape === 'bubble') {
          ctx.globalAlpha = a * 0.8;
          ctx.strokeStyle = 'rgba(190,235,255,.9)'; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.283); ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(p.x - p.size * 0.4, p.y - p.size * 0.5, 1.5, 1.5);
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
      confetti: function (n) { burst(0, 0, 'confetti', n || 120); },
      coinrain: function (n) { burst(0, 0, 'coinrain', n || 90); },
      at: function (x, y, kind, n) { burst(x, y, kind, n); }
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
  /** Everyone seated in the room who hasn't walked away. */
  function roomIds(r) { return seatIds(r).filter(function (id) { return !r.players[id].left; }); }
  /** Knights in the current match (a tournament bout is just two of them). */
  function boutOf(r) { return r && r.bout ? String(r.bout).split(',') : null; }
  function activeIds(r) { var b = boutOf(r); return roomIds(r).filter(function (id) { return !b || b.indexOf(id) !== -1; }); }
  function isWatcher(r) { return !!(r && r.watchers && r.watchers[myId] && !(r.players && r.players[myId])); }
  function humanIds(r) { return activeIds(r).filter(function (id) { return !r.players[id].bot; }); }
  function botIds(r) { return activeIds(r).filter(function (id) { return r.players[id].bot; }); }
  function others(r) { return activeIds(r).filter(function (id) { return id !== myId; }); }
  function playerName(r, id) { return (id && r.players && r.players[id] && r.players[id].name) || 'Knight'; }
  function shortName(r, id) { return id === myId ? 'You' : playerName(r, id).replace(/^(Sir|Lady|Dame|Lord) /, '').slice(0, 5); }
  function allOnline(r) {
    var ids = activeIds(r);
    return ids.length >= 2 && ids.every(function (id) { return r.players[id].bot || r.players[id].online; });
  }
  function modeOf(r) {
    var m = L.MODES[r && r.mode] || L.MODES.classic;
    var f = r && typeof r.campaign === 'number' ? L.CAMPAIGN[r.campaign] : null;
    if (f) return { id: 'climb', name: 'Floor ' + f.id + ': ' + f.name, desc: f.story, target: f.target, penalty: 3,
      hardcore: !!f.hearts, hearts: f.hearts || 0, bossHearts: f.bossHearts || 0 };
    return m;
  }
  /** Hearts in a boss battle (1 in plain Hardcore). */
  function heartsOf(r, id) {
    var m = modeOf(r);
    if (!m.hearts) return 1;
    var p = r.players[id];
    return p && p.bot ? (p.minion ? 1 : (m.bossHearts || m.hearts)) : m.hearts;
  }
  function myWin(r) { return !!r && (r.teams ? !!r.winTeam && r.teams[myId] === r.winTeam : r.winner === myId); }
  var TEAM_NAME = { A: 'Azure', B: 'Crimson' };
  function getName() { return L.cleanName(els.name.value.trim().replace(/\s+/g, ' ').slice(0, 14)); }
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
        var free = L.COLORS.filter(function (x) { return !taken[x.id]; })[0];
        c = free ? free.id : L.COLORS[Object.keys(out).length % L.COLORS.length].id;
      }
      taken[c] = 1;
      out[id] = { hex: colorHex(c), crest: p.crest || 'plain', pat: p.pat || null, hex2: p.c2 ? colorHex(p.c2) : null, rim: p.rim || null };
    });
    return out;
  }
 
  function myPlayerRecord(name, seat, t) {
    var hlv = L.heroLevel((profile.heroXp || {})[profile.hero] || 0);
    return { name: name, ready: false, online: true, seat: seat, joinedAt: t, hero: profile.hero, fc: profile.fc, dance: profile.equip.dance, sk: mySkin(), kl: myLevel(), tal: null, cu: null, lv: hlv, hl: L.heroLook(hlv),
             color: profile.color, crest: profile.crest, pat: profile.pat || null, c2: profile.color2 || null, rim: profile.rim || null, title: L.titleFor(profile.wins) };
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
    $('pc-shield').innerHTML = shieldSVG(colorHex(profile.color), profile.crest, '', myShield());
    $('pc-title').textContent = title + (getName() ? ' ' + getName() : '');
    var ptl = L.prestigeTitle(prestigeStars());
    if ($('pc-lv')) $('pc-lv').textContent = myLevel();
    $('pc-sub').textContent = 'Level ' + myLevel() + (ptl ? ' · ' + ptl : '') + ' · ' + profile.wins + (profile.wins === 1 ? ' win' : ' wins');
    $('armory-shield').innerHTML = shieldSVG(colorHex(profile.color), profile.crest, '', myShield());
    $('armory-rank').textContent = title;
    $('armory-stats').textContent = profile.wins + ' wins of ' + profile.games + ' matches';
    var next = L.TITLES.filter(function (t) { return t[0] > profile.wins; })[0];
    paintNextUnlock();
    if (typeof paintDaily === 'function' && profile.daily) paintDaily();
    $('armory-next').textContent = next ? 'Next title: ' + next[1] + ' at ' + next[0] + ' wins' : 'You are King. Long may you reign!';
    renderHeraldry();
    $('swatches').innerHTML = L.COLORS.map(function (c) {
      var open = unlocked(c);
      return '<button class="swatch' + (c.id === profile.color ? ' on' : '') + (open ? '' : ' locked') + '" data-color="' + c.id + '"' +
        (open ? '' : ' disabled') + ' style="--c:' + c.hex + '"><span class="dot"></span><small>' +
        (open ? c.name : lockText(c)) + '</small></button>';
    }).join('');
    $('crests').innerHTML = L.CRESTS.map(function (c) {
      var open = unlocked(c);
      return '<button class="swatch crest-opt' + (c.id === profile.crest ? ' on' : '') + (open ? '' : ' locked') + '" data-crest="' + c.id + '"' +
        (open ? '' : ' disabled') + '>' + shieldSVG(colorHex(profile.color), c.id, '', myShield()) + '<small>' +
        (open ? c.name : lockText(c)) + '</small></button>';
    }).join('');
    $('deeds-count').textContent = deedCount() + '/' + L.DEEDS.length;
    $('deeds').innerHTML = L.DEEDS.map(function (d) {
      var got = !!profile.deeds[d.id], hide = d.secret && !got, pin = (profile.showcase || []).indexOf(d.id) !== -1;
      return '<li class="deed' + (got ? ' got' : '') + (hide ? ' secret' : '') + '"><span class="deed-ic">' + (got ? d.icon : hide ? '❔' : '🔒') + '</span>' +
        '<span><b>' + (hide ? 'Secret deed' : esc(d.name)) + '</b><small>' + (hide ? 'Keep playing to discover it…' : esc(d.desc)) + '</small></span>' +
        (got ? '<button class="pin-btn' + (pin ? ' on' : '') + '" data-pin="' + d.id + '" aria-label="Show off this deed">' + (pin ? '★' : '☆') + '</button>' : '') + '</li>';
    }).join('');
    paintShowcase();
  }
  var herTab = 'color';
  function renderHeraldry() {
    document.querySelectorAll('#her-tabs [data-ht]').forEach(function (b) { b.classList.toggle('on', b.dataset.ht === herTab); });
    document.querySelectorAll('#modal-armory .her-pane').forEach(function (p) { p.hidden = p.dataset.hp !== herTab; });
    var base = colorHex(profile.color);
    $('swatches2').innerHTML = L.COLORS.map(function (c) {
      var open = unlocked(c);
      return '<button class="swatch' + (c.id === (profile.color2 || 'gold') ? ' on' : '') + (open ? '' : ' locked') + '" data-color2="' + c.id + '"' + (open ? '' : ' disabled') + ' style="--c:' + c.hex + '"><span class="dot"></span><small>' + (open ? c.name : lockText(c)) + '</small></button>';
    }).join('');
    $('patterns').innerHTML = L.PATTERNS.map(function (x) {
      var open = unlocked(x);
      return '<button class="swatch crest-opt' + (x.id === (profile.pat || 'none') ? ' on' : '') + (open ? '' : ' locked') + '" data-pat="' + x.id + '"' + (open ? '' : ' disabled') + '>' +
        shieldSVG(base, profile.crest, '', { pat: x.id, hex2: colorHex(profile.color2 || 'gold'), rim: profile.rim }) + '<small>' + (open ? x.name : lockText(x)) + '</small></button>';
    }).join('');
    $('rims').innerHTML = L.RIMS.map(function (x) {
      var open = unlocked(x);
      return '<button class="swatch crest-opt' + (x.id === (profile.rim || 'gold') ? ' on' : '') + (open ? '' : ' locked') + '" data-rim="' + x.id + '"' + (open ? '' : ' disabled') + '>' +
        shieldSVG(base, profile.crest, '', { pat: profile.pat, hex2: colorHex(profile.color2 || 'gold'), rim: x.id }) + '<small>' + (open ? x.name : lockText(x)) + '</small></button>';
    }).join('');
  }
  $('her-tabs').addEventListener('click', function (e) { var b = e.target.closest('[data-ht]'); if (b) { herTab = b.dataset.ht; renderHeraldry(); Sound.tap('claim'); } });
  $('her-random').addEventListener('click', function () {
    function pick(list) { var ok = list.filter(unlocked); return ok[Math.floor(Math.random() * ok.length)].id; }
    profile.color = pick(L.COLORS); profile.color2 = pick(L.COLORS.filter(function (c) { return c.id !== profile.color; })); profile.pat = pick(L.PATTERNS); profile.crest = pick(L.CRESTS); profile.rim = pick(L.RIMS);
    saveProfile(); renderProfile(); Sound.card();
    var sh = $('armory-shield'); sh.classList.remove('stamp'); void sh.offsetWidth; sh.classList.add('stamp');
  });
  renderProfile();
  renderQuest();
  applyCosmetics();
  els.name.addEventListener('input', renderProfile);
  $('btn-armory').addEventListener('click', function () { renderProfile(); $('modal-armory').hidden = false; });
  $('btn-armory-2').addEventListener('click', function () { renderProfile(); $('modal-armory').hidden = false; });
  $('modal-armory').addEventListener('click', function (e) {
    var b = e.target.closest('.swatch');
    if (!b || b.disabled) return;
    tut('armory');
    if (b.dataset.color) profile.color = b.dataset.color;
    if (b.dataset.crest) profile.crest = b.dataset.crest;
    if (b.dataset.color2) profile.color2 = b.dataset.color2;
    if (b.dataset.pat) profile.pat = b.dataset.pat;
    if (b.dataset.rim) profile.rim = b.dataset.rim;
    saveProfile();
    renderProfile();
    if (inLobby()) ['color', 'crest', 'pat', 'rim'].forEach(function (k) { net.set('rooms/' + roomCode + '/players/' + myId + '/' + k, profile[k] || null); }), net.set('rooms/' + roomCode + '/players/' + myId + '/c2', profile.color2 || null);
    var sh = $('armory-shield'); sh.classList.remove('stamp'); void sh.offsetWidth; sh.classList.add('stamp');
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
    if (n && n !== els.name.value.trim().replace(/\s+/g, ' ').slice(0, 14)) { els.name.value = n; toast('🙊 Let’s pick a kinder name. You’re “Knight” for now.'); }
    if (!n) {
      // No name typed: give them a knightly one rather than an error.
      var A = ['Sir', 'Lady', 'Dame', 'Lord'], B = ['Nova', 'Ember', 'Rook', 'Wren', 'Thorn', 'Ash', 'Bram', 'Ivy', 'Gale', 'Finch'];
      n = A[Math.floor(Math.random() * A.length)] + ' ' + B[Math.floor(Math.random() * B.length)];
      els.name.value = n;
      toast('🛡 Your name is ' + n + '. You can change it on the home screen.');
    }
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
 
  function createRoom(solo, climbIdx) {
    var floor = typeof climbIdx === 'number' ? L.CAMPAIGN[climbIdx] : null;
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
          nr.map = L.MAPS[profile.map] && owns('map', profile.map) ? profile.map : 'hall';
          nr.event = owns('event', L.eventFor()) ? L.eventFor() : null;
          if (floor) {
            nr.solo = true;
            nr.campaign = climbIdx;
            nr.map = floor.map;
            nr.event = floor.event;
            nr.hazard = floor.hazard || null;
            floor.boss.forEach(function (b, i) {
              var rec = botRecord(players, i + 1, t);
              rec.name = b.name; rec.hero = b.hero; rec.level = b.level; rec.style = b.style || null; rec.title = b.minion ? 'Minion' : 'Boss'; if (b.giant) rec.giant = true; if (b.minion) rec.minion = true;
              players['boss' + i + Math.random().toString(36).slice(2, 6)] = rec;
            });
          } else if (solo) {
            nr.solo = true;
            var bid = 'bot' + Math.random().toString(36).slice(2, 7);
            players[bid] = botRecord(players, 1, t);
            if (lessonMode) { players[bid].name = 'Old Sir Tutor'; players[bid].level = 'easy'; players[bid].title = 'Teacher'; nr.event = null; }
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
      if (existing && existing.arcade && !existing.players && window.__arcadeJoin) { window.__arcadeJoin(code); return; }
      if (!existing || !existing.players) throw new Error('Room ' + code + ' not found.');
      var seated = !!existing.players[myId];
      if (!seated && (existing.status !== 'lobby' || Object.keys(existing.players).length >= L.ROOM_MAX)) {
        return withTimeout(net.set('rooms/' + code + '/watchers/' + myId, { name: name, t: now() }), 10000, 'joining as a watcher').then(function () {
          enterRoom(code, true);
          toast(existing.status !== 'lobby' ? '👁 A battle is on. You are watching.' : '👁 The table is full. You are watching.');
        });
      }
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
        if (ids.length >= L.ROOM_MAX) { why = 'Room ' + code + ' is full (' + L.ROOM_MAX + ' knights).'; return; }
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
  function enterRoom(code, watching) {
    roomCode = code;
    if (!useLocal && net === mainNet) store('tb-lastroom', code);
    room = null;
    try { botMem = JSON.parse(store('tb-botmem') || '{}') || {}; } catch (e) { botMem = {}; }   // computer knights remember your habits between battles
    shownRound = 0; shownReveal = 0; shownMatch = null; shownHall = null; hudKey = '';
    seenEmote = {};
    var url = new URL(location.href);
    url.searchParams.set('room', code);
    if (net !== mainNet) url.searchParams.delete('room');
    history.replaceState(null, '', url.toString());
    diag('room', 'entered ' + code + (net !== mainNet ? ' (solo)' : ''));
 
    var onlinePath = 'rooms/' + code + '/players/' + myId + '/online';
    var watchPath = 'rooms/' + code + '/watchers/' + myId;
    var myNet = net;
    if (watching) myNet.onDisconnectSet(watchPath, null);
    else myNet.onDisconnectSet(onlinePath, false);
    myNet.onConnectionChange(function (connected) {
      if (connected && roomCode === code && net === myNet) {
        if (room && isWatcher(room)) { myNet.onDisconnectSet(watchPath, null); return; }
        if (watching && !room) return;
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
    var watching = isWatcher(r);
    teardown();
    if (!code) return;
    if (watching) { n.cancelOnDisconnect('rooms/' + code + '/watchers/' + myId); n.remove('rooms/' + code + '/watchers/' + myId); return; }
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
    applyCosmetics();
    document.body.classList.remove('climbing', 'spectating');
    show('home');
  }
 
  $('btn-leave-lobby').addEventListener('click', leaveRoom);
  $('btn-leave-result').addEventListener('click', leaveRoom);
  $('mode-pill').addEventListener('click', function () { if (this.dataset.tip) toast('💡 ' + this.dataset.tip); });
  $('hud-target').addEventListener('click', function () { var mp = $('mode-pill'); if (mp.dataset.t) toast(mp.dataset.t + (mp.dataset.tip ? ' · 💡 ' + mp.dataset.tip : '')); });
  $('btn-report').addEventListener('click', function () { var m = $('more-stats'); m.hidden = !m.hidden; this.classList.toggle('on', !m.hidden); if (!m.hidden) m.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
 
  function onRoom(r) {
    if (!roomCode) return;
    if (!r) { teardown(); toast('The room was closed.'); return; }
    if (!r.players || (!r.players[myId] && !(r.watchers && r.watchers[myId]))) { teardown(); toast('You left the room.'); return; }
    liveRoom = r;
    if (replay.on) {
      if (r.hostId === myId) hostTick(r);
      if (r.status === 'over') return;
      exitReplay(true);
    }
    room = r;
 
    if (r.hostId === myId) hostTick(r);
    else watchHost(r);
 
    if (r.status === 'lobby') renderLobby(r);
    else if (r.status === 'vote') renderVote(r);
    else if (hallMode(r)) renderHall(r);
    else if (r.status === 'playing' && r.round) renderGame(r);
    else if (r.status === 'over') renderResult(r);
    if (r.tourney) renderCheerToast(r);
    renderEmotes(r);
    renderTeamChat(r);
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
        if (typeof r.campaign === 'number') schedule('climb', now() + 500, function () { startMatch('climb', false); });
        else schedule('vote', now() + 700, startVote);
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
      else if (r.rematch && ids.length >= 2) schedule('rematch-' + r.rematch + r.matchId, now() + 200,
        typeof r.campaign === 'number' ? function () { startMatch('climb', false); } : startVote);
      return;
    }
    var rd = r.round;
    if (!rd) return;
    if (rd.phase === 'choose') {
      scheduleBots(r);
      if (modeOf(r).turns && rd.ready && humanIds(r).every(function (id) { return rd.ready[id]; })) { schedule('resolve-now-' + rd.n, now() + 300, function () { resolve(rd.n); }); return; }
      schedule('resolve-' + rd.n, rd.deadline + RESOLVE_GRACE_MS, function () { resolve(rd.n); });
    } else if (rd.phase === 'reveal') schedule('advance-' + rd.n, rd.revealEnd, function () { advance(rd.n); });
    else if (rd.phase === 'paused' && !rd.hold && allOnline(r)) schedule('resume-' + rd.n, now() + 500, function () { advance(rd.n); });
  }
 
  // ------------------------------------------------------------ computer knights
  function botRecord(ps, seat, t) {
    var usedNames = Object.keys(ps).map(function (id) { return ps[id].name; });
    var name = BOT_NAMES.filter(function (n) { return usedNames.indexOf(n) === -1; })[0] || 'Sir Bot';
    var crests = ['tower', 'star', 'chevron', 'crown'];
    return { name: name, bot: true, ready: true, online: true, seat: seat, joinedAt: t,
             hero: L.HERO_IDS[Math.floor(Math.random() * L.HERO_IDS.length)],
             color: null, crest: crests[seat % crests.length], title: 'Automaton' };
  }
 
  function addBot() {
    if (!room || !roomCode || room.status !== 'lobby') return;
    net.transaction('rooms/' + roomCode + '/players', function (ps) {
      ps = ps || {};
      var ids = Object.keys(ps);
      if (ids.length >= L.ROOM_MAX) return;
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
    var f = e.target.closest('[data-addf]');
    if (f) { if (addFriend(f.dataset.addf, f.dataset.name)) { toast('👥 ' + f.dataset.name + ' is now your friend!'); if (room) renderLobby(room); } return; }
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
      if (modeOf(r).turns) span = 2500;        // no timer: computer knights still answer quickly
      var at = rd.startAt + 1200 + Math.random() * span;
      var code = roomCode;
      botTimers[key] = setTimeout(function () {
        if (roomCode !== code) return;
        var lr = liveRoom || room;
        if (!lr || !lr.round || lr.round.n !== rd.n || lr.round.phase !== 'choose') return;
        var hero = powerOn(lr, id) ? lr.players[id].hero : null;
        var ready = L.abilityReady(lr.abil && lr.abil[id], rd.n);
        var bp = lr.players[id] || {};
        var mv = L.botMove(lr.round, lr.cards && lr.cards[id], null, { level: bp.level || lr.botLevel, memory: botMem, hero: hero, abilityReady: ready, style: bp.style || null });
        if (bp.boss || bp.giant || (lr.rage && lr.rage[id])) {
          // The giant boss sets two traps every round, on the richest doors it can see.
          var open2 = L.activeTiles(L.markUsed(usedOf(lr.round), L.blockedDoors(lr.round)))
            .filter(function (i) { return i !== mv.claim && i !== mv.trap; });
          open2.sort(function (a, b) { return (L.shownValue(lr.round, b) || 3) - (L.shownValue(lr.round, a) || 3); });
          if (open2.length) { mv.card = 'double'; mv.trap2 = open2[Math.floor(Math.random() * Math.min(2, open2.length))]; }
        }
        if (modeOf(lr).reverse) {
          var low = L.activeTiles(L.markUsed(usedOf(lr.round), L.blockedDoors(lr.round))).filter(function (i) { return i !== mv.trap; });
          low.sort(function (a, b) { return (L.shownValue(lr.round, a) || 3) - (L.shownValue(lr.round, b) || 3); });
          if (low.length && Math.random() < 0.75) mv.claim = low[Math.floor(Math.random() * Math.min(3, low.length))];
        }
        var fl = lr.round.flags;
        if (fl) {
          // Guard your own flag, or go for a rival's.
          var rival = Object.keys(fl).filter(function (o) { return o !== id; });
          if (typeof fl[id] === 'number' && fl[id] !== mv.claim && Math.random() < 0.5) mv.trap = fl[id];
          if (rival.length && Math.random() < 0.4) { var tg = fl[rival[Math.floor(Math.random() * rival.length)]]; if (tg !== mv.trap && tg !== mv.trap2) mv.claim = tg; }
          if (mv.claim2 === mv.claim) { mv.claim2 = null; mv.ab = null; }
        }
        if (mv.claim2 == null) delete mv.claim2;
        net.set('moves/' + code + '/r' + rd.n + '/' + id, mv);
        if (hero === 'mage' && ready && !lr.round.frozen && Math.random() < 0.55) {
          var open = L.activeTiles(L.markUsed(usedOf(lr.round), L.blockedDoors(lr.round)))
            .filter(function (i) { return i !== mv.claim && i !== mv.trap && i !== lr.round.dragon; });
          open.sort(function (a, b) { return (L.shownValue(lr.round, b) || 3) - (L.shownValue(lr.round, a) || 3); });
          if (open.length) freezeDoor(open[Math.floor(Math.random() * Math.min(3, open.length))], id, rd.n);
        }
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
      if (p.claim != null) {
        var rk = L.worthRank(rd, p.claim);
        ema('claimTop', rk < 4);
        ema('claimSame', botMem.lastRank === rk);
        botMem.lastRank = rk;
      }
      store('tb-botmem', JSON.stringify(botMem));
      if (p.trap != null) ema('trapTop', L.worthRank(rd, p.trap) < 4);
    });
  }

  // Hero, hall shape and weekly event pickers.
  var optHint = null;
  function renderOptions(r) {
    var isHost = r.hostId === myId;
    var me = r.players[myId];
    var hero = me && me.hero;
    var week = L.eventFor();
    function chip(attr, id, icon, name, on, dis, badge) {
      return '<button class="chip' + (on ? ' on' : '') + '" ' + attr + '="' + id + '"' + (dis ? ' disabled' : '') + '>' +
        '<span>' + icon + '</span>' + name + (badge ? '<i>' + badge + '</i>' : '') + '</button>';
    }
    function lock(kind, id) { return owns(kind, id) ? '' : '🔒 ' + L.unlockCost(kind, id); }
    var hh0 = L.HEROES[hero] || L.HEROES.knight;
    var hh = '<span class="lh-ic">' + skinIc(me && me.sk) + hh0.icon + '</span><span class="lh-t"><small>Your hero</small><b>' + hh0.name +
      (L.heroOpen(hh0.id, myLevel()) ? ' · ' + hh0.abIcon + ' ' + hh0.abName : ' · power at level ' + L.HERO_LEVEL[hh0.id]) + '</b></span><span class="lh-go">Change ›</span>';
    var mh = L.MAP_IDS.map(function (id) { var m = L.MAPS[id]; return chip('data-map', id, m.icon, m.name, (r.map || 'hall') === id, !isHost, isHost ? lock('map', id) : ''); }).join('');
    var eh = chip('data-event', 'off', '🚫', 'Off', !r.event, !isHost) + L.EVENT_IDS.map(function (id) {
      var e = L.EVENTS[id]; return chip('data-event', id, e.icon, e.name, r.event === id, !isHost, isHost ? lock('event', id) : '');
    }).join('');
    if ($('lobby-hero').innerHTML !== hh) $('lobby-hero').innerHTML = hh;
    $('lobby-hero').disabled = !me;
    if ($('map-chips').innerHTML !== mh) $('map-chips').innerHTML = mh;
    if ($('event-chips').innerHTML !== eh) $('event-chips').innerHTML = eh;
    var allHz = L.HAZARD_IDS.every(function (id) { return owns('hz', id); });
    var zh = chip('data-hz', 'off', '🚫', 'Off', !r.hazard, !isHost) + L.HAZARD_IDS.map(function (id) {
      var z = L.HAZARDS[id]; return chip('data-hz', id, z.icon, z.name, r.hazard === id, !isHost, isHost ? lock('hz', id) : '');
    }).join('') + chip('data-hz', 'all', '🎪', 'All', r.hazard === 'all', !isHost || !allHz);
    if ($('hazard-chips').innerHTML !== zh) $('hazard-chips').innerHTML = zh;
    var h = L.HEROES[hero], m = L.MAPS[r.map] || L.MAPS.hall, e = L.EVENTS[r.event];
    var lines = {
      hero: h ? h.icon + ' ' + h.name + ': ' + h.abName + ' (' + h.desc + ', once per match)' : '',
      map: m.icon + ' ' + m.name + ': ' + m.desc,
      event: e ? e.icon + ' ' + e.name + ': ' + e.desc : '🚫 No event this battle',
      hz: L.HAZARDS[r.hazard] ? L.HAZARDS[r.hazard].icon + ' ' + L.HAZARDS[r.hazard].name + ': ' + L.HAZARDS[r.hazard].desc :
        r.hazard === 'all' ? '🎪 Bombs, lava and a ghost, all at once!' : '🚫 No hazards on the board'
    };
    $('opt-desc').textContent = lines[optHint || 'hero'];
    var z = L.HAZARDS[r.hazard], fb = '<span class="fb-l">Battlefield</span><span class="fb-v">' + m.icon + ' ' + esc(m.name) + (e ? ' · ' + e.icon + ' ' + esc(e.name) : '') +
      (z ? ' · ' + z.icon + ' ' + esc(z.name) : r.hazard === 'all' ? ' · 🎪 All hazards' : '') + '</span><span class="fb-go">' + (isHost ? 'Change ›' : 'View ›') + '</span>';
    if ($('btn-field').innerHTML !== fb) $('btn-field').innerHTML = fb;
  }
  $('btn-field').addEventListener('click', function () { $('modal-field').hidden = false; });
  $('screen-lobby').addEventListener('click', function (e) {
    var b = e.target.closest('.chip');
    if (!b || b.disabled || !room || room.status !== 'lobby') return;
    var isHost = room.hostId === myId;
    var lk = b.dataset.map ? ['map', b.dataset.map] : b.dataset.event ? ['event', b.dataset.event] : b.dataset.hz ? ['hz', b.dataset.hz] : null;
    if (lk && isHost && !owns(lk[0], lk[1])) { buyUnlock(lk[0], lk[1], b); return; }
    if (b.dataset.map && isHost) {
      profile.map = b.dataset.map; saveProfile(); optHint = 'map';
      net.set('rooms/' + roomCode + '/map', b.dataset.map);
    } else if (b.dataset.hz && isHost) {
      optHint = 'hz';
      net.set('rooms/' + roomCode + '/hazard', b.dataset.hz === 'off' ? null : b.dataset.hz);
    } else if (b.dataset.event && isHost) {
      optHint = 'event';
      net.set('rooms/' + roomCode + '/event', b.dataset.event === 'off' ? null : b.dataset.event);
    } else return;
    Sound.tap('claim');
    buzz(8);
    renderOptions(room);
  });

  // ------------------------------------------------------------ My Hero page, Powers Book, level-up window
  $('lobby-hero').addEventListener('click', function () { openCharacter(); });
  function openCharacter() { renderCharacter(); $('modal-character').hidden = false; Sound.tap('claim'); }
  $('btn-character').addEventListener('click', openCharacter);
  function inLobby() { return roomCode && room && room.status === 'lobby' && room.players && room.players[myId]; }
  function setHero(id) {
    profile.hero = id; stageHero = id; saveProfile();
    if (inLobby()) {
      var nlv = heroLv(id);
      net.set('rooms/' + roomCode + '/players/' + myId + '/hero', id);
      net.set('rooms/' + roomCode + '/players/' + myId + '/lv', nlv);
      net.set('rooms/' + roomCode + '/players/' + myId + '/hl', L.heroLook(nlv));
      net.set('rooms/' + roomCode + '/players/' + myId + '/tal', talentsOf(id));
    }
    renderCharacter(); renderKingdom();
  }
  // ------------------------------------------------------------ 8.21 hero showcase: an animated mini board that acts out each power
  // Each step: [caption, 'actions']. Actions: hero@i rival@i trap@i mytrap@i open@i:+N lose@i:-N fx@i:emoji ice@i sleep card clear
  var HERO_DEMO = {
    squire: [['No hero power, but luck is on your side…', 'hero@4'], ['Every 4 rounds a random power card may appear!', 'card'], ['Use it at the right moment. Then it’s gone.', 'open@4:+6']],
    knight: [['A rival hides a trap…', 'rival@0 trap@2'], ['🔦 Vigil: your torch shows where it is!', 'fx@2:🔦'], ['So you claim a safe door instead.', 'hero@6 open@6:+5']],
    thief: [['You claim a safe door…', 'hero@4 open@4:+4'], ['💸 Pickpocket: grab 3 gold from the richest rival!', 'rival@2 fx@2:💸 lose@2:-3'], ['Sneaky!', 'fx@4:🪙']],
    mage: [['A rival eyes the best door…', 'rival@8'], ['🧊 Frost: freeze it! Nobody can use it this round.', 'ice@4 fx@4:❄️'], ['Their plan melts away.', 'rival@7']],
    archer: [['You claim one door…', 'hero@0 open@0:+3'], ['🎯 Long Shot: claim a second one from afar!', 'fx@8:🏹 open@8:+5'], ['Two doors, one round.', '']],
    alchemist: [['Oops, you step on a trap…', 'rival@2 trap@4 hero@4'], ['🧪 Transmute: the trap turns to gold!', 'fx@4:✨ open@4:+4'], ['Only spent when it saves you.', '']],
    necro: [['Set your trap…', 'mytrap@4'], ['A rival walks right into it!', 'rival@4 lose@4:-3'], ['🪦 Soul Drain: the gold they lose is yours.', 'hero@0 fx@0:🪦 open@0:+3']],
    paladin: [['A rival traps your door…', 'rival@2 trap@4'], ['🌟 Holy Aegis: a shield of light!', 'hero@4 fx@4:🌟'], ['The trap can’t hurt you.', 'open@4:+5']],
    druid: [['You claim a door…', 'hero@4 open@4:+3'], ['🍃 Vines grow around it!', 'fx@1:🍃 fx@3:🍃 fx@5:🍃 fx@7:🍃'], ['A rival next to you gets tangled: −2 to you.', 'rival@5 lose@5:-2']],
    assassin: [['🌑 A shadow trap: nobody can see it.', 'mytrap@4 fx@4:🌑'], ['A rival walks in…', 'rival@4'], ['…and loses 2 extra gold to you!', 'lose@4:-5']],
    engineer: [['You set one trap…', 'mytrap@4'], ['🗼 Trap Turret: it covers the door next to it too!', 'fx@5:🗼 mytrap@5'], ['Twice the chance to catch someone.', 'rival@5 lose@5:-3']],
    bard: [['Rivals hide their traps…', 'rival@0 trap@2 trap@6'], ['🎶 Lullaby: every trap falls asleep!', 'sleep fx@4:🎶'], ['Claim anything you like!', 'hero@2 open@2:+5']],
    merchant: [['You claim a safe door…', 'hero@4 open@4:+4'], ['⚖️ Haggle: “I’ll take five more, thank you.”', 'fx@4:⚖️'], ['+5 extra gold!', 'open@4:+5']],
    warden: [['A rival traps your door…', 'rival@2 trap@4'], ['🪞 Mirror Shield: the trap bounces back!', 'hero@4 fx@4:🪞'], ['The trapper loses the gold instead.', 'lose@2:-3']],
    pirate: [['You claim a safe door…', 'hero@4 open@4:+4'], ['🦜 Plunder! Squawk!', 'fx@4:🦜'], ['Every rival pays you 2 gold.', 'rival@0 lose@0:-2 fx@8:🏴‍☠️ lose@8:-2']]
  };
  var Demo = (function () {
    var timer = null;
    function stop() { clearTimeout(timer); timer = null; }
    function play(host, heroId) {
      stop();
      var h = L.HEROES[heroId] || L.HEROES.squire, steps = HERO_DEMO[heroId] || HERO_DEMO.squire;
      var skin = profile.equip.skin && profile.equip.skin !== 'oak' ? ' skin-' + profile.equip.skin : '';
      host.innerHTML = '<div class="dm-board">' + [0, 1, 2, 3, 4, 5, 6, 7, 8].map(function (i) { return '<i class="dm-door md' + skin + '" data-d="' + i + '"></i>'; }).join('') +
        '<span class="dm-tok dm-hero">' + ic(h.icon) + '</span><span class="dm-tok dm-rival">🤖</span></div><p class="dm-cap"></p>';
      var board = host.querySelector('.dm-board'), cap = host.querySelector('.dm-cap'), heroT = host.querySelector('.dm-hero'), rivalT = host.querySelector('.dm-rival');
      function door(i) { return board.querySelector('[data-d="' + i + '"]'); }
      function put(tok, i) { var d = door(i); tok.style.left = (d.offsetLeft + d.offsetWidth / 2) + 'px'; tok.style.top = (d.offsetTop + d.offsetHeight * 0.35) + 'px'; tok.classList.add('on'); }
      function pop(i, text, cls) { var d = door(i), e = document.createElement('span'); e.className = 'dm-pop ' + (cls || ''); e.textContent = text; e.style.left = (d.offsetLeft + d.offsetWidth / 2) + 'px'; e.style.top = (d.offsetTop + d.offsetHeight / 2) + 'px'; board.appendChild(e); setTimeout(function () { e.remove(); }, 1500); }
      function mark(i, mine) { var d = door(i), e = document.createElement('span'); e.className = 'dm-trap' + (mine ? ' mine' : ''); e.textContent = '💀'; e.style.left = (d.offsetLeft + d.offsetWidth / 2) + 'px'; e.style.top = (d.offsetTop + d.offsetHeight * 0.75) + 'px'; board.appendChild(e); }
      function act(a) {
        var m = /^(\w+)(?:@(\d))?(?::(.+))?$/.exec(a); if (!m) return;
        var i = +m[2], v = m[3];
        if (m[1] === 'hero') put(heroT, i);
        else if (m[1] === 'rival') put(rivalT, i);
        else if (m[1] === 'trap') mark(i, false);
        else if (m[1] === 'mytrap') mark(i, true);
        else if (m[1] === 'open') { door(i).classList.add('dm-open'); pop(i, v + ' 🪙', 'plus'); Sound.coins && Sound.coins(2); }
        else if (m[1] === 'lose') { door(i).classList.add('dm-hit'); pop(i, v + ' 🪙', 'minus'); Sound.tap && Sound.tap('trap'); }
        else if (m[1] === 'fx') { pop(i, v, 'big'); FX.burstAt(door(i), 'spark', 12); }
        else if (m[1] === 'ice') door(i).classList.add('dm-ice');
        else if (m[1] === 'sleep') board.querySelectorAll('.dm-trap').forEach(function (t) { t.textContent = '💤'; t.classList.add('zz'); });
        else if (m[1] === 'card') { var c = document.createElement('span'); c.className = 'dm-card'; c.textContent = '🃏'; board.appendChild(c); Sound.card && Sound.card(); }
      }
      var k = 0;
      function step() {
        if (!host.isConnected || host.closest('[hidden]')) { stop(); return; }
        if (k >= steps.length) { timer = setTimeout(function () { play(host, heroId); }, 2200); return; }
        var st = steps[k++];
        cap.textContent = st[0]; cap.classList.remove('in'); void cap.offsetWidth; cap.classList.add('in');
        st[1].split(' ').filter(Boolean).forEach(act);
        timer = setTimeout(step, 1900);
      }
      timer = setTimeout(step, 80);
    }
    return { play: play, stop: stop };
  })();

  var stageHero = null;
  function renderStage(id) {
    var h = L.HEROES[id], lv = inLobby() ? roomLv() : myLevel(), open = L.heroOpen(id, lv), on = profile.hero === id;
    var xp = profile.heroXp[id] || 0, hl = L.heroLevel(xp), nx = L.heroNext(xp), base = L.HERO_XP[hl - 1], look = L.heroLook(hl);
    var nextLook = L.HERO_LOOKS.filter(function (x) { return x.lv > hl; })[0];
    $('hero-stage').innerHTML =
      '<div class="hs-top"><div class="hs-orb' + (look ? ' look-' + look : '') + (open ? '' : ' locked') + '" data-h="' + id + '"><span class="hs-hero">' + ic(h.icon) + '</span>' +
        (h.ab ? '<span class="hs-pow">' + ic(h.abIcon) + '</span>' : '') + '</div>' +
      '<div class="hs-info"><small>' + (open ? 'Hero mastery · Lv ' + hl + (profile.prestige[id] ? ' ' + Array(profile.prestige[id] + 1).join('⭐') : '') : '🔒 Opens at knight level ' + L.HERO_LEVEL[id]) + '</small>' +
        '<b>' + h.name + '</b><span class="hs-power">' + (h.ab ? h.abIcon + ' ' + h.abName + ' · once per match' : '🃏 No power: random cards instead') + '</span>' +
        '<span class="hs-desc">' + esc(h.desc) + '</span>' +
        (open ? '<span class="hs-bar"><i style="transform:scaleX(' + (nx ? ((xp - base) / (nx - base)).toFixed(3) : 1) + ')"></i></span><span class="hs-next">' +
          (nx ? (nx - xp) + ' XP to mastery ' + (hl + 1) + (nextLook ? ' · ' + nextLook.name + ' at ' + nextLook.lv : '') : 'Mastered!') + '</span>' : '') + '</div></div>' +
      '<div class="hs-demo" id="hs-demo"></div>' +
      '<p class="hs-story">📜 ' + esc(L.HERO_STORY[id]) + '</p>' +
      '<div class="hs-acts">' + (on ? '<button class="btn secondary sm" disabled>✓ Your hero</button>' : open ? '<button class="btn primary sm" data-hs-pick="' + id + '">Choose ' + h.name + '</button>' : '<button class="btn ghost sm" disabled>🔒 Level ' + L.HERO_LEVEL[id] + '</button>') +
        (open && L.canPrestige(xp) ? '<button class="btn secondary sm hc-prestige" data-prestige="' + id + '">⭐ Prestige for ' + L.PRESTIGE_GEMS + ' 💎</button>' : '') + '</div>';
    Demo.play($('hs-demo'), id);
  }
  function renderCharacter() {
    var lv = inLobby() ? roomLv() : myLevel();
    if (!stageHero || !L.HEROES[stageHero]) stageHero = profile.hero;
    $('hero-list').innerHTML = L.HERO_ORDER.map(function (id) {
      var h = L.HEROES[id], open = L.heroOpen(id, lv), on = profile.hero === id;
      return '<button class="hero-card' + (on ? ' on' : '') + (open ? '' : ' locked') + (stageHero === id ? ' shown' : '') + '" data-pick-hero="' + id + '">' +
        '<span class="hc-ic"' + (open ? ' data-h="' + id + '"' : '') + '>' + ic(h.icon) + (open ? '' : '<i class="hc-lock">🔒</i>') + '</span>' +
        '<b>' + h.name + '</b><small>' + (open ? (h.ab ? h.abIcon + ' ' + h.abName : '🃏 Cards') : 'Lv ' + L.HERO_LEVEL[id]) + '</small>' + (on ? '<i class="hc-on">✓</i>' : '') + '</button>';
    }).join('');
    renderStage(stageHero);
    setTimeout(function () { var sh = $('hero-list').querySelector('.shown'); if (sh) $('hero-list').scrollLeft = sh.offsetLeft - $('hero-list').clientWidth / 2 + sh.offsetWidth / 2; }, 30);
    $('loadouts').innerHTML = [0, 1, 2].map(function (i) {
      var lo = profile.loadouts[i], h = lo && L.HEROES[lo.hero];
      return '<div class="loadout' + (lo ? '' : ' empty') + '">' +
        '<button class="lo-use" data-lo-use="' + i + '"' + (lo ? '' : ' disabled') + '><span class="lo-ic">' + (h ? h.icon : '➕') + '</span><b>' + (h ? h.name : 'Slot ' + (i + 1)) + '</b>' +
        '<small>' + (lo ? esc(lookName(lo.look)) : 'Empty') + '</small></button>' +
        '<button class="lo-save" data-lo-save="' + i + '" aria-label="Save to slot ' + (i + 1) + '">💾 Save</button></div>';
    }).join('');
    $('look-chips').innerHTML = L.HERO_SKINS.filter(function (x) { return x.id === 'none' || (profile.owned.look && profile.owned.look[x.id]); }).map(function (x) {
      return '<button class="chip' + ((profile.equip.look || 'none') === x.id ? ' on' : '') + '" data-look="' + x.id + '"><span>' + x.icon + '</span>' + x.name + '</button>';
    }).join('');
  }
  // 8.20: every purchase shows what it is, what it does and a preview, then asks before spending.
  var buyOk = null, buyWhat = null;
  function selOf(b) {
    var a = []; for (var i = 0; i < b.attributes.length; i++) { var t = b.attributes[i]; if (/^data-/.test(t.name)) a.push('[' + t.name + '="' + String(t.value).replace(/"/g, '\\"') + '"]'); }
    var host = b.closest('[id]');
    return (host ? '#' + host.id + ' ' : '') + (a.join('') || b.tagName.toLowerCase());
  }
  /** Returns true once the person has said yes for this button; otherwise opens the window and returns false. */
  function confirmBuy(b, o) {
    var key = selOf(b) + '|' + (o.gold || 0) + '|' + (o.gems || 0);
    if (buyOk === key) { buyOk = null; return true; }
    if (o.gold && profile.purse < o.gold) { toast('You need ' + (o.gold - profile.purse) + ' more 🪙 gold.'); Sound.tap('trap'); return false; }
    if (o.gems && (profile.gems || 0) < o.gems) { toast('You need ' + (o.gems - (profile.gems || 0)) + ' more 💎 gems.'); Sound.tap('trap'); return false; }
    buyWhat = { key: key, sel: selOf(b), el: b, o: o };
    $('buy-pv').innerHTML = o.pv || '<span class="buy-big">' + ic(o.icon || '🎁') + '</span>';
    $('buy-pv').className = 'buy-pv' + (o.rar ? ' rar-' + o.rar : '');
    $('buy-kind').textContent = o.kind || '';
    $('buy-name').textContent = o.name || 'Buy this?';
    $('buy-desc').textContent = o.desc || '';
    var cost = (o.gold ? o.gold + ' 🪙' : '') + (o.gold && o.gems ? ' + ' : '') + (o.gems ? o.gems + ' 💎' : '') + (o.extra ? (o.gold || o.gems ? ' + ' : '') + o.extra : '');
    $('buy-yes').textContent = (o.verb || 'Buy') + ' for ' + cost;
    $('buy-wallet').textContent = 'You have ' + profile.purse + ' 🪙 · ' + (profile.gems || 0) + ' 💎' + (o.after ? ' · ' + o.after : '');
    $('modal-buy').hidden = false;
    Sound.tap('claim');
    if (o.play) setTimeout(o.play, 250);
    return false;
  }
  $('buy-yes').addEventListener('click', function () {
    var w = buyWhat; if (!w) return;
    $('modal-buy').hidden = true; buyWhat = null; $('buy-pv').innerHTML = '';
    var el = document.body.contains(w.el) ? w.el : document.querySelector(w.sel);
    if (!el) return;
    buyOk = w.key; el.click(); buyOk = null;
  });
  $('buy-pv').addEventListener('click', function () { if (buyWhat && buyWhat.o.play) buyWhat.o.play(); });
  function buyGold(price) {
    if (profile.purse < price) { toast('You need ' + (price - profile.purse) + ' more gold.'); Sound.tap('trap'); return false; }
    profile.purse -= price; saveProfile(); applyCosmetics(); return true;
  }
  $('talent-list').addEventListener('click', function (e) {
    var b = e.target.closest('[data-talent]');
    if (!b || b.classList.contains('own')) return;
    var t = L.TALENTS[b.dataset.talent];
    if (b.classList.contains('locked')) { toast('🔒 Level your ' + L.HEROES[profile.hero].name + ' to ' + t.heroLv + ' first (play battles with it).'); return; }
    if (!confirmBuy(b, { kind: 'Talent for your ' + L.HEROES[profile.hero].name, name: t.icon + ' ' + t.name, desc: t.desc + '.', icon: t.icon, gold: t.price, verb: 'Learn' })) return;
    if (!buyGold(t.price)) return;
    profile.talents[profile.hero] = profile.talents[profile.hero] || {};
    profile.talents[profile.hero][t.id] = 1; saveProfile();
    if (inLobby()) net.set('rooms/' + roomCode + '/players/' + myId + '/tal', talentsOf(profile.hero));
    Sound.chest(); FX.burstAt(b, 'gold', 40); toast(t.icon + ' Learned ' + t.name + '!');
    renderCharacter();
  });
  $('cardup-list').addEventListener('click', function (e) {
    var b = e.target.closest('[data-cardup]');
    if (!b || b.classList.contains('own')) return;
    var c = b.dataset.cardup, u = L.CARD_UP[c];
    if (b.classList.contains('locked')) { toast('🔒 Reach level ' + L.CARD_LEVEL[c] + ' to get this card first.'); return; }
    if (!confirmBuy(b, { kind: 'Card upgrade', name: CARD_ICON[c] + ' ' + u.name, desc: u.desc + '. Upgrades your ' + L.CARDS[c].name + ' card for good.', icon: CARD_ICON[c], gold: u.price, verb: 'Upgrade' })) return;
    if (!buyGold(u.price)) return;
    profile.cardUp[c] = 1; saveProfile();
    if (inLobby()) net.set('rooms/' + roomCode + '/players/' + myId + '/cu', cardUpList());
    Sound.chest(); FX.burstAt(b, 'spark', 40); toast(CARD_ICON[c] + ' ' + u.name + ' ready!');
    renderCharacter();
  });
  $('hero-list').addEventListener('click', function (e) {
    var pr = e.target.closest('[data-prestige]');
    if (pr) {
      e.stopPropagation();
      var hid = pr.dataset.prestige;
      if (prestigeAsk !== hid) { prestigeAsk = hid; pr.textContent = '⭐ Tap again to confirm: ' + L.HEROES[hid].name + ' goes back to Lv 1'; Sound.tap('claim'); return; }
      prestigeAsk = null;
      profile.prestige[hid] = (profile.prestige[hid] || 0) + 1;
      profile.heroXp[hid] = 0;
      profile.gems = (profile.gems || 0) + L.PRESTIGE_GEMS;
      saveProfile(); applyCosmetics(); renderCharacter(); Sound.chest(); FX.coinrain && FX.coinrain(30);
      toast('⭐ Prestige ' + profile.prestige[hid] + '! +' + L.PRESTIGE_GEMS + ' 💎');
      return;
    }
    var b = e.target.closest('[data-pick-hero]');
    if (!b) return;
    stageHero = b.dataset.pickHero;
    if (b.classList.contains('locked')) { toast('🔒 ' + L.HEROES[stageHero].name + ' opens at level ' + L.HERO_LEVEL[stageHero] + '. You’re level ' + myLevel() + '.'); Sound.tap('trap'); renderCharacter(); return; }
    setHero(stageHero); Sound.card(); FX.burstAt($('hero-stage'), 'spark', 16);
  });
  $('hero-stage').addEventListener('click', function (e) {
    var pk = e.target.closest('[data-hs-pick]');
    if (pk) { setHero(pk.dataset.hsPick); Sound.card(); FX.burstAt(pk, 'spark', 20); return; }
    var pr = e.target.closest('[data-prestige]');
    if (pr) {
      var hid = pr.dataset.prestige;
      if (prestigeAsk !== hid) { prestigeAsk = hid; pr.textContent = '⭐ Tap again: back to Lv 1'; Sound.tap('claim'); return; }
      prestigeAsk = null;
      profile.prestige[hid] = (profile.prestige[hid] || 0) + 1;
      profile.heroXp[hid] = 0;
      profile.gems = (profile.gems || 0) + L.PRESTIGE_GEMS;
      saveProfile(); applyCosmetics(); renderCharacter(); Sound.chest(); FX.coinrain && FX.coinrain(30);
      toast('⭐ Prestige ' + profile.prestige[hid] + '! +' + L.PRESTIGE_GEMS + ' 💎');
    }
  });
  // ------------------------------------------------------------ gear & crafting
  var giftPick = null;
  function gearTag(id) {
    var g = L.GEAR_BY[id], lv = profile.gear.lv[id] || 1;
    return '+' + L.gearVal(id, lv) + L.GEAR_STAT[g.stat];
  }
  function renderGear() {
    var G = profile.gear;
    G.fresh = 0; saveProfile(); $('dot-gear').hidden = true;
    $('gear-slots').innerHTML = Object.keys(L.GEAR_SLOTS).map(function (sl) {
      var g = L.GEAR_BY[G.eq[sl]], S = L.GEAR_SLOTS[sl];
      return '<button class="gslot' + (g ? ' rar-' + g.rarity : ' empty') + '" data-unequip="' + sl + '"><span class="gs-ic">' + (g ? g.icon : S.icon) + '</span>' +
        '<b>' + (g ? esc(g.name) : S.name) + '</b><small>' + (g ? gearTag(g.id) + ' · Lv ' + (G.lv[g.id] || 1) : 'Empty') + '</small></button>';
    }).join('');
    var b = L.gearBonus(G.eq, G.lv), mt = myMight(), nf = Math.min(profile.climb.best, L.CAMPAIGN.length - 1), rec = L.floorMight(nf);
    $('gear-might').innerHTML = '<span class="gmt-ic">⚔️</span><span class="gmt-t"><b>Might ' + mt + '</b><small>' + (rec ? 'Your next Castle Climb floor asks for ' + rec + (mt >= rec ? ' ✓' : '. Under that, bosses start with extra gold.') : 'Higher Might makes Castle Climb easier.') + '</small></span>';
    G.mats.shard = G.mats.shard || 0;
    $('gear-bonus').innerHTML = (b.gold || b.xp || b.gems) ? 'After each battle: <b>+' + b.gold + '% gold</b> · <b>+' + b.xp + '% XP</b>' + (b.gems ? ' · <b>' + b.gems + '% gem chance</b> on wins' : '') +
      (b.set ? '<br>✨ ' + L.GEAR_SETS[b.set].name + ' set bonus: +' + L.GEAR_SETS[b.set].bonus + '% gold' : '') : 'Equip gear to earn more after every battle. Win battles for gear drops.';
    var own = L.GEAR.filter(function (g) { return G.items[g.id] > 0; });
    own.sort(function (a, c) { return L.RAR_RANK[c.rarity] - L.RAR_RANK[a.rarity]; });
    $('gear-list').innerHTML = own.length ? own.map(function (g) {
      var n = G.items[g.id], lv = G.lv[g.id] || 1, on = G.eq[g.slot] === g.id, up = L.gearUpPrice(g.id, lv);
      var sell = n > 1 ? '<button class="gbtn" data-sell="' + g.id + '">♻️ Salvage 1 · +' + L.SALVAGE[g.rarity] + ' 🔩 +' + L.SELL_GEMS[g.rarity] + ' 💎</button>' : '';
      var gift = n > (on ? 1 : 0) && profile.friends.length ? '<button class="gbtn" data-gift="' + g.id + '">🎁 Gift</button>' : '';
      var friends = giftPick === g.id ? '<div class="gift-to">' + profile.friends.map(function (f) { return '<button class="gbtn" data-gift-to="' + esc(f.fc) + '" data-gid="' + g.id + '">' + esc(f.name || f.fc) + '</button>'; }).join('') + '</div>' : '';
      return '<div class="gitem rar-' + g.rarity + (on ? ' on' : '') + '"><span class="gi-ic">' + g.icon + '</span><span class="gi-t"><b>' + esc(g.name) + (n > 1 ? ' ×' + n : '') + '</b>' +
        '<small>' + L.RARITY[g.rarity].name + ' ' + L.GEAR_SLOTS[g.slot].name.toLowerCase() + ' · ' + L.GEAR_SETS[g.set].name + ' set · ' + gearTag(g.id) + ' · Lv ' + lv + '</small>' +
        '<span class="gi-acts"><button class="gbtn main" data-equip="' + g.id + '">' + (on ? 'Equipped ✓' : 'Equip') + '</button>' +
        (lv < L.GEAR_MAX_LV ? '<button class="gbtn" data-up="' + g.id + '">⬆ Lv ' + (lv + 1) + ' · ' + up.gold + ' 🪙 ' + up.shard + ' 🔩</button>' : '<button class="gbtn" disabled>Max level</button>') + sell + gift + '</span>' + friends + '</span></div>';
    }).join('') : '<div class="empty-state"><span>🪖</span><b>No gear yet</b><small>About 1 in 5 wins drops a piece. Every win gives Iron Shards for the Forge.</small><button class="btn primary sm" data-empty-go="solo">⚔️ Play a battle</button></div>';
    $('gear-mats').innerHTML = Object.keys(L.MATS).map(function (k) {
      var m = L.MATS[k];
      return '<span class="gmat"><span class="gm-ic">' + m.icon + '</span><b>' + (G.mats[k] || 0) + '</b><small>' + m.name + (m.from ? ' (chapter ' + m.from + ')' : '') + '</small></span>';
    }).join('');
    $('gear-craft').innerHTML = Object.keys(L.CRAFT).map(function (setId) {
      var c = L.CRAFT[setId], mat = L.craftMat(setId), have = G.mats[mat] || 0, lvOk = unlockAll || myLevel() >= c.lv;
      return '<h5 class="forge-h rar-' + L.GEAR_SETS[setId].rarity + '">' + L.GEAR_SETS[setId].name + ' set <small>' + (lvOk ? have + ' / ' + c.mats + ' ' + L.MATS[mat].icon : '🔒 knight level ' + c.lv) + '</small></h5>' +
        L.GEAR.filter(function (g) { return g.set === setId; }).map(function (g) {
        var ok = lvOk && have >= c.mats && profile.purse >= c.gold;
        return '<div class="gitem rar-' + g.rarity + (lvOk ? '' : ' lvlock') + '"><span class="gi-ic">' + g.icon + '</span><span class="gi-t"><b>' + esc(g.name) + (G.items[g.id] ? ' <em class="gi-own">owned ×' + G.items[g.id] + '</em>' : '') + '</b><small>' + L.RARITY[g.rarity].name + ' · +' + g.val + L.GEAR_STAT[g.stat] + ' · ⚔️ ' + (L.RAR_RANK[g.rarity] * 5) + ' Might</small>' +
          '<span class="gi-acts"><button class="gbtn main" data-craft="' + g.id + '"' + (ok ? '' : ' disabled') + '>' + (lvOk ? 'Forge · ' + c.mats + ' ' + L.MATS[mat].icon + ' + ' + c.gold + ' 🪙' : '🔒 Level ' + c.lv) + '</button></span></span></div>';
      }).join('');
    }).join('');
    applyCosmetics();
  }
  function equipGear(id) {
    var g = L.GEAR_BY[id]; if (!g) return;
    profile.gear.eq[g.slot] = profile.gear.eq[g.slot] === id ? null : id;
  }
  $('gear-tabs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-gt]'); if (!b) return;
    document.querySelectorAll('#gear-tabs [data-gt]').forEach(function (x) { x.classList.toggle('on', x === b); });
    document.querySelectorAll('#modal-gear .gt-pane').forEach(function (p) { p.hidden = p.dataset.gp !== b.dataset.gt; });
    Sound.tap('claim');
  });
  $('btn-gear').addEventListener('click', function () { giftPick = null; renderGear(); $('modal-gear').hidden = false; Sound.tap('claim'); });
  $('gear-auto').addEventListener('click', function () {
    var eq = L.bestGear(profile.gear.items, profile.gear.lv);
    if (!Object.keys(eq).length) { toast('No gear yet. Win battles for drops!'); return; }
    profile.gear.eq = eq; saveProfile(); renderGear(); Sound.card(); toast('✨ Best gear equipped!');
  });
  $('gear-slots').addEventListener('click', function (e) {
    var b = e.target.closest('[data-unequip]');
    if (!b || !profile.gear.eq[b.dataset.unequip]) return;
    profile.gear.eq[b.dataset.unequip] = null; saveProfile(); renderGear(); Sound.tap('claim');
  });
  var gearAsk = null;
  function gearClick(e) {
    var b = e.target.closest('button');
    if (!b || b.disabled) return;
    var G = profile.gear, d = b.dataset;
    if (d.equip) { equipGear(d.equip); Sound.card(); }
    else if (d.up) {
      var lv = G.lv[d.up] || 1, cost = L.gearUpPrice(d.up, lv);
      if (profile.purse < cost.gold) { toast('You need ' + (cost.gold - profile.purse) + ' more gold.'); Sound.tap('trap'); return; }
      if ((G.mats.shard || 0) < cost.shard) { toast('You need ' + (cost.shard - (G.mats.shard || 0)) + ' more 🔩 Iron Shards. Win battles or salvage spare gear.'); Sound.tap('trap'); return; }
      var gu = L.GEAR_BY[d.up];
      if (!confirmBuy(b, { kind: L.RARITY[gu.rarity].name + ' ' + L.GEAR_SLOTS[gu.slot].name.toLowerCase(), name: gu.icon + ' ' + gu.name + ': Lv ' + lv + ' → ' + (lv + 1), rar: gu.rarity, icon: gu.icon,
        desc: 'After each battle: +' + L.gearVal(gu.id, lv) + L.GEAR_STAT[gu.stat] + ' → +' + L.gearVal(gu.id, lv + 1) + L.GEAR_STAT[gu.stat] + '. Might +2 when equipped.', gold: cost.gold, extra: cost.shard + ' 🔩', verb: 'Upgrade', after: (G.mats.shard || 0) + ' 🔩' })) return;
      profile.purse -= cost.gold; G.mats.shard -= cost.shard; G.lv[d.up] = lv + 1; Sound.chest(); FX.burstAt(b, 'spark', 30); toast('⬆ ' + L.GEAR_BY[d.up].name + ' is now Lv ' + (lv + 1) + '!');
    } else if (d.sell) {
      if ((G.items[d.sell] || 0) < 2) return;
      var rar0 = L.GEAR_BY[d.sell].rarity, gem = L.SELL_GEMS[rar0], sh = L.SALVAGE[rar0];
      G.items[d.sell]--; profile.gems = (profile.gems || 0) + gem; G.mats.shard = (G.mats.shard || 0) + sh; Sound.coins(4); toast('♻️ Salvaged a spare ' + L.GEAR_BY[d.sell].name + ': +' + sh + ' 🔩 +' + gem + ' 💎');
    } else if (d.gift) { giftPick = giftPick === d.gift ? null : d.gift; Sound.tap('claim'); }
    else if (d.giftTo) {
      var id = d.gid, keep = G.eq[L.GEAR_BY[id].slot] === id ? 1 : 0;
      if ((G.items[id] || 0) <= keep) return;
      if (!friendsOk) { toast('Gifts need the friends connection. Check the Friends tab.'); return; }
      G.items[id]--; giftPick = null; saveProfile();
      mainNet.set('invites/' + d.giftTo + '/g' + profile.fc + Date.now().toString(36), { k: 'g', i: id, n: getName() || 'Knight', t: mainNet.serverNow() })
        .then(function () { toast('🎁 Sent ' + L.GEAR_BY[id].name + '!'); Sound.chest(); })
        .catch(function () { G.items[id]++; saveProfile(); renderGear(); toast('Gift failed. Try again when online.'); });
    } else if (d.craft) {
      var g = L.GEAR_BY[d.craft], c = L.CRAFT[g.set], mat = L.craftMat(g.set);
      if ((G.mats[mat] || 0) < c.mats || profile.purse < c.gold || (!unlockAll && myLevel() < c.lv)) return;
      if (!confirmBuy(b, { kind: 'Forge · ' + L.RARITY[g.rarity].name + ' ' + L.GEAR_SLOTS[g.slot].name.toLowerCase(), name: g.icon + ' ' + g.name, rar: g.rarity, icon: g.icon,
        desc: 'After each battle: +' + g.val + L.GEAR_STAT[g.stat] + '. Adds ' + (L.RAR_RANK[g.rarity] * 5) + ' Might for Castle Climb. Collect all three ' + L.GEAR_SETS[g.set].name + ' pieces for +' + L.GEAR_SETS[g.set].bonus + '% gold.',
        gold: c.gold, extra: c.mats + ' ' + L.MATS[mat].icon, verb: 'Forge' })) return;
      G.mats[mat] -= c.mats; profile.purse -= c.gold; G.items[g.id] = (G.items[g.id] || 0) + 1;
      Sound.chest(); FX.burstAt(b, g.rarity === 'legendary' ? 'gold' : 'spark', 60); toast('🔨 Crafted ' + L.RARITY[g.rarity].name + ' ' + g.name + '!');
    } else return;
    saveProfile(); renderGear();
  }
  $('gear-list').addEventListener('click', gearClick);
  $('gear-craft').addEventListener('click', gearClick);
  function lookName(id) { var x = L.HERO_SKINS.filter(function (k) { return k.id === (id || 'none'); })[0]; return x ? x.name : 'Plain'; }
  // Saved loadouts: hero + look + dance + trap effect, swapped in one tap before a match.
  $('loadouts').addEventListener('click', function (e) {
    var sv = e.target.closest('[data-lo-save]'), us = e.target.closest('[data-lo-use]');
    if (sv) {
      profile.loadouts[+sv.dataset.loSave] = { hero: profile.hero, look: profile.equip.look || 'none', dance: profile.equip.dance || null, fall: profile.equip.fall || null };
      saveProfile(); renderCharacter(); Sound.chest(); toast('💾 Loadout saved: ' + L.HEROES[profile.hero].name);
      return;
    }
    if (!us || us.disabled) return;
    var lo = profile.loadouts[+us.dataset.loUse];
    if (!lo || !L.HEROES[lo.hero]) return;
    if (lo.hero !== 'knight' && !L.heroOpen(lo.hero, myLevel())) { toast('🔒 That hero isn’t open yet.'); return; }
    if (lo.look) profile.equip.look = lo.look;
    if (lo.dance) profile.equip.dance = lo.dance;
    if (lo.fall) profile.equip.fall = lo.fall;
    if (inLobby()) { net.set('rooms/' + roomCode + '/players/' + myId + '/sk', mySkin()); net.set('rooms/' + roomCode + '/players/' + myId + '/dance', profile.equip.dance || null); }
    setHero(lo.hero); renderProfile(); Sound.card(); FX.burstAt(us, 'spark', 16);
    toast('✅ Loadout ready: ' + L.HEROES[lo.hero].name);
  });
  var prestigeAsk = null;
  $('look-chips').addEventListener('click', function (e) {
    var b = e.target.closest('[data-look]');
    if (!b) return;
    profile.equip.look = b.dataset.look; saveProfile();
    if (inLobby()) net.set('rooms/' + roomCode + '/players/' + myId + '/sk', mySkin());
    renderCharacter(); renderKingdom(); renderProfile(); updatePresence(); Sound.tap('claim');
  });
  function renderKingdom() {
    var h = L.HEROES[profile.hero] || L.HEROES.knight;
    var dk = $('dot-kingdom'); if (dk) dk.hidden = !!profile.dealsSeen;
    var ds = $('dot-shop'); if (ds) ds.hidden = !!profile.dealsSeen;
    $('char-ic').innerHTML = skinIc(mySkin()) + ic(h.icon);
    $('char-sub').textContent = h.name + (h.ab ? ' · ' + h.abIcon + ' ' + h.abName : ' · random cards');
    var all = powerEntries(), open = all.filter(function (x) { return !x.lv || myLevel() >= x.lv; }).length;
    $('powers-count').textContent = open + '/' + all.length;
    var fo = foeList(), beat = fo.filter(function (x) { return x.beat; }).length;
    $('foes-count').textContent = beat + '/' + fo.length;
  }
  // ---- 8.21: Hall of Foes. Every Castle Climb boss, with a short bio.
  var FOE_TACTIC = { topTrap: '🎯 Always traps the richest door', cheap: '🪙 Grabs small, safe doors', undefined: '🎲 Hard to predict' };
  var FOE_THREAT = { easy: 1, normal: 2, hard: 3 };
  function foeList() {
    var c = profile.climb || { best: 0, stars: {} };
    return L.CAMPAIGN.map(function (f, i) {
      return { f: f, i: i, met: unlockAll || i <= c.best, beat: !!(c.stars && c.stars[i]), stars: (c.stars && c.stars[i]) || 0 };
    });
  }
  function renderFoes() {
    var fo = foeList(), beat = fo.filter(function (x) { return x.beat; }).length;
    $('foes-sub').textContent = 'Beaten ' + beat + ' of ' + fo.length + '. Climb the castle to meet them all.';
    var chap = 0;
    $('foes-list').innerHTML = fo.map(function (x) {
      var f = x.f, b = f.boss[0], h = L.HEROES[b.hero] || L.HEROES.knight, head = '';
      if ((f.chapter || 1) !== chap) { chap = f.chapter || 1; var C = L.CHAPTERS[chap] || {}; head = '<p class="eyebrow foe-ch">' + (C.icon || '') + ' Chapter ' + chap + ': ' + esc(C.name || '') + '</p>'; }
      if (!x.met) return head + '<div class="foe locked"><span class="foe-face">❔</span><div class="foe-t"><b>???</b><small>Reach floor ' + f.id + ' to meet this foe.</small></div></div>';
      var threat = FOE_THREAT[b.level] || 2, bio = String(f.story || '').replace(/^Boss battle!\s*/, '');
      var crew = f.boss.slice(1).map(function (m) { return esc(m.name); }).join(', ');
      return head + '<div class="foe' + (f.hearts ? ' boss' : '') + (x.beat ? ' beat' : '') + '" style="--d:' + (x.i % 6) * 0.05 + 's">' +
        '<span class="foe-face map-' + (f.map || 'hall') + '">' + ic(f.icon) + (x.beat ? '<i class="foe-ok">✔</i>' : '') + '</span>' +
        '<div class="foe-t"><b>' + esc(b.name) + '</b><small class="foe-fl">Floor ' + f.id + ': ' + esc(f.name) + (f.hearts ? ' · 👑 Boss · ❤️' + (f.bossHearts || f.hearts) : '') + '</small>' +
        '<p class="foe-bio">' + esc(bio) + '</p>' +
        '<div class="foe-tags"><span>' + FOE_TACTIC[b.style] + '</span><span>' + h.icon + ' ' + esc(h.name) + (h.ab ? ': ' + h.abIcon + ' ' + esc(h.abName) : '') + '</span><span>Threat ' + '💀💀💀'.slice(0, threat * 2) + '</span>' + (crew ? '<span>👥 With ' + crew + '</span>' : '') + '</div>' +
        (f.taunts && f.taunts.length ? '<q class="foe-q">' + esc(f.taunts[0]) + '</q>' : '') +
        (x.beat ? '<small class="foe-st">' + '★★★'.slice(0, x.stars) + '<em>' + '★★★'.slice(x.stars) + '</em></small>' : '') + '</div></div>';
    }).join('');
  }
  $('btn-foes').addEventListener('click', function () { renderFoes(); $('modal-foes').hidden = false; Sound.tap('claim'); if (Sound.roar) setTimeout(Sound.roar, 150); });
  /** Every power and special thing in the game, each with its own icon. */
  function powerEntries() {
    var out = [];
    L.CARD_IDS.forEach(function (c) { out.push({ sec: 'Power cards (one every few rounds, not in Classic)', icon: CARD_ICON[c], name: L.CARDS[c].name, desc: L.CARDS[c].desc, lv: L.CARD_LEVEL[c] }); });
    L.HERO_ORDER.forEach(function (id) { var h = L.HEROES[id]; out.push({ sec: 'Hero powers (not in Classic)', hero: id, icon: h.abIcon, name: h.icon + ' ' + h.name + ': ' + h.abName, desc: h.desc + (h.ab ? '. Once per match' : ''), lv: L.HERO_LEVEL[id] }); });
    L.MAGIC_IDS.forEach(function (k) { var g = L.MAGIC[k]; out.push({ sec: 'Magic doors (not in Classic)', icon: g.icon, name: g.name, desc: g.desc, lv: L.MAGIC_LEVEL[k] }); });
    [['👑', 'Crown door', 'Pays double gold'], ['🧰', 'Treasure chest', 'Worth 10 gold'], ['❓', 'Mystery door', 'Anything from −2 to +8 gold'],
     ['🕸️', 'Cursed door', 'Looks normal but takes gold. One per hall'], ['🔥', 'Streak', '3 safe claims in a row: +1 bonus each'],
     ['⚔️', 'Clash', 'Two knights claim the same door: nobody scores']].forEach(function (x) { out.push({ sec: 'Special doors', icon: x[0], name: x[1], desc: x[2] }); });
    L.EVENT_IDS.forEach(function (id) { var e = L.EVENTS[id]; out.push({ sec: 'Events and hazards (unlock with gold)', icon: e.icon, name: e.name, desc: e.desc }); });
    L.HAZARD_IDS.forEach(function (id) { var z = L.HAZARDS[id]; out.push({ sec: 'Events and hazards (unlock with gold)', icon: z.icon, name: z.name, desc: z.desc }); });
    out.push({ sec: 'Events and hazards (unlock with gold)', icon: '🚩', name: 'Flag door', desc: 'Capture the Flag: claim a rival’s flag for +' + L.FLAG_BONUS });
    return out;
  }
  var pwTab = 'heroes';
  function renderPowers() {
    var lv = myLevel();
    document.querySelectorAll('#pw-tabs [data-pt]').forEach(function (b) { b.classList.toggle('on', b.dataset.pt === pwTab); });
    var want = { heroes: /^Hero/, cards: /^Power cards/, doors: /^(Magic|Special) doors/, events: /^Events/ }[pwTab];
    $('pw-demo').hidden = true; Demo.stop();
    $('powers-list').innerHTML = powerEntries().filter(function (x) { return want.test(x.sec); }).map(function (x) {
      var open = !x.lv || lv >= x.lv;
      return '<button class="pw-card' + (open ? '' : ' locked') + '"' + (x.hero ? ' data-pw-hero="' + x.hero + '"' : '') + '><span class="pw-ic">' + x.icon + '</span><b>' + x.name + '</b><small>' + x.desc + '</small>' +
        (open ? (x.hero ? '<em class="pw-play">▶ See it</em>' : '') : '<span class="pw-lv">🔒 Lv ' + x.lv + '</span>') + '</button>';
    }).join('');
  }
  $('pw-tabs').addEventListener('click', function (e) { var b = e.target.closest('[data-pt]'); if (b) { pwTab = b.dataset.pt; renderPowers(); Sound.tap('claim'); } });
  $('powers-list').addEventListener('click', function (e) {
    var b = e.target.closest('[data-pw-hero]'); if (!b) return;
    var d = $('pw-demo'); d.hidden = false; Demo.play(d, b.dataset.pwHero); d.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); Sound.tap('claim');
  });
  $('btn-powers').addEventListener('click', function () { renderPowers(); $('modal-powers').hidden = false; Sound.tap('claim'); });
  /** What each new level brings, with icons, in a small window. */
  function showLevelUp(from, to) {
    notify('🎉', 'You reached level ' + to + '! See what opened in Heroes → Powers Book.');
    var items = [];
    for (var lv = from + 1; lv <= to; lv++) {
      var rw = L.levelRewards(lv);
      rw.modes.forEach(function (k) { items.push([MODE_ICON[k], 'New mode: ' + L.MODES[k].name, MODE_SHORT[k] || L.MODES[k].desc]); });
      rw.heroes.forEach(function (id) { var h = L.HEROES[id]; items.push([h.abIcon, 'Hero power: ' + h.abName + ' (' + h.icon + ' ' + h.name + ')', h.desc]); });
      rw.cards.forEach(function (c) { items.push([CARD_ICON[c], 'Power card: ' + L.CARDS[c].name, L.CARDS[c].desc]); });
      if (false && rw.ult) items.push(['🌩️', 'Ultimate: Thunder Gold', 'Charges one notch per round (not in Classic). When full, tap it: a safe claim pays triple']);
      rw.magic.forEach(function (k) { var g = L.MAGIC[k]; items.push([g.icon, 'Magic door: ' + g.name, g.desc]); });
      Object.keys(L.CRAFT).forEach(function (k) { if (L.CRAFT[k].lv === lv) items.push(['🔨', 'Forge: ' + L.GEAR_SETS[k].name + ' gear', 'You can now craft ' + L.GEAR_SETS[k].name + ' pieces in Heroes → Gear']); });
      Object.keys(L.CHAPTER_LEVEL).forEach(function (ch) { if (L.CHAPTER_LEVEL[ch] === lv && lv > 1) items.push([L.CHAPTERS[ch].icon, 'Castle Climb chapter ' + ch, L.CHAPTERS[ch].name + ' is open to you']); });
      ['skin', 'fall', 'dance', 'look'].forEach(function (k) { L.SHOP[k].forEach(function (x) { if (x.lv === lv) items.push([x.icon, 'In the shop: ' + x.name, 'New item on the Merchant shelves']); }); });
    }
    items.push(['💎', '+' + (to - from) * L.GEMS_PER_LEVEL + ' gems', 'Spend them on Epic, Mythic and Legendary items in the Shop']);
    $('lu-num').textContent = to;
    $('lu-title').textContent = to - from > 1 ? 'You reached level ' + to + '!' : 'Level up!';
    $('lu-list').innerHTML = items.map(function (x) { return '<li><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b><small>' + esc(x[2]) + '</small></li>'; }).join('');
    $('modal-levelup').hidden = false;
    Sound.chest(); FX.coinrain && FX.coinrain(40);
    renderKingdom(); renderProfile(); renderKeepTiles();
    if (inLobby()) net.set('rooms/' + roomCode + '/players/' + myId + '/kl', myLevel());
  }

  /** Room options cost gold once: first tap asks, second tap buys. */
  var unlockAsk = null;
  function unlockName(kind, id) { var x = kind === 'map' ? L.MAPS[id] : kind === 'event' ? L.EVENTS[id] : L.HAZARDS[id]; return x ? x.icon + ' ' + x.name : id; }
  function buyUnlock(kind, id, el) {
    var cost = L.unlockCost(kind, id), key = kind + ':' + id;
    if (profile.purse < cost) { toast('🔒 ' + unlockName(kind, id) + ' costs ' + cost + ' 🪙. You have ' + profile.purse + '. Win battles to earn more!'); Sound.tap('trap'); unlockAsk = null; return; }
    var ux = kind === 'map' ? L.MAPS[id] : kind === 'event' ? L.EVENTS[id] : L.HAZARDS[id];
    if (!confirmBuy(el, { kind: (kind === 'map' ? 'Battle hall' : kind === 'event' ? 'Battle event' : 'Hazard') + ' · yours for good', name: unlockName(kind, id), icon: ux && ux.icon,
      desc: ((ux && ux.desc) || '') + '. Once unlocked you can pick it in every room you make.', gold: cost, verb: 'Unlock' })) return;
    profile.purse -= cost;
    profile.unlocks[kind] = profile.unlocks[kind] || {};
    profile.unlocks[kind][id] = 1;
    saveProfile(); applyCosmetics(); tut('unlock');
    Sound.coins(8); FX.burstAt(el, 'gold', 30); buzz([20, 30, 20]);
    toast('🔓 Unlocked ' + unlockName(kind, id) + ' for good!');
    var path = kind === 'map' ? 'map' : kind === 'event' ? 'event' : 'hazard';
    if (kind === 'map') profile.map = id;
    net.set('rooms/' + roomCode + '/' + path, id);
    optHint = kind === 'hz' ? 'hz' : kind;
    renderOptions(room);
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
      seatIds(cur).forEach(function (id) { if (cur.players[id].left || cur.players[id].boss) delete cur.players[id]; });
      cur.bout = null; cur.tourney = null; cur.boutWinner = null; cur.raid = null; cur.duel = null; cur.preBout = null;
      cur.status = 'vote';
      cur.vote = { n: ((cur.vote && cur.vote.n) || 0) + 1, deadline: now() + VOTE_MS, ballot: makeBallot(cur).join(',') };
      // "Same mode again": the asker's vote is already in, and alone vs the computer the vote is skipped.
      var same = cur.rematchSame;
      if (same && L.MODES[same] && cur.rematch) {
        cur.vote.picks = {}; cur.vote.picks[cur.rematch] = same;
        if (humanIds(cur).length === 1) { cur.vote.result = same; cur.vote.tied = [same]; cur.vote.revealEnd = now() + 900; }
      }
      cur.rematchSame = null;
      cur.rematch = null;
      return cur;
    }).catch(function (e) { diag('host', 'startVote failed: ' + (e && e.message)); });
  }
 
  /** 9.0: modes that fit this table (player count and level). */
  function modesFor(cur) {
    var n = roomIds(cur).length;
    if (n > L.MAX_PLAYERS) return ['tourney'];
    return L.MODE_IDS.filter(function (k) {
      var m = L.MODES[k];
      if (!L.modeOpen(k, roomLv())) return false;
      if (m.tourney) return false;
      if (m.teams && n !== 4) return false;
      if (m.arena && n !== 2) return false;
      return true;
    });
  }
  /** 9.0: the vote shows a short ballot (Classic plus three others, rotating) instead of every mode. */
  function makeBallot(cur) {
    var fit = modesFor(cur);
    if (fit.length <= 4) return fit;
    var rest = fit.filter(function (k) { return k !== 'classic'; });
    var last = cur.mode;
    rest.sort(function () { return Math.random() - 0.5; });
    rest.sort(function (a, b) { return (a === last) - (b === last); });
    // The table's special mode goes on the ballot when it fits (Teams for 4, Duel Arena for 2).
    var special = rest.filter(function (k) { return L.MODES[k].teams || L.MODES[k].arena; });
    var pick = special.slice(0, 1).concat(rest.filter(function (k) { return special.indexOf(k) === -1; })).slice(0, 3);
    return (fit.indexOf('classic') !== -1 ? ['classic'] : []).concat(pick);
  }
  /** "Surprise me" votes become a random mode that fits the table. */
  function surprise(cur, picks) {
    var out = {}, fit = modesFor(cur), roll = fit[Math.floor(Math.random() * fit.length)] || 'classic';
    Object.keys(picks).forEach(function (id) { out[id] = picks[id] === 'random' ? roll : picks[id]; });
    return out;
  }
  function tallyVote() {
    var code = roomCode;
    if (!code) return;
    net.transaction('rooms/' + code, function (cur) {
      if (!cur || cur.status !== 'vote' || !cur.vote || cur.vote.result) return;
      var t = roomIds(cur).length > L.MAX_PLAYERS ? { mode: 'tourney', tied: ['tourney'] }
        : Object.keys(cur.vote.picks || {}).length ? L.tallyVotes(surprise(cur, cur.vote.picks)) : { mode: 'classic', tied: ['classic'] };
      if (t.mode === 'teams' && roomIds(cur).length !== 4) t = { mode: 'classic', tied: ['classic'] };
      if (t.mode === 'arena' && roomIds(cur).length !== 2) t = { mode: 'classic', tied: ['classic'] };
      cur.vote.result = t.mode;
      cur.vote.tied = t.tied;
      cur.vote.revealEnd = now() + (t.tied.length > 1 ? 3400 : 2200);
      return cur;
    }).catch(function (e) { diag('host', 'tally failed: ' + (e && e.message)); });
  }
 
  // A new round keeps the same hall with its fallen doors, unless too few
  // doors are left standing; then a fresh hall is built.
  function newRound(n, lead, prev, players, mode, cur) {
    mode = mode || L.MODES.classic;
    cur = cur || {};
    var t = now();
    var values, kinds, used, fresh, hall;
    var prevUsed = prev ? (typeof prev.usedNext === 'string' ? prev.usedNext : usedOf(prev)) : null;
    if (cur.duel || mode.arena) {
      // Sudden-death duel: a tiny fresh hall, one door each.
      var dh = L.duelHall();
      return { n: n, phase: 'choose', values: dh.values, kinds: dh.kinds, used: L.freshUsed(9), crown: null, chest: null, map: 'hall',
        dragon: null, ice: null, frozen: null, fresh: true, hall: ((prev && prev.hall) || 0) + 1, duel: !mode.arena || !!cur.duel, arena: !!mode.arena,
        startAt: t + lead + 1500, deadline: t + lead + 1500 + L.ROUND_MS };
    }
    if (prev && prev.duel) prevUsed = null;
    // Battle royale: the outer rings close as the rounds go by.
    if (mode.royale && prevUsed) prevUsed = L.markUsed(prevUsed, L.royaleClosed(n, prev.values.length));
    var tooFew = prevUsed && (mode.royale ? L.activeTiles(prevUsed).length < players + 2 : L.needsNewBoard(prevUsed, players));
    if (!prev || !prevUsed || tooFew || cur.newBoard) {
      cur.newBoard = null;
      var h = L.generateHall(players, null, mode.mysteries, cur.map, cur.event === 'goldmoon' ? 1 : 0);
      values = h.values; kinds = h.kinds;
      used = L.hallUsed(kinds);
      if (mode.royale) used = L.markUsed(used, L.royaleClosed(n, values.length));
      fresh = true;
      hall = ((prev && prev.hall) || 0) + 1;
      if (prev) lead += NEW_HALL_LEAD_MS;
    } else {
      values = prev.values; kinds = prev.kinds;
      used = prevUsed;
      fresh = false;
      hall = prev.hall || 1;
    }
    var storm = false;
    if (cur.wx === 'storm' && !fresh && Math.random() < 0.6) { values = L.stormShuffle(values, kinds, used); storm = true; }
    var sp = L.pickSpecials(used, kinds, null, mode.chest);
    var ev = L.pickEventDoors(cur.event, used, kinds, sp);
    var hz = hazardsOf(cur), size = values.length;
    var taken = [sp.crown, sp.chest, ev.dragon].concat(ev.ice || []);
    function spot() {
      var open = L.activeTiles(used).filter(function (i) { return (kinds || '').charAt(i) === 'n' && taken.indexOf(i) === -1; });
      if (!open.length) return null;
      var i = open[Math.floor(Math.random() * open.length)];
      taken.push(i);
      return i;
    }
    var lava = null, ghost = null, bomb = null;
    if (hz.lava) {
      var old = !fresh && prev && prev.lava ? prev.lava.filter(function (i) { return !L.isUsed(used, i); }) : [];
      lava = old.length ? L.spreadLava(old, used, size) : [spot()].filter(function (i) { return i !== null; });
      if (!lava.length) lava = null;
      else {
        taken = taken.concat(lava);
        if (lava.indexOf(sp.crown) !== -1) sp.crown = null;
        if (lava.indexOf(sp.chest) !== -1) sp.chest = null;
      }
    }
    if (hz.ghost) {
      ghost = !fresh && prev && typeof prev.ghost === 'number' ? L.moveGhost(prev.ghost, L.markUsed(used, lava || []), size) : spot();
      if (ghost !== null && (kinds || '').charAt(ghost) === 'n' && values[ghost] > 1) { values = values.slice(); values[ghost] -= 1; }
      if (ghost !== null) taken.push(ghost);
    }
    if (hz.bomb) bomb = spot();
    // Magic doors: not in Classic; which ones depends on the host's level.
    var magic = null, chainPair = null;
    if (!mode.noPowers && cur.players && !allHook) {   // (the all-open test hook keeps boards predictable)
      var mk = L.magicOpen(klOf(cur.players[cur.hostId], cur)).sort(function () { return Math.random() - 0.5; }).slice(0, 2);
      mk.forEach(function (k) {
        var a = spot();
        if (a === null) return;
        if (k === 'chain') {
          var nb = L.gridNeighbors(a, size).filter(function (j) { return !L.isUsed(used, j) && (kinds || '').charAt(j) === 'n' && taken.indexOf(j) === -1; });
          if (!nb.length) return;
          var b2 = nb[Math.floor(Math.random() * nb.length)];
          taken.push(b2);
          magic = magic || {}; magic[a] = 'chain'; magic[b2] = 'chain'; chainPair = [a, b2];
        } else { magic = magic || {}; magic[a] = k; }
      });
    }
    var flags = null;
    if (mode.ctf) flags = L.placeFlags(activeIds(cur), L.markUsed(used, lava || []), kinds, taken);
    var ms = mode.roundMs || L.ROUND_MS;
    var king = mode.escort ? L.kingStep(fresh || !prev ? null : prev.king, L.markUsed(used, lava || []), values.length, [sp.chest]) : null;
    return {
      king: typeof king === 'number' ? king : null,
      lava: lava, ghost: ghost, bomb: bomb, flags: flags, magic: magic, chainPair: chainPair, ms: ms !== L.ROUND_MS ? ms : null,
      n: n, phase: 'choose', values: values, kinds: kinds, used: used, crown: sp.crown, chest: sp.chest,
      wx: cur.wx || null, fog: cur.wx === 'fog' || mode.fog ? L.fogDoors(used) : null, storm: storm || null,
      map: fresh ? (L.MAPS[cur.map] ? cur.map : 'hall') : (prev.map || 'hall'), dragon: ev.dragon, ice: ev.ice, frozen: null,
      fresh: fresh, hall: hall, startAt: t + lead, deadline: t + lead + ms
    };
  }
 
  /** Which hazards are on for this match: { bomb, lava, ghost }. */
  function hazardsOf(cur) {
    var h = cur && cur.hz, out = {};
    if (!h) return out;
    if (h === 'all') L.HAZARD_IDS.forEach(function (k) { out[k] = true; });
    else if (L.HAZARDS[h]) out[h] = true;
    return out;
  }

  function startMatch(modeId, nextGame) {
    var code = roomCode;
    if (!code) return;
    net.remove('moves/' + code).then(function () {
      return net.transaction('rooms/' + code, function (cur) {
        if (!cur || !cur.players) return;
        var climb = modeId === 'climb' && typeof cur.campaign === 'number' && (cur.status === 'lobby' || (cur.status === 'over' && cur.rematch));
        if (!climb && (nextGame ? !(cur.status === 'over' && cur.interlude) : !(cur.status === 'vote' && cur.vote && cur.vote.result === modeId))) return;
        var mode = L.MODES[modeId] || L.MODES.classic;
        // A boss from an earlier raid goes home.
        Object.keys(cur.players).forEach(function (id) { if (cur.players[id].boss) delete cur.players[id]; });
        if (mode.raid && roomIds(cur).length > 4) mode = L.MODES.classic;
        if (mode.raid) {
          var bs = mode.siege ? L.SIEGE_CASTLE : L.RAID_BOSSES[Math.floor(Math.random() * L.RAID_BOSSES.length)];
          cur.players.boss = { name: bs.name, bot: true, boss: true, ready: true, online: true, seat: 99, joinedAt: now(),
            hero: 'knight', level: 'hard', style: 'topTrap', color: null, crest: bs.crest, title: 'Raid Boss', icon: bs.icon };
        }
        cur.duel = null; cur.preBout = null; cur.caps = null; cur.out = null; cur.escorts = null; cur.hits = null; cur.rage = null; cur.phase = 0; cur.newBoard = null; cur.ultm = null;
        if (typeof cur.campaign === 'number' && L.CAMPAIGN[cur.campaign].phases) cur.map = L.CAMPAIGN[cur.campaign].phases[0].map; cur.chill = null;
        cur.hz = cur.hazard === 'random' ? L.HAZARD_IDS[Math.floor(Math.random() * L.HAZARD_IDS.length)] : (L.HAZARDS[cur.hazard] || cur.hazard === 'all' ? cur.hazard : null);
        cur.wx = null;   // weather was retired in 7.2
        if (mode.tourney) {
          if (!nextGame || !cur.tourney) seedTourney(cur);
          var nb = runBracket(cur);
          if (!nb) return;
          cur.bout = nb.a + ',' + nb.b;
          cur.tourney.cur = nb.idx;
        } else cur.bout = null;
        var ids = activeIds(cur);
        if (ids.length < 2) return;
        if (mode.teams && ids.length !== 4) mode = L.MODES.classic;
        if (mode.arena && ids.length !== 2) mode = L.MODES.classic;
        cur.teams = mode.teams ? L.makeTeams(ids) : null;
        cur.raid = null;
        if (mode.raid) {
          cur.teams = {};
          ids.forEach(function (id) { cur.teams[id] = cur.players[id].boss ? 'B' : 'A'; });
          cur.raid = { hp: L.raidHP(ids.length - 1) + (mode.siege ? 10 : 0), target: mode.target, boss: 'boss', siege: !!mode.siege };
        }
        cur.winTeam = null; cur.teamchat = null; cur.rematch = null;
        cur.status = 'playing';
        cur.mode = mode.id;
        cur.matchId = now();
        cur.scores = {}; cur.stats = {}; cur.streaks = {}; cur.cards = {};
        ids.forEach(function (id) { cur.scores[id] = cur.headStart && cur.players[id].bot ? cur.headStart : 0; cur.stats[id] = blankStats(); cur.streaks[id] = 0; });
        if (mode.bestOf) {
          if (!nextGame || !cur.series) cur.series = { wins: {}, game: 1 };
          else cur.series.game = (cur.series.game || 1) + 1;
        } else cur.series = null;
        cur.round = newRound(1, START_COUNTDOWN_MS, null, ids.length, mode, cur);
        cur.abil = null; cur.abilN = null; cur.cardSpent = null;
        cur.chron = null;
        cur.winner = null; cur.rematch = null; cur.interlude = null; cur.nextAt = null; cur.final = null;
        return cur;
      });
    }).catch(function (e) { diag('host', 'startMatch failed: ' + (e && e.message)); });
  }
 
  // ------------------------------------------------------------ tournament
  /** Fill the bracket to 4 or 8 with computer knights and shuffle the seeds. */
  function seedTourney(cur) {
    var ids = roomIds(cur);
    var size = ids.length > 4 ? 8 : 4;
    var t = now();
    while (ids.length < size) {
      var taken = Object.keys(cur.players).map(function (id) { return cur.players[id].seat; });
      var seat = 0;
      while (taken.indexOf(seat) !== -1) seat++;
      var bid = 'bot' + Math.random().toString(36).slice(2, 7);
      cur.players[bid] = botRecord(cur.players, seat, t);
      ids.push(bid);
    }
    for (var i = ids.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = ids[i]; ids[i] = ids[j]; ids[j] = x; }
    cur.tourney = { slots: ids.join(','), wins: '', sc: {}, sim: {}, bets: {}, t0: t };
  }
  function tSlots(cur) { return cur.tourney ? String(cur.tourney.slots).split(',') : []; }
  /** Winners by match number (9.0: a list with gaps, since bouts of one round run side by side). */
  function tWins(cur) { return cur.tourney && cur.tourney.wins ? String(cur.tourney.wins).split(',') : []; }
  function tSave(cur, wins) { var a = []; for (var i = 0; i < wins.length; i++) a.push(wins[i] || ''); cur.tourney.wins = a.join(','); }
  function botOnly(cur, m) {
    return [m.a, m.b].every(function (id) { var p = cur.players[id]; return !p || p.bot || p.left; });
  }
  function readyBouts(slots, wins) {
    var out = [];
    L.bracket(slots, wins).forEach(function (rd, r) { rd.forEach(function (m) { if (m.a && m.b && !m.w) out.push({ m: m, r: r }); }); });
    return out;
  }
  /** Settle a computer-only bout: a running one keeps the winner it was given. */
  function settleBot(cur, wins, x) {
    var t = cur.tourney, sm = t.sim && t.sim[x.m.idx];
    var w = sm ? sm.w : (Math.random() < 0.5 ? x.m.a : x.m.b);
    var lo = sm ? sm.l : 4 + Math.floor(Math.random() * 9);
    wins[x.m.idx] = w;
    t.sc = t.sc || {};
    t.sc[x.m.idx] = w === x.m.a ? L.MODES.tourney.target + ':' + lo : lo + ':' + L.MODES.tourney.target;
    if (t.sim) delete t.sim[x.m.idx];
  }
  /** Bouts between two computer knights run beside the human bouts of their round and finish
   *  when no human bout of that round is left; then the next bout with a human in it is returned. */
  function runBracket(cur, doneRound) {
    var slots = tSlots(cur), wins = tWins(cur), t = cur.tourney;
    t.sim = t.sim || {}; t.sc = t.sc || {};
    for (;;) {
      var ready = readyBouts(slots, wins);
      if (!ready.length) { tSave(cur, wins); return null; }
      var changed = false;
      ready.forEach(function (x) {
        var pa = cur.players[x.m.a], pb = cur.players[x.m.b];
        var aGone = !pa || pa.left, bGone = !pb || pb.left;
        if (aGone || bGone) { wins[x.m.idx] = aGone ? x.m.b : x.m.a; t.sc[x.m.idx] = 'wo'; delete t.sim[x.m.idx]; changed = true; }
      });
      if (changed) continue;
      var human = ready.filter(function (x) { return !botOnly(cur, x.m); });
      // Computer bouts finish once their round has no human bout left (or right away when only computers remain).
      ready.forEach(function (x) {
        if (!botOnly(cur, x.m)) return;
        var busy = human.some(function (h) { return h.r <= x.r; });
        if (!busy || (typeof doneRound === 'number' && x.r <= doneRound && !human.some(function (h) { return h.r === x.r; }))) { settleBot(cur, wins, x); changed = true; }
      });
      if (changed) continue;
      if (!human.length) { tSave(cur, wins); return null; }
      var pick = human[0];
      ready.forEach(function (x) {
        if (botOnly(cur, x.m) && !t.sim[x.m.idx]) t.sim[x.m.idx] = { w: Math.random() < 0.5 ? x.m.a : x.m.b, l: 4 + Math.floor(Math.random() * 9), t0: now() };
      });
      tSave(cur, wins);
      return { a: pick.m.a, b: pick.m.b, idx: pick.m.idx, round: pick.r, rounds: L.bracket(slots, wins).length };
    }
  }
  /** Which round of the bracket a match number is in. */
  function tRoundOf(slots, idx) {
    var rs = L.bracket(slots, []);
    for (var r = 0; r < rs.length; r++) for (var k = 0; k < rs[r].length; k++) if (rs[r][k].idx === idx) return r;
    return 0;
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
        var heroes = {}, pre = {};
        ids.forEach(function (id) { heroes[id] = powerOn(cur, id) ? cur.players[id].hero : null; pre[id] = (cur.scores && cur.scores[id]) || 0; });
        cur.abil = cur.abil || {};
        moves = moves || {};
        // Rain: wet doors are slippery.
        var slips = {};
        if (cur.round.wx === 'rain' && !cur.round.duel) {
          var blockedNow = L.blockedDoors(cur.round);
          ids.forEach(function (id) {
            var mv = moves[id];
            if (!mv || typeof mv.claim !== 'number') return;
            var to = L.slipClaim(mv.claim, used, cur.round.values.length, blockedNow);
            if (to !== mv.claim && to !== mv.trap && to !== mv.trap2) { slips[id] = mv.claim; moves[id] = Object.assign({}, mv, { claim: to }); }
          });
        }
        // Hardcore: knights who are out make no moves.
        if (cur.out) ids.forEach(function (id) { if (cur.out[id]) moves[id] = null; });
        // Talents, card upgrades and ultimates.
        var every = {}, mighty = {}, cardUp = {}, ult = {};
        cur.ultm = cur.ultm || {};
        ids.forEach(function (id) {
          var p = cur.players[id], tal = String(p.tal || '');
          // 8.21: talents and card upgrades were retired; heroes carry the fun now.
          var ultOk = false;   // 8.20: one power per match, so the ultimate is retired
          if (ultOk && (p.bot || (moves[id] && moves[id].ult))) ult[id] = 1;
        });
        // Frostbite: knights who claimed it last round sit this one out.
        if (cur.chill) ids.forEach(function (id) { if (cur.chill[id] === n) moves[id] = null; });
        // The raid boss always holds a Double Trap.
        if (cur.raid && cur.players.boss) cur.cards.boss = 'double';
        var out = L.resolveRound(cur.round, ids, moves, {
          streaks: cur.streaks, cards: cur.cards, penalty: mode.penalty, heroes: heroes, abil: cur.abil, scores: pre, teams: cur.teams || null,
          every: every, mighty: mighty, cardUp: cardUp, ult: ult
        });
        // 8.20: a hero power works once per match (twice with the Second Wind talent).
        cur.abilN = cur.abilN || {};
        ids.forEach(function (id) {
          if (!out.perPlayer[id].ab) return;
          cur.abilN[id] = (cur.abilN[id] || 0) + 1;
          if (cur.abilN[id] >= (every[id] ? 2 : 1)) cur.abil[id] = n;
        });
        if (!mode.noPowers) ids.forEach(function (id) { cur.ultm[id] = ult[id] ? 0 : Math.min(L.ULT_CHARGE, (cur.ultm[id] || 0) + 1); });
        if (mode.hardcore) {
          cur.out = cur.out || {};
          cur.hits = cur.hits || {};
          ids.forEach(function (id) {
            if (out.perPlayer[id].outcome !== 'trapped' || out.perPlayer[id].transmuted) return;
            cur.hits[id] = (cur.hits[id] || 0) + 1;
            if (cur.hits[id] >= heartsOf(cur, id)) { cur.out[id] = 1; out.perPlayer[id].knockedOut = true; }
            else out.perPlayer[id].heartLost = true;
          });
          var cfl = typeof cur.campaign === 'number' ? L.CAMPAIGN[cur.campaign] : null;
          if (cfl && mode.hearts) {
            var mainBoss = ids.filter(function (id) { return cur.players[id].bot && !cur.players[id].minion; })[0];
            var bh = mainBoss ? cur.hits[mainBoss] || 0 : 0;
            // Rage: a boss down to its last heart sets two traps every round.
            cur.rage = cur.rage || {};
            ids.forEach(function (id) { var pl = cur.players[id]; if (pl.bot && !pl.minion && !cur.out[id] && (cur.hits[id] || 0) >= heartsOf(cur, id) - 1 && heartsOf(cur, id) > 1) cur.rage[id] = 1; });
            // Phases: the final bosses move the fight to a new board.
            if (cfl.phases) {
              var ph = L.bossPhase(cfl, bh);
              if (ph !== (cur.phase || 0)) { cur.phase = ph; cur.map = cfl.phases[ph].map; cur.newBoard = 1; }
            }
          }
        }
        if (mode.escort) {
          cur.escorts = cur.escorts || {};
          ids.forEach(function (id) { if (out.perPlayer[id].escort) cur.escorts[id] = (cur.escorts[id] || 0) + 1; });
        }
        if (mode.ctf) {
          cur.caps = cur.caps || {};
          ids.forEach(function (id) { if (out.perPlayer[id].flag) cur.caps[id] = (cur.caps[id] || 0) + 1; });
        }
        learn(cur, out.perPlayer);
        cur.scores = cur.scores || {};
        cur.stats = cur.stats || {};
        if (mode.reverse) ids.forEach(function (id) { var p0 = out.perPlayer[id]; if (p0) { p0.delta = L.reverseDelta(p0); p0.low = 1; } });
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
          if (p.slay) st.slay = (st.slay || 0) + 1;
          if (p.stole) st.stole = (st.stole || 0) + p.stole;
          cur.streaks[id] = p.outcome === 'claim' ? p.streak : 0;
          st.best = Math.max(st.best || 0, cur.streaks[id]);
          cur.stats[id] = st;
        });
        // Trickster door swaps gold with the leader; Frostbite makes you sit out next round.
        cur.chill = null;
        ids.forEach(function (id) {
          var p = out.perPlayer[id];
          if (p.swapWith && !cur.raid && !cur.teams && cur.scores[p.swapWith] > cur.scores[id]) {
            var mine = cur.scores[id]; cur.scores[id] = cur.scores[p.swapWith]; cur.scores[p.swapWith] = mine;
          }
          if (p.chilled) { cur.chill = cur.chill || {}; cur.chill[id] = n + 1; }
        });
        // Computer knights get cross when trapped, and sometimes throw a tomato back.
        ids.forEach(function (id) {
          var p = out.perPlayer[id];
          if (!cur.players[id].bot || p.outcome !== 'trapped' || !p.trappedBy || !p.trappedBy.length || Math.random() > 0.4) return;
          cur.throws = cur.throws || {};
          cur.throws[id] = { s: [0, 1, 3][Math.floor(Math.random() * 3)], to: p.trappedBy[0], t: now() + 1800 };
        });
        var allowCards = {};
        // 8.20: a hero with a power never draws cards; others may draw one every 4th round until they use one.
        ids.forEach(function (id) { allowCards[id] = mode.noPowers || powerOn(cur, id) ? [] : L.cardsOpen(klOf(cur.players[id], cur)); });
        cur.cardSpent = cur.cardSpent || {};
        cur.cards = L.nextCards(cur.cards, out.perPlayer, ids, n, null, L.CARD_EVERY, allowCards, cur.cardSpent);
        cur.chron = cur.chron || {};
        cur.chron['r' + n] = {};
        ids.forEach(function (id) { cur.chron['r' + n][id] = cur.scores[id]; });
        Object.keys(slips).forEach(function (id) { if (out.perPlayer[id]) out.perPlayer[id].slip = slips[id]; });
        cur.round.phase = 'reveal';
        cur.round.result = out.perPlayer;
        cur.round.clashes = out.clashes.length ? out.clashes : null;
        cur.round.fallen = out.fallen.length ? out.fallen : null;
        cur.round.usedNext = L.markUsed(used, out.fallen);
        cur.round.revealEnd = now() + L.REVEAL_MS;
        var sc = {};
        ids.forEach(function (id) { sc[id] = cur.scores[id]; });
        if (cur.round.duel) {
          // Sudden death: the best haul this round wins; another tie means another duel.
          cur.winner = L.duelWinner(out.perPlayer, ids);
          if (cur.winner) { cur.duel = null; cur.round.duelWon = cur.winner; cur.bout = cur.preBout || null; cur.preBout = null; }
        } else if (cur.raid) {
          cur.winTeam = L.raidWinner(sc, cur.teams, cur.raid.hp, cur.raid.target);
          var heroes2 = ids.filter(function (id) { return cur.teams[id] === 'A'; });
          heroes2.sort(function (a, b) { return (sc[b] || 0) - (sc[a] || 0); });
          cur.winner = cur.winTeam === 'A' ? heroes2[0] : cur.winTeam === 'B' ? 'boss' : null;
        } else if (cur.teams) {
          cur.winTeam = L.checkWinner(L.teamScores(sc, cur.teams), mode.target) || null;
          var mates = ids.filter(function (id) { return cur.teams[id] === cur.winTeam; });
          mates.sort(function (a, b) { return (sc[b] || 0) - (sc[a] || 0); });
          cur.winner = cur.winTeam ? mates[0] : null;
        } else {
          cur.winner = mode.reverse ? L.reverseWinner(sc, n, mode.rounds) : L.checkWinner(sc, mode.target) || null;
          if (mode.ctf && cur.caps) cur.winner = L.flagWinner(cur.caps, sc) || cur.winner;
          if (mode.escort && cur.escorts && !cur.winner) {
            var kw = ids.filter(function (id) { return (cur.escorts[id] || 0) >= L.KING_WINS; });
            kw.sort(function (a, b) { return (sc[b] || 0) - (sc[a] || 0); });
            if (kw.length) cur.winner = kw[0];
          }
          if (mode.hardcore && mode.hearts && cur.out && !cur.winner) {
            // Boss battle: you win when every boss is knocked out, and lose when you are.
            var aliveH = ids.filter(function (id) { return !cur.out[id] && !cur.players[id].bot; });
            var aliveB = ids.filter(function (id) { return !cur.out[id] && cur.players[id].bot && !cur.players[id].minion; });
            var pickBest = function (l) { l = l.length ? l : ids.slice(); l.sort(function (a, b) { return (sc[b] || 0) - (sc[a] || 0); }); return l[0]; };
            if (!aliveH.length) cur.winner = pickBest(aliveB);
            else if (!aliveB.length) cur.winner = pickBest(aliveH);
          } else if (mode.hardcore && cur.out && !cur.winner) {
            var alive = ids.filter(function (id) { return !cur.out[id]; });
            var pool = alive.length ? alive : ids;
            if (alive.length <= 1) {
              pool.sort(function (a, b) { return (sc[b] || 0) - (sc[a] || 0); });
              cur.winner = pool[0];
            }
          }
          var tied = !cur.winner && L.tiedLeaders(sc, mode.target);
          if (mode.royale && !cur.winner && !tied) {
            // The board is nearly closed: the richest knight wins (a tie goes to a duel).
            var rs = cur.round.values.length;
            if (rs - L.royaleClosed(n + 1, rs).length < ids.length + 1) {
              var top = Math.max.apply(null, ids.map(function (id) { return sc[id] || 0; }));
              var best = ids.filter(function (id) { return (sc[id] || 0) === top; });
              if (best.length === 1) cur.winner = best[0];
              else tied = best;
            }
          }
          if (tied) { cur.duel = tied.join(','); cur.round.duelNext = cur.duel; }
        }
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
      if (cur.round.hold) return;          // paused from the pause menu
      var mode = modeOf(cur);
      if (cur.winner && cur.tourney && mode.tourney) {
        cur.status = 'over';
        cur.endedAt = now();
        var w = tWins(cur), bi = typeof cur.tourney.cur === 'number' ? cur.tourney.cur : w.length;
        var bm = L.bracket(tSlots(cur), w).reduce(function (a, rd) { return a.concat(rd); }, []).filter(function (m) { return m.idx === bi; })[0];
        w[bi] = cur.winner; tSave(cur, w);
        cur.tourney.sc = cur.tourney.sc || {};
        if (bm) cur.tourney.sc[bi] = ((cur.scores && cur.scores[bm.a]) || 0) + ':' + ((cur.scores && cur.scores[bm.b]) || 0);
        cur.tourney.last = bi;
        cur.boutWinner = cur.winner;
        if (runBracket(cur, tRoundOf(tSlots(cur), bi))) { cur.interlude = true; cur.nextAt = now() + NEXT_GAME_MS + 6000; return cur; }
        cur.final = true;
        cur.winner = L.champion(tSlots(cur), tWins(cur));
        cur.wins = cur.wins || {};
        cur.wins[cur.winner] = (cur.wins[cur.winner] || 0) + 1;
        return cur;
      }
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
      if (cur.duel && !cur.round.duel) { cur.preBout = cur.bout || null; cur.bout = cur.duel; }
      cur.round = newRound(n + 1, cur.round.phase === 'paused' ? START_COUNTDOWN_MS : ROUND_GAP_MS, cur.round, activeIds(cur).length, mode, cur);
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
    $('code-card').hidden = solo && typeof r.campaign !== 'number';
    $('lobby-title').textContent = typeof r.campaign === 'number' ? 'Castle Climb' : solo ? 'Battle vs Computer' : 'Battle with friends';
    document.body.classList.toggle('solo-lobby', solo);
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
      var kick = p.bot && isHost ? '<button class="kick" data-kick="' + esc(id) + '" aria-label="Remove ' + esc(p.name) + '">✕</button>'
        : !p.bot && !mine && p.fc && !isFriend(p.fc) ? '<button class="kick addf" data-addf="' + esc(p.fc) + '" data-name="' + esc(p.name) + '" aria-label="Add ' + esc(p.name) + ' as a friend">＋</button>' : '';
      return '<li class="' + (mine ? 'me' : 'opp') + '"><span class="avatar">' + shieldSVG(lk[id].hex, lk[id].crest, '', lk[id]) + '</span>' +
        '<span class="pname">' + esc(p.name) + (mine ? ' (you)' : '') + (id === r.hostId ? ' ♛' : '') +
        '<small>' + esc(p.title || 'Squire') + (L.HEROES[p.hero] ? ' · ' + skinIc(p.sk) + '<i class="hero-ic' + (p.hl ? ' look-' + p.hl : '') + '">' + L.HEROES[p.hero].icon + '</i> ' + L.HEROES[p.hero].name + (p.lv ? ' Lv ' + p.lv : '') : '') + '</small></span>' + (L.HEROES[p.hero] ? '<span class="lob-hero' + (p.hl ? ' look-' + p.hl : '') + '" style="--d:' + (ids.indexOf(id) * 0.37) + 's"><i data-h="' + p.hero + '">' + ic(L.HEROES[p.hero].icon) + '</i></span>' : '') + tag + kick + '</li>';
    }).join('') + (ids.length < 2 ? '<li class="empty">Waiting for a challenger…</li>' : '');
    els.seatCount.textContent = ids.length + '/' + L.ROOM_MAX;
    els.addBot.hidden = !isHost || ids.length >= L.ROOM_MAX;
    renderBotLevel(r);
    renderOptions(r);
    $('btn-invite').hidden = solo || net !== mainNet;
    updatePresence();
    var floor = typeof r.campaign === 'number' ? L.CAMPAIGN[r.campaign] : null;
    document.body.classList.toggle('climbing', !!floor);
    if (floor) {
      $('code-label').textContent = 'Castle Climb · Floor ' + floor.id + ' of ' + L.CAMPAIGN.length;
      els.lobbyCode.textContent = floor.icon + ' ' + floor.name;
      els.addBot.hidden = true;
      $('bot-level').hidden = true;
    }
 
    var me = r.players[myId];
    var w = Object.keys(r.watchers || {}).map(function (id) { return r.watchers[id].name; });
    $('lobby-watchers').textContent = w.length ? '👁 Watching: ' + w.join(', ') : '';
    if (!me) {
      els.ready.textContent = ids.length < L.ROOM_MAX ? 'Take a seat' : 'Table is full';
      els.ready.disabled = ids.length >= L.ROOM_MAX;
      els.ready.classList.remove('is-ready');
      els.lobbyHint.textContent = 'You are watching. Take a seat to join the next battle.';
      els.lobbyCrowns.textContent = crownsLine(r);
      return;
    }
    els.ready.disabled = false;
    els.ready.textContent = floor ? '⚔ Fight!' : me.ready ? 'Ready ✓ (tap to cancel)' : "I'm Ready";
    els.ready.classList.toggle('is-ready', !!me.ready);
    if (floor) {
      els.lobbyHint.textContent = '“' + floor.story + '” First to ' + floor.target + ' gold.';
      els.lobbyCrowns.textContent = '';
      return;
    }
 
    var humans = humanIds(r);
    var waiting = humans.filter(function (id) { return id !== myId && !r.players[id].ready; });
    var hint;
    if (ids.length < 2) hint = solo ? 'Add a computer knight to begin.' : 'Share the invite link, or add a computer knight.';
    else if (humans.some(function (id) { return !r.players[id].online; })) hint = 'Someone went offline…';
    else if (me.ready && !waiting.length) hint = 'All ready. To the vote!';
    else if (me.ready) hint = 'Waiting for ' + waiting.map(function (id) { return playerName(r, id); }).join(', ') + '…';
    else hint = 'Tap Ready when you’re set. Up to 4 knights per battle, or up to 8 for a Tournament.';
    if (ids.length > L.MAX_PLAYERS) hint = '🏆 ' + ids.length + ' knights: this will be a Tournament! ' + hint.replace(/Tap Ready.*$/, 'Tap Ready.');
    if (friendRoom(r)) hint = '🔓 Friends battle: every mode, hall and hero power is open here. ' + hint;
    els.lobbyHint.textContent = hint;
    els.lobbyCrowns.textContent = crownsLine(r);
  }
 
  els.ready.addEventListener('click', function () {
    if (!room || !roomCode) return;
    var me = room.players[myId];
    if (!me) { takeSeat(); return; }
    net.set('rooms/' + roomCode + '/players/' + myId + '/ready', !me.ready);
    Sound.tap(me.ready ? 'trap' : 'claim');
  });
 
  function takeSeat() {
    var code = roomCode, name = (room.watchers && room.watchers[myId] && room.watchers[myId].name) || getName() || 'Knight';
    net.transaction('rooms/' + code + '/players', function (ps) {
      ps = ps || {};
      var ids = Object.keys(ps);
      if (ids.length >= L.ROOM_MAX || ps[myId]) return;
      var taken = ids.map(function (id) { return ps[id].seat; });
      var seat = 0;
      while (taken.indexOf(seat) !== -1) seat++;
      ps[myId] = myPlayerRecord(name, seat, now());
      return ps;
    }).then(function (res) {
      if (!res.committed) { toast('No seat free.'); return; }
      net.cancelOnDisconnect('rooms/' + code + '/watchers/' + myId);
      net.remove('rooms/' + code + '/watchers/' + myId);
      net.onDisconnectSet('rooms/' + code + '/players/' + myId + '/online', false);
      Sound.tap('claim');
    });
  }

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
      var ballot = v.ballot ? String(v.ballot).split(',') : L.MODE_IDS.slice(0, 4);
      els.modeGrid.innerHTML = L.MODE_IDS.map(function (k, i) {
        var m = L.MODES[k];
        var open = L.modeOpen(k, roomLv());
        var bi = ballot.indexOf(k);
        return '<button class="mode-card' + (open ? '' : ' locked') + (bi !== -1 ? ' feat' : '') + '" data-mode="' + k + '" style="--i:' + (bi !== -1 ? bi : i) + ';order:' + (bi !== -1 ? bi : 10 + i) + '"><span class="mc-icon">' + (open ? MODE_ICON[k] : '🔒') + '</span>' +
          '<b>' + m.name + '</b><small>' + (open ? esc((MODE_HOW[k] && bi !== -1 ? MODE_HOW[k].goal : MODE_SHORT[k]) || m.desc) : 'Level ' + L.MODE_LEVEL[k]) + '</small><span class="voters"></span>' +
          '<span class="mc-how" data-guide="' + k + '" role="button" aria-label="How ' + esc(m.name) + ' plays">?</span></button>';
      }).join('') +
        '<button class="mode-card feat surprise" data-mode="random" style="--i:4;order:4"><span class="mc-icon">🎲</span><b>Surprise me</b><small>A random mode</small><span class="voters"></span></button>' +
        '<button class="mode-more" id="mode-more" style="order:5">📜 All ' + L.MODE_IDS.length + ' modes</button>';
      // Tests (?all=1) start with every mode showing.
      els.modeGrid.classList.toggle('all', !!allHook || document.body.classList.contains('test-hook'));
      Sound.hall();
    }
    var picks = v.picks || {};
    var lk = looks(r);
    var cards = els.modeGrid.children;
    for (var i = 0; i < cards.length; i++) {
      var k = cards[i].dataset.mode;
      if (!k) continue;
      var who = activeIds(r).filter(function (id) { return picks[id] === k; });
      cards[i].classList.toggle('mine', picks[myId] === k);
      cards[i].querySelector('.voters').innerHTML = who.map(function (id) {
        return '<i style="background:' + lk[id].hex + '">' + esc(shortName(r, id).charAt(0)) + '</i>';
      }).join('');
      var big = roomIds(r).length > L.MAX_PLAYERS;
      var off = (big && k !== 'tourney') || (k === 'teams' && roomIds(r).length !== 4) || (k === 'arena' && roomIds(r).length !== 2) || (k === 'tourney' && !big) || (k === 'random' && big);
      cards[i].classList.toggle('off', off);
      cards[i].disabled = !!v.result || off || isWatcher(r);
    }
    var humans = humanIds(r);
    var left = humans.filter(function (id) { return !picks[id]; }).length;
    els.voteSub.textContent = roomIds(r).length > L.MAX_PLAYERS && !v.result ? 'More than 4 knights: to the Tournament!'
      : v.result ? 'The votes are counted!'
      : left ? (picks[myId] ? 'Waiting for ' + left + ' more vote' + (left > 1 ? 's' : '') + '…' : 'Pick one. Most votes wins.')
      : 'All votes are in!';
  }
  els.modeGrid.addEventListener('click', function (e) {
    if (e.target.closest('#mode-more')) { var all = els.modeGrid.classList.toggle('all'); $('mode-more').textContent = all ? '▲ Fewer modes' : '📜 All ' + L.MODE_IDS.length + ' modes'; Sound.tap('claim'); return; }
    var hw = e.target.closest('[data-guide]');
    if (hw) { e.stopPropagation(); Guide.show(hw.dataset.guide); return; }
    var b = e.target.closest('.mode-card');
    if (!b || !room || room.status !== 'vote' || (room.vote && room.vote.result)) return;
    if (b.classList.contains('locked')) {
      toast('🔒 ' + L.MODES[b.dataset.mode].name + ' opens at level ' + L.MODE_LEVEL[b.dataset.mode] + '. You’re level ' + myLevel() + '. Play battles to level up!');
      Sound.tap('trap'); return;
    }
    net.set('rooms/' + roomCode + '/vote/picks/' + myId, b.dataset.mode);
    Sound.tap('claim');
    FX.burstAt(b, 'spark', 12);
    buzz(10);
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
        '<span class="hatch"></span><span class="mate-ring"></span>' +
      '</span><span class="rib rib-me"></span><span class="rib rib-mate"></span><span class="marks"></span></button>';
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
      var blk = kinds.charAt(i) === 'w' ? ' wall' : kinds.charAt(i) === 'x' ? ' water' : '';
      var map = L.MAPS[rd.map] || L.MAPS.hall;
      t.className = 'tile' + (blk || (gone ? ' fallen' : '')) + (map.bridges.indexOf(i) !== -1 ? ' bridge' : '') +
        (!gone && i === rd.crown ? ' crown' : '') + (!gone && i === rd.king ? ' king' : '') +
        (!gone && i === rd.chest ? ' chest' : '') + (!gone && mystery ? ' mystery' : '');
      t.setAttribute('data-v', i === rd.chest ? 10 : v);
      t.disabled = gone;
      var foggy = !gone && rd.fog && rd.fog.indexOf(i) !== -1 && rd.phase === 'choose' && i !== rd.chest;
      t.querySelector('.coin').textContent = foggy ? '' : mystery ? '?' : i === rd.chest ? '10' : v;
      if (foggy) t.className += ' fogged';
      t.querySelector('.x2').textContent = i === rd.crown ? '×2' : '';
      if (blk) { t.querySelector('.coin').textContent = ''; t.querySelector('.x2').textContent = ''; }
      t.setAttribute('aria-label', blk ? (blk === ' wall' ? 'Stone pillar' : 'Moat') : gone ? 'Fallen door' : mystery ? 'Mystery door' : 'Door worth ' + shown + ' gold' +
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
      var c = sel.claim === i || sel.claim2 === i, tr = sel.trap === i || sel.trap2 === i;
      if (tiles[i].classList.contains('my-claim') !== c) tiles[i].classList.toggle('my-claim', c);
      if (tiles[i].classList.contains('my-trap') !== tr) tiles[i].classList.toggle('my-trap', tr);
    }
    var rd = room && room.round;
    var sv = sel.claim === null || !rd ? null : L.shownValue(rd, sel.claim);
    els.modeClaimVal.textContent = sel.claim === null ? '—' : sv === null ? '?' : sv;
    els.modeTrapVal.textContent = sel.trap === null ? '—' : sel.trap2 !== null ? '✓✓' : '✓';
    renderCards();
    renderAbility();
    setMode(mode);
    coachPick();
    if (mateSub && mateSub.key) paintMate();
  }
 
  // First-game tips: a small bubble above the board for the first rounds.
  function coach(text) {
    var c = $('coach');
    if (profile.coached || !text) { c.hidden = true; return; }
    if (c.dataset.t !== text) { c.dataset.t = text; c.querySelector('span').textContent = text; c.style.animation = 'none'; void c.offsetWidth; c.style.animation = ''; }
    c.hidden = false;
  }
  function coachPick() {
    if (room && room.round && room.status === 'playing') paintLockIn(room, room.round, modeOf(room));
    if (profile.coached) { $('coach').hidden = true; return; }
    if (!room || !room.round || room.round.phase !== 'choose') return;
    if (sel.claim === null) coach('👆 Tap a door to CLAIM its gold');
    else if (sel.trap === null) coach('💀 Now tap another door to TRAP it. A rival who claims it loses gold!');
    else if (myCards(room).length && !sel.card) coach('🃏 You have a power-up card! Tap it below to use it this round.');
    else if (room.round.n >= 2 && L.abilityReady(room.abil && room.abil[myId], room.round.n) && !sel.ab && isLesson(room)) coach('✨ Your hero power is ready: tap the button at the bottom left.');
    else if (room.round.n >= 3 && isLesson(room) && !profile.train.sticker) coach('😀 Tap the smiley to throw a tomato at Old Sir Tutor!');
    else coach('✓ All set! Change your mind until the sand runs out.');
  }
  function isLesson(r) { return !!(r && r.solo && r.players && Object.keys(r.players).some(function (id) { return r.players[id].name === 'Old Sir Tutor'; })); }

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
        els.status.textContent = 'Set! Change your mind until the sand runs out';
      } else if (needTrap2 && m === 'trap') {
        els.status.textContent = 'Double Trap: set your second trap';
      } else {
        els.status.textContent = m === 'claim' ? 'Tap a door to CLAIM' : 'Tap another door to TRAP (or hold any door)';
      }
    }
  }
 
  els.modeClaim.addEventListener('click', function () { setMode('claim'); Sound.tap('claim'); });
  els.modeTrap.addEventListener('click', function () { setMode('trap'); Sound.tap('trap'); });
 
  function isLocked() {
    if (!room || room.status !== 'playing' || !room.round || replay.on || !amPlaying(room)) return true;
    var rd = room.round;
    var t = now();
    if (room.chill && room.chill[myId] === rd.n) return true;
    if (room.out && room.out[myId]) return true;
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
    buzz(kind === 'trap' ? [6, 30, 12] : 8);
  }
 
  function onTileAction(tile, action, x, y) {
    if (!tile || isLocked()) return;
    var i = +tile.dataset.i;
    if (L.isUsed(usedOf(room.round), i)) return;
    if (pingAim) {
      pingAim = false;
      sendTeam({ i: i });
      tile.classList.add('pinged'); setTimeout(function () { tile.classList.remove('pinged'); }, 1500);
      return;
    }
    if (aiming === 'arrow') {
      if (i === sel.claim || L.blockedDoors(room.round).indexOf(i) !== -1) { toast('🏹 Pick a different open door for your arrow.'); return; }
      aiming = false;
      sel.claim2 = i; sel.ab = 'arrow';
      if (sel.trap === i) sel.trap = null;
      if (sel.trap2 === i) sel.trap2 = null;
      Sound.tap('claim'); tapFeedback(tile, 'claim', x, y);
      paintSelection(); sendMove();
      return;
    }
    if (aiming) {
      aiming = false;
      var n = room.round.n;
      freezeDoor(i, myId, n).then(function (res) { if (!res.committed) toast('Too late, a door is already frozen.'); renderAbility(); });
      return;
    }
    if (L.blockedDoors(room.round).indexOf(i) !== -1) { toast((room.round.lava || []).indexOf(i) !== -1 ? '🌋 That door is covered in lava.' : '❄ That door is frozen solid this round.'); return; }
    var nope = mateBlock(i, action);
    if (nope) {
      toast(nope);
      tile.classList.remove('nope'); void tile.offsetWidth; tile.classList.add('nope');
      setTimeout(function () { tile.classList.remove('nope'); }, 500);
      buzz([20, 40, 20]);
      return;
    }
    if (sel.claim2 === i) { sel.claim2 = null; sel.ab = null; }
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
    var mv = { claim: sel.claim, trap: sel.trap, trap2: sel.card === 'double' ? sel.trap2 : null, card: sel.card,
               ab: ['steal', 'vigil', 'arrow', 'drain', 'aegis', 'vines', 'shadow', 'turret', 'lullaby', 'haggle', 'reflect', 'plunder'].indexOf(sel.ab) !== -1 ? sel.ab : null, ult: sel.ult || null,
               claim2: sel.ab === 'arrow' ? sel.claim2 : null };
    var h0 = myHero(room);
    if (!mv.ab && h0 && h0.ab === 'transmute' && powerOn(room, myId) && L.abilityReady(room.abil && room.abil[myId], room.round.n)) mv.ab = 'transmute';
    var empty = mv.claim === null && mv.trap === null && !mv.card && !mv.ult && (!mv.ab || mv.ab === 'transmute');
    var p = empty ? net.remove(path) : net.set(path, mv);
    if (p && p.catch) p.catch(function (e) { diag('move', 'write failed: ' + (e && e.message)); });
  }
 
  // ------------------------------------------------------------ event doors + hero abilities
  function freezeDoor(i, by, n) {
    var code = roomCode;
    return net.transaction('rooms/' + code + '/round', function (cur) {
      if (!cur || cur.n !== n || cur.phase !== 'choose' || cur.frozen) return;
      cur.frozen = { i: i, by: by };
      return cur;
    });
  }

  /** Dragon, ice and frost marks; drops my picks from doors that just froze. */
  var frostSeen = null;
  function paintBlocks(rd) {
    var blocked = L.blockedDoors(rd);
    var tiles = els.board.children;
    var lk = rd.flags ? looks(room) : null;
    for (var i = 0; i < tiles.length; i++) {
      var ice = blocked.indexOf(i) !== -1;
      if (tiles[i].classList.contains('iced') !== ice) tiles[i].classList.toggle('iced', ice);
      var dr = rd.dragon === i && !L.isUsed(usedOf(rd), i);
      if (tiles[i].classList.contains('dragon') !== dr) tiles[i].classList.toggle('dragon', dr);
      var lv = !!(rd.lava && rd.lava.indexOf(i) !== -1);
      if (tiles[i].classList.contains('lava') !== lv) tiles[i].classList.toggle('lava', lv);
      var mg = rd.magic && rd.magic[i] && L.MAGIC[rd.magic[i]];
      var hz = L.isUsed(usedOf(rd), i) ? '' : lv ? '🌋' : rd.bomb === i ? '💣' : rd.ghost === i ? '👻' : mg ? mg.icon : '';
      var isMg = !!mg && !L.isUsed(usedOf(rd), i);
      if (tiles[i].classList.contains('magic') !== isMg) tiles[i].classList.toggle('magic', isMg);
      var fo = flagOwner(rd, i);
      if (fo && !hz) hz = '🚩';
      if ((tiles[i].dataset.hz || '') !== hz) { if (hz) tiles[i].dataset.hz = hz; else delete tiles[i].dataset.hz; }
      var fc = fo && lk && lk[fo] ? lk[fo].hex : '';
      if (tiles[i].style.getPropertyValue('--flag') !== fc) tiles[i].style.setProperty('--flag', fc);
      tiles[i].classList.toggle('my-flag', fo === myId);
      tiles[i].classList.toggle('flag', !!fo);
    }
    var fz = rd.frozen ? rd.n + ':' + rd.frozen.i : null;
    if (fz && fz !== frostSeen) {
      frostSeen = fz;
      var t = tileEl(rd.frozen.i);
      if (t) FX.burstAt(t, 'steel', 18);
      Sound.power('freeze');
      var lost = false;
      ['claim', 'trap', 'trap2'].forEach(function (k) { if (sel[k] === rd.frozen.i) { sel[k] = null; lost = true; } });
      if (rd.frozen.by !== myId) toast('🔮 ' + playerName(room, rd.frozen.by) + ' froze a door!' + (lost ? ' Pick again.' : ''));
      if (lost) { paintSelection(); sendMove(); }
    }
  }

  function flagOwner(rd, i) {
    if (!rd.flags) return null;
    var ks = Object.keys(rd.flags);
    for (var k = 0; k < ks.length; k++) if (rd.flags[ks[k]] === i) return ks[k];
    return null;
  }
  function amPlaying(r) { return !!r && activeIds(r).indexOf(myId) !== -1; }
  function myHero(r) { var p = r && r.players && r.players[myId]; return L.HEROES[p && p.hero] || null; }
  function renderAbility() {
    var b = els.abil;
    var h = myHero(room);
    var rd = room && room.round;
    if (!h || !rd || !amPlaying(room) || replay.on || !powerOn(room, myId)) { b.hidden = true; if (rd) { renderUlt(); syncHeroEmote(); } return; }
    b.hidden = false;
    var myP = room.players[myId] || {};
    var ready = L.abilityReady(room.abil && room.abil[myId]);
    var used = sel.ab === h.ab || (h.ab === 'freeze' && rd.frozen && rd.frozen.by === myId);
    b.style.setProperty('--cd', ready ? 1 : 0);
    var html = '<span>' + (h.abIcon || h.icon) + '</span><b>' + h.abName + '</b><small>' +
      (h.ab === 'transmute' && ready ? 'on guard' : used ? 'used ✓' : aiming ? 'tap a door' : ready ? ((room.abilN && room.abilN[myId]) ? 'last use' : String(myP.tal || '').indexOf('swift') !== -1 ? '2 uses' : '1 use') : 'spent') + '</small>';
    if (b._h !== html) { b._h = html; b.innerHTML = html; }
    b.classList.toggle('ready', ready && !used);
    b.classList.toggle('on', !!used || aiming);
    b.disabled = !ready || (used && ['steal', 'arrow', 'drain', 'aegis', 'vines', 'shadow', 'turret', 'lullaby', 'haggle', 'reflect', 'plunder'].indexOf(h.ab) === -1);
    renderUlt(); syncHeroEmote();
    b.setAttribute('aria-label', h.abName + ': ' + h.desc);
  }
  var aiming = false;   // mage picking a door to freeze
  // Ultimate: fills one notch per round; when full, tap to make a safe claim pay triple.
  function syncHeroEmote() {
    var p = room && room.players && room.players[myId], i = L.HERO_IDS.indexOf(p && p.hero);
    var b = $('emote-hero');
    if (i === -1) { b.hidden = true; return; }
    b.hidden = false;
    if (b.dataset.e !== String(5 + i)) { b.dataset.e = 5 + i; b.textContent = EMOTES[5 + i][0]; b.setAttribute('aria-label', EMOTES[5 + i][1]); }
  }
  function renderUlt() {
    var b = $('btn-ult'), rd = room && room.round;
    var on = false;   // 8.20: ultimate retired (one power per match)
    b.hidden = !on;
    if (!on) return;
    var ch = (room.ultm && room.ultm[myId]) || 0, full = ch >= L.ULT_CHARGE;
    var html = '<span>🌩️</span><small>' + (sel.ult ? 'ON!' : full ? 'ULT' : ch + '/' + L.ULT_CHARGE) + '</small>';
    if (b._h !== html) { b._h = html; b.innerHTML = html; }
    b.classList.toggle('full', full && !sel.ult); b.classList.toggle('on', !!sel.ult);
    b.disabled = !full;
    b.style.setProperty('--charge', Math.min(1, ch / L.ULT_CHARGE));
  }
  $('btn-ult').addEventListener('click', function () {
    if (isLocked()) return;
    sel.ult = !sel.ult;
    if (sel.ult) { Sound.chest(); toast('🌩️ Ultimate: Thunder Gold! A safe claim pays triple this round.'); }
    sendMove(); renderUlt();
  });
  function useAbility() {
    var h = myHero(room);
    var rd = room && room.round;
    if (!h || !rd || isLocked() || !L.abilityReady(room.abil && room.abil[myId], rd.n)) return;
    if (['drain', 'aegis', 'vines', 'shadow', 'turret', 'lullaby', 'haggle', 'reflect', 'plunder'].indexOf(h.ab) !== -1) {
      sel.ab = sel.ab === h.ab ? null : h.ab;
      if (sel.ab) { Sound.power(h.ab); toast(h.abIcon + ' ' + h.abName + ' ready: ' + h.desc.charAt(0).toLowerCase() + h.desc.slice(1) + '.'); }
      sendMove(); renderAbility();
    } else if (h.ab === 'steal') {
      sel.ab = sel.ab === 'steal' ? null : 'steal';
      if (sel.ab) { Sound.power('steal'); toast('🗡 Pickpocket ready: claim a safe door to steal ' + L.STEAL + ' gold from the richest rival.'); }
      sendMove(); renderAbility();
    } else if (h.ab === 'vigil') {
      if (sel.ab === 'vigil') return;
      net.get('moves/' + roomCode + '/r' + rd.n).then(function (moves) {
        if (!room || !room.round || room.round.n !== rd.n || isLocked()) return;
        var traps = [];
        Object.keys(moves || {}).forEach(function (id) {
          if (id === myId || activeIds(room).indexOf(id) === -1 || moves[id].ab === 'shadow') return;
          [moves[id].trap, moves[id].trap2].forEach(function (i) { if (typeof i === 'number' && !L.isUsed(usedOf(rd), i)) traps.push(i); });
        });
        if (!traps.length) { toast('🛡 No rival traps set yet. Keep watch and try again.'); return; }
        var t = traps[Math.floor(Math.random() * traps.length)];
        tileEl(t).classList.add('scouted');
        FX.burstAt(tileEl(t), 'spark', 16);
        sel.ab = 'vigil';
        Sound.power('vigil');
        toast('🛡 Vigil: a rival trap is marked with an eye!');
        sendMove(); renderAbility();
      }).catch(function (e) { diag('vigil', 'failed: ' + (e && e.message)); });
    } else if (h.ab === 'transmute') {
      Sound.power('transmute'); toast('⚗️ Transmute is on guard: if you step on a trap this round, it turns into gold.');
    } else if (h.ab === 'arrow') {
      if (sel.ab === 'arrow') { sel.ab = null; sel.claim2 = null; aiming = false; toast('🏹 Long Shot cancelled.'); paintSelection(); sendMove(); return; }
      aiming = aiming === 'arrow' ? false : 'arrow';
      if (aiming) { Sound.power('arrow'); toast('🏹 Tap a second door to claim it from afar.'); }
      renderAbility();
    } else if (h.ab === 'freeze') {
      if (rd.frozen) { toast(rd.frozen.by === myId ? 'You already froze a door.' : 'A door is already frozen this round.'); return; }
      aiming = !aiming;
      if (aiming) toast('🔮 Tap a door to freeze it. Nobody can use it this round.');
      renderAbility();
    }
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
    var anyCards = room && !modeOf(room).noPowers && !powerOn(room, myId) && L.cardsOpen(roomLv()).length;
    var spent = room && room.cardSpent && room.cardSpent[myId];
    if (!list.length) html = !anyCards ? '' : spent ? '<span class="no-cards">🃏 Power used this match</span>' : '<span class="no-cards">🃏 Random power every ' + L.CARD_EVERY + ' rounds</span>';
    if (els.cards.innerHTML !== html) els.cards.innerHTML = html;
  }
  els.abil.addEventListener('click', useAbility);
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
    else toast('Shield raised! Traps can’t hurt your claim this round.');
    paintSelection(); sendMove();
  });
 
  function useScout() {
    var rd = room.round;
    var code = roomCode;
    net.get('moves/' + code + '/r' + rd.n).then(function (moves) {
      if (!room || !room.round || room.round.n !== rd.n || isLocked()) return;
      var traps = [];
      Object.keys(moves || {}).forEach(function (id) {
        if (id === myId || moves[id].ab === 'shadow') return;   // the Assassin's shadow traps stay hidden
        [moves[id].trap, moves[id].trap2].forEach(function (i) {
          if (typeof i === 'number' && !L.isUsed(usedOf(rd), i)) traps.push(i);
        });
      });
      var cursed = (rd.kinds || '').indexOf('c');
      if (!traps.length && (cursed === -1 || L.isUsed(usedOf(rd), cursed))) {
        toast('No rival traps set yet. Try your Scout again in a moment.');
        return;
      }
      sel.card = 'scout';
      Sound.scout();
      var plus = !!profile.cardUp.scout;
      (plus ? traps : traps.length ? [traps[Math.floor(Math.random() * traps.length)]] : []).forEach(function (t) {
        tileEl(t).classList.add('scouted');
        FX.burstAt(tileEl(t), 'spark', 16);
      });
      if (cursed !== -1 && !L.isUsed(usedOf(rd), cursed)) tileEl(cursed).classList.add('cursed-seen');
      toast(traps.length ? 'Scout: a rival trap is marked with an eye!' : 'Scout: no traps yet, but the cursed door is revealed.');
      paintSelection(); sendMove();
    }).catch(function (e) { diag('scout', 'failed: ' + (e && e.message)); });
  }
 
  // ------------------------------------------------------------ HUD
  function buildHud(r) {
    var ids = activeIds(r);
    var lk = looks(r);
    var key = ids.join(',') + '|' + ids.map(function (id) { return lk[id].hex + lk[id].crest + (r.players[id].hero || '') + (r.players[id].sk || '') + (r.teams ? r.teams[id] : ''); }).join('');
    if (key === hudKey) return;
    hudKey = key;
    els.players.style.setProperty('--n', ids.length);
    // 9.2: Team Battle shows two team panels (your team on the left); everyone else gets one row per knight.
    var teamView = !!(r.teams && !r.raid && ids.length === 4);
    els.players.classList.toggle('teams', teamView);
    els.players.classList.toggle('rows', !teamView && ids.length > 2 && !r.raid);
    if (teamView) {
      var myT = r.teams[myId] || 'A', oT = myT === 'A' ? 'B' : 'A';
      ids = ids.filter(function (id) { return r.teams[id] === myT; }).sort(function (a, b) { return (b === myId) - (a === myId); })
        .concat(ids.filter(function (id) { return r.teams[id] === oT; }));
    }
    var teamHead = function (t, mine) { return '<div class="hp-team t' + t + (mine ? ' mine' : '') + '" data-team="' + t + '"><b>' + (mine ? 'Your team' : 'Rivals') + '</b><span class="ht-score">0</span><i class="ht-bar"><i></i></i></div>'; };
    var html = ids.map(function (id) {
      return '<div class="hp' + (id === myId ? ' me' : '') + (r.teams && !r.raid ? ' team-' + r.teams[id] : '') + (r.players[id].boss ? ' boss' : '') + '" data-id="' + esc(id) + '" style="--pc:' + lk[id].hex + '">' +
        (r.players[id].boss ? '<span class="boss-face">' + (r.players[id].icon || '🐲') + '</span>' : '') +
        '<span class="hp-shield">' + shieldSVG(lk[id].hex, lk[id].crest, '', lk[id]) + '<span class="hp-score">0</span></span>' +
        '<span class="hp-name">' + skinIc(r.players[id].sk) + (L.HEROES[r.players[id].hero] ? '<i class="hero-ic' + (r.players[id].hl ? ' look-' + r.players[id].hl : '') + '" data-h="' + r.players[id].hero + '">' + L.HEROES[r.players[id].hero].icon + '</i>' : '') +
        esc(shortName(r, id) === 'You' ? 'You' : playerName(r, id)) + (id === myId && emberStep() > 0 ? '<i class="ember-pet" title="Ember">' + (emberStep() >= 4 ? '🐉' : '🐲') + '</i>' : '') + '</span>' +
        '<span class="hp-hearts" hidden></span><span class="hp-tags"><span class="streak" hidden></span><span class="hp-cards" hidden></span><span class="hp-off" hidden>offline</span></span>' +
        '<span class="emote-bubble" hidden></span></div>';
    });
    if (teamView) { html.splice(2, 0, teamHead(r.teams[ids[2]], false)); html.unshift(teamHead(r.teams[ids[0]], true)); }
    els.players.innerHTML = html.join('');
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
    if (r.teams && !r.raid) {
      var tt = { A: 0, B: 0 }, tg = modeOf(r).target || 40;
      activeIds(r).forEach(function (id) { var t = r.teams[id]; if (t) tt[t] += ((r.scores && r.scores[id]) || 0) - ((adjust && adjust[id]) || 0); });
      els.players.querySelectorAll('.hp-team').forEach(function (h) {
        var v = tt[h.dataset.team], sc = h.querySelector('.ht-score');
        if (sc.textContent !== v + ' / ' + tg) { sc.textContent = v + ' / ' + tg; h.classList.remove('bump'); void h.offsetWidth; h.classList.add('bump'); }
        h.querySelector('.ht-bar i').style.width = Math.max(0, Math.min(100, 100 * v / tg)) + '%';
      });
    }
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
      var cp = r.caps && r.caps[id];
      if (cp) { st.hidden = false; st.textContent = '🚩' + cp + (s >= L.STREAK_FROM - 1 ? ' 🔥' + s : ''); }
      var ke = r.escorts && r.escorts[id];
      if (ke) { st.hidden = false; st.textContent = '👑' + ke + '/' + L.KING_WINS; }
      var n = L.cardList(r.cards && r.cards[id]).length;
      var c = hp.querySelector('.hp-cards');
      c.hidden = !n || id === myId;
      c.textContent = '🂠' + n;
      var p = r.players[id];
      hp.querySelector('.hp-off').hidden = p.bot || p.online;
      hp.classList.toggle('offline', !p.bot && !p.online);
      hp.classList.toggle('out', !!(r.out && r.out[id]));
      hp.classList.toggle('rage', !!(r.rage && r.rage[id] && !(r.out && r.out[id])));
      var hh = hp.querySelector('.hp-hearts'), hm = modeOf(r);
      if (hh) {
        hh.hidden = !hm.hearts || r.status === 'lobby';
        if (hm.hearts) { var full = heartsOf(r, id), lost = Math.min(full, (r.hits && r.hits[id]) || 0); hh.innerHTML = Array(full - lost + 1).join('<i class="ht"></i>') + Array(lost + 1).join('<i class="ht lost"></i>'); }
      }
      // Close to victory: the shield glows, and everyone hears about it once.
      var sc = (r.scores && r.scores[id]) || 0, target = modeOf(r).target;
      var near = !r.teams && r.status === 'playing' && sc >= target - NEAR_WIN && sc < target;
      hp.classList.toggle('near', near);
      if (near && matchTrack.id === r.matchId && !matchTrack.nearSeen[id]) {
        matchTrack.nearSeen[id] = 1;
        revealTimers.push(setTimeout(function () {
          toast(id === myId ? '⚔ You are ' + (target - sc) + ' gold from victory!' : '⚠ ' + playerName(r, id) + ' is ' + (target - sc) + ' gold from victory!');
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
    hideReport();
  }
  // ------------------------------------------------------------ 9.1: the round report, in plain words
  function hideReport() {
    var g = $('screen-game'); if (g) g.classList.remove('reporting');
    var rr = $('round-report'); if (rr) rr.hidden = true;
  }
  function whyLine(r, res, id, ids) {
    var p = res[id] || {}, rd = r.round, nm = function (x) { return x === myId ? 'you' : esc(playerName(r, x)); };
    var bits = [], v;
    if (p.outcome === 'claim') {
      v = p.roll != null ? 'a mystery door (' + (p.roll > 0 ? '+' : '') + p.roll + ')' : 'a ' + (rd.values ? rd.values[p.claim] : '?') + '-gold door';
      bits.push('<i class="rr-ic ok">💰</i>' + (p.delta < 0 && !p.caught ? 'opened ' + v : 'claimed ' + v + (p.crown ? ' 👑×2' : '') + (p.chest ? ' 💰 treasure' : '') + (p.shielded ? ' 🛡 shield saved it' : '')));
    } else if (p.outcome === 'trapped') {
      var by = (p.trappedBy || []).map(nm);
      bits.push('<i class="rr-ic bad">💀</i>stepped on ' + (by.length ? by.join(' &amp; ') + '’s trap' : 'a trap'));
    } else if (p.outcome === 'clash') {
      var with_ = ids.filter(function (o) { return o !== id && res[o] && res[o].claim === p.claim && res[o].outcome === 'clash'; }).map(nm);
      bits.push('<i class="rr-ic mid">⚔️</i>clashed' + (with_.length ? ' with ' + with_.join(' &amp; ') : '') + ': same door, nobody gets it');
    } else if (p.outcome === 'dragon') bits.push('<i class="rr-ic bad">🐉</i>woke the dragon');
    else if (p.outcome === 'cursed') bits.push('<i class="rr-ic bad">☠️</i>opened a cursed door');
    else bits.push('<i class="rr-ic mid">⏳</i>' + (rd.duel ? 'sat out the duel' : 'picked no door'));
    var caught = ids.filter(function (o) { return o !== id && res[o] && (res[o].trappedBy || []).indexOf(id) !== -1; }).map(nm);
    if (caught.length) bits.push('<i class="rr-ic ok">🎯</i>trapped ' + caught.join(' &amp; '));
    if (p.stole) bits.push('🗡 stole ' + p.stole);
    if (p.robbed) bits.push('robbed of ' + p.robbed);
    return bits.join(' · ');
  }
  function showReport(r, res, ids) {
    var rr = $('round-report'); if (!rr) return;
    var lk = looks(r);
    var order = ids.filter(function (id) { return res[id]; });
    var teams = r.teams && !r.raid ? r.teams : null, myT = teams ? teams[myId] || 'A' : null;
    order.sort(function (a, b) { return (teams ? (teams[b] === myT) - (teams[a] === myT) : 0) || (b === myId) - (a === myId) || (res[b].delta || 0) - (res[a].delta || 0); });
    if (!order.length) return;
    var head = '<p class="rr-head">Round ' + r.round.n + ' results</p>';
    if (teams) {
      var td = { A: 0, B: 0 };
      order.forEach(function (id) { if (teams[id]) td[teams[id]] += res[id].delta || 0; });
      var oT = myT === 'A' ? 'B' : 'A', sg = function (v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v); };
      head = '<div class="rr-teams"><span class="rr-tm t' + myT + (td[myT] > td[oT] ? ' win' : '') + '"><small>Your team</small><b>' + sg(td[myT]) + '</b></span>' +
        '<span class="rr-mid">Round ' + r.round.n + '</span>' +
        '<span class="rr-tm t' + oT + (td[oT] > td[myT] ? ' win' : '') + '"><small>Rivals</small><b>' + sg(td[oT]) + '</b></span></div>';
    }
    rr.innerHTML = head + order.map(function (id, k) {
      var p = res[id], d = p.delta || 0, l = lk[id] || {};
      return '<div class="rr-row' + (id === myId ? ' me' : '') + (teams ? ' t' + teams[id] : '') + (d > 0 ? ' up' : d < 0 ? ' down' : '') + '" style="--d:' + (0.2 + k * 0.18) + 's">' +
        '<span class="rr-sh">' + (l.hex ? shieldSVG(l.hex, l.crest, '', l) : '') + '</span>' +
        '<span class="rr-txt"><b style="--c:' + (l.hex || '#fff') + '">' + esc(id === myId ? 'You' : playerName(r, id)) + '</b> ' + whyLine(r, res, id, ids) + '</span>' +
        '<span class="rr-d">' + (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d) + '<small>🪙</small></span></div>';
    }).join('');
    rr.hidden = false;
    $('screen-game').classList.add('reporting');
  }
 
  function renderGame(r) {
    show('game');
    var rd = r.round;
    var md = modeOf(r);
    buildHud(r);
    phaseWatch(r);
    els.round.textContent = (r.series ? 'Game ' + r.series.game + ' · ' : '') + (rd.duel ? 'Duel' : 'Round ' + rd.n) + (L.WEATHER[rd.wx] ? ' ' + L.WEATHER[rd.wx].icon : '');
    if (document.body.getAttribute('data-sky') !== (rd.map || 'hall')) document.body.setAttribute('data-sky', rd.map || 'hall');
    Sound.setHall(rd.map || 'hall');
    if (r.raid && rd.n === 1 && rd.phase === 'choose' && r.matchId !== roarMatch) { roarMatch = r.matchId; setTimeout(function () { Sound.roar(); }, 400); }
    document.body.classList.toggle('wx-fog', rd.wx === 'fog'); document.body.classList.toggle('wx-rain', rd.wx === 'rain'); document.body.classList.toggle('wx-storm', rd.wx === 'storm');
    if (r.raid) {
      var rs = L.teamScores(r.scores, r.teams);
      var left = Math.max(0, r.raid.hp - rs.A);
      els.target.innerHTML = '<span class="raid-hp"><i style="width:' + Math.round(100 * left / r.raid.hp) + '%"></i><b>' + (r.players.boss ? r.players.boss.icon || '🐲' : '🐲') + ' ' + left + '/' + r.raid.hp + ' HP</b></span>';
    } else if (rd.duel) {
      els.target.innerHTML = '<span class="duel-tag">⚔ SUDDEN-DEATH DUEL</span>';
    } else if (r.teams) {
      var ts = L.teamScores(r.phase === 'reveal' ? r.scores : r.scores, r.teams);
      els.target.textContent = md.name + ' · first team to ' + md.target;
    } else if (r.tourney && md.tourney) {
      var tsl = tSlots(r);
      els.target.textContent = '🏟️ ' + tRoundName(L.bracket(tsl, tWins(r)).length, tRoundOf(tsl, r.tourney.cur)) + ' · first to ' + md.target;
    } else els.target.textContent = md.reverse ? md.name + ' · round ' + Math.min(rd.n, md.rounds) + '/' + md.rounds : md.name + (md.target ? ' · first to ' + md.target : '');
    battleFx(r, rd, md);
    paintLockIn(r, rd, md);
    modePill(r, rd, md);
 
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
      sel = { round: rd.n, claim: null, trap: null, trap2: null, card: null, ab: null, claim2: null, ult: false };
      if (r.out && r.out[myId] && amPlaying(r)) toast('❤️ You’re out of this Hardcore battle. Watch who survives!');
      if (r.chill && r.chill[myId] === rd.n && amPlaying(r)) toast('🥶 Frostbite! You sit out this round.');
      aiming = false;
      setModeQuiet('claim');
      lastTick = null;
      var newHall = rd.fresh || shownHall !== (rd.hall || 1) || els.board.children.length !== rd.values.length;
      if (newHall) buildBoard(rd);
      else els.board.classList.remove('fresh');
      dressBoard(rd);
      els.board.classList.add('locked');
      paintSelection();
      els.status.className = 'status-line locked';
      els.status.textContent = rd.n > 1 ? 'Round ' + rd.n + (newHall ? ' · a new hall opens' : '') + ' · get ready…' : 'Get ready…';
      if (rd.duel) {
        els.hall.textContent = '⚔ Tie! Sudden-death duel';
        toast('One door each. The best claim wins the match!');
        els.hall.hidden = false;
        Sound.hall();
        revealTimers.push(setTimeout(function () { els.hall.hidden = true; }, 2600));
      } else if (rd.storm) {
        document.body.classList.remove('lightning'); void document.body.offsetWidth; document.body.classList.add('lightning');
        Sound.storm();
        toast('⛈️ Lightning! The storm shuffled the gold.');
        els.board.classList.remove('shuffled'); void els.board.offsetWidth; els.board.classList.add('shuffled');
      } else if (newHall && rd.n > 1) {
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
    if (rd.hold) {
      els.banner.hidden = false;
      els.banner.textContent = '⏸ Paused';
    } else if (rd.phase === 'paused' || away.length) {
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
    paintBlocks(rd);
    syncMate(r);
    renderCards();
    renderAbility();
    var watching = !amPlaying(r) && !replay.on;
    document.body.classList.toggle('spectating', watching);
    $('btn-game-hall').hidden = !(watching && r.tourney && md.tourney && !r.final);
    if (watching && rd.phase === 'choose') {
      els.status.className = 'status-line locked';
      els.status.textContent = '👁 Watching ' + activeIds(r).map(function (id) { return playerName(r, id); }).join(' vs ');
    }
  }
  // ------------------------------------------------------------ 9.0 Team Battle: see your teammate's picks live
  var mateSub = { key: null, off: null }, mateMove = null;
  function mateOf(r) {
    if (!r || !r.teams || r.raid || !r.teams[myId]) return null;
    return activeIds(r).filter(function (id) { return id !== myId && r.teams[id] === r.teams[myId]; })[0] || null;
  }
  function syncMate(r) {
    var rd = r.round, mate = mateOf(r);
    var key = mate && amPlaying(r) && !replay.on && rd && rd.phase === 'choose' ? roomCode + '/r' + rd.n + '/' + mate : null;
    if (key !== mateSub.key) {
      if (mateSub.off) mateSub.off();
      mateSub = { key: key, off: null }; mateMove = null;
      if (key) mateSub.off = net.on('moves/' + key, function (mv) { mateMove = mv || null; paintMate(); });
    }
    paintMate();
  }
  /** 9.1: teammates never share a door. Returns why a tap is refused, or ''. */
  function mateDoors() {
    var r = room, mate = mateOf(r);
    if (!mate || !mateMove || !mateSub.key || !r.round || r.round.phase !== 'choose') return null;
    return { mate: mate, claim: typeof mateMove.claim === 'number' ? mateMove.claim : null,
             traps: [mateMove.trap, mateMove.trap2].filter(function (x) { return typeof x === 'number'; }) };
  }
  function mateBlock(i, action) {
    var md = mateDoors();
    if (!md) return '';
    var nm = playerName(room, md.mate);
    if (md.claim === i) return action === 'trap' ? '🤝 ' + nm + ' is claiming that door. Trap a different one!' : '🤝 That’s ' + nm + '’s door. Pick a different one!';
    if (md.traps.indexOf(i) !== -1) return action === 'trap' ? '🤝 ' + nm + ' already trapped that door.' : '🤝 ' + nm + ' trapped that door. Pick another!';
    return '';
  }
  /** Both picked the same door at the same moment: one of them (the same one on both phones) moves off it. */
  function mateResolve() {
    var md = mateDoors();
    if (!md || myId < md.mate) return;
    var lost = false, nm = playerName(room, md.mate);
    if (sel.claim !== null && (sel.claim === md.claim || md.traps.indexOf(sel.claim) !== -1)) { sel.claim = null; lost = true; }
    ['trap', 'trap2'].forEach(function (k) { if (sel[k] !== null && sel[k] !== undefined && (sel[k] === md.claim || md.traps.indexOf(sel[k]) !== -1)) { sel[k] = null; lost = true; } });
    if (lost) { toast('🤝 ' + nm + ' took that door first. Pick another!'); mode = sel.claim === null ? 'claim' : mode; paintSelection(); sendMove(); }
  }
  function paintMate() {
    var r = room, strip = $('ally-strip');
    var mate = mateOf(r);
    var on = !!(mate && r.round && r.round.phase === 'choose' && mateSub.key);
    var mv = on ? mateMove : null;
    if (on && mv) mateResolve();
    var tiles = els.board.children, nm = mate ? playerName(r, mate).replace(/^(Sir|Lady|Dame|Lord) /, '').slice(0, 8) : '';
    for (var i = 0; i < tiles.length; i++) {
      var c = !!mv && mv.claim === i, t = !!mv && (mv.trap === i || mv.trap2 === i);
      if (tiles[i].classList.contains('mate-claim') !== c) tiles[i].classList.toggle('mate-claim', c);
      if (tiles[i].classList.contains('mate-trap') !== t) tiles[i].classList.toggle('mate-trap', t);
      var rb = tiles[i].querySelector('.rib-mate');
      if (rb) { var tx = c || t ? (c ? '✔ ' : '☠ ') + nm.toUpperCase() : ''; if (rb.textContent !== tx) rb.textContent = tx; }
    }
    strip.hidden = !on;
    if (!on) return;
    var full = playerName(r, mate);
    var lk = looks(r)[mate];
    var cv = mv && typeof mv.claim === 'number' ? L.shownValue(r.round, mv.claim) : null;
    var pick = mv && typeof mv.claim === 'number' ? '<span class="as-pick">✔ claims ' + (cv === null ? '?' : cv + ' 🪙') + '</span>' : '<span class="as-none">choosing…</span>';
    var trap = mv && typeof mv.trap === 'number' ? '<span class="as-trap">☠ trap set' + (typeof mv.trap2 === 'number' ? ' ×2' : '') + '</span>' : '';
    strip.innerHTML = '<span class="as-who"><i>' + (lk ? shieldSVG(lk.hex, lk.crest, '', lk) : '') + '</i>Ally ' + esc(full) + '</span>' + pick + trap +
      (mv && (typeof mv.claim === 'number' || typeof mv.trap === 'number') ? '<em class="as-info">Their doors are off-limits for you</em>' : '');
    strip.classList.remove('warn');
  }

  function setModeQuiet(m) { mode = m; }
 
  function chip(r, id, kind, lk) {
    var icon = kind === 'trap' ? 'skull' : kind === 'shield' ? 'shield' : 'sword';
    return '<span class="mark ' + kind + (id === myId ? ' me' : '') + '" style="--c:' + lk[id].hex + '"><svg viewBox="0 0 24 24"><use href="#i-' +
      icon + '"/></svg>' + esc(shortName(r, id)) + '</span>';
  }
 
  /** Boss floors: the villain taunts between rounds, and a new phase moves the fight to another board. */
  var phaseSeen = {};
  function bossTalk(r, ids) {
    var fl = typeof r.campaign === 'number' ? L.CAMPAIGN[r.campaign] : null;
    if (!fl) return;
    var bossId = ids.filter(function (id) { return r.players[id].bot && !r.players[id].minion && !(r.out && r.out[id]); })[0];
    if (fl.taunts && bossId && r.round.n % 2 === 1) {
      var line = fl.taunts[Math.floor(r.round.n / 2) % fl.taunts.length];
      revealTimers.push(setTimeout(function () {
        var hp = hpEl(bossId), el = hp && hp.querySelector('.emote-bubble');
        if (!el) return;
        el.innerHTML = '<span class="em">' + ((r.rage && r.rage[bossId]) ? '😡' : '😈') + '</span>' + esc(line);
        el.hidden = false; el.classList.add('taunt');
        el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
        clearTimeout(el._t);
        el._t = setTimeout(function () { el.hidden = true; el.classList.remove('taunt'); }, 2600);
      }, 1900));
    }
  }
  function phaseWatch(r) {
    var fl = typeof r.campaign === 'number' ? L.CAMPAIGN[r.campaign] : null;
    if (!fl || !fl.phases || r.status !== 'playing') return;
    var key = r.matchId + ':' + (r.phase || 0);
    if (phaseSeen[key]) return;
    phaseSeen[key] = 1;
    if (!r.phase) return;
    var b = document.createElement('div');
    b.className = 'phase-banner';
    b.innerHTML = '<b>Phase ' + (r.phase + 1) + ' of ' + fl.phases.length + '</b><span>' + esc(fl.phases[r.phase].say) + '</span>';
    document.body.appendChild(b);
    document.body.classList.add('quake');
    setTimeout(function () { document.body.classList.remove('quake'); }, 700);
    setTimeout(function () { b.remove(); }, 3200);
    Sound.lose && Sound.lose();
  }
  function playReveal(r) {
    var rd = r.round;
    if (!replay.on) recordRound(r);
    var res = rd.result || {};
    var ids = activeIds(r);
    var lk = looks(r);
    var me = res[myId] || {};
    if (!replay.on) bossTalk(r, ids);
 
    // Hold the old scores for a beat, then count them in with the effects.
    var adjust = {};
    ids.forEach(function (id) { adjust[id] = (res[id] && res[id].delta) || 0; });
    setScores(r, adjust);
 
    if (!replay.on && amPlaying(r)) {
      if (me.caught > 0) tut('trap');
      if (me.card) tut('card');
      if (me.ab) tut('ability');
    }
    // Fog lifts at the reveal.
    if (rd.fog) rd.fog.forEach(function (i) {
      var tl = tileEl(i);
      if (!tl || !tl.classList.contains('fogged')) return;
      tl.classList.remove('fogged'); tl.classList.add('unfog');
      tl.querySelector('.coin').textContent = (rd.kinds || '').charAt(i) === 'm' ? '?' : rd.values[i];
    });
    if (typeof me.slip === 'number') {
      revealTimers.push(setTimeout(function () {
        toast('🌧️ Your boot slipped on the wet stone! You landed on the next door.');
        var a = tileEl(me.slip); if (a) { a.classList.add('slipped-from'); }
      }, 300));
    }
    sel.claim = me.claim == null ? null : me.claim;
    sel.trap = me.trap == null ? null : me.trap;
    sel.trap2 = me.trap2 == null ? null : me.trap2;
    els.board.classList.add('locked');
    els.boardFrame.classList.remove('hurry');
    paintSelection();
    els.status.className = 'status-line locked';
    els.status.textContent = 'The doors are revealed!';
    if (!profile.coached) {
      var tips = ['Every door that was claimed or trapped falls away for good. Crowns pay ×2!',
        'Purple ? doors are a gamble: anything from −2 to +8 gold!',
        'Watch the sand timer at the top. When it runs out, everyone reveals at once!',
        'Your rivals think too: rich doors are often trapped. Outwit them!'];
      if (rd.n < (isLesson(r) ? 4 : 2)) coach(tips[(rd.n - 1) % tips.length]);
      else { coach('You’ve got it. Good luck, knight!'); profile.coached = true; saveProfile(); revealTimers.push(setTimeout(function () { $('coach').hidden = true; }, 3000)); }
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
      mark(p.claim, 'claim'); mark(p.claim2, 'claim'); mark(p.trap, 'trap'); mark(p.trap2, 'trap');
    });
 
    revealTimers.push(setTimeout(function () {
      if (!room || !room.round || room.round.n !== rd.n) return;
      var boom = false, scored = false, big = false, chestWon = false, cursedHit = false, dragonHit = false, slain = false, stolen = false;
      ids.forEach(function (id) {
        var p = res[id];
        if (!p) return;
        if (p.slay && typeof rd.dragon === 'number' && tileEl(rd.dragon) && !slain) {
          slain = true;
          floatText(tileEl(rd.dragon), '⚔ slain! +' + p.slay, 'plus', 0.3);
          FX.burstAt(tileEl(rd.dragon), 'gold', 30);
        }
        if (p.claim2 != null && tileEl(p.claim2)) floatText(tileEl(p.claim2), '🏹 ' + (p.arrow > 0 ? '+' : '') + p.arrow, p.arrow >= 0 ? 'plus' : 'minus', 0.4);
        if (p.transmuted && tileEl(p.claim)) { floatText(tileEl(p.claim), '⚗️ trap → +' + p.transmuted, 'plus', 0.3); FX.burstAt(tileEl(p.claim), 'gold', 30); }
        if (p.boom && tileEl(p.claim)) {
          floatText(tileEl(p.claim), '💣 BOOM +' + L.BOMB_GAIN, 'plus', 0.2);
          FX.burstAt(tileEl(p.claim), 'fire', 50);
          Sound.explosion();
        }
        if (p.blasted && tileEl(p.claim)) floatText(tileEl(p.claim), '💥 −' + L.BOMB_HURT, 'minus', 0.6);
        if (p.haunted && tileEl(p.claim)) floatText(tileEl(p.claim), '👻 spooked!', 'minus', 0.3);
        if (p.tele != null && tileEl(p.tele)) { floatText(tileEl(p.tele), '💫 teleport!', 'plus', 0.5); FX.burstAt(tileEl(p.tele), 'spark', 30); }
        if (p.chained != null && tileEl(p.chained)) { floatText(tileEl(p.chained), '⛓️ chained!', 'plus', 0.5); FX.burstAt(tileEl(p.chained), 'gold', 20); }
        if (p.drained && tileEl(p.claim)) floatText(tileEl(p.claim), '🪦 drained +' + p.drained, 'plus', 0.6);
        if (p.lullaby && tileEl(p.claim)) { floatText(tileEl(p.claim), '🎶 traps asleep!', 'plus', 0.4); Sound.power('lullaby'); }
        if (p.haggled && tileEl(p.claim)) { floatText(tileEl(p.claim), '⚖️ haggled +' + p.haggled, 'plus', 0.6); FX.burstAt(tileEl(p.claim), 'gold', 24); setTimeout(function () { Sound.power('haggle'); }, 200); }
        if (p.reflected && tileEl(p.claim)) { floatText(tileEl(p.claim), '🪞 reflected!', 'plus', 0.4); FX.burstAt(tileEl(p.claim), 'steel', 30); setTimeout(function () { Sound.power('reflect'); }, 200); }
        if (p.plundered && tileEl(p.claim)) { floatText(tileEl(p.claim), '🦜 plunder +' + p.plundered, 'plus', 0.6); FX.burstAt(tileEl(p.claim), 'gold', 30); setTimeout(function () { Sound.power('plunder'); }, 200); }
        if (p.ultGain && tileEl(p.claim)) { floatText(tileEl(p.claim), '🌩️ TRIPLE!', 'plus', 0.2); FX.burstAt(tileEl(p.claim), 'gold', 60); }
        if (p.knockedOut && tileEl(p.claim)) floatText(tileEl(p.claim), '❤️ OUT!', 'minus', 0.7);
        else if (p.heartLost && tileEl(p.claim)) floatText(tileEl(p.claim), '💔 −1 heart', 'minus', 0.7);
        if (p.warded && tileEl(p.claim)) floatText(tileEl(p.claim), '🔰 warded!', 'plus', 0.3);
        if (p.chilled && tileEl(p.claim)) floatText(tileEl(p.claim), '🥶 frozen next round', 'minus', 0.6);
        if (p.swapWith && tileEl(p.claim)) { floatText(tileEl(p.claim), '🎭 gold swapped!', 'plus', 0.6); FX.burstAt(tileEl(p.claim), 'curse', 30); }
        if (p.flag && tileEl(p.claim)) { floatText(tileEl(p.claim), '🚩 flag! +' + L.FLAG_BONUS, 'plus', 0.5); FX.burstAt(tileEl(p.claim), 'spark', 30); setTimeout(Sound.chest, 500); }
        if (p.stole && p.claim != null && tileEl(p.claim)) {
          stolen = true;
          floatText(tileEl(p.claim), '🗡 +' + p.stole + ' stolen', 'plus', 0.5);
        }
      });
      ids.forEach(function (id) {
        var p = res[id];
        if (!p || p.claim == null) return;
        var t = tileEl(p.claim);
        if (!t) return;
        if (p.transmuted) return;
        if (p.outcome === 'trapped') {
          boom = true;
          t.classList.add('boom');
          heroFall(t, r.players[id] && r.players[id].hero);
          if (id === myId || (p.trappedBy || []).indexOf(myId) !== -1) slowMo(t);
          floatText(t, String(p.delta), 'minus');
          FX.burstAt(t, 'fire', 40);
          FX.burstAt(t, 'smoke', 10);
        } else if (p.outcome === 'dragon') {
          dragonHit = true;
          t.classList.add('boom');
          floatText(t, '🐉 ' + p.delta, 'minus');
          FX.burstAt(t, 'fire', 50);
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
      ids.forEach(function (id) {
        var p = res[id], h = hpEl(id);
        if (!p || !h) return;
        var cls = ['trapped', 'dragon', 'cursed'].indexOf(p.outcome) !== -1 ? 'react-hurt' : p.outcome === 'claim' && p.delta > 0 ? 'react-cheer' : '';
        if (!cls) return;
        h.classList.remove('react-hurt', 'react-cheer'); void h.offsetWidth; h.classList.add(cls);
        setTimeout(function () { h.classList.remove(cls); }, 1300);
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
        buzz(me.outcome === 'trapped' ? [60, 40, 120] : 30);
      } else if (dragonHit) { Sound.dragon(); buzz([90, 50, 90]); }
      else if (cursedHit) Sound.cursed();
      else if ((rd.clashes || []).length) { Sound.clash(); buzz([30, 30, 30]); }
      else if (chestWon) Sound.chest();
      else if (scored) Sound.score(big);
      if (slain) setTimeout(Sound.slay, 300);
      if (stolen) setTimeout(Sound.steal, 450);
      // 8.21: a crowd watches friend battles.
      if (friendRoom(room)) setTimeout(function () { Sound.crowd(boom ? 'gasp' : big || chestWon ? 'big' : scored ? 'cheer' : ''); }, 650);
      setScores(room, null);
      setTags(room);
      els.status.textContent = summary(r, res, ids);
      showReport(r, res, ids);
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
          buzz(12);
          FX.burstAt(t, fallKind(), fallKind() === 'dust' ? 10 : 16);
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
    else if (me.outcome === 'dragon') mine = 'The dragon bit you ' + me.delta;
    else if (me.outcome === 'claim') mine = 'You ' + (me.delta > 0 ? '+' : '') + me.delta + (me.chest ? ' treasure!' : me.crown ? ' crown!' : '') + (me.rush ? ' gold rush!' : '') + (me.shielded ? ' (shielded)' : '');
    else mine = 'You made no claim';
    if (!res[myId]) return spectatorSummary(r, res, ids);
    if (me.stole) mine += ' (stole ' + me.stole + ')';
    if (me.robbed) mine += ' · robbed of ' + me.robbed + '!';
    if (me.slay) mine += ' · dragon slain +' + me.slay;
    if (me.transmuted) mine = '⚗️ Your trap turned into +' + me.transmuted + ' gold!';
    if (me.claim2 != null) mine += ' · arrow ' + (me.arrow > 0 ? '+' : '') + me.arrow;
    if (me.boom) mine += ' · 💣 boom!';
    if (me.blasted) mine += ' · caught in a blast';
    if (me.haunted) mine += ' · 👻 the ghost took it';
    if (me.flag) mine += ' · 🚩 flag captured!';
    if (me.tele != null) mine += ' · 💫 teleported';
    if (me.drained) mine += ' · 🪦 drained ' + me.drained;
    if (me.lullaby) mine += ' · 🎶 ' + me.lullaby + ' trap' + (me.lullaby > 1 ? 's' : '') + ' put to sleep';
    if (me.lulled) mine += ' · 🎶 a lullaby put your traps to sleep';
    if (me.haggled) mine += ' · ⚖️ haggled +' + me.haggled;
    if (me.reflected) mine += ' · 🪞 trap reflected back';
    if (me.mirrored) mine += ' · 🪞 your trap bounced back −' + me.mirrored;
    if (me.plundered) mine += ' · 🦜 plundered +' + me.plundered;
    if (me.plunderedBy) mine += ' · 🦜 plundered by a pirate';
    if (me.vines) mine += ' · 🍃 vines +' + me.vines;
    if (me.vined) mine += ' · 🍃 tangled in vines −' + me.vined;
    if (me.shadowed) mine += ' · 🌑 shadow strike +' + me.shadowed;
    if (me.shadowCut) mine += ' · 🌑 shadow strike −' + me.shadowCut;
    if (me.turret != null) mine += ' · 🗼 turret built';
    if (me.escort) mine += ' · 👑 King escorted +' + me.escort + ' (' + ((room.escorts || {})[myId] || 0) + '/' + L.KING_WINS + ')';
    if (me.ultGain) mine += ' · 🌩️ triple gold!';
    if (me.knockedOut) mine = '❤️ Trapped! You’re out of the battle';
    else if (me.heartLost) mine = '💔 Trapped! You lost a heart';
    if (me.chained != null) mine += ' · ⛓️ chain bonus';
    if (me.warded) mine += ' · 🔰 the trap fizzled';
    if (me.chilled) mine += ' · 🥶 you sit out next round';
    if (me.swapWith) mine += ' · 🎭 swapped gold with ' + playerName(r, me.swapWith) + '!';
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
    return mine + (caught ? ' · your trap caught ' + caught + '!' : sprung ? ' · ' + sprung + ' trap' + (sprung > 1 ? 's' : '') + ' sprung' : '');
  }
 
  function spectatorSummary(r, res, ids) {
    return ids.map(function (id) {
      var p = res[id] || {};
      var o = p.outcome === 'trapped' ? 'trapped' : p.outcome === 'clash' ? 'clash' : p.outcome === 'none' ? 'no claim' : (p.delta > 0 ? '+' : '') + p.delta;
      return shortName(r, id) + ' ' + o;
    }).join(' · ');
  }

  function floatText(tile, text, cls, delay) {
    var f = document.createElement('span');
    f.className = 'float ' + cls;
    f.textContent = text;
    if (delay) f.style.animationDelay = delay + 's';
    tile.appendChild(f);
    setTimeout(function () { f.remove(); }, 1700 + (delay || 0) * 1000);
  }
 
  // ------------------------------------------------------------ replays
  // Every client keeps a compact log of the rounds it saw. It can be played
  // back here, or shared as a link (the whole match lives in the URL).
  var replayLog = {};
  var OUT_CODE = { claim: 'c', trapped: 't', clash: 'x', cursed: 'u', dragon: 'd', none: 'n' };
  var CODE_OUT = { c: 'claim', t: 'trapped', x: 'clash', u: 'cursed', d: 'dragon', n: 'none' };
  function recordRound(r) {
    var rd = r.round, res = rd.result || {};
    var log = replayLog[r.matchId];
    var ids = activeIds(r);
    if (!log) {
      var lk = looks(r);
      log = replayLog[r.matchId] = { v: 1, mode: r.mode, ev: r.event || null, ids: ids, halls: [], hk: [], rounds: [],
        p: ids.map(function (id) { var p = r.players[id]; return [p.name, lk[id].hex, lk[id].crest, p.hero || '', p.bot ? 1 : 0]; }) };
    }
    if (log.rounds.length && log.rounds[log.rounds.length - 1].n >= rd.n) return;
    var hk = (rd.hall || 1) + ':' + rd.values.join('') + rd.kinds;
    var hi = log.hk.indexOf(hk);
    if (hi === -1) { log.hk.push(hk); log.halls.push([rd.values.join(''), rd.kinds, rd.map || 'hall']); hi = log.halls.length - 1; }
    log.rounds.push({ n: rd.n, h: hi, u: usedOf(rd), c: rd.crown, x: rd.chest, d: rd.dragon, i: rd.ice || null,
      f: rd.frozen ? log.ids.indexOf(rd.frozen.by) + ':' + rd.frozen.i : null,
      r: log.ids.map(function (id) {
        var p = res[id] || {};
        var fl = (p.crown ? 'k' : '') + (p.chest ? 'h' : '') + (p.bonus ? 'b' : '') + (p.rush ? 'r' : '') + (p.shielded ? 's' : '') + (p.roll != null ? 'm' : '');
        return [p.claim, p.trap, p.trap2, p.delta || 0, OUT_CODE[p.outcome] || 'n', fl, p.stole || 0, p.robbed || 0, p.slay || 0, p.caught || 0];
      }) });
    log.win = null;
  }
  function packReplay(log, winnerId) {
    var data = { v: 1, mode: log.mode, ev: log.ev, p: log.p, halls: log.halls, rounds: log.rounds.map(function (x) { var y = {}; for (var k in x) if (x[k] !== null && x[k] !== undefined) y[k] = x[k]; return y; }),
      w: log.ids.indexOf(winnerId) };
    var b = btoa(unescape(encodeURIComponent(JSON.stringify(data))));
    return b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unpackReplay(str) {
    var b = str.replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';
    var d = JSON.parse(decodeURIComponent(escape(atob(b))));
    if (!d || d.v !== 1 || !d.rounds || !d.rounds.length) throw new Error('bad replay');
    return d;
  }

  /** A pretend room for replay step k (rounds 0..k already happened). */
  function replayRoom(d, k) {
    var ids = d.p.map(function (_, i) { return 'p' + i; });
    var players = {}, scores = {};
    d.p.forEach(function (p, i) {
      var c = L.COLORS.filter(function (x) { return x.hex === p[1]; })[0];
      players['p' + i] = { name: p[0], color: c ? c.id : null, crest: p[2], hero: p[3] || null, bot: !!p[4], seat: i, online: true };
      scores['p' + i] = 0;
    });
    for (var j = 0; j <= k; j++) d.rounds[j].r.forEach(function (x, i) { scores['p' + i] += x[3]; });
    var rr = d.rounds[k], hall = d.halls[rr.h];
    var result = {}, count = {}, fallen = [];
    rr.r.forEach(function (x, i) {
      var fl = x[5] || '';
      result['p' + i] = { claim: x[0], trap: x[1], trap2: x[2], delta: x[3], outcome: CODE_OUT[x[4]] || 'none',
        crown: fl.indexOf('k') !== -1, chest: fl.indexOf('h') !== -1, bonus: fl.indexOf('b') !== -1 ? 1 : 0, rush: fl.indexOf('r') !== -1,
        shielded: fl.indexOf('s') !== -1, roll: fl.indexOf('m') !== -1 ? x[3] : null, stole: x[6], robbed: x[7], slay: x[8], caught: x[9] };
      if (x[0] != null) count[x[0]] = (count[x[0]] || 0) + 1;
      [x[0], x[1], x[2]].forEach(function (t) { if (t != null && fallen.indexOf(t) === -1) fallen.push(t); });
    });
    var fz = rr.f ? String(rr.f).split(':') : null;
    var prevHall = k > 0 ? d.rounds[k - 1].h : -1;
    return {
      code: 'REPLAY', status: 'playing', mode: d.mode, event: d.ev, matchId: 'replay', hostId: 'none', players: players, scores: scores,
      streaks: {}, cards: {}, stats: {},
      round: { n: rr.n, phase: 'reveal', values: hall[0].split('').map(Number), kinds: hall[1], map: hall[2], hall: rr.h + 1,
        fresh: rr.h !== prevHall, used: rr.u, crown: rr.c == null ? null : rr.c, chest: rr.x == null ? null : rr.x,
        dragon: rr.d == null ? null : rr.d, ice: rr.i || null, frozen: fz ? { by: 'p' + fz[0], i: +fz[1] } : null,
        startAt: 0, deadline: 0, revealEnd: now() + L.REVEAL_MS, result: result,
        clashes: Object.keys(count).filter(function (t) { return count[t] > 1; }).map(Number), fallen: fallen }
    };
  }

  function replayStep() {
    clearTimeout(replay.t);
    var d = replay.data, k = replay.k;
    room = replayRoom(d, k);
    renderGame(room);
    $('rp-round').textContent = 'Round ' + (k + 1) + ' / ' + d.rounds.length;
    $('rp-play').textContent = replay.playing ? '⏸' : '▶';
    var last = k === d.rounds.length - 1;
    if (last && d.w >= 0) {
      revealTimers.push(setTimeout(function () {
        els.status.className = 'status-line locked';
        els.status.textContent = '🏁 ' + d.p[d.w][0] + ' wins the battle!';
        FX.confetti(60);
      }, 2400));
    }
    if (replay.playing && !last) replay.t = setTimeout(function () { replay.k++; replayStep(); }, L.REVEAL_MS + 700);
    else if (last) { replay.playing = false; $('rp-play').textContent = '↺'; }
  }
  function startReplay(d) {
    if (replay.on) exitReplay(true);
    replay = { on: true, data: d, k: 0, playing: true, t: null };
    shownMatch = null; shownRound = 0; shownReveal = 0; shownHall = null; hudKey = '';
    document.body.classList.add('replaying');
    document.body.classList.remove('spectating');
    els.banner.hidden = true;
    replayStep();
  }
  function exitReplay(silent) {
    if (!replay.on) return;
    clearTimeout(replay.t);
    clearReveal();
    replay = { on: false };
    document.body.classList.remove('replaying');
    if (/^#replay=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    shownMatch = null; shownRound = 0; shownReveal = 0; shownHall = null; hudKey = '';
    room = liveRoom;
    if (liveRoom && roomCode) { if (!silent) onRoom(liveRoom); }
    else { room = null; show('home'); }
  }
  $('rp-play').addEventListener('click', function () {
    if (!replay.on) return;
    if (replay.k === replay.data.rounds.length - 1 && !replay.playing) { replay.k = 0; replay.playing = true; }
    else replay.playing = !replay.playing;
    replayStep();
  });
  $('rp-prev').addEventListener('click', function () { if (!replay.on) return; replay.k = Math.max(0, replay.k - 1); replay.playing = false; replayStep(); });
  $('rp-next').addEventListener('click', function () { if (!replay.on) return; replay.k = Math.min(replay.data.rounds.length - 1, replay.k + 1); replay.playing = false; replayStep(); });
  $('rp-exit').addEventListener('click', function () { exitReplay(false); });

  function myReplay(r) { var log = replayLog[r && r.matchId]; return log && log.rounds.length ? log : null; }
  $('btn-watch-replay').addEventListener('click', function () {
    var log = myReplay(room);
    if (log) startReplay(unpackReplay(packReplay(log, room.winner)));
  });
  $('btn-share-replay').addEventListener('click', function () {
    var log = myReplay(room);
    if (!log) return;
    var url = location.origin + location.pathname + '#replay=' + packReplay(log, room.winner);
    copyText(url).then(function (ok) { toast(ok ? '🔗 Replay link ready to share!' : 'Could not copy the link.'); });
  });

  // ------------------------------------------------------------ team chat (only your teammate sees it)
  var TEAM_MSG = ['⬅ I take the left', '➡ I take the right', '👑 Trap the crown!', '⚠ Careful!'];
  var pingAim = false, seenTeamMsg = 0;
  function myTeam(r) { return r && r.teams && r.teams[myId]; }
  els.teamToggle = $('team-toggle'); els.teamChat = $('team-chat');
  els.teamToggle.addEventListener('click', function () { els.teamChat.hidden = !els.teamChat.hidden; els.emotes.hidden = true; });
  els.teamChat.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-t]');
    if (!b || !room || !myTeam(room)) return;
    els.teamChat.hidden = true;
    if (b.dataset.t === 'ping') { pingAim = true; toast('📍 Tap a door to point at it for your teammate.'); return; }
    sendTeam({ m: +b.dataset.t });
  });
  function sendTeam(x) {
    x.by = myId; x.t = now();
    net.set('rooms/' + roomCode + '/teamchat/' + myTeam(room), x);
    Sound.emote();
    toast('📣 Sent to your teammate');
  }
  function renderTeamChat(r) {
    var t = myTeam(r);
    els.teamToggle.hidden = !t || r.status !== 'playing' || replay.on;
    if (!t) return;
    var x = r.teamchat && r.teamchat[t];
    if (!x || x.t === seenTeamMsg || x.by === myId || now() - x.t > 8000) return;
    seenTeamMsg = x.t;
    var who = playerName(r, x.by);
    if (typeof x.i === 'number' && tileEl(x.i)) {
      var tl = tileEl(x.i);
      tl.classList.remove('pinged'); void tl.offsetWidth; tl.classList.add('pinged');
      setTimeout(function () { tl.classList.remove('pinged'); }, 4000);
      toast('📍 ' + who + ' points at a door');
    } else if (TEAM_MSG[x.m]) toast('📣 ' + who + ': ' + TEAM_MSG[x.m]);
    Sound.emote();
    buzz([15, 40, 15]);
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
 
  // ------------------------------------------------------------ throwable stickers
  var STICKERS = [['🍅', 'splat'], ['🥚', 'splat'], ['🌹', 'love'], ['🧀', 'splat'], ['⭐', 'love']];
  var throwAim = -1, seenThrow = {};
  function rivalsOf(r) { return activeIds(r).filter(function (id) { return id !== myId; }); }
  function setThrowAim(s) {
    throwAim = s;
    els.players.classList.toggle('aiming', s >= 0);
  }
  function throwAt(to) {
    var s = throwAim;
    setThrowAim(-1);
    if (s < 0 || !roomCode || !room) return;
    net.set('rooms/' + roomCode + '/throws/' + myId, { s: s, to: to, t: now() });
    tut('sticker');
    els.emotes.classList.add('cooldown');
    setTimeout(function () { els.emotes.classList.remove('cooldown'); }, 2500);
  }
  els.emotes.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-s]');
    if (!b || !room || els.emotes.classList.contains('cooldown') || isWatcher(room)) return;
    els.emotes.hidden = true;
    var rivals = rivalsOf(room);
    if (!rivals.length) return;
    setThrowAim(+b.dataset.s);
    if (rivals.length === 1) return throwAt(rivals[0]);
    toast('🎯 Tap a rival\'s shield to throw your ' + STICKERS[throwAim][0]);
  });
  els.players.addEventListener('click', function (e) {
    if (throwAim < 0) return;
    var hp = e.target.closest('.hp');
    if (!hp || hp.dataset.id === myId) { setThrowAim(-1); return; }
    throwAt(hp.dataset.id);
  });
  function flyThrow(from, to, s) {
    var a = hpEl(from), b = hpEl(to);
    if (!a || !b) return;
    var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    var x0 = ra.left + ra.width / 2, y0 = ra.top + ra.height / 2, x1 = rb.left + rb.width / 2, y1 = rb.top + rb.height / 2;
    var el = document.createElement('div');
    el.className = 'thrown';
    el.textContent = STICKERS[s][0];
    document.body.appendChild(el);
    var lift = Math.max(60, Math.abs(x1 - x0) * 0.4);
    var anim = el.animate ? el.animate([
      { transform: 'translate(' + x0 + 'px,' + y0 + 'px) rotate(0) scale(0.6)' },
      { transform: 'translate(' + (x0 + x1) / 2 + 'px,' + (Math.min(y0, y1) - lift + 80) + 'px) rotate(360deg) scale(1.4)', offset: 0.5 },
      { transform: 'translate(' + x1 + 'px,' + y1 + 'px) rotate(720deg) scale(1)' }
    ], { duration: 650, easing: 'cubic-bezier(.3,.1,.5,1)' }) : null;
    Sound.whoosh();
    var land = function () {
      el.remove();
      var sp = document.createElement('span');
      sp.className = 'sticker-hit ' + STICKERS[s][1];
      sp.textContent = STICKERS[s][0];
      b.appendChild(sp);
      setTimeout(function () { sp.remove(); }, 1800);
      b.classList.remove('hit-wobble'); void b.offsetWidth; b.classList.add('hit-wobble');
      if (STICKERS[s][1] === 'splat') { Sound.splat(); FX.burstAt(b, 'dust', 10); } else { Sound.emote(); FX.burstAt(b, 'spark', 12); }
      if (to === myId) buzz(STICKERS[s][1] === 'splat' ? [40] : [15, 30, 15]);
    };
    if (anim) anim.onfinish = land; else setTimeout(land, 650);
  }
  function renderThrows(r) {
    var th = r.throws || {};
    Object.keys(th).forEach(function (id) {
      var x = th[id];
      if (!x || !STICKERS[x.s] || x.t === seenThrow[id] || now() - x.t > 4000) return;
      seenThrow[id] = x.t;
      if (r.status !== 'playing') return;
      setTimeout(function () { if (room && room.status === 'playing') flyThrow(id, x.to, x.s); }, Math.max(0, Math.min(3000, x.t - now())));
    });
  }

  function renderEmotes(r) {
    renderThrows(r);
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
        var vsOn = !$('match-ov').hidden && $('match-ov').classList.contains('vs');
        var vc = vsOn && $('match-ov').querySelector('.vs-count');
        if (vc) {
          els.countdown.dataset.vs = '1';
          if (vc.textContent !== String(c)) { vc.textContent = c; vc.classList.remove('pop'); void vc.offsetWidth; vc.classList.add('pop'); if (c <= 3) Sound.tick(false); }
        } else if (c <= 3 && (rd.n === 1 || rd.cd) && (els.countdown.hidden || els.countdown.dataset.c !== String(c))) {
          els.countdown.hidden = false;
          els.countdown.dataset.c = c;
          els.countdown.innerHTML = '<span class="pop">' + c + '</span>';
          Sound.tick(false);
        }
        els.board.classList.add('locked');
        label = ((rd.ms || L.ROUND_MS) / 1000).toFixed(1);
      } else {
        if (!els.countdown.hidden || els.countdown.dataset.vs) {
          els.countdown.hidden = true;
          delete els.countdown.dataset.vs;
          Sound.go();
        }
        var left = rd.deadline - t;
        if (left > 0) {
          if (els.board.classList.contains('locked')) {
            els.board.classList.remove('locked');
            setMode(mode);
          }
          fill = left / (rd.ms || L.ROUND_MS);
          label = rd.ms >= 600000 ? '∞' : (left / 1000).toFixed(1);
          if (rd.ms >= 600000) { fill = 1; left = 99999; }
          cls = left < 2500 ? 'danger' : left < 4500 ? 'warn' : '';
          var sec = Math.ceil(left / 1000);
          if (sec <= 3 && lastTick !== sec) { lastTick = sec; Sound.tick(sec === 1); }
          if (left < 5000 && rd.ms < 600000) Sound.tense();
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
    var win = myWin(r);
    var md = modeOf(r);
    var interlude = !!r.interlude;
    var tour = !!(md.tourney && r.tourney);
    var inBout = ids.indexOf(myId) !== -1;
    var inTour = tour && tSlots(r).indexOf(myId) !== -1;
    var title = $('result-title');
    var tt, eb;
    if (tour && interlude) {
      tt = win ? 'BOUT WON' : inBout ? 'KNOCKED OUT' : 'BOUT OVER';
      eb = win ? 'Onward to the next bout!' : playerName(r, r.winner) + ' wins the bout';
    } else if (tour) {
      tt = win ? 'CHAMPION' : inTour ? 'DEFEAT' : 'TOURNEY OVER';
      eb = win ? 'Champion of the Realm!' : playerName(r, r.winner) + ' is Champion of the Realm';
    } else if (r.raid) {
      tt = win ? 'BOSS SLAIN' : 'THE BOSS WINS';
      eb = r.raid.siege ? (r.winTeam === 'A' ? '🏆 The knights stormed the castle! MVP: ' + playerName(r, r.winner) : 'The castle archers held the walls. Regroup and storm it again!')
        : r.winTeam === 'A' ? '🏆 The knights brought down ' + playerName(r, 'boss') + '! MVP: ' + playerName(r, r.winner) : playerName(r, 'boss') + ' hoarded ' + r.raid.target + ' gold. Regroup and try again!';
    } else if (r.teams) {
      tt = !inBout ? 'BATTLE OVER' : win ? 'VICTORY' : 'DEFEAT';
      var mates = ids.filter(function (id) { return r.teams[id] === r.winTeam; }).map(function (id) { return playerName(r, id); });
      eb = 'Team ' + TEAM_NAME[r.winTeam] + ' wins!';
    } else if (!inBout) {
      tt = 'BATTLE OVER'; eb = playerName(r, r.winner) + ' claims the crown';
    } else {
      tt = interlude ? (win ? 'GAME WON' : 'GAME LOST') : win ? 'VICTORY' : 'DEFEAT';
      eb = win ? 'You outsmarted them all' : playerName(r, r.winner) + (interlude ? ' takes this game' : ' claims the crown');
    }
    if (r.round && r.round.duelWon && !tour) eb = (win ? '⚔ You won the sudden-death duel!' : '⚔ ' + playerName(r, r.winner) + ' won the sudden-death duel');
    title.textContent = tt;
    title.className = 'result-title ' + (win ? 'win' : 'lose');
    document.querySelector('.result-card').classList.toggle('lost', !win);
    $('result-eyebrow').textContent = eb;
    $('bracket').innerHTML = tour ? bracketHTML(r) : '';
    document.querySelector('.result-card .stats').hidden = !inBout || !!(tour && !interlude && !inBout);
    $('btn-to-hall').hidden = !(tour && interlude && inBout);
    if (tour && interlude) settleCall(r);
    // 9.0: Team Battle shows the two sides first, big and simple.
    var tsEl = $('team-score');
    if (r.teams && !r.raid) {
      var tsc = L.teamScores(r.scores, r.teams);
      var side = function (t) {
        var mem = ids.filter(function (id) { return r.teams[id] === t; });
        return '<div class="ts-side t' + t + (r.winTeam === t ? ' won' : '') + (r.teams[myId] === t ? ' mine' : '') + '"><small>' + (r.winTeam === t ? '🏆 ' : '') + 'Team ' + TEAM_NAME[t] + '</small><b>' + (tsc[t] || 0) + '</b>' +
          '<span>' + mem.map(function (id) { return '<i>' + shieldSVG(lk[id].hex, lk[id].crest, '', lk[id]) + esc(id === myId ? 'You' : shortName(r, id)) + ' · ' + (r.scores[id] || 0) + '</i>'; }).join('') + '</span></div>';
      };
      tsEl.innerHTML = side('A') + '<span class="ts-vs">VS</span>' + side('B');
      tsEl.hidden = false;
    } else { tsEl.hidden = true; tsEl.innerHTML = ''; }
    $('rank-list').hidden = !!(r.teams && !r.raid);
    var sl = $('series-line');
    if (r.teams) {
      var ts = L.teamScores(r.scores, r.teams);
      sl.textContent = r.raid ? 'Boss Raid · Knights dealt ' + ts.A + ' of ' + r.raid.hp + ' HP · Boss hoarded ' + ts.B + '/' + r.raid.target
        : 'Team Battle';
    } else if (tour) {
      var nb = interlude ? L.nextBout(tSlots(r), tWins(r)) : null;
      sl.textContent = 'Tournament' + (nb ? ' · Next: ' + playerName(r, nb.a) + ' vs ' + playerName(r, nb.b) : '');
    } else if (r.series) {
      var sw = r.series.wins || {};
      sl.textContent = 'Best of 3 · ' + activeIds(r).map(function (id) { return shortName(r, id) + ' ' + (sw[id] || 0); }).join(' · ');
    } else sl.textContent = md.name;
 
    var medals = ['🥇', '🥈', '🥉', '4th'];
    $('rank-list').innerHTML = ids.slice().sort(function (a, b) { return (r.scores[b] || 0) - (r.scores[a] || 0); }).map(function (id, i) {
      var p = r.players[id];
      return '<li class="' + (id === myId ? 'me' : '') + '" style="--i:' + i + '"><span class="medal">' + medals[i] + '</span>' +
        '<span class="avatar">' + shieldSVG(lk[id].hex, lk[id].crest, '', lk[id]) + '</span><span class="rn">' + esc(p.name) +
        (id === myId ? ' (you)' : '') + (p.left ? ' <small>left</small>' : '') + '</span>' +
        (r.raid ? (r.players[id] && r.players[id].boss ? '<span class="team-tag tB">Boss</span>' : '') : r.teams ? '<span class="team-tag t' + r.teams[id] + '">' + TEAM_NAME[r.teams[id]] + '</span>' : '') + '<span class="rs">' + (r.scores[id] || 0) + '</span></li>';
    }).join('');
    $('res-crowns').textContent = interlude ? '' : crownsLine(r);
    var st = (r.stats && r.stats[myId]) || blankStats();
    $('stat-gold').textContent = (r.scores && r.scores[myId]) || 0;
    $('stat-traps').textContent = st.sprung || 0;
    $('stat-hit').textContent = st.hit || 0;
    $('stat-clash').textContent = st.clash || 0;
    $('stat-treasure').textContent = st.treasure || 0;
    $('stat-streak').textContent = st.best || 0;
    $('stat-rounds').textContent = r.round ? r.round.n : 0;
    // 8.21: the winner strikes a pose, with their banner and best numbers.
    var wId = r.raid && r.winTeam !== 'A' ? 'boss' : r.winner, wp = wId && r.players[wId], wh = wp && L.HEROES[wp.hero];
    var vp = $('vpose');
    if (false && wh && !interlude && !tour) {   // 9.0: the pose made the screen scroll; the crown is enough
      var wst = (r.stats && r.stats[wId]) || blankStats();
      vp.className = 'vpose pose-' + wp.hero + (win ? ' mine' : '');
      vp.innerHTML = '<span class="vp-rays"></span><span class="vp-shield">' + shieldSVG(lk[wId] ? lk[wId].hex : '#3060c0', lk[wId] ? lk[wId].crest : 'cross', '', lk[wId]) + '</span>' +
        '<span class="vp-hero' + (wp.hl ? ' look-' + wp.hl : '') + '">' + ic(wh.icon) + '</span>' +
        '<span class="vp-spark s1">✨</span><span class="vp-spark s2">✨</span><span class="vp-spark s3">⭐</span>' +
        '<div class="vp-stats"><b>' + esc(playerName(r, wId)) + '</b><small>' + esc(wh.name) + (wh.ab ? ' · ' + wh.abIcon + ' ' + esc(wh.abName) : '') + '</small></div>';
      vp.hidden = false;
      $('result-crown').style.display = 'none';
    } else { vp.hidden = true; $('result-crown').style.display = ''; }
    $('highlights').innerHTML = highlights(r, ids, lk);
    paintCoachTip(r, st, interlude);
    $('chronicle').innerHTML = '';   // 9.0: no gold chart on the result screen
    $('replay-row').hidden = !myReplay(r);
    if (r.matchId !== recordedShown) { $('purse-note').hidden = true; recordedShown = r.matchId; $('more-stats').hidden = true; $('btn-report').classList.remove('on'); }
    renderClimbRow(r);
 
    var rb = $('btn-rematch');
    var others = roomIds(r).filter(function (id) { return id !== myId && !r.players[id].bot && r.players[id].online; });
    var canGo = others.length || roomIds(r).some(function (id) { return r.players[id].bot; });
    rb.hidden = isWatcher(r);
    var sb = $('btn-same');
    sb.hidden = true;   // 9.1: just Rematch and Leave
    sb.disabled = !!r.rematch;
    if (L.MODES[r.mode]) { sb.innerHTML = ic('⚡') + ' ' + (r.rematch ? 'To battle…' : 'Play ' + esc(L.MODES[r.mode].name) + ' again'); sb.title = 'Same mode again: ' + L.MODES[r.mode].name; }
    clearInterval(nextGameTimer);
    if (interlude) {
      rb.disabled = true;
      var tickBtn = function () {
        var s = Math.max(0, Math.ceil((r.nextAt - now()) / 1000));
        rb.textContent = (tour ? 'Next bout in ' : 'Next game in ') + s + '…';
      };
      tickBtn();
      nextGameTimer = setInterval(tickBtn, 250);
    } else {
      rb.disabled = !canGo || !!r.rematch;
      rb.textContent = !canGo ? 'Your rivals have left' : r.rematch ? 'To battle…' :
        typeof r.campaign === 'number' ? (win ? 'Fight again' : 'Try again') : 'Rematch';
    }
 
    var key = 'end-' + r.matchId;
    if (shownMatch !== key) {
      shownMatch = key;
      (win ? Sound.win : Sound.lose)();
      buzz(win ? [80, 60, 80, 60, 220] : [180]);
      var wp = r.players && r.players[r.winner];
      var dance = wp && !wp.bot && wp.dance && L.shopItem('dance', wp.dance) ? wp.dance : 'confetti';
      if (win || dance !== 'confetti') celebrate(dance, !!interlude);
      if (win) {
        setTimeout(function () { FX.burstAt($('result-crown'), 'gold', 50); }, 500);
      }
      recordResult(r);
    }
  }
 
  // ------------------------------------------------------------ 9.0 tournament: bracket, hall, calls, cheers
  var ROUND_NAMES = ['Quarter-finals', 'Semi-finals', 'Final'], ROUND_SHORT = ['Quarters', 'Semis', 'Final'];
  function tRoundName(rounds, r) { return ROUND_NAMES.slice(3 - rounds)[r] || 'Round ' + (r + 1); }
  function tName(r, id) { return playerName(r, id).replace(/^(Sir|Lady|Dame|Lord) /, '').slice(0, 9); }
  /** Live score of a computer-only bout that is running beside a human bout. */
  function simScore(r, idx, m) {
    var sm = r.tourney && r.tourney.sim && r.tourney.sim[idx];
    if (!sm) return null;
    var tg = L.MODES.tourney.target;
    var pr = Math.min(0.93, Math.max(0.05, (now() - sm.t0) / 110000));
    var ws = Math.min(tg - 1, Math.round(pr * (tg - 1))), ls = Math.min(sm.l, Math.round(pr * sm.l * 1.15));
    return sm.w === m.a ? [ws, ls] : [ls, ws];
  }
  function boutScore(r, m) {
    var sc = r.tourney && r.tourney.sc && r.tourney.sc[m.idx];
    if (sc === 'wo') return ['✓', '—'];
    if (sc) return String(sc).split(':');
    if (r.tourney && r.tourney.cur === m.idx && !m.w && r.scores && r.scores[m.a] !== undefined) return [r.scores[m.a] || 0, r.scores[m.b] || 0];
    return simScore(r, m.idx, m);
  }
  /** The next bout with a human in it (the one the host will start next). */
  function nextHumanBout(r) {
    var slots = tSlots(r), wins = tWins(r);
    return readyBouts(slots, wins).filter(function (x) { return !botOnly(r, x.m); })[0] || null;
  }
  function boutState(r, m) {
    if (m.w) return 'done';
    var t = r.tourney || {};
    if (r.status === 'playing' && t.cur === m.idx) return 'live';
    if (t.sim && t.sim[m.idx]) return 'live';
    if (r.status === 'over' && r.interlude) { var nx = nextHumanBout(r); if (nx && nx.m.idx === m.idx) return 'next'; }
    return m.a && m.b ? 'ready' : 'wait';
  }
  /** Tournament bracket: rounds left to right, lines joining each pair, scores, LIVE and NEXT tags. */
  function bracketHTML(r, big) {
    var slots = tSlots(r), wins = tWins(r), rounds = L.bracket(slots, wins), lk = looks(r);
    var champ = rounds.length ? rounds[rounds.length - 1][0].w : null;
    function row(id, m, k, sc) {
      if (!id) return '<div class="bk-p tbd"><span class="bk-sh"></span><span class="bk-n">TBD</span><b class="bk-s"></b></div>';
      var p = r.players[id] || {};
      var cls = (m.w === id ? ' won' : m.w ? ' lost' : '') + (id === myId ? ' me' : '');
      return '<div class="bk-p' + cls + '"><span class="bk-sh">' + (lk[id] ? shieldSVG(lk[id].hex, lk[id].crest, '', lk[id]) : '') + '</span>' +
        '<span class="bk-n' + (p.bot ? ' bot' : '') + '"' + (p.bot ? ' title="Computer knight"' : '') + '>' + esc(id === myId ? 'You' : tName(r, id)) + '</span>' +
        '<b class="bk-s">' + (sc ? esc(String(sc[k])) : '') + '</b></div>';
    }
    var tags = { live: '<span class="bk-tag live">● LIVE</span>', next: '<span class="bk-tag next">NEXT</span>', done: '', ready: '<span class="bk-tag">UP SOON</span>', wait: '' };
    function match(m) {
      var st = boutState(r, m), sc = boutScore(r, m);
      var mine = m.a === myId || m.b === myId;
      return '<div class="bk-m ' + st + (mine ? ' mine' : '') + '" data-idx="' + m.idx + '">' + tags[st] + row(m.a, m, 0, sc) + row(m.b, m, 1, sc) + '</div>';
    }
    var cols = rounds.map(function (rd, k) {
      var pairs = '';
      if (rd.length === 1) pairs = '<div class="bk-pair solo">' + match(rd[0]) + '</div>';
      else for (var i = 0; i < rd.length; i += 2) pairs += '<div class="bk-pair">' + match(rd[i]) + (rd[i + 1] ? match(rd[i + 1]) : '') + '</div>';
      return '<div class="bk-col' + (k ? ' later' : '') + '"><small>' + (ROUND_SHORT.slice(3 - rounds.length)[k] || 'Round ' + (k + 1)) + '</small><div class="bk-stack">' + pairs + '</div></div>';
    }).join('');
    var ch = '<div class="bk-champ' + (champ ? ' crowned' : '') + (champ === myId ? ' me' : '') + '"><small>Champ</small><div class="bk-cup">🏆</div>' +
      (champ ? '<span class="bk-sh">' + shieldSVG(lk[champ].hex, lk[champ].crest, '', lk[champ]) + '</span><b>' + esc(champ === myId ? 'You!' : tName(r, champ)) + '</b>' : '<b class="tbd">?</b>') + '</div>';
    return (big ? '' : '<p class="eyebrow">The bracket</p>') + '<div class="bk-scroll"><div class="bk" style="--cols:' + rounds.length + '">' + cols + ch + '</div></div>';
  }

  /** In a Tournament, knights who are not in the live bout wait in the Hall instead of the arena. */
  var hallWatch = null;     // matchId of a bout I chose to watch
  function hallMode(r) {
    if (!r || !r.tourney || !modeOf(r).tourney || r.final || replay.on) return false;
    if (r.status === 'playing') return !amPlaying(r) && hallWatch !== r.matchId;
    if (r.status === 'over' && r.interlude) return !(r.scores && r.scores[myId] !== undefined) || hallWatch === 'hall-' + r.matchId;
    return false;
  }
  var hallTimer = null, warm = { streak: 0, trap: -1, busy: false }, seer = { calls: 0, right: 0, paid: {} }, cheerSeen = 0;
  function myBet(r) { var b = r.tourney && r.tourney.bets && r.tourney.bets[myId]; return b ? { i: +String(b).split(':')[0], p: String(b).split(':')[1] } : null; }
  /** Pay out a correct call once the bout is settled (+5 gold). */
  function settleCall(r) {
    var b = myBet(r);
    if (!b || !r.tourney) return;
    var key = r.tourney.t0 + ':' + b.i, w = tWins(r)[b.i];
    if (!w || seer.paid[key]) return;
    seer.paid[key] = 1; seer.calls++;
    if (w === b.p) {
      seer.right++;
      profile.purse += 5; saveProfile(); applyCosmetics();
      toast('🔮 You called it! ' + playerName(r, w) + ' won. +5 🪙');
      Sound.chest();
    } else toast('🔮 ' + playerName(r, w) + ' won that one. Better luck on the next call!');
  }
  function renderHall(r) {
    show('thall');
    document.body.classList.remove('spectating');
    clearInterval(nextGameTimer);
    settleCall(r);
    var slots = tSlots(r), wins = tWins(r), rounds = L.bracket(slots, wins);
    var t = r.tourney, lk = looks(r);
    var live = r.status === 'playing' && typeof t.cur === 'number' ? rounds.reduce(function (a, rd) { return a.concat(rd); }, []).filter(function (m) { return m.idx === t.cur; })[0] : null;
    var liveR = live ? tRoundOf(slots, live.idx) : 0;
    var nx = nextHumanBout(r);
    $('th-stage').textContent = 'Tournament · ' + tRoundName(rounds.length, live ? liveR : nx ? nx.r : rounds.length - 1);
    // Where do I stand?
    var inTour = slots.indexOf(myId) !== -1;
    var out = inTour && wins.some(function (w, i) {
      var m = rounds.reduce(function (a, rd) { return a.concat(rd); }, []).filter(function (x) { return x.idx === i; })[0];
      return m && w && w !== myId && (m.a === myId || m.b === myId);
    });
    var myNext = null;
    rounds.forEach(function (rd) { rd.forEach(function (m) { if (!myNext && !m.w && (m.a === myId || m.b === myId)) myNext = m; }); });
    var st;
    if (!inTour) st = '👁 You are watching this tournament.';
    else if (out) st = '💔 You were knocked out. Call the winners and cheer on the rest!';
    else if (myNext && myNext.a && myNext.b) {
      var foe = myNext.a === myId ? myNext.b : myNext.a;
      st = '⚔️ Your next bout: <b>You vs ' + esc(playerName(r, foe)) + '</b>. ' + (r.status === 'over' ? 'Get ready!' : 'Waiting for the live bout to finish…');
    } else if (myNext) st = '✅ You are through! Waiting to see who you face next…';
    else st = '⏳ Waiting for the other bouts…';
    $('th-status').innerHTML = st;
    var upNext = !!(nx && (nx.m.a === myId || nx.m.b === myId) && r.status === 'over');
    $('th-status').className = 'th-status' + (upNext ? ' up' : out ? ' out' : '');
    if (upNext) $('th-status').innerHTML = '⚔️ <b>You’re up next!</b> You vs <b>' + esc(playerName(r, nx.m.a === myId ? nx.m.b : nx.m.a)) + '</b>';
    // The live (or just finished) bout.
    var html = '';
    var bet = myBet(r);
    function side(id, sc, cls) {
      var p = r.players[id] || {};
      return '<div class="th-f ' + cls + (id === myId ? ' me' : '') + '"><span class="th-sh">' + shieldSVG(lk[id].hex, lk[id].crest, '', lk[id]) + '</span>' +
        '<b>' + esc(id === myId ? 'You' : playerName(r, id)) + '</b><small>' + (p.bot ? '🤖 Computer' : p.hero && L.HEROES[p.hero] ? L.HEROES[p.hero].icon + ' ' + L.HEROES[p.hero].name : 'Knight') + '</small>' +
        '<span class="th-sc">' + sc + '</span></div>';
    }
    if (live) {
      var tg = modeOf(r).target, sa = (r.scores && r.scores[live.a]) || 0, sb = (r.scores && r.scores[live.b]) || 0;
      var canBet = live.a !== myId && live.b !== myId && !(bet && bet.i === live.idx) && r.round && r.round.n <= 3;
      var betLine = bet && bet.i === live.idx ? '<p class="th-called">🔮 You called <b>' + esc(playerName(r, bet.p)) + '</b> to win</p>'
        : canBet ? '<p class="th-call-head">🔮 Who wins? Call it for +5 🪙</p><div class="th-call"><button class="btn sm" data-call="' + esc(live.a) + '">' + esc(tName(r, live.a)) + '</button><button class="btn sm" data-call="' + esc(live.b) + '">' + esc(tName(r, live.b)) + '</button></div>'
        : '<p class="th-called muted">Calls close after round 3</p>';
      html = '<div class="th-bout live"><span class="bk-tag live">● LIVE · Round ' + ((r.round && r.round.n) || 1) + '</span>' +
        '<div class="th-vs">' + side(live.a, sa, sa >= sb ? 'lead' : '') + '<span class="th-x">VS</span>' + side(live.b, sb, sb > sa ? 'lead' : '') + '</div>' +
        '<div class="th-bars"><i style="width:' + Math.min(100, 100 * sa / tg) + '%"></i><i class="b" style="width:' + Math.min(100, 100 * sb / tg) + '%"></i></div>' +
        '<p class="th-first">First to ' + tg + ' gold</p>' +
        '<div class="th-cheer"><button class="btn ghost sm" data-cheer="' + esc(live.a) + '">📣 Cheer ' + esc(tName(r, live.a)) + '</button><button class="btn ghost sm" data-cheer="' + esc(live.b) + '">📣 Cheer ' + esc(tName(r, live.b)) + '</button></div>' +
        betLine + '<button class="btn primary sm th-watch-in" data-watch>👁 Watch live</button></div>';
    } else if (r.status === 'over' && r.interlude) {
      var lm = rounds.reduce(function (a, rd) { return a.concat(rd); }, []).filter(function (m) { return m.idx === t.last; })[0];
      var sc = lm ? boutScore(r, lm) : null;
      html = '<div class="th-bout done">' + (lm && lm.w ? '<p class="th-result">🏁 <b>' + esc(lm.w === myId ? 'You' : playerName(r, lm.w)) + '</b> ' + (lm.w === myId ? 'won ' : 'wins ') + (sc ? esc(sc[0] + '–' + sc[1]) : '') + '</p>' : '') +
        (nx ? '<p class="th-next">Next up: <b>' + esc(playerName(r, nx.m.a)) + '</b> vs <b>' + esc(playerName(r, nx.m.b)) + '</b></p>' : '') +
        '<p class="th-count" id="th-count"></p></div>';
    }
    $('th-live').innerHTML = html;
    // Other bouts running at the same time.
    var others = rounds.reduce(function (a, rd) { return a.concat(rd); }, []).filter(function (m) { return t.sim && t.sim[m.idx]; });
    $('th-others').innerHTML = others.length ? '<p class="eyebrow">Also fighting now</p>' + others.map(function (m) {
      var sc = simScore(r, m.idx, m) || [0, 0];
      return '<div class="th-o"><span class="bk-tag live">● LIVE</span><span>' + esc(tName(r, m.a)) + '</span><b>' + sc[0] + ' – ' + sc[1] + '</b><span>' + esc(tName(r, m.b)) + '</span></div>';
    }).join('') : '';
    $('th-bracket').innerHTML = bracketHTML(r, true);
    $('th-seer').innerHTML = seer.calls ? '🔮 Your calls: <b>' + seer.right + ' of ' + seer.calls + '</b> right' + (seer.right ? ' · +' + seer.right * 5 + ' 🪙' : '') : '';
    $('th-watch').hidden = true;   // 9.0: the Watch button sits inside the live bout card
    if (!els.thDoors.children.length) warmDeal();
    // Cheers float up for everyone in the Hall.
    var ch = t.cheer;
    if (ch && ch.t !== cheerSeen && now() - ch.t < 4000) { cheerSeen = ch.t; floatCheer(playerName(r, ch.by), playerName(r, ch.to)); }
    clearInterval(hallTimer);
    hallTimer = setInterval(function () {
      if (!room || document.body.getAttribute('data-screen') !== 'thall') { clearInterval(hallTimer); return; }
      var c = $('th-count');
      if (c && room.nextAt) c.textContent = 'Next bout in ' + Math.max(0, Math.ceil((room.nextAt - now()) / 1000)) + '…';
      // Computer bouts tick along.
      if (room.tourney && room.tourney.sim && Object.keys(room.tourney.sim).length) {
        $('th-bracket').innerHTML = bracketHTML(room, true);
        var rows = document.querySelectorAll('#th-others .th-o b');
        var list = L.bracket(tSlots(room), tWins(room)).reduce(function (a, rd) { return a.concat(rd); }, []).filter(function (m) { return room.tourney.sim[m.idx]; });
        list.forEach(function (m, k) { var sc = simScore(room, m.idx, m); if (rows[k] && sc) rows[k].textContent = sc[0] + ' – ' + sc[1]; });
      }
    }, 500);
  }
  function floatCheer(from, to) {
    var f = document.createElement('span');
    f.className = 'th-float';
    f.style.left = (15 + Math.random() * 70) + '%';
    f.innerHTML = '📣 <b>' + esc(from) + '</b> cheers ' + esc(to) + '!';
    $('th-floats').appendChild(f);
    setTimeout(function () { f.remove(); }, 2600);
  }
  els.thDoors = $('th-doors');
  /** A tiny game for the wait: four doors, one trap. */
  function warmDeal() {
    warm.trap = Math.floor(Math.random() * 4); warm.busy = false;
    var v = [2, 3, 4, 5].sort(function () { return Math.random() - 0.5; });
    els.thDoors.innerHTML = v.map(function (x, i) { return '<button class="th-door" data-wd="' + i + '"><span>' + x + '</span></button>'; }).join('');
    $('th-warm-score').textContent = warm.streak ? '🔥 ' + warm.streak + ' safe in a row · best ' + (profile.warmBest || warm.streak) : 'Pick a door. One hides a trap.' + (profile.warmBest ? ' Best: ' + profile.warmBest : '');
  }
  els.thDoors.addEventListener('click', function (e) {
    var b = e.target.closest('[data-wd]');
    if (!b || warm.busy) return;
    warm.busy = true;
    var i = +b.dataset.wd, hit = i === warm.trap;
    var ds = els.thDoors.children;
    for (var k = 0; k < ds.length; k++) ds[k].classList.add(k === warm.trap ? 'trap' : 'safe');
    b.classList.add('picked');
    if (hit) { Sound.tap('trap'); buzz([20, 40, 20]); warm.streak = 0; $('th-warm-score').textContent = '💀 Trapped! Streak lost.'; }
    else {
      Sound.tap('claim'); warm.streak++;
      if (warm.streak > (profile.warmBest || 0)) { profile.warmBest = warm.streak; saveProfile(); }
      $('th-warm-score').textContent = '✨ Safe! 🔥 ' + warm.streak + ' in a row';
      FX.burstAt(b, 'gold', 8);
    }
    setTimeout(warmDeal, 900);
  });
  $('th-live').addEventListener('click', function (e) {
    var c = e.target.closest('[data-call]'), h = e.target.closest('[data-cheer]');
    if (!room || !room.tourney) return;
    if (e.target.closest('[data-watch]')) { hallWatch = room.matchId; onRoom(room); return; }
    if (c && typeof room.tourney.cur === 'number') {
      net.set('rooms/' + roomCode + '/tourney/bets/' + myId, room.tourney.cur + ':' + c.dataset.call);
      Sound.tap('claim'); toast('🔮 Called it: ' + playerName(room, c.dataset.call) + ' to win');
    }
    if (h) {
      if (h.disabled) return;
      net.set('rooms/' + roomCode + '/tourney/cheer', { by: myId, to: h.dataset.cheer, t: now() });
      Sound.emote();
      h.disabled = true; setTimeout(function () { h.disabled = false; }, 2500);
    }
  });
  $('th-watch').addEventListener('click', function () { if (room) { hallWatch = room.matchId; onRoom(room); } });
  $('btn-game-hall').addEventListener('click', function () { if (room) { hallWatch = null; onRoom(room); } });
  $('btn-to-hall').addEventListener('click', function () { if (room) { hallWatch = 'hall-' + room.matchId; onRoom(room); } });
  $('th-leave').addEventListener('click', function () { leaveRoom(); });
  /** In the arena, a cheer for me shows up as a toast. */
  var cheerToastSeen = 0;
  function renderCheerToast(r) {
    var ch = r.tourney && r.tourney.cheer;
    if (!ch || ch.t === cheerToastSeen || now() - ch.t > 4000 || document.body.getAttribute('data-screen') !== 'game') return;
    cheerToastSeen = ch.t;
    if (ch.to === myId) { toast('📣 ' + playerName(r, ch.by) + ' is cheering for you!'); Sound.emote(); }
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
    if (questDone[r.matchId] || !r.scores || r.scores[myId] === undefined) return null;
    questDone[r.matchId] = 1;
    var st = (r.stats && r.stats[myId]) || {};
    var res = questState({
      wins: myWin(r) ? 1 : 0, matches: 1, gold: Math.max(0, (r.scores && r.scores[myId]) || 0),
      sprung: st.sprung || 0, treasure: st.treasure || 0, safe: st.safe || 0, cards: st.cards || 0
    });
    if (!res.just) return null;
    profile.gems = (profile.gems || 0) + L.GEMS_QUEST; saveProfile(); applyCosmetics();
    if (res.q.streak >= 3) earnDeeds(['devoted'], true);
    return res;
  }

  // ------------------------------------------------------------ squire's training (tutorial quest)
  if (!profile.train) profile.train = {};
  function trainCount() { return L.TRAINING.filter(function (x) { return profile.train[x.id]; }).length; }
  function tut(id) {
    if (profile.train[id] || !L.TRAINING.some(function (x) { return x.id === id; })) return;
    profile.train[id] = 1;
    profile.purse += L.TRAIN_GOLD;
    var all = trainCount() === L.TRAINING.length;
    if (all) profile.purse += L.TRAIN_BONUS;
    saveProfile();
    applyCosmetics();
    renderTraining();
    var x = L.TRAINING.filter(function (t) { return t.id === id; })[0];
    setTimeout(function () {
      toast(all ? '🎓 Training complete! +' + (L.TRAIN_GOLD + L.TRAIN_BONUS) + ' 🪙 You are a true knight!' : '📜 Lesson learned: ' + x.icon + ' +' + L.TRAIN_GOLD + ' 🪙 (' + trainCount() + '/' + L.TRAINING.length + ')');
      Sound.chest();
    }, 600);
  }
  function renderTraining() {
    var n = trainCount(), all = L.TRAINING.length;
    $('train-prog').textContent = n === all ? '✓' : n + '/' + all;
    $('train-fill').style.transform = 'scaleX(' + (n / all).toFixed(3) + ')';
    $('train-card').classList.toggle('done', n === all);
    var next = L.TRAINING.filter(function (x) { return !profile.train[x.id]; })[0];
    $('train-sub').textContent = next ? 'Next: ' + next.text : 'All lessons learned. Well done!';
    if ($('train-ring')) { $('train-ring').style.setProperty('--p', Math.round(100 * n / all) + '%'); $('train-ring-n').textContent = n + '/' + all; }
    if ($('train-next')) $('train-next').innerHTML = next ? '<span class="tn-ic">' + next.icon + '</span><span class="tn-t"><small>Next lesson</small><b>' + esc(next.text) + '</b></span><button class="btn primary sm" data-how="' + next.how + '">Show me ▶</button>'
      : '<span class="tn-ic">🎓</span><span class="tn-t"><b>All lessons learned!</b><small>You are a true knight.</small></span>';
    $('train-list').innerHTML = L.TRAINING.map(function (x, k) {
      var done = !!profile.train[x.id];
      return '<li class="' + (done ? 'done' : '') + (next && next.id === x.id ? ' now' : '') + '" style="--n:' + k + '"><button data-how="' + x.how + '" title="' + esc(x.text) + '"><span class="tl-ic">' + x.icon + '</span>' +
        (done ? '<i class="tg-ok">✓</i>' : '') + '<small>' + esc(x.text) + '</small></button></li>';
    }).join('');
  }
  $('train-card').addEventListener('click', function () { renderTraining(); $('modal-train').hidden = false; });
  function startLesson() {
    $('modal-train').hidden = true;
    profile.coached = false;          // switch the on-screen tips back on
    lessonMode = true;
    saveProfile();
    createRoom(true);
    setTimeout(function () { lessonMode = false; }, 4000);
  }
  var lessonMode = false;
  $('btn-lesson').addEventListener('click', startLesson);
  function trainHow(e) {
    var b = e.target.closest('button[data-how]');
    if (!b) return;
    var how = b.dataset.how;
    $('modal-train').hidden = true;
    if (how === 'lesson') startLesson();
    else if (how === 'armory') $('btn-armory').click();
    else if (how === 'climb') $('btn-climb').click();
    else if (how === 'shop') $('btn-shop').click();
    else if (how === 'friends') openFriends();
    else if (how === 'settings') $('btn-settings').click();
  }
  $('train-list').addEventListener('click', trainHow);
  $('train-next').addEventListener('click', trainHow);
  renderTraining();

  // ------------------------------------------------------------ season pass, hero levels, castle, trophies, profile card, themes
  (function initKeep() {
    var sk = L.seasonKey();
    if (!profile.season || profile.season.id !== sk) profile.season = { id: sk, xp: 0, got: 0 };
    profile.heroXp = profile.heroXp || {};
    profile.castle = profile.castle || {};
    profile.records = profile.records || {};
    saveProfile();
  })();
  function heroLv(h) { return L.heroLevel(profile.heroXp[h || profile.hero] || 0); }
  function favHero() {
    var best = profile.hero || 'knight';
    L.HERO_IDS.forEach(function (h) { if ((profile.heroXp[h] || 0) > (profile.heroXp[best] || 0)) best = h; });
    return best;
  }
  /** After each match: season XP, hero XP, records. Returns lines for the result screen. */
  function progressAfter(r, won) {
    var notes = [];
    var sc = (r.scores && r.scores[myId]) || 0;
    var xp = L.matchXP(sc, won, r.raid ? 10 : 0);
    var gxp = 0;   // 8.21: gear was retired
    if (gxp) xp += Math.round(xp * gxp / 100);
    var lvB = L.knightLevel(profile.xp);
    profile.xp += xp;
    var lvA = L.knightLevel(profile.xp);
    for (var lv = lvB + 1; lv <= lvA; lv++) {
      var opened = L.modesAt(lv).map(function (k) { return MODE_ICON[k] + ' ' + L.MODES[k].name; });
      notes.push('⭐ Level ' + lv + '!' + (opened.length ? ' New mode' + (opened.length > 1 ? 's' : '') + ': ' + opened.join(', ') : ''));
    }
    if (lvA > lvB) { profile.gems = (profile.gems || 0) + (lvA - lvB) * L.GEMS_PER_LEVEL; notes.push('💎 +' + (lvA - lvB) * L.GEMS_PER_LEVEL + ' gems for levelling up'); }
    if (lvA > lvB && !unlockAll) setTimeout(function () { showLevelUp(lvB, lvA); }, 2200);
    var beforeTier = L.tierOf(profile.season.xp);
    profile.season.xp += xp;
    var afterTier = L.tierOf(profile.season.xp);
    notes.push('🎟️ +' + xp + ' season XP' + (afterTier > beforeTier ? ' · Tier ' + afterTier + ' reached!' : ''));
    var h = (r.players[myId] && r.players[myId].hero) || profile.hero || 'knight';
    var hb = L.heroLevel(profile.heroXp[h] || 0);
    profile.heroXp[h] = (profile.heroXp[h] || 0) + xp;
    var ha = L.heroLevel(profile.heroXp[h]);
    if (ha > hb) {
      var look = L.HERO_LOOKS.filter(function (x) { return x.lv === ha; })[0];
      notes.push(L.HEROES[h].icon + ' ' + L.HEROES[h].name + ' reached level ' + ha + '!' + (look ? ' New look: ' + look.name + '!' : ''));
    }
    var rec = profile.records;
    rec.best = Math.max(rec.best || 0, sc);
    if (r.raid && won) rec.raids = (rec.raids || 0) + 1;
    if (r.round && r.round.duelWon === myId) rec.duels = (rec.duels || 0) + 1;
    saveProfile();
    renderKeepTiles();
    if (afterTier > beforeTier) setTimeout(function () { Sound.chest(); }, 1400);
    return notes;
  }
  function renderLevel() {
    var lv = myLevel(), xp = profile.xp || 0, a = L.levelXP(lv), b = L.levelXP(lv + 1);
    $('lv-num').textContent = lv;
    if (lv >= L.MAX_LEVEL) { $('lv-fill').style.width = '100%'; $('lv-xp').textContent = 'Max level!'; $('lv-next').textContent = 'Every battle mode is open!'; return; }
    $('lv-fill').style.width = Math.max(4, Math.min(100, (xp - a) / Math.max(1, b - a) * 100)) + '%';
    $('lv-xp').textContent = (xp - a) + ' / ' + (b - a) + ' XP';
    var nextLv = null;
    for (var l = lv + 1; l <= 20 && !nextLv; l++) if (L.modesAt(l).length) nextLv = l;
    $('lv-next').textContent = unlockAll || !nextLv ? 'Every battle mode is open!' :
      'Level ' + nextLv + ' opens: ' + L.modesAt(nextLv).map(function (k) { return MODE_ICON[k] + ' ' + L.MODES[k].name; }).join(', ');
  }
  function renderKeepTiles() {
    renderLevel();
    $('castle-lv').textContent = 'Lv ' + L.castleLevel(profile.castle);
    var t = L.tierOf(profile.season.xp);
    $('pass-tier').textContent = 'Tier ' + t + (t > (profile.season.got || 0) ? ' 🎁' : '');
    $('btn-pass').classList.toggle('has-gift', t > (profile.season.got || 0));
    $('dot-progress').hidden = !(t > (profile.season.got || 0));
    $('trophy-count').textContent = trophies().filter(function (x) { return x.got; }).length + '/' + trophies().length;
  }

  // ---- season pass
  /** 8.20: what one tier gives, as an icon and a short label. */
  function passLabel(rw) {
    if (rw.cosmetic) { var it = L.shopItem(rw.cosmetic.kind, rw.cosmetic.id); return [it.icon, it.name]; }
    if (rw.chest) return ['🎁', 'Treasure chest'];
    if (rw.gems) return ['💎', rw.gems + ' gems'];
    if (rw.shards) return ['🔩', rw.shards + ' shards'];
    return [ic('🪙'), rw.gold + ' gold'];
  }
  function passWeek() {
    var k = L.weekKey(), q = profile.season.q;
    if (!q || q.k !== k) { q = profile.season.q = { k: k, base: JSON.parse(JSON.stringify(lifeStats())), done: {} }; saveProfile(); }
    return q;
  }
  function renderPassQuests() {
    var q = passWeek(), lf = lifeStats();
    var d = new Date(), left = 7 - ((d.getDay() + 6) % 7);
    $('pass-qreset').textContent = 'New quests in ' + left + (left > 1 ? ' days' : ' day');
    $('pass-quests').innerHTML = L.passQuestsFor(q.k).map(function (pq) {
      var have = Math.max(0, (lf[pq.stat] || 0) - (q.base[pq.stat] || 0)), done = q.done[pq.id], ok = have >= pq.need;
      return '<div class="pq' + (done ? ' done' : ok ? ' ready' : '') + '"><span class="pq-ic">' + pq.icon + '</span><span class="pq-t"><b>' + esc(pq.text) + '</b>' +
        '<span class="nu-bar"><i style="width:' + Math.min(100, Math.round(100 * have / pq.need)) + '%"></i></span></span>' +
        '<button class="btn ' + (ok && !done ? 'primary' : 'ghost') + ' sm" data-pq="' + pq.id + '"' + (done || !ok ? ' disabled' : '') + '>' + (done ? '✓' : ok ? '+' + pq.xp + ' XP' : Math.min(have, pq.need) + '/' + pq.need) + '</button></div>';
    }).join('');
    var bonus = L.passBonusChests(profile.season.xp) - (profile.season.bonus || 0);
    $('pass-tip').innerHTML = bonus > 0 ? '<button class="btn primary sm" id="btn-pass-bonus">🎁 Open ' + bonus + ' bonus chest' + (bonus > 1 ? 's' : '') + '</button>' :
      L.tierOf(profile.season.xp) >= L.PASS_TIERS ? 'Season complete! Every ' + L.PASS_BONUS_XP + ' more XP opens a bonus chest.' : 'Every battle gives pass XP. Quests give a lot more!';
  }
  $('pass-quests').addEventListener('click', function (e) {
    var b = e.target.closest('[data-pq]'); if (!b || b.disabled) return;
    var q = passWeek(), pq = L.PASS_QUESTS.filter(function (x) { return x.id === b.dataset.pq; })[0];
    if (!pq || q.done[pq.id]) return;
    var before = L.tierOf(profile.season.xp);
    q.done[pq.id] = 1; profile.season.xp += pq.xp;
    saveProfile(); renderPass(); renderKeepTiles();
    Sound.chest(); FX.burstAt(b, 'gold', 40);
    toast('📜 Quest done: +' + pq.xp + ' season XP' + (L.tierOf(profile.season.xp) > before ? ' · Tier ' + L.tierOf(profile.season.xp) + '!' : ''));
  });
  $('pass-tip').addEventListener('click', function (e) {
    if (!e.target.closest('#btn-pass-bonus')) return;
    var n = L.passBonusChests(profile.season.xp) - (profile.season.bonus || 0); if (n <= 0) return;
    profile.season.bonus = (profile.season.bonus || 0) + n;
    profile.purse += 60 * n; profile.gems = (profile.gems || 0) + n;
    saveProfile(); renderPass(); Sound.coins(8); FX.burstAt(e.target, 'gold', 40);
    toast('🎁 Bonus: +' + 60 * n + ' 🪙 +' + n + ' 💎');
  });
  function renderPass() {
    var xp = profile.season.xp, tier = L.tierOf(xp), got = profile.season.got || 0;
    $('pass-sub').textContent = L.seasonName() + ' · free for everyone · ends with the month';
    var into = tier >= L.PASS_TIERS ? L.TIER_XP : xp - tier * L.TIER_XP;
    $('pass-fill').style.transform = 'scaleX(' + (into / L.TIER_XP).toFixed(3) + ')';
    $('pass-xp').textContent = tier >= L.PASS_TIERS ? 'Season complete!' : into + ' / ' + L.TIER_XP + ' XP to tier ' + (tier + 1);
    $('pass-tier-n').textContent = tier;
    $('btn-pass-claim').hidden = tier <= got;
    $('pass-medal').classList.toggle('ready', tier > got);
    var big = null; for (var bi = tier + 1; bi <= L.PASS_TIERS; bi++) { var br = L.passReward(bi); if (br.cosmetic) { big = [bi, L.shopItem(br.cosmetic.kind, br.cosmetic.id)]; break; } }
    $('pass-nextbig').innerHTML = big ? 'Next big prize at tier ' + big[0] + ': ' + big[1].icon + ' ' + esc(big[1].name) + ' (Pass only)' : '';
    var html = '';
    for (var i = 1; i <= L.PASS_TIERS; i++) {
      var rw = L.passReward(i), lb = passLabel(rw);
      var st = i <= got ? 'got' : i <= tier ? 'ready' : 'locked';
      html += '<li class="' + st + (rw.cosmetic ? ' big' : rw.chest ? ' chest' : '') + (i === tier + 1 ? ' cur' : '') + '" style="--i:' + i + '"><span class="pt-n">' + i + '</span><span class="pt-r"><span class="pt-ic">' +
        lb[0] + '</span><small>' + esc(lb[1]) + (rw.cosmetic && rw.gems ? ' +' + rw.gems + ' 💎' : '') + '</small></span><span class="pt-s">' + (st === 'got' ? '✓' : st === 'ready' ? '🎁' : '🔒') + '</span></li>';
    }
    $('pass-tiers').innerHTML = html;
    renderPassQuests();
    $('purse-home').innerHTML = profile.purse + ' ' + ic('🪙');
  }
  $('btn-pass').addEventListener('click', function () {
    renderPass(); $('modal-pass').hidden = false;
    var ready = $('pass-tiers').querySelector('li.ready') || $('pass-tiers').querySelector('li.cur') || $('pass-tiers').querySelector('li.locked');
    if (ready) setTimeout(function () { var tr = $('pass-tiers'); tr.scrollTo({ left: ready.offsetLeft - tr.clientWidth / 2 + ready.offsetWidth / 2, behavior: 'smooth' }); }, 120);
    var f = $('pass-fill'), to = f.style.transform; f.style.transition = 'none'; f.style.transform = 'scaleX(0)'; void f.offsetWidth; f.style.transition = ''; f.style.transform = to;
  });
  $('btn-pass-claim').addEventListener('click', function () {
    var tier = L.tierOf(profile.season.xp), gold = 0, items = [], gemsGot = 0, shards = 0;
    for (var i = (profile.season.got || 0) + 1; i <= tier; i++) {
      var rw = L.passReward(i);
      gold += rw.gold || 0; gemsGot += rw.gems || 0; shards += rw.shards || 0;
      if (rw.cosmetic) {
        var k = rw.cosmetic.kind;
        profile.owned[k] = profile.owned[k] || {};
        if (!profile.owned[k][rw.cosmetic.id]) { profile.owned[k][rw.cosmetic.id] = 1; items.push(L.shopItem(k, rw.cosmetic.id).name); }
        else gold += 100;
      }
      if (rw.gear) {
        var gd = L.gearDrop(null, true);
        if (i >= 21 && Math.random() < 0.5) gd = L.gearDropPity(9) || gd;
        profile.gear.items[gd] = (profile.gear.items[gd] || 0) + 1; profile.gear.fresh = 1; items.push(L.GEAR_BY[gd].name);
      }
    }
    profile.gear.mats.shard = (profile.gear.mats.shard || 0) + shards;
    profile.gems = (profile.gems || 0) + gemsGot;
    profile.season.got = tier;
    profile.purse += gold;
    saveProfile(); applyCosmetics(); renderPass(); renderKeepTiles();
    Sound.coins(8); FX.burstAt(this, 'gold', 40); buzz([20, 40, 20]);
    toast('🎁 +' + gold + ' 🪙' + (gemsGot ? ' +' + gemsGot + ' 💎' : '') + (shards ? ' +' + shards + ' 🔩' : '') + (items.length ? ' and ' + items.join(', ') + '!' : ''));
  });

  // ---- castle
  function castleHTML(c) {
    var w = c.walls || 0, k = c.keep || 0, t = c.towers || 0, b = c.banner || 0, g = c.garden || 0, m = c.moat || 0;
    var towers = [[], ['r'], ['l', 'r'], ['l', 'r', 'fl', 'fr']][t];
    return '<div class="cs-sky"><span class="cs-sun"></span><span class="cs-cloud"></span></div>' +
      '<div class="cs-castle w' + w + '">' +
        towers.map(function (s) { return '<span class="cs-tower ' + s + '"><i></i></span>'; }).join('') +
        '<span class="cs-wall"></span>' +
        (k === 0 ? '<span class="cs-hut">🛖</span>' : '<span class="cs-keep k' + k + '"><i></i></span>') +
        (b ? '<span class="cs-flag f1 b' + b + '"></span>' : '') + (b >= 2 ? '<span class="cs-flag f2 b' + b + '"></span>' : '') +
        '<span class="cs-gate"></span>' +
      '</div>' +
      '<div class="cs-ground"><span class="cs-moat m' + m + '">' + (m >= 2 ? '<i class="cs-bridge"></i>' : '') + (m >= 3 ? '<em>🦢</em><em class="s2">🦢</em>' : '') + '</span>' +
        '<span class="cs-garden">' + ['🌿 🌾', '🌷 🌼 🌷', '⛲', '🌹 ⛲ 🌹'][g] + '</span></div>';
  }
  function renderCastle() {
    var c = profile.castle;
    $('castle-sub').textContent = 'Castle level ' + L.castleLevel(c) + ' of ' + (L.CASTLE.length * 3) + '. Your friends can visit it from their friends list.';
    $('castle-scene').innerHTML = castleHTML(c);
    $('purse-castle').textContent = profile.purse;
    $('castle-parts').innerHTML = L.CASTLE.map(function (p) {
      var lv = c[p.id] || 0, max = lv >= 3, cost = max ? 0 : L.CASTLE_COST[lv + 1];
      return '<li><span class="cp-t"><b>' + esc(p.name) + '</b><small>' + esc(p.levels[lv]) + (max ? '' : ' → ' + esc(p.levels[lv + 1])) + '</small>' +
        '<span class="cp-pips">' + [1, 2, 3].map(function (i) { return '<i class="' + (i <= lv ? 'on' : '') + '"></i>'; }).join('') + '</span></span>' +
        (max ? '<span class="cp-max">Max ✓</span>' : '<button class="btn ' + (profile.purse >= cost ? 'primary' : 'secondary') + ' sm" data-build="' + p.id + '">' + cost + ' 🪙</button>') + '</li>';
    }).join('');
  }
  $('btn-castle').addEventListener('click', function () { setCastleView(castleView); $('modal-castle').hidden = false; });
  $('castle-parts').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-build]');
    if (!b) return;
    var id = b.dataset.build, lv = profile.castle[id] || 0, cost = L.CASTLE_COST[lv + 1];
    if (lv >= 3) return;
    if (profile.purse < cost) { toast('You need ' + (cost - profile.purse) + ' more gold. Play battles to earn it!'); Sound.tap('trap'); return; }
    var cpart = L.CASTLE.filter(function (x) { return x.id === id; })[0];
    if (!confirmBuy(b, { kind: 'My Castle · ' + cpart.name, name: '🏰 ' + cpart.levels[lv + 1], pv: '<div class="buy-castle">' + $('castle-scene').innerHTML + '</div>',
      desc: cpart.levels[lv] + ' → ' + cpart.levels[lv + 1] + '. Your castle grows, and friends see it when they visit.', gold: cost, verb: 'Build' })) return;
    profile.purse -= cost;
    profile.castle[id] = lv + 1;
    saveProfile(); applyCosmetics(); renderCastle(); renderKeepTiles(); updatePresence();
    var sc = $('castle-scene');
    sc.classList.remove('built'); void sc.offsetWidth; sc.classList.add('built');
    Sound.chest(); FX.burstAt(sc, 'gold', 30); buzz([20, 40, 20]);
    var part = L.CASTLE.filter(function (x) { return x.id === id; })[0];
    toast('🏰 Built: ' + part.levels[lv + 1] + '!');
    if (L.castleLevel(profile.castle) === L.CASTLE.length * 3) toast('🏰 Your castle is complete! A true palace!');
  });
  function visitCastle(name, code) {
    $('visit-title').textContent = (name || 'A friend') + '’s castle';
    var c = L.castleFrom(code);
    $('visit-scene').innerHTML = castleHTML(c);
    $('visit-sub').textContent = 'Castle level ' + L.castleLevel(c) + ' of ' + (L.CASTLE.length * 3) + '. ' +
      (L.castleLevel(c) > L.castleLevel(profile.castle) ? 'Bigger than yours! Time to build.' : 'Yours is just as grand.');
    $('modal-visit').hidden = false;
    Sound.hall();
  }

  // ---- trophies
  function trophies() {
    var rec = profile.records || {}, deeds = profile.deeds || {};
    var list = L.DEEDS.map(function (d) { return { icon: d.icon, name: d.name, desc: d.desc, got: !!deeds[d.id] }; });
    return list.concat([
      { icon: '🐲', name: 'Dragonslayer', desc: 'Win a Boss Raid', got: (rec.raids || 0) > 0 },
      { icon: '⚔️', name: 'Last One Standing', desc: 'Win a sudden-death duel', got: (rec.duels || 0) > 0 },
      { icon: '🔓', name: 'Collector', desc: 'Unlock a hall, event or hazard', got: ['map', 'event', 'hz'].some(function (k) { return Object.keys(profile.unlocks[k] || {}).length > 0; }) },
      { icon: '🏯', name: 'Top of the Tower', desc: 'Clear every Castle Climb floor', got: Object.keys(profile.climb.stars || {}).length >= L.CAMPAIGN.length },
      { icon: '🎟️', name: 'Season Champion', desc: 'Reach tier 30 of a season pass', got: L.tierOf(profile.season.xp) >= L.PASS_TIERS || !!rec.season30 },
      { icon: '🌟', name: 'Hero of Legend', desc: 'Raise a hero to level 10', got: L.HERO_IDS.some(function (h) { return heroLv(h) >= 10; }) }
    ]);
  }
  function renderTrophies() {
    var list = trophies(), n = list.filter(function (x) { return x.got; }).length;
    $('trophy-sub').textContent = n + ' of ' + list.length + ' trophies won';
    var rec = profile.records;
    var rate = profile.games ? Math.round(100 * profile.wins / profile.games) : 0;
    $('records').innerHTML = [['⚔️', profile.wins, 'Wins'], ['🎲', profile.games, 'Battles'], ['📈', rate + '%', 'Win rate'], ['💰', rec.best || 0, 'Best score'],
      ['🐲', rec.raids || 0, 'Raids won'], ['⭐', Object.keys(profile.climb.stars || {}).reduce(function (a, k) { return a + profile.climb.stars[k]; }, 0), 'Climb stars']]
      .map(function (x) { return '<div><span>' + x[0] + '</span><b>' + x[1] + '</b><small>' + x[2] + '</small></div>'; }).join('');
    $('heroes-lv').innerHTML = L.HERO_IDS.map(function (h) {
      var xp = profile.heroXp[h] || 0, lv = L.heroLevel(xp), nx = L.heroNext(xp), base = L.HERO_XP[lv - 1];
      var look = L.heroLook(lv);
      return '<div class="hl' + (look ? ' look-' + look : '') + '"><span class="hl-ic">' + L.HEROES[h].icon + '<em class="hl-lv">' + lv + '</em></span><b>' + L.HEROES[h].name + '</b>' +
        '<span class="hl-bar"><i style="transform:scaleX(' + (nx ? ((xp - base) / (nx - base)).toFixed(3) : 1) + ')"></i></span>' +
        '<small>' + (nx ? (nx - xp) + ' XP to level ' + (lv + 1) : 'Max level!') + (look ? ' · ' + L.HERO_LOOKS.filter(function (x) { return x.id === look; })[0].name : ' · Aura at level 3') + '</small></div>';
    }).join('');
    $('trophy-grid').innerHTML = list.map(function (x, i) {
      return '<div class="trophy' + (x.got ? ' got' : '') + '" style="--i:' + i + '" data-ti="' + i + '" title="' + esc(x.desc) + '"><span>' + (x.got ? x.icon : '🔒') + '</span><b>' + esc(x.name) + '</b><small>' + esc(x.desc) + '</small></div>';
    }).join('');
  }
  function trophyTab(t) {
    document.querySelectorAll('#trophy-tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.tt === t); });
    document.querySelectorAll('#modal-trophies .tt-pane').forEach(function (p) { p.hidden = p.dataset.tp !== t; });
    if (t === 'deeds') renderProfile();
  }
  $('deeds').addEventListener('click', function (e) {
    if (e.target.closest('[data-pin]')) return;
    var li = e.target.closest('li.deed'); if (!li) return;
    var i = Array.prototype.indexOf.call(li.parentNode.children, li), d = L.DEEDS[i]; if (!d) return;
    var got = !!profile.deeds[d.id], hide = d.secret && !got, box = $('deed-detail');
    box.innerHTML = '<span>' + (got ? d.icon : hide ? '❔' : '🔒') + '</span><span><b>' + (hide ? 'Secret deed' : esc(d.name)) + (got ? ' ✓' : '') + '</b><small>' + (hide ? 'Keep playing to discover it…' : esc(d.desc)) + '</small></span>';
    box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop');
    document.querySelectorAll('#deeds li.pick').forEach(function (x) { x.classList.remove('pick'); }); li.classList.add('pick');
    Sound.tap('claim');
  });
  $('trophy-tabs').addEventListener('click', function (e) { var b = e.target.closest('[data-tt]'); if (b) { trophyTab(b.dataset.tt); Sound.tap('claim'); } });
  $('trophy-grid').addEventListener('click', function (e) {
    var t = e.target.closest('[data-ti]'); if (!t) return;
    var x = trophies()[+t.dataset.ti];
    document.querySelectorAll('#trophy-grid .trophy.pick').forEach(function (n) { n.classList.remove('pick'); });
    t.classList.add('pick');
    var d = $('trophy-detail');
    d.innerHTML = '<span>' + (x.got ? x.icon : '🔒') + '</span><span><b>' + esc(x.name) + (x.got ? ' ✓' : '') + '</b><small>' + esc(x.desc) + '</small></span>';
    d.classList.remove('pop'); void d.offsetWidth; d.classList.add('pop');
    Sound.tap('claim');
  });
  $('btn-trophies').addEventListener('click', function () { renderTrophies(); trophyTab('stats'); $('modal-trophies').hidden = false; });

  // ---- profile card (a picture made on a canvas)
  function drawCard() {
    var cv = $('profile-canvas'), x = cv.getContext('2d'), W = cv.width, H = cv.height;
    var col = (L.COLORS.filter(function (c) { return c.id === profile.color; })[0] || L.COLORS[0]).hex;
    var g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#2a1a0e'); g.addColorStop(1, '#0c0705');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 4;
    for (var yy = 0; yy < H; yy += 90) for (var xx = (yy / 90) % 2 ? -90 : 0; xx < W; xx += 180) x.strokeRect(xx, yy, 180, 90);
    var glow = x.createRadialGradient(W / 2, 330, 40, W / 2, 330, 520);
    glow.addColorStop(0, 'rgba(255,170,60,0.45)'); glow.addColorStop(1, 'rgba(255,170,60,0)');
    x.fillStyle = glow; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#e8c25a'; x.lineWidth = 14; x.strokeRect(30, 30, W - 60, H - 60);
    // shield
    x.save(); x.translate(W / 2, 330);
    x.beginPath(); x.moveTo(0, -190); x.lineTo(160, -140); x.lineTo(160, 10); x.quadraticCurveTo(150, 140, 0, 210); x.quadraticCurveTo(-150, 140, -160, 10); x.lineTo(-160, -140); x.closePath();
    x.fillStyle = col; x.fill(); x.lineWidth = 16; x.strokeStyle = '#e8c25a'; x.stroke();
    x.font = '150px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(L.HEROES[favHero()].icon, 0, 0);
    var skx = mySkin() && L.shopItem('look', mySkin());
    if (skx) { x.font = '96px serif'; x.fillText(skx.icon, 120, -130); }
    x.restore();
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillStyle = '#ffe9a8'; x.font = '900 92px Cinzel, Georgia, serif';
    x.fillText(getName() || 'Nameless Knight', W / 2, 650);
    x.fillStyle = '#e8c25a'; x.font = 'italic 50px Georgia, serif';
    x.fillText(L.titleFor(profile.wins) + ' · ' + L.HEROES[favHero()].name + ' Lv ' + heroLv(favHero()), W / 2, 720);
    var rate = profile.games ? Math.round(100 * profile.wins / profile.games) : 0;
    var stats = [['Wins', profile.wins], ['Win rate', rate + '%'], ['Best score', profile.records.best || 0],
      ['Trophies', trophies().filter(function (t) { return t.got; }).length], ['Season tier', L.tierOf(profile.season.xp)], ['Castle', 'Lv ' + L.castleLevel(profile.castle)]];
    stats.forEach(function (s, i) {
      var cx = 90 + (i % 3) * 300 + 150, cy = 800 + Math.floor(i / 3) * 210;
      x.fillStyle = 'rgba(232,194,90,0.14)'; x.strokeStyle = '#9a6a17'; x.lineWidth = 4;
      x.beginPath(); if (x.roundRect) x.roundRect(cx - 135, cy, 270, 180, 22); else x.rect(cx - 135, cy, 270, 180); x.fill(); x.stroke();
      x.fillStyle = '#fff1cf'; x.font = '900 72px Cinzel, Georgia, serif'; x.fillText(String(s[1]), cx, cy + 95);
      x.fillStyle = '#e8c25a'; x.font = '700 34px Cinzel, Georgia, serif'; x.fillText(s[0].toUpperCase(), cx, cy + 148);
    });
    x.fillStyle = '#bfa77f'; x.font = 'italic 40px Georgia, serif';
    x.fillText('⚔️ Trapdoor Blitz · Friend code ' + profile.fc, W / 2, H - 80);
  }
  function openCard() { $('modal-armory').hidden = true; $('modal-trophies').hidden = true; drawCard(); $('modal-card').hidden = false; }
  $('btn-profile-card').addEventListener('click', openCard);
  $('btn-card-2').addEventListener('click', openCard);
  $('btn-card-home').addEventListener('click', openCard);
  function cardBlob(cb) { $('profile-canvas').toBlob(cb, 'image/png'); }
  $('btn-card-save').addEventListener('click', function () {
    var a = document.createElement('a');
    a.download = 'trapdoor-blitz-' + (getName() || 'knight').replace(/\W+/g, '-').toLowerCase() + '.png';
    a.href = $('profile-canvas').toDataURL('image/png');
    document.body.appendChild(a); a.click(); a.remove();
    toast('💾 Picture saved');
  });
  $('btn-card-share').addEventListener('click', function () {
    cardBlob(function (blob) {
      var file = blob && window.File ? new File([blob], 'trapdoor-blitz-card.png', { type: 'image/png' }) : null;
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'My Trapdoor Blitz card', text: 'Beat me in Trapdoor Blitz! ' + friendLink() }).catch(function () {});
      } else $('btn-card-save').click();
    });
  });

  // ---- themes
  var THEMES = [{ id: 'dark', icon: '🌙', name: 'Dark' }, { id: 'light', icon: '☀️', name: 'Light' }, { id: 'holiday', icon: '🎄', name: 'Holiday' }];
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'light' ? '#6b5a48' : t === 'holiday' ? '#0d1a14' : '#120c08');
  }
  var theme = store('tb-theme') || 'dark';
  applyTheme(theme);
  function paintThemes() {
    $('set-themes').innerHTML = THEMES.map(function (t) {
      return '<button class="track' + (theme === t.id ? ' on' : '') + '" data-theme="' + t.id + '"><span>' + t.icon + '</span><b>' + t.name + '</b></button>';
    }).join('');
  }
  $('set-themes').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-theme]');
    if (!b) return;
    theme = b.dataset.theme; store('tb-theme', theme); applyTheme(theme); paintThemes(); Sound.tap('claim');
  });
  paintThemes();
  // December: offer the festive look once.
  if (new Date().getMonth() === 11 && !store('tb-theme') && !store('tb-holiday-offer')) {
    store('tb-holiday-offer', '1');
    setTimeout(function () { if (document.body.getAttribute('data-screen') !== 'home') return; if (profile.tutDone && !document.body.classList.contains('tutoring')) toast('🎄 Try the Holiday theme in ⚙️ Settings!'); else store('tb-holiday-offer', ''); }, 6000);
  }
  renderKeepTiles();
  renderKingdom();

  // ------------------------------------------------------------ first-time tutorial (hands-on, offline, scripted)
  var Tut = (function () {
    var el = $('tutorial'), board = $('tu-board'), text = $('tu-text'), next = $('tu-next'), card = $('tu-card');
    var st = null;
    // Each lesson has its own little hall of 9 doors.
    var HALLS = {
      basics: [3, 2, 4, 1, 5, 2, 3, 1, 4],
      clash: [2, 1, 3, 4, 5, 1, 2, 3, 2],
      special: [2, 3, 1, 1, 4, 2, 3, 2, 1],
      shield: [1, 2, 1, 3, 5, 2, 1, 3, 2]
    };
    var STEPS = 19;
    function hall(name, crown, myst) { st.vals = HALLS[name].slice(); st.gone = []; st.crown = crown == null ? null : crown; st.myst = myst == null ? null : myst; reset(); }
    function reset() { st.claim = null; st.trap = null; st.rivalClaim = null; st.rivalTrap = null; st.showRival = false; st.mode = 'claim'; st.shield = false; }
    function worth(i) { return i === st.crown ? st.vals[i] * 2 : st.vals[i]; }
    function paintBoard() {
      board.innerHTML = st.vals.map(function (v, i) {
        var gone = st.gone.indexOf(i) !== -1;
        var c = 'tu-door' + (gone ? ' gone' : '') + (st.claim === i ? ' claimed' : '') + (st.trap === i ? ' trapped' : '') + (st.hi === i ? ' hi' : '') +
          (st.rivalClaim === i ? ' rclaim' : '') + (st.rivalTrap === i && st.showRival ? ' rtrap' : '') + (i === st.crown ? ' crown' : '');
        var coin = i === st.myst ? '<span class="tu-coin myst">?</span>' : '<span class="tu-coin v' + v + '">' + v + '</span>';
        return '<button class="' + c + '" data-i="' + i + '"' + (gone ? ' disabled' : '') + '>' + coin +
          (i === st.crown ? '<i class="tu-crown">👑×2</i>' : '') +
          (st.claim === i ? '<i class="tu-mark me">⚔️</i>' : '') + (st.trap === i ? '<i class="tu-mark me">💀</i>' : '') +
          (st.rivalClaim === i ? '<i class="tu-mark rv">🧙⚔️</i>' : '') + (st.rivalTrap === i && st.showRival ? '<i class="tu-mark rv">🧙💀</i>' : '') + '</button>';
      }).join('');
      $('tu-you').textContent = st.you; $('tu-rival').textContent = st.rival;
      $('tu-claim').classList.toggle('on', st.mode === 'claim'); $('tu-trap').classList.toggle('on', st.mode === 'trap');
      $('tu-trap').classList.toggle('hi', st.hiTrap);
      card.hidden = !st.cardShown; card.classList.toggle('hi', !!st.hiCard); card.classList.toggle('on', st.shield);
      $('tu-dots').innerHTML = Array.apply(null, Array(STEPS)).map(function (_, k) { return '<i class="' + (k <= st.step ? 'on' : '') + '"></i>'; }).join('');
      $('tu-chapter').textContent = st.chapter || '';
    }
    function say(msg, showNext) {
      text.innerHTML = msg;
      next.hidden = !showNext;
      var b = $('tu-bubble'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
      paintBoard();
    }
    function gold(i, n) { if (board.children[i]) FX.burstAt(board.children[i], n > 0 ? 'gold' : 'fire', n > 0 ? 20 : 30); }
    function go(step) {
      st.step = step; st.hi = null; st.hiTrap = false; st.hiCard = false;
      switch (step) {
        // ---- Lesson 1: claim and trap
        case 0: st.chapter = 'Lesson 1 of 5 · Claim and trap'; say('Hi! I’m <b>Sir Tutor</b>. 🧙<br>Every door hides <b>gold</b>. Each round, you pick <b>one door to take</b> and <b>one door to trap</b>. Let’s try!', true); break;
        case 1: st.hi = 4; st.mode = 'claim'; say('<b>CLAIM</b> means “I take this door’s gold”.<br>Tap the <b>5</b>!', false); break;
        case 2: st.hiTrap = true; say('Nice! Now switch to <b>TRAP</b>. Tap the red TRAP button.', false); break;
        case 3: st.hi = 2; say('Put a trap where you think <b>I</b> will go. I love big doors… try the <b>4</b>!', false); break;
        case 4:
          st.rivalClaim = st.trap; st.showRival = true;
          st.you += worth(st.claim); st.rival -= 3;
          Sound.score(true); gold(st.claim, 1);
          say('Everyone shows their picks <b>at the same time</b>.<br>You got <b>+' + worth(st.claim) + '</b>! And I walked into your trap: I lose <b>3</b>. 😵', true);
          break;
        // ---- Lesson 2: doors fall, rivals trap too
        case 5:
          st.chapter = 'Lesson 2 of 5 · Watch out for traps';
          st.gone = [st.claim, st.trap]; reset();
          var open = st.vals.map(function (_, i) { return i; }).filter(function (i) { return st.gone.indexOf(i) === -1; });
          open.sort(function (a, b) { return st.vals[b] - st.vals[a]; });
          st.rivalTrap = open[0];
          say('See? Used doors <b>fall away</b> for good.<br>Now I’ve hidden a trap too. <b>Claim any door</b> and hope it’s safe!', false);
          break;
        case 6:
          st.showRival = true;
          if (st.claim === st.rivalTrap) { st.you -= 3; Sound.explosion(); gold(st.claim, -1); say('Ouch! My trap: you lose <b>3</b>.<br>Lesson: the <b>biggest doors are often trapped</b>. Sometimes a small safe door is smarter!', true); }
          else { st.you += worth(st.claim); Sound.score(false); gold(st.claim, 1); say('Safe! <b>+' + worth(st.claim) + '</b>.<br>My trap was on the <b>biggest</b> door. Big doors are risky, because everyone wants them!', true); }
          break;
        // ---- Lesson 3: clash
        case 7: st.chapter = 'Lesson 3 of 5 · Clash'; hall('clash'); st.hi = 4; say('New hall! 🏰 What if <b>two knights pick the same door</b>? Let’s find out. Tap the <b>5</b>. (Psst… I’m going for it too.)', false); break;
        case 8:
          st.rivalClaim = st.claim; Sound.clash();
          if (board.children[st.claim]) FX.burstAt(board.children[st.claim], 'steel', 30);
          say('<b>CLASH!</b> ⚔️ We both grabbed it, so <b>nobody</b> gets the gold.<br>Tip: think about what your rivals will pick!', true);
          break;
        // ---- Lesson 4: crowns and mystery doors
        case 9: st.chapter = 'Lesson 4 of 5 · Special doors'; hall('special', 4, 6); st.hi = 4; say('Some doors are special.<br>A <b>👑 crown door</b> pays <b>double</b>. That 4 is worth 8! Tap it.', false); break;
        case 10: st.you += worth(st.claim); Sound.score(true); gold(st.claim, 1); say('<b>+' + worth(st.claim) + '</b>! 👑 Crowns are worth grabbing, but rivals love them too.', true); break;
        case 11: st.gone.push(st.claim); reset(); st.hi = 6; say('A purple <b>? door</b> is a gamble: anything from <b>−2 to +8</b> gold. Feeling lucky? Tap the <b>?</b>', false); break;
        case 12: st.you += 6; st.myst = null; st.vals[6] = 6; Sound.chest(); gold(st.claim, 1); say('Lucky! <b>+6</b> 🎲<br>Next time it could be <b>−2</b>. Use ? doors when you need a big swing.', true); break;
        // ---- Lesson 5: power cards
        case 13: st.chapter = 'Lesson 5 of 5 · Power cards'; hall('shield'); st.cardShown = true; st.rivalTrap = 4; st.hiCard = true; say('Every few rounds you get a <b>power card</b> 🃏.<br>I’m sure to trap the 5 again… so tap your <b>🛡️ Shield</b> card first!', false); break;
        case 14: st.hi = 4; say('Shield up! Traps can’t hurt you this round. Now <b>claim the 5</b>.', false); break;
        case 15:
          st.showRival = true; st.you += worth(st.claim); Sound.shield(); gold(st.claim, 1);
          say('🛡️ <b>Blocked!</b> My trap did nothing and you got <b>+' + worth(st.claim) + '</b>.<br>Other cards: 👁️ <b>Scout</b> spots a trap, 💀 <b>Double Trap</b> sets two, 💰 <b>Gold Rush</b> pays double.', true);
          break;
        // ---- wrap up
        case 16: st.chapter = 'Almost done'; st.cardShown = false; say('✨ Your <b>hero</b> has a special power too. Its button sits at the bottom left in battle, and it’s ready every few rounds.', true); break;
        case 17: say('🏆 The first to the <b>gold target</b> wins (Classic is 25).<br>⭐ Every battle gives XP. <b>Level up</b> to open new modes, and spend gold to unlock new halls and hazards!', true); break;
        case 18:
          st.chapter = 'You’re ready!';
          say('You scored <b>' + st.you + '</b> gold in practice. Here’s <b>50 🪙</b> and <b>25 XP</b> to start!' +
            (Account.usable ? '<br>☁️ <b>Sign in with Google</b> (in Settings) so your progress is never lost.' : ''), true);
          next.textContent = 'Play a real battle ▶';
          break;
      }
    }
    function start() {
      st = { step: 0, you: 0, rival: 0, vals: HALLS.basics.slice(), gone: [], crown: null, myst: null, hi: null, hiTrap: false, cardShown: false };
      reset();
      next.textContent = 'Next ▶';
      el.hidden = false;
      document.body.classList.add('tutoring');
      go(0);
    }
    function finish(play) {
      el.hidden = true;
      document.body.classList.remove('tutoring');
      if (!profile.tutDone) {
        profile.tutDone = true; profile.purse += 50; profile.xp = Math.max(profile.xp || 0, 25); profile.gems = (profile.gems || 0) + L.GEMS_PER_LEVEL;
        saveProfile(); applyCosmetics(); renderProfile(); renderKeepTiles();
        toast('🎓 Tutorial done! +50 🪙'); Sound.chest();
        var lvUp = true;
      }
      syncLearn();
      if (play) $('btn-solo').click();
      if (lvUp && !unlockAll) setTimeout(function () { showLevelUp(1, myLevel()); }, play ? 900 : 300);
    }
    board.addEventListener('click', function (e) {
      var b = e.target.closest('.tu-door');
      if (!b || b.disabled) return;
      var i = +b.dataset.i;
      var want = { 1: 'any', 3: 'any', 5: 'any', 7: 4, 9: 4, 11: 6, 14: 4 }[st.step];
      if (want === undefined) return;
      if (want !== 'any' && i !== want) { if (board.children[want]) { board.children[want].classList.remove('hi'); void board.offsetWidth; board.children[want].classList.add('hi'); } return; }
      if (st.step === 3) { if (i === st.claim) return; st.trap = i; Sound.tap('trap'); buzz(10); go(4); return; }
      st.claim = i; Sound.tap('claim'); buzz(10);
      go(st.step + 1);
    });
    $('tu-trap').addEventListener('click', function () { if (st.step === 2) { st.mode = 'trap'; Sound.tap('trap'); go(3); } });
    $('tu-claim').addEventListener('click', function () {});
    card.addEventListener('click', function () { if (st.step === 13) { st.shield = true; Sound.shield(); go(14); } });
    next.addEventListener('click', function () { if (st.step === STEPS - 1) finish(true); else go(st.step + 1); });
    $('tu-skip').addEventListener('click', function () { finish(false); });
    return { start: start };
  })();
  function syncLearn() {
    if (typeof Account !== 'undefined' && Account) syncSignin();
    $('btn-learn').hidden = !!profile.tutDone;
    $('set-tutorial').hidden = !profile.tutDone;
  }
  // ------------------------------------------------------------ optional Google sign-in (keeps progress across devices)
  var Account = (function () {
    var AUTH_JS = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js';
    var user = null, loading = null, pushT = null, ready = false, watchers = [];
    var row = $('set-google');
    var usable = !useLocal && configured;
    row.hidden = !usable;
    function load() {
      if (loading) return loading;
      loading = new Promise(function (ok, no) {
        if (window.firebase && firebase.auth) return ok();
        var sc = document.createElement('script');
        sc.src = AUTH_JS; sc.async = true;
        sc.onload = function () { firebase.auth ? ok() : no(new Error('auth missing')); };
        sc.onerror = function () { loading = null; no(new Error('Could not load Google sign-in. Check your connection.')); };
        document.head.appendChild(sc);
      }).then(function () {
        firebase.auth().onAuthStateChanged(function (u) {
          user = u;
          testerCheck(u);
          paint();
          watchers.forEach(function (f) { f(); });
          if (u) sync(u); else { ready = false; store('tb-uid', ''); }
        });
      });
      return loading;
    }
    // The tester's Google account: compare a SHA-256 hash of the address, so the address itself is never in the code.
    function testerCheck(u) {
      if (!u || !u.email || !window.crypto || !crypto.subtle || !window.TextEncoder) return;
      crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(u.email).trim().toLowerCase())).then(function (buf) {
        var hex = Array.prototype.map.call(new Uint8Array(buf), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
        if (hex !== TESTER_HASH) return;
        var first = localStorage.getItem('tb-tester') !== TESTER_HASH;
        localStorage.setItem('tb-tester', TESTER_HASH);
        unlockAll = true; testerGrant();
        if (first) { toast('🧪 Tester account: everything is unlocked.'); location.reload(); }
      }).catch(function () {});
    }
    function paint() {
      var when = store('tb-saved-at');
      row.querySelector('span').innerHTML = '<i class="sg"><svg><use href="#s-cloud"/></svg></i>' + esc(user ? 'Saved to ' + (user.displayName || user.email || 'Google') + (when ? ' · ' + ago(+when) : '') : 'Save with Google');
      row.querySelector('b').textContent = user ? 'Sign out' : 'Sign in';
    }
    function clean(o) { return JSON.parse(JSON.stringify(o)); }
    /** First link on a device: keep the best of both (highest numbers, everything owned). */
    function merge(a, b) {
      if (Array.isArray(a) || Array.isArray(b)) {
        var out = (Array.isArray(b) ? b : []).slice(), seen = {};
        out.forEach(function (x) { if (x && x.fc) seen[x.fc] = 1; });
        (Array.isArray(a) ? a : []).forEach(function (x) { if (x && x.fc ? !seen[x.fc] : out.indexOf(x) === -1) out.push(x); });
        return out;
      }
      if (a && b && typeof a === 'object' && typeof b === 'object') {
        var o = {};
        Object.keys(a).concat(Object.keys(b)).forEach(function (k) { o[k] = k in b ? (k in a ? merge(a[k], b[k]) : b[k]) : a[k]; });
        return o;
      }
      if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
      return b == null ? a : b;
    }
    function syncDiffers(a, b) {
      return (a.games || 0) > 0 && (b.games || 0) > 0 && ((a.wins || 0) !== (b.wins || 0) || (a.xp || 0) !== (b.xp || 0) || (a.purse || 0) !== (b.purse || 0));
    }
    /** Combine two saves: lists and owned things are joined, numbers keep the higher value. */
    function bestOf(a, b) {
      if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
      if (Array.isArray(a) || Array.isArray(b)) return merge(a, b);
      if (a && b && typeof a === 'object' && typeof b === 'object') {
        var o = {};
        Object.keys(a).concat(Object.keys(b)).forEach(function (k) { o[k] = k in b ? (k in a ? bestOf(a[k], b[k]) : b[k]) : a[k]; });
        return o;
      }
      return b === undefined ? a : b;
    }
    /** Read the cloud save. Right after sign-in the database may not have the login token yet,
     *  which looks like a rules refusal, so wait for the token and try a few times. */
    function readSave(path, tries) {
      return mainNet.get(path).catch(function (e) {
        if (tries <= 0) throw e;
        return new Promise(function (r) { setTimeout(r, 1200 * (4 - tries)); }).then(function () { return readSave(path, tries - 1); });
      });
    }
    function sync(u) {
      var path = 'profiles/' + u.uid;
      Promise.resolve(u.getIdToken ? u.getIdToken().catch(function () {}) : null)
        .then(function () { return new Promise(function (r) { setTimeout(r, 400); }); })
        .then(function () { return readSave(path, 3); }).then(function (remote) {
        var first = store('tb-uid') !== u.uid;
        var local = clean(profile);
        var name = store('tb-name') || '';
        var next = null;
        if (remote && first && syncDiffers(local, remote)) {
          // Sync conflict helper: both sides have real progress, so ask which to keep.
          store('tb-uid', u.uid); ready = true;
          askSync(local, remote, function (pick) {
            var nx = pick === 'local' ? local : pick === 'remote' ? remote : bestOf(local, remote);
            nx.fc = remote.fc || local.fc;
            delete nx._n;
            nx._t = Date.now();
            store('tb-profile', JSON.stringify(nx));
            mainNet.set('profiles/' + u.uid, nx).catch(function () {});
            toast(pick === 'local' ? '📱 Kept this device’s progress.' : pick === 'remote' ? '☁️ Loaded your Google save.' : '✨ Combined both saves.');
            setTimeout(function () { location.reload(); }, 900);
          });
          return;
        }
        if (remote && first) { next = merge(local, remote); next.fc = remote.fc || local.fc; }
        else if (remote && (remote._t || 0) > (local._t || 0)) next = remote;
        store('tb-uid', u.uid);
        ready = true;
        if (!name && !(remote && remote._n) && u.displayName) { name = u.displayName.split(' ')[0].slice(0, 14); store('tb-name', name); var inp = $('input-name'); if (inp && !inp.value) inp.value = name; }
        if (next) {
          var n = next._n || name;
          delete next._n;
          store('tb-profile', JSON.stringify(next));
          if (n && n !== name) store('tb-name', n);
          if (JSON.stringify(next) !== JSON.stringify(local)) {
            toast('☁️ Progress loaded from your Google account');
            setTimeout(function () { location.reload(); }, 900);
            return;
          }
        }
        push(true);
        if (first) toast('☁️ Signed in. Your progress is saved to your Google account.');
      }).catch(function (e) {
        diag('account', 'sync failed: ' + (e && e.message));
        ready = false;
        var m = String((e && (e.code || e.message)) || '');
        toast(/permission/i.test(m) ? '☁️ Signed in, but the database refused the save. In Firebase → Realtime Database → Rules, paste the rules from README.md (they include "profiles") and press Publish.'
          : '☁️ Signed in, but your save couldn’t load (' + (m || 'no connection') + '). It will try again next time.');
      });
    }
    function push(now) {
      if (!user || !ready) return;
      clearTimeout(pushT);
      pushT = setTimeout(function () {
        var data = clean(profile);
        data._n = store('tb-name') || '';
        mainNet.set('profiles/' + user.uid, data).then(function () { push.fails = 0; store('tb-saved-at', String(Date.now())); paint(); })
          .catch(function (e) { diag('account', 'save failed: ' + (e && e.message)); if ((push.fails = (push.fails || 0) + 1) < 4) setTimeout(function () { push(); }, 5000 * push.fails); });
      }, now ? 0 : 1500);
    }
    function why(e) {
      var c = (e && e.code) || '';
      if (/popup-closed|cancelled-popup/.test(c)) return null;
      if (/operation-not-allowed|configuration-not-found/.test(c)) return 'Google sign-in isn’t switched on in Firebase yet.';
      if (/unauthorized-domain/.test(c)) return 'This website isn’t on Firebase’s list of allowed sites yet.';
      if (/network/.test(c)) return 'No connection. Try again in a moment.';
      return (e && e.message) || 'Sign-in failed.';
    }
    function popup() {
      var pr = new firebase.auth.GoogleAuthProvider();
      return firebase.auth().signInWithPopup(pr).catch(function (e) {
        if (/popup-blocked|operation-not-supported|web-storage/.test((e && e.code) || '')) return firebase.auth().signInWithRedirect(pr);
        throw e;
      });
    }
    function fail(e) { var m = why(e); if (m) toast('☁️ ' + m); diag('account', (e && e.code) + ' ' + (e && e.message)); }
    /** One tap: the sign-in code is fetched ahead of time, so the Google window opens straight from the tap (no blocked popup). */
    function signIn() {
      if (!usable) return;
      if (window.firebase && firebase.auth && loading) { try { popup().catch(fail); } catch (e) { fail(e); } return; }
      load().then(popup).catch(fail);
    }
    function warm() { if (usable && !user) load().catch(function () {}); }
    row.addEventListener('click', function () {
      if (!usable) return;
      if (user) {
        firebase.auth().signOut().then(function () { store('tb-uid', ''); toast('Signed out. Your progress stays on this device.'); });
      } else signIn();
    });
    // Already signed in on this device: reconnect quietly once the game has loaded.
    if (usable && store('tb-uid')) setTimeout(function () { load().catch(function () {}); }, 300);
    return { push: function () { push(false); }, signedIn: function () { return !!user || !!store('tb-uid'); }, usable: usable, signIn: signIn, warm: warm,
      onChange: function (f) { watchers.push(f); } };
  })();

  // Ask players to sign in so their progress is safe (after the tutorial, until they do or say "not now" twice).
  function syncSignin() {
    var later = profile.signLater || 0;
    var card = $('signin-card');
    card.hidden = !Account.usable || Account.signedIn() || !profile.tutDone || later >= 2 || (later === 1 && (profile.games || 0) < 3);
    if (!card.hidden) Account.warm();
  }
  $('btn-settings') && $('btn-settings').addEventListener('click', function () { Account.warm(); });
  $('btn-signin').addEventListener('click', function () { Account.signIn(); });
  $('signin-x').addEventListener('click', function () { profile.signLater = (profile.signLater || 0) + 1; saveProfile(); syncSignin(); toast('You can sign in any time from ⚙️ Settings.'); });
  Account.onChange(syncSignin);
  syncSignin();
  $('btn-learn').addEventListener('click', function () { Tut.start(); });
  $('set-tutorial').addEventListener('click', function () { $('modal-settings').hidden = true; Tut.start(); });
  $('help-tutorial').addEventListener('click', function () { $('modal-help').hidden = true; Tut.start(); });
  // Only one help topic open at a time keeps it short.
  $('help-list').addEventListener('toggle', function (e) {
    if (!e.target.open) return;
    Array.prototype.forEach.call($('help-list').querySelectorAll('details'), function (d) { if (d !== e.target) d.open = false; });
  }, true);
  // Players from before the tutorial existed who already know the game skip the big card.
  if (profile.tutDone === undefined && profile.games >= 3) { profile.tutDone = true; saveProfile(); }
  syncLearn();

  var recordedShown = null;
  function renderClimbRow(r) {
    var c = typeof r.campaign === 'number' ? r.campaign : null;
    $('climb-row').hidden = c === null;
    if (c === null) return;
    var next = c + 1 < L.CAMPAIGN.length && myWin(r) && profile.climb.best > c && !floorGate(c + 1);
    $('btn-climb-next').hidden = !next;
    $('btn-rematch').textContent = myWin(r) ? 'Fight again' : 'Try again';
  }
  $('btn-climb-next').addEventListener('click', function () {
    var c = room && room.campaign;
    if (typeof c !== 'number') return;
    leaveRoom();
    Story.play(L.CAMPAIGN[c + 1], L.CAMPAIGN[c + 1].intro, function () { createRoom(true, c + 1); }, 'Fight! ⚔');
  });
  $('btn-climb-map').addEventListener('click', function () { leaveRoom(); renderFloors(); $('modal-climb').hidden = false; });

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
    var tourMode = !!(modeOf(r).tourney && r.tourney);
    if (tourMode ? tSlots(r).indexOf(myId) === -1 : (!r.scores || r.scores[myId] === undefined)) return;
    recorded[r.matchId] = 1;
    var before = profile.wins;
    var beforeDeeds = deedCount();
    var oldTitle = L.titleFor(before);
    profile.games++;
    if (myWin(r)) profile.wins++;
    var mySt = (r.stats && r.stats[myId]) || {};
    // Gold for the shop, and Castle Climb progress.
    noteRecent(r);
    if (myWin(r) && botIds(r).length) tut('play');
    if (r.raid) tut('raid');
    var gain = L.matchPurse(modeOf(r).reverse ? 15 : r.scores && r.scores[myId], myWin(r));
    var climbTop = false, climbNote = '';
    if (typeof r.campaign === 'number' && r.scores) {
      var best = 0;
      activeIds(r).forEach(function (id) { if (id !== myId) best = Math.max(best, r.scores[id] || 0); });
      var st = L.climbStars(myWin(r), (r.scores[myId] || 0) - best, (mySt.hit || 0) + (mySt.cursed || 0));
      var had = profile.climb.stars[r.campaign] || 0;
      if (st > had) { gain += 15 * (st - had); profile.climb.stars[r.campaign] = st; }
      if (st && r.campaign === 0) tut('climb');
      if (st && r.campaign + 1 > profile.climb.best) profile.climb.best = Math.min(L.CAMPAIGN.length - 1, r.campaign + 1);
      if (st && r.campaign === L.CAMPAIGN.length - 1) climbTop = true;
      climbNote = st ? '★★★'.slice(0, st) + ' Floor ' + L.CAMPAIGN[r.campaign].id + ' cleared! ' : '';
      if (st && !had) { var fl = L.CAMPAIGN[r.campaign]; setTimeout(function () { if ($('modal-story').hidden) Story.play(fl, fl.outro, null, fl.final ? 'The end 👑' : 'Continue ▶'); }, 2600); }
    }
    // Gear: bonus gold, a chance of gems, gear drops and boss materials.
    var gb = { gold: 0, xp: 0, gems: 0 }, gearNote = '';   // 8.21: gear was retired
    if (gb.gold && gain > 0) { var extra = Math.max(1, Math.round(gain * gb.gold / 100)); gain += extra; gearNote += ' 🪖 +' + extra + ' gear gold.'; }
    if (myWin(r)) {
      if (gb.gems && Math.random() * 100 < gb.gems) { profile.gems = (profile.gems || 0) + 1; gearNote += ' 💍 +1 💎!'; }
      var drop = null;   // 8.21: no more gear drops
      if (drop) {
        var pity = L.gearDropPity(profile.gear.drops || 0);
        if (pity) { drop = pity; gearNote += ' ✨ Every 10th drop is Epic!'; }
        profile.gear.drops = (profile.gear.drops || 0) + 1; profile.gear.items[drop] = (profile.gear.items[drop] || 0) + 1; profile.gear.fresh = 1; gearNote += ' 🎁 Gear drop: ' + L.GEAR_BY[drop].name + '!'; notify('🪖', 'Gear drop: ' + L.GEAR_BY[drop].name + '. Equip it in Heroes → Gear.'); }
      var fm = null;
      if (fm) { profile.gear.mats[fm.mat] = (profile.gear.mats[fm.mat] || 0) + fm.n; profile.gear.fresh = 1; gearNote += ' ' + L.MATS[fm.mat].icon + ' +' + fm.n + ' ' + L.MATS[fm.mat].name + '.'; }
    }
    climbNote += gearNote ? gearNote.trim() + ' ' : '';
    // Daily treasure meter: +50% on the first 100 gold each day.
    var dk = L.dayKey();
    if (!profile.daily || profile.daily.k !== dk) profile.daily = { k: dk, g: 0 };
    var db = L.dailyBonus(profile.daily.g, gain);
    profile.daily.g += gain;
    if (db) { gain += db; climbNote += '☀️ +' + db + ' daily bonus. '; }
    profile.purse += gain;
    saveProfile();
    applyCosmetics();
    var prog = progressAfter(r, myWin(r));
    var pn = $('purse-note');
    pn.innerHTML = esc(climbNote + '+' + gain + ' 🪙 gold for the Merchant (purse: ' + profile.purse + ')') + prog.map(function (x) { return '<br>' + esc(x); }).join('');
    pn.hidden = false;
    if (gain) setTimeout(function () { Sound.coins(Math.min(10, 2 + gain / 5)); }, 900);
    renderClimbRow(r);
    var newDeeds = earnDeeds(L.matchDeeds({
      won: myWin(r), mode: r.mode, rounds: r.round ? r.round.n : 0, players: activeIds(r).length,
      hardBot: r.botLevel === 'hard' && botIds(r).length > 0, humans: humanIds(r).length, solo: !!r.solo,
      hit: mySt.hit || 0, cursed: mySt.cursed || 0,
      worstGap: matchTrack.id === r.matchId ? matchTrack.worstGap : 0,
      series: !!(modeOf(r).bestOf && myWin(r)), games: profile.games, tourney: tourMode && myWin(r), climbTop: climbTop,
      clash: mySt.clash || 0, hour: new Date().getHours(), score: r.scores ? r.scores[myId] || 0 : 0, margin: myMargin(r)
    }), true);
    var extras = trainingAfter(r, mySt);
    var news = [];
    L.CRESTS.forEach(function (c) {
      if (c.deeds && c.deeds > beforeDeeds && c.deeds <= deedCount()) news.push('Unlocked: ' + c.name + ' crest');
    });
    if (L.titleFor(profile.wins) !== oldTitle) news.push('New title: ' + L.titleFor(profile.wins) + '!');
    L.COLORS.concat(L.CRESTS).forEach(function (x) {
      if (!x.deeds && x.wins > before && x.wins <= profile.wins) news.push('Unlocked: ' + x.name + (L.COLORS.indexOf(x) !== -1 ? ' banner' : ' crest'));
    });
    news = news.concat(extras);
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
 
  $('btn-same').addEventListener('click', function () {
    if (!roomCode || !room || !L.MODES[room.mode]) return;
    $('btn-same').disabled = true;
    net.update('rooms/' + roomCode, { rematchSame: room.mode, rematch: myId });
  });
  $('btn-rematch').addEventListener('click', function () {
    if (!roomCode) return;
    $('btn-rematch').disabled = true;
    net.set('rooms/' + roomCode + '/rematch', myId);
  });
 
  // ------------------------------------------------------------ notification centre
  profile.inbox = profile.inbox || [];
  function notify(icon, text) {
    profile.inbox.unshift({ i: icon, x: String(text).slice(0, 140), t: Date.now(), u: 1 });
    profile.inbox = profile.inbox.slice(0, 30);
    saveProfile(); paintBell();
  }
  function paintBell() {
    var n = profile.inbox.filter(function (x) { return x.u; }).length;
    $('bell-n').hidden = !n; $('bell-n').textContent = n > 9 ? '9+' : n;
  }
  function ago2(t) { var m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }
  $('btn-bell').addEventListener('click', function () {
    $('inbox-list').innerHTML = profile.inbox.length ? profile.inbox.map(function (x) {
      return '<li class="' + (x.u ? 'new' : '') + '"><span class="ib-ic">' + x.i + '</span><span class="ib-t">' + esc(x.x) + '<small>' + ago2(x.t) + '</small></span></li>';
    }).join('') : '<li class="empty">Nothing new. Gifts, invites, level-ups and gear drops show up here.</li>';
    profile.inbox.forEach(function (x) { x.u = 0; }); saveProfile(); paintBell();
    $('modal-inbox').hidden = false; Sound.tap('claim');
  });
  $('inbox-clear').addEventListener('click', function () { profile.inbox = []; saveProfile(); paintBell(); $('inbox-list').innerHTML = '<li class="empty">All clear.</li>'; });
  paintBell();
  (function dailyNote() {
    var d = new Date().toDateString();
    if (profile.dealsDay !== d) { profile.dealsDay = d; profile.dealsSeen = 0; notify('⭐', 'New daily deals in the Shop: 30% off today.'); }
  })();

  // ------------------------------------------------------------ mode guides: a tiny animated board per mode
  var Guide = (function () {
    var timer = null, at = 0;
    var BASE = [
      { t: 'Everyone secretly picks one door to CLAIM (blue)…', c: 4 },
      { t: '…and one door to TRAP (red). Then all are revealed!', c: 4, tr: 2 },
      { t: 'A rival who claims your trapped door falls in and loses gold.', c: 4, tr: 2, fall: 2 }
    ];
    var EXTRA = {
      classic: { t: 'First to 25 gold wins. No powers, just wits.', mark: { 4: '🪙' } },
      quick: { t: 'Same rules, but first to 15. Short and sweet.', mark: { 4: '⚡' } },
      turns: { t: 'No timer. Think it over, then tap Lock in. The round starts when everyone is ready.', mark: { 4: '🐢' } },
      reverse: { t: 'Low Tide: every claim ADDS gold. Pick small doors, avoid traps. Lowest after 8 rounds wins!', mark: { 0: '🪙', 4: '🌊' } },
      speed: { t: 'Only 3 seconds to choose each round. Be fast!', mark: { 4: '⏱️' } },
      sudden: { t: 'Traps cost 6 gold here. One mistake hurts.', mark: { 2: '💀' } },
      bo3: { t: 'Win 2 games to take the match.', mark: { 4: '🏆' } },
      chaos: { t: 'Lots of mystery doors: gold or a curse inside!', mark: { 0: '❓', 4: '❓', 8: '❓' } },
      fog: { t: 'Fog hides the gold on half the doors. Guess wisely!', mark: { 1: '🌫️', 3: '🌫️', 5: '🌫️', 7: '🌫️' } },
      marathon: { t: 'A long race to 40 gold.', mark: { 4: '🏃' } },
      ctf: { t: 'Claim rival flags. Capture 2 to win.', mark: { 0: '🚩', 8: '🚩' } },
      escort: { t: 'The King walks each round. Claim his door to escort him (+4). 3 escorts wins!', mark: { 4: '👑' } },
      royale: { t: 'The outer doors close as the rounds go by.', mark: { 0: '🔥', 2: '🔥', 6: '🔥', 8: '🔥' } },
      hardcore: { t: 'One life: step on a trap and you’re out!', mark: { 2: '❤️' } },
      arena: { t: '1 vs 1 on a tiny board, fresh each round.', mark: { 4: '🥊' } },
      raid: { t: 'Team up against a giant boss. Your gold drains its HP.', mark: { 4: '🐲' } },
      siege: { t: 'Storm the enemy castle together before its archers hoard 30 gold.', mark: { 4: '🏰' } },
      teams: { t: '2 vs 2: your gold is shared with your teammate.', mark: { 3: '🤝', 5: '🤝' } },
      tourney: { t: 'A 1 vs 1 bracket. Win your bouts to be champion.', mark: { 4: '🏟️' } }
    };
    function paint(mode) {
      var steps = BASE.concat([EXTRA[mode] || { t: L.MODES[mode].desc }]);
      var s = steps[at % steps.length];
      $('guide-board').innerHTML = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(function (i) {
        var cls = 'gb-t' + (s.c === i ? ' c' : '') + (s.tr === i ? ' tr' : '') + (s.fall === i ? ' fall' : '');
        return '<span class="' + cls + '">' + (s.mark && s.mark[i] ? ic(s.mark[i]) : '') + '</span>';
      }).join('');
      $('guide-step').textContent = s.t;
      $('guide-dots').innerHTML = steps.map(function (_, i) { return '<i' + (i === at % steps.length ? ' class="on"' : '') + '></i>'; }).join('');
    }
    function show(mode) {
      clearInterval(timer); at = 0;
      $('guide-title').innerHTML = ic(MODE_ICON[mode] || '❔') + ' ' + esc(L.MODES[mode].name);
      paint(mode);
      $('modal-guide').hidden = false;
      timer = setInterval(function () { if ($('modal-guide').hidden) { clearInterval(timer); return; } at++; paint(mode); }, 1900);
    }
    return { show: show };
  })();

  // ------------------------------------------------------------ modals
  function wireModal(m) {
    m.addEventListener('click', function (e) {
      if (e.target.hasAttribute('data-close')) m.hidden = true;
    });
  }
  var helpModal = $('modal-help');
  var diagModal = $('modal-diag');
  // Every window closes from its ✕, from a tap outside it, or with Escape.
  Array.prototype.forEach.call(document.querySelectorAll('.modal'), wireModal);
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    Array.prototype.forEach.call(document.querySelectorAll('.modal:not([hidden])'), function (m) { m.hidden = true; });
  });
  // The phone's back button closes the open window instead of leaving the game.
  (function backButton() {
    var stack = [], selfBack = 0;
    var mo = new MutationObserver(function () {
      var open = Array.prototype.filter.call(document.querySelectorAll('.modal'), function (m) { return !m.hidden; }).map(function (m) { return m.id; });
      open.forEach(function (id) { if (stack.indexOf(id) === -1) { stack.push(id); try { history.pushState({ tbModal: id }, ''); } catch (e) {} } });
      stack = stack.filter(function (id) {
        if (open.indexOf(id) !== -1) return true;
        if (history.state && history.state.tbModal === id) { selfBack++; try { history.back(); } catch (e) { selfBack--; } }
        return false;
      });
    });
    document.querySelectorAll('.modal').forEach(function (m) { mo.observe(m, { attributes: true, attributeFilter: ['hidden'] }); });
    window.addEventListener('popstate', function () {
      if (selfBack) { selfBack--; return; }
      var top = stack[stack.length - 1];
      if (!top) return;
      stack.pop();
      var m = $(top);
      if (m && !m.hidden && !m.classList.contains('story-modal')) m.hidden = true;
      else if (m && m.classList.contains('story-modal')) { try { history.pushState({ tbModal: top }, ''); } catch (e) {} stack.push(top); }
    });
  })();
  if (!store('tb-helped')) $('btn-help').classList.add('fresh');
  $('btn-help').addEventListener('click', function () { helpModal.hidden = false; this.classList.remove('fresh'); store('tb-helped', '1'); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { helpModal.hidden = true; diagModal.hidden = true; $('modal-armory').hidden = true; $('modal-settings').hidden = true; ['modal-climb', 'modal-shop', 'modal-friends'].forEach(function (m) { $(m).hidden = true; }); }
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
 
  // ------------------------------------------------------------ open a shared replay link
  if (/^#replay=/.test(location.hash)) {
    try { startReplay(unpackReplay(location.hash.slice(8))); }
    catch (e) { toast('That replay link is broken or cut short.'); diag('replay', 'bad link: ' + e.message); }
  }

  // ------------------------------------------------------------ resume a room after reload
  if (urlRoom && els.name.value) {
    mainReady.then(function () {
      return mainNet.get('rooms/' + urlRoom + '/players/' + myId);
    }).then(function (p) {
      if (p) { useNet(false); enterRoom(urlRoom); }
    }).catch(function () {});
  }
 
  // ------------------------------------------------------------ 8.11: ease of use
  // Pause menu. Games against the computer freeze the clock; online battles keep running.
  var pausedAt = 0;
  function canFreeze() {
    var r = liveRoom || room;
    return !!(r && isSolo() && r.status === 'playing' && r.round && r.round.phase === 'choose' && humanIds(r).length === 1 && !replay.on);
  }
  function inBattle() { var r = liveRoom || room; return !!(r && r.status === 'playing' && $('screen-game').classList.contains('active')); }
  function paintPauseSound() { $('pause-sound').textContent = Sound.muted ? '🔇 Sound: Off' : '🔊 Sound: On'; }
  function pauseGame() {
    if (!inBattle()) return;
    paintPauseSound();
    $('modal-pause').hidden = false;
    if (!canFreeze()) {
      var r0 = liveRoom || room;
      $('pause-note').textContent = r0 && r0.round && r0.round.hold ? 'The clock is stopped.' : isSolo() ? 'The clock stops at the start of the next turn.' : 'Online battles keep running while this is open.';
      return;
    }
    $('pause-note').textContent = 'The clock is stopped.';
    var code = roomCode, n = (liveRoom || room).round.n;
    clearTimeout(hostTimer.t); hostTimer.key = null;
    Object.keys(botTimers).forEach(function (k) { if (k.indexOf(n + '-') === 0) { clearTimeout(botTimers[k]); delete botTimers[k]; } });
    pausedAt = now();
    net.transaction('rooms/' + code, function (cur) {
      if (!cur || !cur.round || cur.round.n !== n || cur.round.phase !== 'choose') return;
      var t = now();
      cur.round.left = Math.max(3000, cur.round.deadline - Math.max(t, cur.round.startAt));
      cur.round.phase = 'paused'; cur.round.hold = 1;
      return cur;
    }).catch(function () {});
  }
  function resumeGame() {
    if (!$('modal-pause').hidden) $('modal-pause').hidden = true;   // (the observer below calls this again)
    var r = liveRoom || room;
    if (!r || !r.round || !r.round.hold) return;
    var n = r.round.n;
    net.transaction('rooms/' + roomCode, function (cur) {
      if (!cur || !cur.round || cur.round.n !== n || !cur.round.hold) return;
      var t = now();
      cur.round.phase = 'choose';
      cur.round.startAt = t + 3000;              // a short 3-2-1 before the clock runs again
      cur.round.cd = true;
      cur.round.deadline = cur.round.startAt + cur.round.left;
      delete cur.round.hold; delete cur.round.left;
      return cur;
    }).catch(function () {});
  }
  $('btn-pause').addEventListener('click', function () { Sound.tap('claim'); pauseGame(); });
  $('pause-resume').addEventListener('click', resumeGame);
  // Closing the pause window any other way (✕, tap outside, back button) also resumes.
  new MutationObserver(function () { if ($('modal-pause').hidden) resumeGame(); }).observe($('modal-pause'), { attributes: true, attributeFilter: ['hidden'] });
  $('pause-sound').addEventListener('click', function () { Sound.toggle(); paintSettings(); paintPauseSound(); });
  $('pause-help').addEventListener('click', function () { helpModal.hidden = false; });
  $('pause-settings').addEventListener('click', function () { $('modal-settings').hidden = false; });
  $('pause-leave').addEventListener('click', function () {
    var b = this;
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = '🚪 Tap again to leave'; setTimeout(function () { delete b.dataset.sure; b.textContent = '🚪 Leave battle'; }, 3000); return; }
    delete b.dataset.sure; b.textContent = '🚪 Leave battle';
    $('modal-pause').hidden = true;
    leaveRoom();
  });
  // Switching away from the game pauses a game against the computer.
  document.addEventListener('visibilitychange', function () { if (document.hidden && canFreeze()) pauseGame(); });

  // Keyboard shortcuts (computers and tablets with keyboards).
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    var k = e.key, anyModal = document.querySelector('.modal:not([hidden])');
    if (k === '?') { helpModal.hidden = false; e.preventDefault(); return; }
    if (!$('arcade').hidden) return;
    if (inBattle()) {
      if (k === 'p' || k === 'P' || k === ' ') { e.preventDefault(); if ($('modal-pause').hidden) pauseGame(); else resumeGame(); return; }
      if (anyModal) return;
      if (/^[1-9]$/.test(k)) {
        var tiles = els.board.querySelectorAll('.tile'), t = tiles[+k - 1];
        if (t) { var b = t.getBoundingClientRect(); onTileAction(t, mode, b.left + b.width / 2, b.top + b.height / 2); }
        return;
      }
      if (k === 'c' || k === 'C') { setMode('claim'); return; }
      if (k === 't' || k === 'T') { setMode('trap'); return; }
      if ((k === 'a' || k === 'A') && !$('btn-ability').hidden) { $('btn-ability').click(); return; }
      if ((k === 'u' || k === 'U') && !$('btn-ult').hidden) { $('btn-ult').click(); return; }
      return;
    }
    if (anyModal) return;
    if ($('screen-result').classList.contains('active')) {
      if ((k === 'r' || k === 'R') && !$('btn-rematch').hidden && !$('btn-rematch').disabled) $('btn-rematch').click();
      return;
    }
    if ($('screen-home').classList.contains('active')) {
      var tabs = document.querySelectorAll('#tabbar .tab');
      if (/^[1-9]$/.test(k) && tabs[+k - 1]) { tabs[+k - 1].click(); return; }
      if (k === 'Enter' && curTab === 'play' && (!document.activeElement || document.activeElement === document.body)) $('btn-solo').click();
    }
  });

  // One-thumb mode and compact / comfy layout.
  var thumbOn = store('tb-thumb') === '1', compactOn = store('tb-compact') === '1';
  function paintLayout() {
    document.body.classList.toggle('thumb', thumbOn);
    document.body.classList.toggle('compact', compactOn);
    $('set-thumb').classList.toggle('on', thumbOn);
    $('set-thumb').querySelector('b').textContent = thumbOn ? 'On' : 'Off';
    $('set-compact').classList.toggle('on', compactOn);
    $('set-compact').querySelector('b').textContent = compactOn ? 'Compact' : 'Comfy';
  }
  document.querySelectorAll('.modal .modal-card').forEach(function (c) {
    if (!c.querySelector('.modal-x') || c.closest('.story-modal')) return;
    var b = document.createElement('button');
    b.className = 'btn ghost thumb-close'; b.setAttribute('data-close', ''); b.textContent = 'Close';
    c.appendChild(b);
  });
  $('set-thumb').addEventListener('click', function () {
    thumbOn = !thumbOn; store('tb-thumb', thumbOn ? '1' : '0'); paintLayout(); Sound.tap('claim');
    toast(thumbOn ? '👍 One-thumb mode: windows open at the bottom.' : 'One-thumb mode off.');
  });
  $('set-compact').addEventListener('click', function () {
    compactOn = !compactOn; store('tb-compact', compactOn ? '1' : '0'); paintLayout(); Sound.tap('claim');
  });
  paintLayout();

  // Breadcrumbs: every window shows where you are, e.g. Home › Kingdom › Gear & Crafting.
  var TAB_NAMES = {};
  document.querySelectorAll('#tabbar .tab').forEach(function (b) { TAB_NAMES[b.dataset.tab] = (b.textContent || '').replace(/\s+/g, ' ').trim(); });
  var crumbStack = [];
  function modalTitle(m) { var h = m.querySelector('h3'); return h ? h.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function paintCrumbs() {
    var open = Array.prototype.filter.call(document.querySelectorAll('.modal'), function (m) { return !m.hidden; });
    crumbStack = crumbStack.filter(function (m) { return open.indexOf(m) !== -1; });
    open.forEach(function (m) { if (crumbStack.indexOf(m) === -1) crumbStack.push(m); });
    var base = $('screen-game').classList.contains('active') ? ['Battle'] : $('screen-home').classList.contains('active') ? ['Home'].concat(TAB_NAMES[curTab] ? [TAB_NAMES[curTab]] : []) : [];
    crumbStack.forEach(function (m, i) {
      if (m.classList.contains('story-modal') || m.id === 'modal-pause') return;
      var card = m.querySelector('.modal-card'); if (!card) return;
      var c = card.querySelector('.crumbs');
      if (!c) { c = document.createElement('p'); c.className = 'crumbs'; c.setAttribute('aria-label', 'You are here'); card.insertBefore(c, card.firstChild); }
      var trail = base.concat(crumbStack.slice(0, i).map(modalTitle).filter(Boolean));
      c.textContent = trail.length ? trail.join(' › ') + ' ›' : '';
      c.hidden = !trail.length;
    });
  }
  var crumbMo = new MutationObserver(paintCrumbs);
  document.querySelectorAll('.modal').forEach(function (m) { crumbMo.observe(m, { attributes: true, attributeFilter: ['hidden'] }); });

  // Next-unlock progress bar on the Play tab.
  function paintNextUnlock() {
    var el = $('next-unlock'); if (!el) return;
    var lv = myLevel(), nu = unlockAll ? null : L.nextUnlock(lv);
    if (!nu) { el.hidden = true; return; }
    var names = nu.modes.map(function (id) { return L.MODES[id] ? L.MODES[id].name : id; })
      .concat(nu.heroes.map(function (id) { return L.HEROES[id] ? L.HEROES[id].name : id; }))
      .concat(nu.cards.map(function (id) { return L.CARDS[id] ? L.CARDS[id].name + ' card' : id; }));
    var from = L.levelXP(lv), to = L.levelXP(nu.lv), xp = profile.xp || 0;
    var pct = Math.max(0, Math.min(100, Math.round(100 * (xp - from) / Math.max(1, to - from))));
    el.hidden = false;
    el.style.setProperty('--p', pct + '%');
    el.innerHTML = '<span class="nu-lv">Lv ' + nu.lv + '</span><span class="nu-t"><b>Next unlock: ' + esc(names.slice(0, 3).join(', ') + (names.length > 3 ? ' +' + (names.length - 3) : '')) + '</b>' +
      '<span class="nu-bar"><i></i></span><small>' + Math.max(0, to - xp) + ' XP to go · win battles to earn XP</small></span>';
    el.dataset.lv = nu.lv;
  }
  $('next-unlock').addEventListener('click', function () { openRoadmap(); });

  // After a battle: the coach's advice and a tip.
  var tipN = Math.floor(Math.random() * 100);
  function paintCoachTip(r, st, interlude) {
    var el = $('coach-tip');
    if (!amPlaying(r) || simpleOn) { el.hidden = true; return; }
    var h = L.coachHint(st, r.round ? r.round.n : 0, r.winner === myId);
    var tip = L.tipFor(tipN++);
    el.hidden = false;
    el.innerHTML = (h.k !== 'tip' ? '<p><b>🧙 Coach:</b> ' + esc(h.t) + '</p>' : '') + '<p><b>💡 Tip:</b> ' + esc(h.k === 'tip' ? h.t : tip) + '</p>';
  }

  // Empty states can send you straight to the thing that fills them.
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-empty-go]');
    if (!b) return;
    document.querySelectorAll('.modal:not([hidden])').forEach(function (m) { m.hidden = true; });
    if (b.dataset.emptyGo === 'solo') { setTab('play'); $('btn-solo').click(); }
    else if (b.dataset.emptyGo === 'friends') setTab('friends');
    else if (b.dataset.emptyGo === 'shop') $('btn-shop').click();
  });

  // ------------------------------------------------------------ 8.12: look and sound
  // Soft clicks on every button (Settings › Advanced can turn them off).
  var softOn = store('tb-soft') !== '0';
  document.addEventListener('pointerdown', function (e) {
    if (!softOn || !e.target.closest) return;
    var b = e.target.closest('button, .btn, [role="button"]');
    if (b && !b.disabled && !b.closest('#board')) Sound.soft();
  }, true);
  function paintSoft() { $('set-soft').classList.toggle('on', softOn); $('set-soft').querySelector('b').textContent = softOn ? 'On' : 'Off'; }
  $('set-soft').addEventListener('click', function () { softOn = !softOn; store('tb-soft', softOn ? '1' : '0'); paintSoft(); });
  paintSoft();

  // Wax seals on the big buttons; they stamp when pressed.
  document.querySelectorAll('.big-choice, .btn.big').forEach(function (b) {
    if (b.querySelector('.seal')) return;
    var s = document.createElement('span'); s.className = 'seal'; s.setAttribute('aria-hidden', 'true'); b.appendChild(s);
  });
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('.big-choice, .btn.big');
    if (!b) return;
    b.classList.remove('stamp'); void b.offsetWidth; b.classList.add('stamp');
  });

  // Parallax home: the castle wall and torchlight drift as you tilt the phone or move the mouse.
  (function parallax() {
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    var tx = 0, ty = 0, queued = false, root = document.documentElement;
    function apply() { queued = false; root.style.setProperty('--px', tx.toFixed(3)); root.style.setProperty('--py', ty.toFixed(3)); }
    function set(x, y) { tx = Math.max(-1, Math.min(1, x)); ty = Math.max(-1, Math.min(1, y)); if (!queued) { queued = true; requestAnimationFrame(apply); } }
    window.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') set(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); }, { passive: true });
    window.addEventListener('deviceorientation', function (e) { if (e.gamma != null) set(e.gamma / 30, (e.beta - 45) / 30); }, { passive: true });
  })();

  // Winter festival: in December the doors wear snow caps and snow falls in the hall.
  var winterOn = new Date().getMonth() === 11 || /[?&]winter=1/.test(location.search);
  document.documentElement.classList.toggle('winter', winterOn);

  // ------------------------------------------------------------ 8.13: look and sound, part 2
  // Each hero falls into a trapdoor in their own way.
  var HERO_FALL = { knight: 'steel', thief: 'gold', mage: 'spark', archer: 'dust', alchemist: 'bubble', necro: 'curse', paladin: 'spark', druid: 'dust', assassin: 'smoke', engineer: 'steel' };
  function heroFall(t, hero) {
    var h = L.HEROES[hero] || L.HEROES.knight;
    var f = document.createElement('span');
    f.className = 'hero-fall hf-' + h.id;
    f.innerHTML = ic(h.icon);
    t.appendChild(f);
    setTimeout(function () { FX.burstAt(t, HERO_FALL[h.id] || 'dust', 18); }, 350);
    setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 2200);
  }
  // Slow-motion trap replay: the camera leans in on the trap that involved you.
  var slowBusy = false;
  function slowMo(t) {
    if (slowBusy || replay.on || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    slowBusy = true;
    var fr = els.boardFrame, b = fr.getBoundingClientRect(), tb = t.getBoundingClientRect();
    fr.style.transformOrigin = ((tb.left + tb.width / 2 - b.left) / b.width * 100).toFixed(1) + '% ' + ((tb.top + tb.height / 2 - b.top) / b.height * 100).toFixed(1) + '%';
    fr.classList.add('slowmo');
    document.body.classList.add('slowmo-on');
    var tag = document.createElement('span'); tag.className = 'slowmo-tag'; tag.textContent = '🎬 SLOW-MO';
    $('board-wrap').appendChild(tag);
    setTimeout(function () { fr.classList.remove('slowmo'); document.body.classList.remove('slowmo-on'); if (tag.parentNode) tag.parentNode.removeChild(tag); slowBusy = false; }, 1700);
  }
  // Match overlays (a VS card at the start, "Match point!" near the end) and music that heats up.
  var ovMatch = null, mpMatch = null;
  function matchOverlay(html, cls, ms) {
    var o = $('match-ov');
    o.className = 'match-ov ' + (cls || '');
    o.innerHTML = html;
    o.hidden = false;
    clearTimeout(o._t);
    o._t = setTimeout(function () { o.hidden = true; }, ms || 1800);
  }
  /** 9.0: a pill under the status line says how this mode is won; tap it for a tip. Each mode tints the arena. */
  var tipShown = null;
  function modePill(r, rd, md) {
    var how = MODE_HOW[md.id], el = $('mode-pill');
    if (!how || replay.on || typeof r.campaign === 'number') { el.hidden = true; document.body.style.removeProperty('--mode-c'); return; }
    var txt = (MODE_ICON[md.id] || '') + ' ' + how.goal;
    if (el.dataset.t !== txt) { el.dataset.t = txt; el.textContent = txt; el.dataset.tip = how.tip; }
    el.hidden = false;
    document.body.style.setProperty('--mode-c', how.c);
    document.body.setAttribute('data-mode', md.id);
    if (rd.n === 2 && rd.phase === 'choose' && tipShown !== r.matchId && amPlaying(r)) { tipShown = r.matchId; toast('💡 ' + how.tip); }
  }
  /** 9.0: a clear "who am I fighting" card: big names, sides, and the tournament round. */
  function vsCard(r, ids, md, lk) {
    function knight(id) {
      var p = r.players[id] || {}, hh = L.HEROES[p.hero];
      var sub = (p.bot ? '🤖 Computer' + (L.BOT_LEVELS && r.botLevel && L.BOT_LEVELS[r.botLevel] ? ' · ' + L.BOT_LEVELS[r.botLevel].name : '') : '🧑 Player') + (hh ? ' · ' + hh.name : '');
      return '<div class="vs-k' + (id === myId ? ' me' : '') + '" style="--c:' + lk[id].hex + '"><span class="vs-sh">' + shieldSVG(lk[id].hex, lk[id].crest, '', lk[id]) + '</span>' +
        '<span class="vs-nm"><b>' + esc(playerName(r, id)) + (id === myId ? ' <em>YOU</em>' : '') + '</b><small>' + esc(sub) + '</small></span></div>';
    }
    var head = md.name;
    if (r.tourney && md.tourney) {
      var slots = tSlots(r), rounds = L.bracket(slots, tWins(r));
      head = tRoundName(rounds.length, tRoundOf(slots, r.tourney.cur)) + ' · ' + md.name;
    }
    var how = MODE_HOW[md.id];
    var goal = how ? how.goal : md.reverse ? 'Lowest gold wins' : 'First to ' + md.target + ' gold wins';
    var me = ids.indexOf(myId) !== -1 ? myId : null, body;
    if (r.teams && !r.raid) {
      var mine = me ? r.teams[me] : 'A';
      var side = function (t, label) { return '<div class="vs-side t' + t + '"><p class="vs-lab">' + label + ' · Team ' + TEAM_NAME[t] + '</p>' + ids.filter(function (id) { return r.teams[id] === t; }).sort(function (a, b) { return (b === myId) - (a === myId); }).map(knight).join('') + '</div>'; };
      body = side(mine, me ? 'Your team' : 'Side 1') + '<div class="vs-x"><span>VS</span></div>' + side(mine === 'A' ? 'B' : 'A', me ? 'Rivals' : 'Side 2');
    } else {
      var a = me || ids[0], foes = ids.filter(function (id) { return id !== a; });
      body = '<div class="vs-side mine">' + knight(a) + '</div><div class="vs-x"><span>VS</span></div><div class="vs-side foes">' + foes.map(knight).join('') + '</div>';
    }
    return '<div class="vs-card"><div class="vs-top"><p class="vs-mode">' + (MODE_ICON[md.id] ? MODE_ICON[md.id] + ' ' : '') + esc(head) + '</p><p class="vs-goal">🎯 ' + esc(goal) + '</p></div>' +
      '<div class="vs-body">' + body + '</div>' +
      (how ? '<p class="vs-tip">💡 ' + esc(how.tip) + '</p>' : '') +
      '<div class="vs-go"><span class="vs-count">' + Math.max(1, Math.ceil((r.round.startAt - now()) / 1000)) + '</span><small>Get ready…</small></div></div>';
  }
  function battleFx(r, rd, md) {
    if (replay.on || r.status !== 'playing') { Sound.setHeat(0); return; }
    var ids = activeIds(r), target = md.target || (r.raid ? r.raid.target : 0), top = 0;
    ids.forEach(function (id) { top = Math.max(top, r.scores ? r.scores[id] || 0 : 0); });
    var frac = target ? top / target : 0;
    var heat = rd.duel || frac >= 0.8 ? 2 : frac >= 0.5 ? 1 : 0;
    Sound.setHeat(heat);
    document.body.classList.toggle('heat-2', heat === 2);
    if (r.matchId !== ovMatch && rd.n === 1 && rd.phase === 'choose' && now() < rd.startAt) {
      ovMatch = r.matchId;
      var lk = looks(r);
      matchOverlay(vsCard(r, ids, md, lk), 'vs big', Math.max(2400, rd.startAt - now() - 150));
    } else if (heat === 2 && !rd.duel && mpMatch !== r.matchId && rd.phase === 'choose' && ids.length) {
      mpMatch = r.matchId;
      matchOverlay('<p class="mo-big">⚡ Match point!</p><p class="mo-mode">One good door could end it.</p>', 'mp', 1500);
      Sound.hall();
    }
  }
  // Ambience setting.
  function paintAmb() {
    var k = Sound.ambience;
    $('set-amb').querySelector('b').textContent = { off: 'Off', rain: '🌧️ Rain', castle: '🏰 Castle' }[k] || 'Off';
    $('set-amb').classList.toggle('on', k !== 'off');
  }
  $('set-amb').addEventListener('click', function () {
    var order = ['off', 'castle', 'rain'], k = order[(order.indexOf(Sound.ambience) + 1) % order.length];
    Sound.setAmbience(k); paintAmb();
    toast(k === 'off' ? 'Ambience off.' : k === 'rain' ? '🌧️ Soft rain on the castle roof.' : '🏰 Castle wind and crackling torches.');
  });
  paintAmb();

  // ------------------------------------------------------------ 8.14: Turn by Turn lock-in
  function paintLockIn(r, rd, md) {
    var b = $('btn-lockin');
    var on = !!md.turns && rd.phase === 'choose' && amPlaying(r) && !replay.on;
    b.hidden = !on;
    if (!on) return;
    var mine = rd.ready && rd.ready[myId];
    b.disabled = !!mine || sel.claim === null;
    b.textContent = mine ? '✓ Locked in. Waiting…' : sel.claim === null ? 'Pick a door to claim' : '🔒 Lock in';
  }
  $('btn-lockin').addEventListener('click', function () {
    var r = liveRoom || room;
    if (!r || !r.round || sel.claim === null) return;
    sendMove();
    net.set('rooms/' + roomCode + '/round/ready/' + myId, true);
    Sound.lock();
    this.disabled = true; this.textContent = '✓ Locked in. Waiting…';
  });

  // ------------------------------------------------------------ 8.14: game extras
  var activeDrill = null;
  function prestigeStars() { var n = 0; Object.keys(profile.prestige || {}).forEach(function (k) { n += profile.prestige[k] || 0; }); return n; }
  function myMargin(r) {
    if (!r.scores || !myWin(r)) return 0;
    var best = -1e9; activeIds(r).forEach(function (id) { if (id !== myId) best = Math.max(best, r.scores[id] || 0); });
    return (r.scores[myId] || 0) - best;
  }
  /** A clear look at what a match pays before it starts. */
  function rewardLine(md) {
    var t = md.reverse ? 15 : (md.target || 25);
    var win = L.matchPurse(t, true), lose = L.matchPurse(Math.round(t / 2), false), xp = L.matchXP(t, true, 0);
    return '🏆 Win: about +' + win + ' 🪙 and +' + xp + ' XP · Lose: about +' + lose + ' 🪙 · 🎁 gear chance';
  }
  // After a match: drills, the computer knight ladder. Returns lines for the result note.
  function trainingAfter(r, st) {
    profile.ladder = profile.ladder || {}; profile.drills = profile.drills || {};
    var out = [], won = myWin(r), rounds = r.round ? r.round.n : 0;
    var lf = lifeStats();
    lf.games++; if (won) lf.wins++;
    lf.safe += st.safe || 0; lf.sprung += st.sprung || 0; lf.treasure += st.treasure || 0;
    var vsBots = botIds(r).length > 0 && humanIds(r).length === 1 && typeof r.campaign !== 'number';
    if (activeDrill && vsBots) {
      var d = L.DRILLS.filter(function (x) { return x.id === activeDrill; })[0];
      if (d && L.drillDone(d.id, st, won, rounds)) {
        var first = !profile.drills[d.id];
        profile.drills[d.id] = (profile.drills[d.id] || 0) + 1;
        if (first) { profile.purse += d.gold; out.push('🎯 Drill done: ' + d.name + '! +' + d.gold + ' 🪙'); }
        else out.push('🎯 Drill done again: ' + d.name + '.');
        activeDrill = null;
      } else if (d) out.push('🎯 Drill not done yet: ' + d.goal + '. Try again!');
    }
    if (vsBots && won) {
      var lv = r.botLevel || 'normal';
      profile.ladder[lv] = (profile.ladder[lv] || 0) + 1;
      var up = L.ladderStep(lv, profile.ladder[lv]);
      if (up && profile.botLevel === lv) {
        profile.botLevel = up;
        out.push('🪜 Ladder: you beat ' + L.BOT_LEVELS[lv].name + ' knights ' + L.LADDER_WINS + ' times. Next up: ' + L.BOT_LEVELS[up].name + '!');
        notify('🪜', 'Promoted on the ladder: ' + L.BOT_LEVELS[up].name + ' computer knights from now on.');
      }
    }
    saveProfile();
    return out;
  }
  // Training Grounds: drills and the ladder.
  function renderGrounds() {
    profile.ladder = profile.ladder || {}; profile.drills = profile.drills || {};
    var cur = profile.botLevel, i = L.LADDER.indexOf(cur);
    $('ladder').innerHTML = L.LADDER.map(function (lv, k) {
      var w = Math.min(L.LADDER_WINS, profile.ladder[lv] || 0);
      return '<div class="rung' + (k === i ? ' on' : '') + (k < i ? ' done' : '') + '"><b>' + L.BOT_LEVELS[lv].name + '</b>' +
        '<span class="rung-pips">' + [0, 1, 2].map(function (p) { return '<i' + (p < w ? ' class="w"' : '') + '></i>'; }).join('') + '</span>' +
        '<small>' + (k < i ? 'Beaten ✓' : k === i ? (k === L.LADDER.length - 1 ? 'Top of the ladder' : w + '/' + L.LADDER_WINS + ' wins to move up') : 'Locked') + '</small></div>';
    }).reverse().join('');
    $('drill-list').innerHTML = L.DRILLS.map(function (d) {
      var done = profile.drills[d.id];
      return '<div class="drill' + (done ? ' done' : '') + (activeDrill === d.id ? ' on' : '') + '"><span class="dr-ic">' + d.icon + '</span><span class="dr-t"><b>' + esc(d.name) + (done ? ' ✓' : '') + '</b><small>' + esc(d.goal) + '</small></span>' +
        '<button class="btn primary sm" data-drill="' + d.id + '">' + (done ? 'Again' : '+' + d.gold + ' 🪙') + '</button></div>';
    }).join('');
  }
  // 8.19: Training Grounds was taken off the menu (drills and ladder code stays for old saves).
  $('drill-list').addEventListener('click', function (e) {
    var b = e.target.closest('[data-drill]');
    if (!b) return;
    activeDrill = b.dataset.drill;
    var d = L.DRILLS.filter(function (x) { return x.id === activeDrill; })[0];
    $('modal-training').hidden = true;
    toast('🎯 Drill: ' + d.goal + '. Pick any mode!');
    setTab('play');
    $('btn-solo').click();
  });
  // Bestiary of Castle Climb bosses.
  var beastFilter = 'all';
  function renderBestiary() {
    var list = L.bestiary(), seenTo = profile.climb.best;
    var beaten = list.filter(function (b) { return profile.climb.stars[b.floor]; }).length;
    $('bestiary-count').textContent = beaten + ' of ' + list.length + ' defeated';
    document.querySelectorAll('#beast-filter button').forEach(function (b) { b.classList.toggle('on', b.dataset.bf === beastFilter); });
    var shown = list.filter(function (b) { var won = !!profile.climb.stars[b.floor]; return beastFilter === 'all' || (beastFilter === 'won') === won; });
    $('bestiary-list').innerHTML = shown.length ? shown.map(function (b, n) {
      var seen = b.floor <= seenTo, won = !!profile.climb.stars[b.floor];
      return '<li class="beast' + (won ? ' won' : '') + (seen ? '' : ' unknown') + (b.hearts ? ' boss' : '') + '" style="--n:' + n + '"><button data-beast="' + b.floor + '">' +
        '<span class="bs-ic">' + (seen ? ic(b.icon) : '❔') + '</span><small>' + (seen ? esc(b.name) : 'Floor ' + b.id) + '</small>' + (won ? '<i class="bs-ok">✓</i>' : '') + '</button></li>';
    }).join('') : '<li class="empty">Nothing here yet.</li>';
  }
  $('beast-filter').addEventListener('click', function (e) { var b = e.target.closest('[data-bf]'); if (b) { beastFilter = b.dataset.bf; renderBestiary(); Sound.tap('claim'); } });
  $('bestiary-list').addEventListener('click', function (e) {
    var t = e.target.closest('[data-beast]'); if (!t) return;
    var b = L.bestiary().filter(function (x) { return x.floor === +t.dataset.beast; })[0], seen = b.floor <= profile.climb.best, won = !!profile.climb.stars[b.floor], h = L.HEROES[b.hero];
    var card = $('beast-card');
    card.innerHTML = seen ? '<span class="bc-face">' + ic(b.icon) + '</span><span><b>' + esc(b.name) + (won ? ' ✓' : '') + '</b><small>Floor ' + b.id + ' · ' + esc(b.place) + ' · ' + L.BOT_LEVELS[b.level || 'normal'].name +
        (h ? ' · ' + h.name : '') + (b.hearts ? ' · ' + b.hearts + ' ❤️ boss' : '') + '</small><small class="bs-story">' + esc(b.story || '') + '</small></span>'
      : '<span class="bc-face">❔</span><span><b>A mystery</b><small>Climb to floor ' + b.id + ' to meet this one.</small></span>';
    card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop');
    document.querySelectorAll('#bestiary-list li').forEach(function (li) { li.classList.toggle('pick', li.contains(t)); });
    Sound.tap(seen ? 'claim' : 'trap');
  });
  // 8.20: the Bestiary was taken out of the menu.
  // Unlock roadmap.
  function openRoadmap() {
    var lv = myLevel(), nx = (L.nextUnlock(lv) || {}).lv, k = 0, hero = L.HEROES[profile.hero] || L.HEROES.knight;
    $('roadmap-list').innerHTML = '<svg class="climb-road" id="rm-road" aria-hidden="true"></svg>' + L.roadmap().map(function (row) {
      var items = row.modes.map(function (id) { return '<span class="rm-chip m">' + MODE_ICON[id] + ' ' + esc(L.MODES[id].name) + '</span>'; })
        .concat(row.heroes.map(function (id) { return '<span class="rm-chip h">' + ic(L.HEROES[id].icon) + ' ' + esc(L.HEROES[id].name) + '</span>'; }))
        .concat(row.cards.map(function (id) { return '<span class="rm-chip c">🂠 ' + esc(L.CARDS[id].name) + '</span>'; }));
      if (!items.length) return '';
      var state = lv >= row.lv ? 'done' : nx === row.lv ? 'next' : '', side = k++ % 2 ? 'r' : 'l';
      var pct = state === 'next' ? Math.min(100, Math.round(100 * (profile.xp || 0) / Math.max(1, row.xp))) : 0;
      return '<li class="rm-row ' + state + ' ' + side + '" style="--i:' + k + ';--p:' + pct + '%"><span class="rm-lv">' + (state === 'next' ? '<span class="fl-you">' + ic(hero.icon) + '</span>' : '') + '<small>LV</small>' + row.lv + '</span>' +
        '<span class="rm-t"><b>' + (state === 'done' ? 'Unlocked ✓' : state === 'next' ? 'Next! ' + Math.max(0, row.xp - (profile.xp || 0)) + ' XP to go' : row.xp + ' XP') + '</b>' +
        (state === 'next' ? '<span class="rm-bar"><i></i></span>' : '') + '<span class="rm-chips">' + items.join('') + '</span></span></li>';
    }).join('');
    $('modal-roadmap').hidden = false;
    setTimeout(function () {
      drawRoad('roadmap-list', 'rm-road', 'li.rm-row .rm-lv');
      var n = $('roadmap-list').querySelector('li.next'); if (n) n.scrollIntoView({ block: 'center' });
    }, 60);
  }
  $('btn-roadmap').addEventListener('click', openRoadmap);
  // Trophy showcase: pin up to 3 deeds to show off.
  function paintShowcase() {
    profile.showcase = profile.showcase || [];
    var html = profile.showcase.map(function (id) { var d = deedById(id); return d ? '<span class="sc-t" title="' + esc(d.name) + '">' + d.icon + '</span>' : ''; }).join('');
    $('showcase').innerHTML = html || '<small>Tap ☆ next to a deed to show it off here.</small>';
    var chip = $('pc-show'); if (chip) chip.innerHTML = html;
  }
  $('deeds').addEventListener('click', function (e) {
    var b = e.target.closest('[data-pin]');
    if (!b) return;
    profile.showcase = profile.showcase || [];
    var id = b.dataset.pin, i = profile.showcase.indexOf(id);
    if (i !== -1) profile.showcase.splice(i, 1);
    else { if (profile.showcase.length >= 3) profile.showcase.shift(); profile.showcase.push(id); }
    saveProfile(); renderProfile();
  });
  // Daily treasure meter on the Play tab.
  function paintDaily() {
    var el = $('daily-meter'); if (!el) return;
    var dd = profile.daily || {}, g = dd.k === L.dayKey() ? dd.g : 0, cap = L.DAILY_BONUS_CAP;
    el.style.setProperty('--p', Math.min(100, Math.round(100 * g / cap)) + '%');
    el.innerHTML = '<span class="dm-ic">☀️</span><span class="dm-t"><b>' + (g >= cap ? 'Daily bonus used up. Back tomorrow!' : 'Daily treasure: +' + L.DAILY_BONUS_PCT + '% gold') + '</b><span class="nu-bar"><i></i></span><small>' + Math.min(g, cap) + ' / ' + cap + ' gold today</small></span>';
  }
  paintDaily();
  // The secret Arcade deed.
  setInterval(function () {
    var a = profile.arcade || {};
    if (a.hunt && a.hunt.w && a.hoard && a.hoard.w && a.memory && a.memory.w && !profile.deeds.arcade) earnDeeds(['arcade']);
  }, 4000);

  // ------------------------------------------------------------ 8.15: speed and reliability
  // Sync conflict helper window.
  function askSync(local, remote, done) {
    function col(p, t) { return '<div class="sc-col"><b>' + t + '</b><span>Level ' + L.knightLevel(p.xp) + '</span><span>' + (p.wins || 0) + ' wins · ' + (p.games || 0) + ' games</span><span>' + (p.purse || 0) + ' 🪙 · ' + (p.gems || 0) + ' 💎</span></div>'; }
    $('sync-cmp').innerHTML = col(local, '📱 This device') + col(remote, '☁️ Google save');
    var m = $('modal-sync'), picked = false;
    m.hidden = false;
    m.onclick = function (e) {
      var b = e.target.closest('[data-sync]');
      if (!b || picked) return;
      picked = true; m.hidden = true; done(b.dataset.sync);
    };
  }
  window.__syncTest = { ask: askSync };

  // Automatic daily backups on this device (the last 3 days), plus backup files.
  (function autoBackup() {
    var k = 'tb-bk-' + L.dayKey();
    if (!store(k) && profile.games) {
      store(k, JSON.stringify(profile));
      var keys = []; for (var i = 0; i < localStorage.length; i++) { var kk = localStorage.key(i); if (/^tb-bk-/.test(kk)) keys.push(kk); }
      keys.sort().slice(0, Math.max(0, keys.length - 3)).forEach(function (x) { try { localStorage.removeItem(x); } catch (e) {} });
    }
  })();
  function backupData() { return JSON.stringify({ app: 'trapdoor-blitz', v: APP_VERSION, at: new Date().toISOString(), name: getName(), profile: profile }, null, 1); }
  $('set-backup').addEventListener('click', function () {
    var blob = new Blob([backupData()], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'trapdoor-blitz-backup-' + L.dayKey() + '.json';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast('💾 Backup saved. Keep the file somewhere safe.');
  });
  function restoreFrom(p, label) {
    if (!p || typeof p !== 'object' || typeof p.wins !== 'number') { toast('That file isn’t a Trapdoor Blitz backup.'); return; }
    p._t = Date.now();
    store('tb-profile', JSON.stringify(p));
    toast('📂 Restored ' + label + '. Reloading…');
    setTimeout(function () { location.reload(); }, 800);
  }
  $('set-restore').addEventListener('click', function () {
    var b = this;
    var keys = []; for (var i = 0; i < localStorage.length; i++) { var kk = localStorage.key(i); if (/^tb-bk-/.test(kk) && kk !== 'tb-bk-' + L.dayKey()) keys.push(kk); }
    keys.sort();
    if (keys.length && !b.dataset.sure) {
      b.dataset.sure = '1'; b.querySelector('b').textContent = 'From file';
      toast('Tap “Load” again… or pick “Yesterday” below.');
      var y = $('set-restore-y');
      if (!y) { y = document.createElement('button'); y.className = 'set-row'; y.id = 'set-restore-y'; y.innerHTML = '<span><i class="sg"><svg><use href="#s-load"/></svg></i>Restore yesterday’s backup<small>' + keys[keys.length - 1].slice(6) + '</small></span><b>Restore</b>'; b.parentNode.insertBefore(y, b.nextSibling);
        y.addEventListener('click', function () { try { restoreFrom(JSON.parse(store(keys[keys.length - 1])), 'the backup from ' + keys[keys.length - 1].slice(6)); } catch (e) { toast('That backup could not be read.'); } }); }
      return;
    }
    $('restore-file').click();
  });
  $('restore-file').addEventListener('change', function () {
    var f = this.files && this.files[0]; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () { try { var d = JSON.parse(rd.result); if (d.name) store('tb-name', d.name); restoreFrom(d.profile || d, 'your backup file'); } catch (e) { toast('That file isn’t a Trapdoor Blitz backup.'); } };
    rd.readAsText(f);
    this.value = '';
  });

  // 8.21: a recovery code. Your progress is copied to the cloud under a secret
  // 10-letter code; type the code on a new phone to get everything back.
  var Recovery = (function () {
    var ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', t = null;
    function make() { var c = ''; for (var i = 0; i < 10; i++) c += ABC[Math.floor(Math.random() * ABC.length)]; return c; }
    function code() { return store('tb-rcode') || ''; }
    function fmt(c) { return c.slice(0, 5) + '-' + c.slice(5); }
    function push() {
      var c = code(); if (!c) return Promise.resolve();
      return Promise.resolve(mainReady).then(function () {
        return mainNet.set('recovery/' + c, { v: APP_VERSION, at: Date.now(), n: getName() || '', p: JSON.stringify(profile) });
      });
    }
    function later() { if (!code()) return; clearTimeout(t); t = setTimeout(function () { push().catch(function () {}); }, 4000); }
    function box(html) { var b = $('rc-box'); b.innerHTML = html; b.hidden = !html; }
    $('set-code').addEventListener('click', function () {
      var fresh = !code();
      if (fresh) store('tb-rcode', make());
      var c = code();
      box('<p>Your recovery code:</p><b class="rc-code">' + fmt(c) + '</b><p class="rc-tip">Write it down or take a photo. Anyone with this code can load your progress.</p><button class="btn ghost sm" id="rc-copy">📋 Copy</button>');
      $('rc-copy').addEventListener('click', function () { try { navigator.clipboard.writeText(fmt(c)); toast('📋 Copied.'); } catch (e) {} });
      push().then(function () { toast(fresh ? '☁️ Saved to the cloud. Your code is ready.' : '☁️ Cloud copy updated.'); }, function (e) { toast('Could not reach the cloud: ' + ((e && e.message) || e)); });
    });
    $('set-code-in').addEventListener('click', function () {
      box('<label class="rc-in">Type your code<input id="rc-input" maxlength="11" autocomplete="off" autocapitalize="characters" placeholder="ABCDE-FGH23"></label><button class="btn primary sm" id="rc-go">Restore</button>');
      $('rc-go').addEventListener('click', function () {
        var c = $('rc-input').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (!/^[A-HJ-NP-Z2-9]{10}$/.test(c)) { toast('That code doesn’t look right. It has 10 letters and numbers.'); return; }
        Promise.resolve(mainReady).then(function () { return mainNet.get('recovery/' + c); }).then(function (d) {
          if (!d || !d.p) { toast('No save found for that code.'); return; }
          store('tb-rcode', c);
          if (d.n) store('tb-name', d.n);
          restoreFrom(JSON.parse(d.p), 'your cloud save');
        }).catch(function (e) { toast('Could not reach the cloud: ' + ((e && e.message) || e)); });
      });
    });
    return { later: later, push: push, code: code };
  })();

  // 8.21: automatic error reports (no names or personal info), at most 5 a visit.
  var errsOn = store('tb-errs') !== '0', errsSent = 0;
  function paintErrs() { $('set-errs').classList.toggle('on', errsOn); $('set-errs').querySelector('b').textContent = errsOn ? 'On' : 'Off'; }
  $('set-errs').addEventListener('click', function () { errsOn = !errsOn; store('tb-errs', errsOn ? '1' : '0'); paintErrs(); });
  paintErrs();
  function reportError(msg, stack) {
    if (!errsOn || errsSent >= 5 || useLocal) return;
    errsSent++;
    var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    Promise.resolve(mainReady).then(function () {
      return mainNet.set('errors/' + id, { m: String(msg || '?').slice(0, 300), s: String(stack || '').slice(0, 500), v: APP_VERSION, t: Date.now(), w: innerWidth + 'x' + innerHeight, sc: (document.querySelector('.screen.active') || {}).id || '' });
    }).catch(function () {});
  }
  window.addEventListener('error', function (e) { reportError(e.message, e.error && e.error.stack); });
  window.addEventListener('unhandledrejection', function (e) { var r = e.reason; reportError('promise: ' + ((r && r.message) || r), r && r.stack); });

  // Delete my data (two taps).
  $('set-delete').addEventListener('click', function () {
    var b = this;
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.querySelector('b').textContent = 'Tap again'; setTimeout(function () { delete b.dataset.sure; b.querySelector('b').textContent = 'Delete'; }, 4000); return; }
    var uid = store('tb-uid');
    var gone = uid && mainNet && mainNet.remove ? mainNet.remove('profiles/' + uid).catch(function () {}) : Promise.resolve();
    Promise.resolve(gone).then(function () {
      try { if (window.firebase && firebase.auth) firebase.auth().signOut(); } catch (e) {}
      var ks = []; for (var i = 0; i < localStorage.length; i++) { var kk = localStorage.key(i); if (/^tb-/.test(kk)) ks.push(kk); }
      ks.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
      toast('🗑️ Your data was deleted. Starting fresh…');
      setTimeout(function () { location.href = location.pathname + location.search; }, 1000);
    });
  });

  // Performance mode: Auto / On / Off.
  function paintPerf() {
    var v = store('tb-perf') || 'auto';
    $('set-perf').querySelector('b').textContent = { auto: 'Auto' + (LITE ? ' (on)' : ''), on: 'On', off: 'Off' }[v];
    $('set-perf').classList.toggle('on', v === 'on' || (v === 'auto' && LITE));
  }
  $('set-perf').addEventListener('click', function () {
    var order = ['auto', 'on', 'off'], v = order[(order.indexOf(store('tb-perf') || 'auto') + 1) % 3];
    store('tb-perf', v);
    document.documentElement.classList.toggle('lite', v === 'on' || (v === 'auto' && LITE));
    paintPerf();
    toast(v === 'on' ? '⚡ Performance mode on: fewer effects.' : v === 'off' ? 'Performance mode off: all effects.' : 'Performance mode: automatic.');
  });
  paintPerf();

  // Install as an app.
  var installEvt = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; $('set-install').hidden = false; });
  var standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone;
  if (!standalone && /iphone|ipad|ipod/i.test(navigator.userAgent)) $('set-install').hidden = false;
  $('set-install').addEventListener('click', function () {
    if (installEvt) { installEvt.prompt(); installEvt.userChoice.then(function (c) { if (c && c.outcome === 'accepted') { $('set-install').hidden = true; toast('📲 Installed! Find Trapdoor Blitz on your home screen.'); } }); installEvt = null; }
    else toast('📲 On iPhone: tap the Share button, then “Add to Home Screen”.');
  });
  window.addEventListener('appinstalled', function () { $('set-install').hidden = true; });

  // Offline pack: keep fonts, pictures and every game file on this device.
  function paintOffline() { var ok = store('tb-offline') === APP_VERSION; $('set-offline').querySelector('b').textContent = ok ? 'Ready ✓' : 'Download'; $('set-offline').classList.toggle('on', ok); }
  $('set-offline').addEventListener('click', function () {
    if (!('caches' in window)) { toast('This browser can’t keep an offline copy.'); return; }
    var b = this.querySelector('b'); b.textContent = 'Saving…';
    var files = ['./', './index.html', './style.min.css?v=' + APP_VERSION, './game-logic.min.js?v=' + APP_VERSION, './net.min.js?v=' + APP_VERSION,
      './app.min.js?v=' + APP_VERSION, './arcade.min.js?v=' + APP_VERSION, './manifest.webmanifest', './icon-192.png', './icon-512.png', './og-image.jpg'];
    Array.prototype.forEach.call(document.querySelectorAll('link[rel="stylesheet"][href^="https://fonts"]'), function (l) { files.push(l.href); });
    caches.open('tb-offline').then(function (c) {
      return Promise.all(files.map(function (f) { return fetch(f, { mode: /^https?:/.test(f) && f.indexOf(location.origin) !== 0 ? 'no-cors' : 'same-origin' }).then(function (r) { return c.put(f, r); }).catch(function () {}); }));
    }).then(function () { store('tb-offline', APP_VERSION); paintOffline(); toast('📦 Offline pack ready. Play vs Computer works without internet.'); })
      .catch(function () { b.textContent = 'Try again'; });
  });
  paintOffline();

  // Network indicator: green when connected, amber when slow, red when offline.
  var netState = 'ok';
  function paintNet() {
    var d = $('net-dot'); if (!d) return;
    var st = !navigator.onLine ? 'off' : (!useLocal && !dbConnected && everConnectedFlag()) ? 'slow' : 'ok';
    if (st === netState && d.dataset.s) return;
    netState = st; d.dataset.s = st;
    d.title = st === 'ok' ? 'Connected' : st === 'slow' ? 'Reconnecting…' : 'Offline: Play vs Computer still works';
    if (st === 'off') toast('📴 You’re offline. Play vs Computer still works.');
  }
  function everConnectedFlag() { try { return !!everConnected; } catch (e) { return false; } }
  window.addEventListener('online', paintNet); window.addEventListener('offline', paintNet);
  setInterval(paintNet, 3000); paintNet();

  // Update prompt: the service worker checks for a new version in the background.
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller !== undefined) {
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener && navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController) { hadController = true; return; }
      if (room && room.status === 'playing') return;        // never interrupt a battle
      $('update-bar').hidden = false;
    });
    setInterval(function () { navigator.serviceWorker.getRegistration && navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.update(); }).catch(function () {}); }, 30 * 60 * 1000);
  }
  $('update-go').addEventListener('click', function () { location.reload(); });
  $('update-x').addEventListener('click', function () { $('update-bar').hidden = true; });

  // Old room cleanup: the last online room you made is removed once nobody is in it.
  (function cleanupOldRoom() {
    var last = store('tb-lastroom');
    if (!last || useLocal || !mainNet || !mainNet.get) return;
    setTimeout(function () {
      if (roomCode === last) return;
      mainNet.get('rooms/' + last).then(function (r) {
        if (!r) { store('tb-lastroom', ''); return; }
        var anyone = Object.keys(r.players || {}).some(function (id) { var p = r.players[id]; return p && !p.bot && p.online; });
        if (!anyone && r.hostId === myId) { mainNet.remove('rooms/' + last); mainNet.remove('moves/' + last); store('tb-lastroom', ''); }
      }).catch(function () {});
    }, 4000);
  })();

  // Session timeout: a room left waiting for 30 minutes closes itself.
  var idleAt = Date.now();
  ['pointerdown', 'keydown'].forEach(function (ev) { document.addEventListener(ev, function () { idleAt = Date.now(); }, true); });
  setInterval(function () {
    if (!roomCode || !room || room.status === 'playing') return;
    if (Date.now() - idleAt > 30 * 60 * 1000) { leaveRoom(); toast('⏰ You were away for a while, so the room was closed.'); idleAt = Date.now(); }
  }, 60 * 1000);

  // Faster matchmaking: waiting alone in an online room offers a one-tap start against the computer.
  setInterval(function () {
    var b = $('btn-quickfill'); if (!b) return;
    var r = room;
    var alone = r && r.status === 'lobby' && !isSolo() && roomIds(r).length === 1 && r.hostId === myId;
    if (!alone) { b.hidden = true; b._since = 0; return; }
    b._since = b._since || Date.now();
    b.hidden = Date.now() - b._since < 20000;
  }, 1000);
  $('btn-quickfill').addEventListener('click', function () {
    this.hidden = true;
    $('btn-add-bot').click();
    setTimeout(function () { if (!$('btn-ready').disabled) $('btn-ready').click(); }, 600);
  });

  // Gold checks: impossible numbers (from a broken save or tampering) are put right.
  (function goldCheck() {
    var fixed = L.sanitizeProfile(profile);
    if (fixed.length) { diag('check', 'profile fixed: ' + fixed.join(', ')); saveProfile(); }
  })();

  // ------------------------------------------------------------ 8.16: story world (Queen Amara's Court)
  function lifeStats() {
    var l = profile.life = profile.life || {};
    ['wins', 'games', 'safe', 'sprung', 'treasure', 'arcade'].forEach(function (k) { if (typeof l[k] !== 'number') l[k] = k === 'wins' ? profile.wins || 0 : k === 'games' ? profile.games || 0 : 0; });
    return l;
  }
  function emberStep() { return (profile.ember && profile.ember.step) || 0; }
  var courtTab = 'guide';
  function openCourt(tab) { courtTab = tab || courtTab; renderCourt(); $('modal-court').hidden = false; }
  function renderCourt() {
    document.querySelectorAll('#court-tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.ct === courtTab); });
    var best = profile.climb.best || 0, html = '';
    if (courtTab === 'guide') {
      profile.tales = profile.tales || {};
      var met = Object.keys(L.PROFILES).filter(function (k) { return best >= L.PROFILES[k].meet; }).length;
      var newTales = L.TALES.filter(function (t) { return best >= t.needFloor && !profile.tales[t.id]; }).length;
      var em = profile.ember, vv = villageToday(), reqLeft = L.requestsFor(vv.k).filter(function (r) { return !vv.done[r.id]; }).length;
      var rows = [
        ['court', '👥', 'Meet the people', 'Learn who everyone is.', met + ' of ' + Object.keys(L.PROFILES).length + ' met'],
        ['tales', '📜', 'Read side stories', 'Short stories. Gold the first time.', newTales ? newTales + ' new to read' : 'All read'],
        ['ember', '🐲', 'Raise Ember the dragon', '5 quests grow your pet dragon.', !em ? 'Egg waiting!' : em.step >= L.EMBER_QUEST.length ? 'Fully grown' : 'Quest ' + (em.step + 1) + ' of ' + L.EMBER_QUEST.length],
        ['village', '🏘️', 'Help the villagers', '3 small jobs a day, for gold.', reqLeft ? reqLeft + ' jobs today' : 'All done today'],
        ['music', '🎵', 'Listen to the music', 'Every song in the game.', '']
      ];
      html = '<div class="court-intro"><span class="ci-face">👸</span><p><b>Welcome, knight!</b> Here’s what you can do at my court:</p></div>' +
        '<div class="court-steps">' + rows.map(function (r, n) {
          return '<button class="court-step" data-go="' + r[0] + '" style="--n:' + n + '"><span class="cs-ic">' + r[1] + '</span><span class="cs-t"><b>' + r[2] + '</b><small>' + r[3] + '</small></span>' +
            (r[4] ? '<em class="cs-badge' + (/new|waiting|jobs/.test(r[4]) ? ' hot' : '') + '">' + r[4] + '</em>' : '') + '</button>';
        }).join('') + '</div>';
    } else if (courtTab === 'court') {
      html = '<p class="modal-sub small">The people of Blitzhold. Climb the castle to meet them all.</p><div class="cast-grid">' + Object.keys(L.PROFILES).map(function (k) {
        var c = L.CAST[k], pr = L.PROFILES[k], met = best >= pr.meet;
        if (!met) return '<div class="cast-card locked"><span class="cc-face">❔</span><b>???</b><small>Clear floor ' + pr.meet + ' to meet</small></div>';
        return '<button class="cast-card" data-cast="' + k + '"><span class="cc-face" data-h="' + (k === 'ember' ? 'druid' : k === 'morvane' ? 'necro' : k === 'wren' ? 'mage' : 'knight') + '">' + c.icon + '</span><b>' + esc(c.name) + '</b><small>' + esc(c.role) + '</small></button>';
      }).join('') + '</div><div class="cast-bio" id="cast-bio"></div>';
    } else if (courtTab === 'tales') {
      profile.tales = profile.tales || {};
      html = '<p class="modal-sub small">Side stories unlock as you climb. Each pays gold the first time.</p>' + ['wren', 'morvane'].map(function (w) {
        return '<h4 class="set-h">' + (w === 'wren' ? '🧚 Wren’s tales' : '🕸️ Morvane’s story') + '</h4>' + L.TALES.filter(function (t) { return t.who === w; }).map(function (t) {
          var open = best >= t.needFloor, read = profile.tales[t.id];
          return '<div class="tale' + (open ? '' : ' locked') + (read ? ' read' : '') + '"><span class="tl-ic">' + (open ? t.icon : '🔒') + '</span><span class="tl-t"><b>' + esc(open ? t.title : '???') + '</b><small>' +
            (open ? (read ? 'Read ✓' : '+' + t.gold + ' 🪙 the first time') : 'Clear floor ' + t.needFloor + ' to unlock') + '</small></span>' +
            (open ? '<button class="btn primary sm" data-tale="' + t.id + '">' + (read ? 'Read again' : 'Read') + '</button>' : '') + '</div>';
        }).join('');
      }).join('');
    } else if (courtTab === 'ember') {
      var e = profile.ember || null, lf = lifeStats();
      if (!e) {
        html = '<div class="empty-state"><span>🥚</span><b>A warm dragon egg</b><small>Ember, a dragon hatchling, chose you. Raise her through five quests and she grows into a sky dragon who flies beside you in battle.</small><button class="btn primary sm" id="ember-start">Take the egg</button></div>';
      } else {
        var step = e.step, q = L.EMBER_QUEST[step];
        html = '<div class="ember-hero"><span class="eh-face s' + step + '">' + (step === 0 ? '🥚' : step >= 4 ? '🐉' : '🐲') + '</span><b>Ember · ' + L.EMBER_STAGES[step] + '</b><small>Quest ' + Math.min(step + 1, L.EMBER_QUEST.length) + ' of ' + L.EMBER_QUEST.length + '</small></div>';
        if (q) {
          var have = Math.max(0, (lf[q.stat] || 0) - (e.base || 0)), ok = have >= q.need;
          html += '<div class="quest-step"><span class="tl-ic">' + q.icon + '</span><span class="tl-t"><b>' + esc(q.title) + '</b><small>' + esc(q.goal) + '</small>' +
            '<span class="nu-bar"><i style="width:' + Math.min(100, Math.round(100 * have / q.need)) + '%"></i></span><small>' + Math.min(have, q.need) + ' / ' + q.need + '</small></span>' +
            '<button class="btn primary sm" id="ember-claim"' + (ok ? '' : ' disabled') + '>' + (ok ? '+' + q.gold + ' 🪙' : 'Keep going') + '</button></div>';
        } else html += '<p class="modal-sub">Ember is a full-grown sky dragon! She flies beside your name in every battle. 🐉</p>';
      }
    } else if (courtTab === 'village') {
      var v = villageToday(), lf2 = lifeStats();
      html = '<p class="modal-sub small">Three requests a day from the villagers. New ones tomorrow.</p>' + L.requestsFor(v.k).map(function (rq) {
        var c = L.CAST[rq.who], have = Math.max(0, (lf2[rq.stat] || 0) - (v.base[rq.stat] || 0)), done = v.done[rq.id], ok = have >= rq.need;
        return '<div class="tale' + (done ? ' read' : '') + '"><span class="tl-ic">' + c.icon + '</span><span class="tl-t"><b>' + esc(c.name) + ': ' + rq.icon + '</b><small>' + esc(rq.text) + '</small>' +
          '<span class="nu-bar"><i style="width:' + Math.min(100, Math.round(100 * have / rq.need)) + '%"></i></span><small>' + Math.min(have, rq.need) + ' / ' + rq.need + '</small></span>' +
          '<button class="btn primary sm" data-req="' + rq.id + '"' + (done || !ok ? ' disabled' : '') + '>' + (done ? 'Done ✓' : '+' + rq.gold + ' 🪙') + '</button></div>';
      }).join('');
    } else if (courtTab === 'music') {
      html = '<p class="modal-sub small">The Bard’s corner: every song in the game. Tap one to play it.</p>' + Object.keys(Sound.TRACKS).map(function (id) {
        var t = Sound.TRACKS[id], on = Sound.music && Sound.playing === id;
        return '<button class="tale track-row' + (on ? ' read' : '') + '" data-song="' + id + '"><span class="tl-ic">' + t.icon + '</span><span class="tl-t"><b>' + esc(t.name) + '</b><small>' + (on ? '♪ Now playing' : 'Tap to play') + '</small></span></button>';
      }).join('');
    }
    $('court-body').innerHTML = html;
  }
  function villageToday() {
    var k = L.dayKey(), v = profile.village;
    if (!v || v.k !== k) { v = profile.village = { k: k, base: JSON.parse(JSON.stringify(lifeStats())), done: {} }; saveProfile(); }
    return v;
  }
  // 8.20: Queen Amara's Court was taken out of the menu.
  $('court-tabs').addEventListener('click', function (e) { var b = e.target.closest('[data-ct]'); if (b) { courtTab = b.dataset.ct; renderCourt(); Sound.tap('claim'); } });
  $('court-body').addEventListener('click', function (e) {
    var go = e.target.closest('[data-go]');
    if (go) { courtTab = go.dataset.go; renderCourt(); Sound.tap('claim'); return; }
    var t = e.target.closest('[data-tale]'), c = e.target.closest('[data-cast]'), rq = e.target.closest('[data-req]'), song = e.target.closest('[data-song]');
    if (c) {
      var k = c.dataset.cast, pr = L.PROFILES[k], cc = L.CAST[k];
      $('cast-bio').innerHTML = '<b>' + cc.icon + ' ' + esc(cc.name) + '</b><p>' + esc(pr.bio) + '</p><small>❤️ Likes: ' + esc(pr.likes) + '<br>😨 Fears: ' + esc(pr.fear) + '</small>';
      return;
    }
    if (t) {
      var tale = L.TALES.filter(function (x) { return x.id === t.dataset.tale; })[0];
      $('modal-court').hidden = true;
      Story.play({ id: 'tale', icon: tale.icon, map: 'hall', boss: [], label: (tale.who === 'wren' ? 'Wren’s tales' : 'Morvane’s story') + ' · ' + tale.title }, tale.lines, function () {
        profile.tales = profile.tales || {};
        if (!profile.tales[tale.id]) { profile.tales[tale.id] = Date.now(); profile.purse += tale.gold; saveProfile(); applyCosmetics(); toast('📜 Tale finished: +' + tale.gold + ' 🪙'); }
        openCourt('tales');
      }, 'Close ✓');
      return;
    }
    if (rq) {
      var v = villageToday(), req = L.REQUESTS.filter(function (x) { return x.id === rq.dataset.req; })[0];
      if (v.done[req.id]) return;
      v.done[req.id] = 1; profile.purse += req.gold; saveProfile(); applyCosmetics();
      Sound.chest(); FX.burstAt(rq, 'gold', 30); toast(L.CAST[req.who].icon + ' ' + L.CAST[req.who].name + ': Thank you, knight! +' + req.gold + ' 🪙');
      renderCourt();
      return;
    }
    if (song) { if (!Sound.music) Sound.toggleMusic(); Sound.pickTrack(song.dataset.song); setTimeout(renderCourt, 100); return; }
    if (e.target.id === 'ember-start') {
      profile.ember = { step: 0, base: lifeStats().wins }; saveProfile(); renderCourt(); Sound.chest();
      return;
    }
    if (e.target.id === 'ember-claim') {
      var em = profile.ember, q = L.EMBER_QUEST[em.step];
      profile.purse += q.gold; em.step++;
      var nq = L.EMBER_QUEST[em.step];
      em.base = nq ? lifeStats()[nq.stat] || 0 : 0;
      saveProfile(); applyCosmetics(); hudKey = null;
      $('modal-court').hidden = true;
      Story.play({ id: 'ember', icon: '🐲', map: 'hall', boss: [], label: 'Ember’s quest · ' + q.title }, [q.say, ['wren', 'Ember is now a ' + L.EMBER_STAGES[em.step].toLowerCase() + '! +' + q.gold + ' gold.']], function () { openCourt('ember'); }, 'Yay! ▶');
    }
  });

  // ---------------------------------------------------------- 8.17: the kingdom around My Castle
  var castleView = 'castle';
  function realmNow() {
    if (!profile.realm || !profile.realm.b) profile.realm = L.realmNew(Date.now());
    L.realmTick(profile.realm, Date.now(), new Date().getMonth(), L.dayKey());
    return profile.realm;
  }
  function setCastleView(v) {
    castleView = v;
    document.querySelectorAll('#castle-tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.cv === v); });
    $('castle-view').hidden = v !== 'castle';
    $('realm-view').hidden = v !== 'realm';
    if (v === 'realm') renderRealm(); else renderCastle();
  }
  var realmTab = 'village';
  function renderRealm() {
    var r = realmNow(), dk = L.dayKey(), mo = new Date().getMonth(), se = L.seasonOf(mo), rt = L.realmRates(r, mo);
    var people = L.realmPeople(r), room = L.guardRoom(r), h = Math.round(r.happy);
    var face = h >= 75 ? '😄' : h >= 50 ? '🙂' : h >= 30 ? '😐' : '😟';
    var pend = Math.floor(r.taxes + r.stallGold), ev = L.councilFor(dk), done = r.council && r.council.k === dk;
    var law = L.LAWS[r.law] || L.LAWS.none, risk = Math.round(L.raidRisk(r) * 100);
    var fr = profile.friends || [], routes = r.routes || {};
    // a little living village: one hut per house level, fields per farm level, walkers by happiness
    var huts = '', n;
    for (n = 0; n < Math.min(5, r.b.houses || 0); n++) huts += '<i class="rv-hut" style="--n:' + n + '">🏠</i>';
    for (n = 0; n < Math.min(5, r.b.farm || 0); n++) huts += '<i class="rv-field" style="--n:' + n + '">' + (se.id === 'winter' ? '🌲' : se.id === 'autumn' ? '🌾' : '🌱') + '</i>';
    if (r.b.smith) huts += '<i class="rv-smith">⚒️</i>';
    if (r.b.stall) huts += '<i class="rv-stall">🏪</i>';
    var walkers = ''; for (n = 0; n < Math.max(1, Math.min(4, Math.round(h / 25))); n++) walkers += '<i class="rv-walk" style="--n:' + n + '">' + ['🧑‍🌾', '👩‍🍳', '🧒', '👨‍🔧'][n] + '</i>';
    for (n = 0; n < Math.min(3, r.guards || 0); n++) walkers += '<i class="rv-guard" style="--n:' + n + '">💂</i>';
    var top = '<div class="rv-scene s-' + se.id + '"><span class="rv-sky">' + se.icon + '</span>' + huts + walkers + '<span class="rv-ground"></span></div>' +
      '<div class="rl-mood"><span>' + face + '</span><div class="rl-bar"><i style="width:' + h + '%" class="' + (h < 30 ? 'low' : '') + '"></i></div><b id="realm-happy">' + h + '</b>' +
      '<span class="rl-mini">👪 ' + people + '</span><span class="rl-mini">🌾 <b id="realm-food">' + Math.floor(r.food) + '</b></span><span class="rl-mini">⚒️ <b id="realm-iron">' + Math.floor(r.iron) + '</b></span></div>' +
      '<div class="mini-tabs rl-tabs" id="realm-tabs">' + [['village', '🏘️ Village'], ['build', '🔨 Build'], ['council', '📜 Council'], ['trade', '🛤️ Trade']].map(function (t) {
        return '<button data-rt="' + t[0] + '" class="' + (realmTab === t[0] ? 'on' : '') + '">' + t[1] + (t[0] === 'council' && !done ? '<i class="tab-dot"></i>' : '') + '</button>'; }).join('') + '</div>';
    var body = '';
    if (realmTab === 'village') {
      body =
        '<div class="rl-collect"><span>💰 <b id="realm-pend">' + pend + '</b> 🪙 waiting<small>' + se.name + ': ' + esc(se.desc) + '</small></span>' +
          '<button class="btn ' + (pend > 0 ? 'primary' : 'secondary') + ' sm" data-r="collect" id="btn-realm-collect">Collect</button></div>' +
        (r.food <= 0 ? '<p class="rl-warn">The granary is empty! Build farms or the villagers go hungry.</p>' : '') +
        '<div class="rl-row">' +
          '<button class="btn ' + (r.fed === dk ? 'secondary' : 'primary') + ' sm" data-r="feed"' + (r.fed === dk ? ' disabled' : '') + '>' + (r.fed === dk ? 'Fed today ✓' : '🍞 Feed (−' + Math.ceil(people / 2) + ' 🌾)') + '</button>' +
          '<button class="btn secondary sm" data-r="guard">💂 Guard +1 (' + L.GUARD_COST + ' 🪙)</button></div>' +
        '<p class="rl-small">💂 Guards ' + (r.guards || 0) + '/' + room + ' · raiders could take some taxes (' + risk + '% chance)</p>' +
        '<div class="rl-tax"><span>Taxes:</span>' + ['low', 'fair', 'high'].map(function (t) {
          return '<button class="' + (r.tax === t ? 'on' : '') + '" data-tax="' + t + '">' + L.TAX[t].name + '</button>'; }).join('') + '</div>';
    } else if (realmTab === 'build') {
      body = '<div class="rl-builds">' + L.REALM_IDS.map(function (id, k) {
        var B = L.REALM_BUILDINGS[id], lv = r.b[id] || 0, max = lv >= L.REALM_MAX, cost = max ? 0 : L.realmCost(id, lv);
        var pips = ''; for (var q = 1; q <= L.REALM_MAX; q++) pips += '<i class="' + (q <= lv ? 'on' : '') + '"></i>';
        return '<div class="rb-card" style="--n:' + k + '"><span class="rb-ic">' + B.icon + '</span><b>' + esc(B.name) + '</b><small>' + ({ farm: 'Makes food', houses: 'More taxes', smith: 'Makes iron', stall: 'Earns gold', barracks: 'More guards' })[id] + '</small><span class="rb-pips">' + pips + '</span>' +
          (max ? '<span class="cp-max">Max ✓</span>' : '<button class="btn ' + (profile.purse >= cost ? 'primary' : 'secondary') + ' sm" data-rb="' + id + '">' + cost + ' 🪙</button>') + '</div>';
      }).join('') + '</div>';
    } else if (realmTab === 'council') {
      body = '<div class="rl-council" id="realm-council"><p><span class="rc-ic">' + ev.icon + '</span> ' + esc(ev.title) + '</p>' +
          (done ? '<p class="rl-done">Decided today: ' + esc(ev[r.council.c].t) + '</p>'
                : '<div class="rl-row"><button class="btn primary sm" data-council="a">' + esc(ev.a.t) + '</button><button class="btn secondary sm" data-council="b">' + esc(ev.b.t) + '</button></div>') +
        '</div>' +
        '<div class="rl-law"><p>Law now: <b>' + law.icon + ' ' + esc(law.name) + '</b><small>' + esc(law.desc) + '</small></p>' +
          (r.lawDay === dk ? '<p class="rl-done">The council voted today. Ask again tomorrow.</p>'
            : '<p class="rl-small">Ask the council to vote on a new law (once a day). Happy villagers vote yes more often.</p><div class="rl-laws">' + L.LAW_IDS.filter(function (id) { return id !== r.law; }).map(function (id) {
                return '<button data-law="' + id + '">' + L.LAWS[id].icon + ' ' + esc(L.LAWS[id].name) + '</button>'; }).join('') + '</div>') +
        '</div>';
    } else {
      body = '<div class="rl-market"><button class="btn secondary sm" data-sell="food">Sell ' + L.MARKET.food.per + ' 🌾 → ' + L.MARKET.food.gold + ' 🪙</button>' +
          '<button class="btn secondary sm" data-sell="iron">Sell ' + L.MARKET.iron.per + ' ⚒️ → ' + L.MARKET.iron.gold + ' 🪙</button></div>' +
        '<h4 class="rl-h">Trade roads</h4>' +
        (fr.length ? '<p class="rl-small">A road to a friend’s castle earns 2 🪙 an hour. Up to 3 roads, 30 🪙 each.</p><div class="rl-routes">' + fr.map(function (f) {
            var on = !!routes[f.fc];
            return '<button class="' + (on ? 'on' : '') + '" data-route="' + esc(f.fc) + '">' + (on ? '🛤️ ' : '➕ ') + esc(f.name || f.fc) + '</button>'; }).join('') + '</div>'
          : '<p class="rl-small">Add friends to build trade roads between your castles.</p>');
    }
    $('realm-view').innerHTML = top + '<div class="rl-body">' + body + '</div><p class="purse-line">Purse: <b id="purse-realm">' + profile.purse + '</b> 🪙</p>';
    saveProfile();
  }
  $('realm-view').addEventListener('click', function (e) {
    var t = e.target.closest('[data-rt]'); if (!t) return;
    e.stopImmediatePropagation(); realmTab = t.dataset.rt; renderRealm(); Sound.tap('claim');
  }, true);
  $('castle-tabs').addEventListener('click', function (e) { var b = e.target.closest('[data-cv]'); if (b) { setCastleView(b.dataset.cv); Sound.tap('claim'); } });
  $('realm-view').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || b.disabled) return;
    var r = realmNow(), dk = L.dayKey(), d = b.dataset;
    function pay(n, what) {
      if (profile.purse < n) { toast('You need ' + (n - profile.purse) + ' more gold.'); Sound.tap('trap'); return false; }
      if (!confirmBuy(b, { kind: 'My Kingdom', name: what[0], icon: what[1], desc: what[2], gold: n, verb: what[3] || 'Pay' })) return false;
      profile.purse -= n; return true;
    }
    if (d.r === 'collect') {
      var res = L.collectTaxes(r);
      if (res.gold <= 0 && !res.lost) { toast('Nothing to collect yet. Come back in a while.'); return; }
      profile.purse += res.gold; Sound.chest(); FX.burstAt(b, 'gold', 20);
      toast(res.lost ? '🏴‍☠️ Raiders grabbed ' + res.lost + ' 🪙! You kept ' + res.gold + '. Hire more guards.' : '💰 Collected ' + res.gold + ' 🪙 from the village.');
    } else if (d.r === 'feed') {
      var need = Math.ceil(L.realmPeople(r) / 2);
      if (r.food < need) { toast('Not enough food in the granary.'); Sound.tap('trap'); return; }
      r.food -= need; r.fed = dk; r.happy = Math.min(100, r.happy + 4); toast('🍞 The villagers cheer! +4 happiness'); Sound.tap('claim');
    } else if (d.r === 'guard') {
      if ((r.guards || 0) >= L.guardRoom(r)) { toast('The barracks are full. Upgrade them for more guards.'); return; }
      if (!pay(L.GUARD_COST, ['🛡️ Hire a guard', '🛡️', 'One more guard on the watch. Guards stop raiders from grabbing your taxes.', 'Hire'])) return;
      r.guards = (r.guards || 0) + 1; toast('🛡️ A new guard joins the watch.'); Sound.tap('claim');
    } else if (d.tax) {
      r.tax = d.tax; toast('Taxes set to ' + L.TAX[d.tax].name + '.');
    } else if (d.council) {
      if (r.council && r.council.k === dk) return;
      var ev = L.councilFor(dk), ch = ev[d.council];
      if (ch.gold < 0 && !pay(-ch.gold, [ev.icon + ' ' + ev.title, ev.icon, 'Your choice: ' + ch.t + '.', 'Decide'])) return;
      var g = L.councilApply(r, ch); if (g > 0) profile.purse += g;
      r.council = { k: dk, c: d.council }; toast('📜 The council has spoken.'); Sound.tap('claim');
    } else if (d.law) {
      if (r.lawDay === dk) return;
      var v = L.councilVote(r.happy, d.law); r.lawDay = dk;
      if (v.pass) r.law = d.law;
      toast((v.pass ? '✅ Passed: ' : '❌ Voted down: ') + L.LAWS[d.law].name + ' (' + v.votes.map(function (x) { return x ? '👍' : '👎'; }).join(' ') + ')');
      Sound.tap(v.pass ? 'claim' : 'trap');
    } else if (d.rb) {
      var lv = r.b[d.rb] || 0; if (lv >= L.REALM_MAX) return;
      if (!pay(L.realmCost(d.rb, lv), [L.REALM_BUILDINGS[d.rb].icon + ' ' + L.REALM_BUILDINGS[d.rb].name + ': level ' + lv + ' → ' + (lv + 1), L.REALM_BUILDINGS[d.rb].icon, (L.REALM_BUILDINGS[d.rb].desc || 'A stronger building for your village') + '.', 'Upgrade'])) return;
      r.b[d.rb] = lv + 1; Sound.chest(); FX.burstAt(b, 'gold', 20); toast(L.REALM_BUILDINGS[d.rb].icon + ' ' + L.REALM_BUILDINGS[d.rb].name + ' upgraded to level ' + (lv + 1) + '!');
    } else if (d.sell) {
      var m = L.MARKET[d.sell];
      if ((r[d.sell] || 0) < m.per) { toast('Not enough to sell.'); return; }
      r[d.sell] -= m.per; profile.purse += m.gold; Sound.tap('claim');
    } else if (d.route) {
      r.routes = r.routes || {};
      if (r.routes[d.route]) { delete r.routes[d.route]; toast('Trade road closed.'); }
      else {
        if (Object.keys(r.routes).length >= 3) { toast('You can have 3 trade roads at most.'); return; }
        if (!pay(30, ['🛤️ Open a trade road', '🛤️', 'A trade road brings extra gold into your village over time. You can have up to 3.', 'Open'])) return;
        r.routes[d.route] = Date.now(); toast('🛤️ A trade road is open!');
      }
    } else return;
    saveProfile(); renderRealm(); if (typeof renderKeepTiles === 'function') renderKeepTiles();
  });
  setInterval(function () { if (!$('modal-castle').hidden && castleView === 'realm') renderRealm(); }, 30000);

  // Shared hooks for the Arcade mini-games (arcade.js).
  window.TB_API = { profile: function () { return profile; }, save: function () { saveProfile(); }, ic: ic, sound: function (n) { if (Sound[n]) Sound[n](); },
    addGold: function (n) { profile.purse += n; saveProfile(); applyCosmetics(); },
    net: function () { return mainNet; }, ready: function () { return mainReady; }, myId: function () { return myId; }, name: function () { return getName() || 'Knight'; }, toast: toast, won: function () { lifeStats().arcade++; saveProfile(); }, burst: function (el, n) { FX.burstAt(el, 'gold', n || 40); }, heroIcon: function () { var h = L.HEROES[profile.hero]; return h ? h.icon : '🛡️'; }, buzz: function (p) { buzz(p); } };
  // Exposed for automated tests only.
  window.__tb = { get net() { return net; }, get room() { return room; }, get liveRoom() { return liveRoom; }, get myId() { return myId; }, get sel() { return sel; }, profile: profile,
    fx: { heroFall: heroFall, slowMo: slowMo, get heat() { return Sound.heat; } },
    replayLink: function () { var log = myReplay(room); return log ? location.origin + location.pathname + '?local=1#replay=' + packReplay(log, room.winner) : null; } };
})();
 