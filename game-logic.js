/*
 * Trapdoor Blitz: Castle Edition. Pure game rules.
 * No DOM, no network. Used by app.js in the browser and by tests in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TrapdoorLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
 
  var VERSION = '9.2.0';
  var MAX_PLAYERS = 4;       // knights in one match
  var ROOM_MAX = 8;          // seats in a room (more than 4 = tournament)
  var DRAGON_BITE = 5;       // claiming the dragon's door
  var DRAGON_SLAY = 3;       // trapping the dragon's door
  var STEAL = 3;             // thief's pickpocket
  var ABILITY_EVERY = 4;     // a hero ability is ready again 4 rounds after use

  // Hall shapes. grid: fixed size (null = 5x5 for 2 knights, 6x6 for 3-4).
  // walls: stone pillars, water: moat. Both are never doors. bridges: doors drawn as planks.
  var MAPS = {
    hall:    { id: 'hall', name: 'Great Hall', icon: '🏰', desc: 'The classic square hall', grid: null, walls: [], water: [], bridges: [] },
    dungeon: { id: 'dungeon', name: 'Dungeon', icon: '⛓️', desc: '6×6 with four stone pillars', grid: 6, walls: [7, 10, 25, 28], water: [], bridges: [] },
    tower:   { id: 'tower', name: 'Tower Ring', icon: '🗼', desc: 'A ring of doors round the stair', grid: 6, walls: [0, 5, 30, 35, 14, 15, 20, 21], water: [], bridges: [] },
    moat:    { id: 'moat', name: 'Moat & Bridges', icon: '🌉', desc: 'Two banks joined by bridges', grid: 6, walls: [], water: [2, 3, 14, 15, 20, 21, 32, 33], bridges: [8, 9, 26, 27] }
  };
  var MAP_IDS = ['hall', 'dungeon', 'tower', 'moat'];

  var HEROES = {
    knight: { id: 'knight', name: 'Knight', icon: '🤺', abIcon: '🔦', ab: 'vigil', abName: 'Vigil', desc: 'See one rival’s trap' },
    thief:  { id: 'thief', name: 'Thief', icon: '🗡️', abIcon: '💸', ab: 'steal', abName: 'Pickpocket', desc: 'Safe claim? Steal 3 gold from the richest rival' },
    mage:   { id: 'mage', name: 'Mage', icon: '🔮', abIcon: '🧊', ab: 'freeze', abName: 'Frost', desc: 'Freeze a door: nobody can use it this round' },
    archer: { id: 'archer', name: 'Archer', icon: '🏹', abIcon: '🎯', ab: 'arrow', abName: 'Long Shot', desc: 'Claim a second door from afar this round' },
    alchemist: { id: 'alchemist', name: 'Alchemist', icon: '⚗️', abIcon: '🧪', ab: 'transmute', abName: 'Transmute', desc: 'Caught in a trap? Turn it into gold instead' },
    necro: { id: 'necro', name: 'Necromancer', icon: '🦇', abIcon: '🪦', ab: 'drain', abName: 'Soul Drain', desc: 'If your trap catches a rival this round, you take the gold they lose' },
    paladin: { id: 'paladin', name: 'Paladin', icon: '🦁', abIcon: '🌟', ab: 'aegis', abName: 'Holy Aegis', desc: 'A holy shield: traps can’t hurt your claim this round' },
    druid: { id: 'druid', name: 'Druid', icon: '🌿', abIcon: '🍃', ab: 'vines', abName: 'Creeping Vines', desc: 'Vines grow around your claim: rivals who claim a door next to yours lose 2 gold to you' },
    assassin: { id: 'assassin', name: 'Assassin', icon: '🥷', abIcon: '🌑', ab: 'shadow', abName: 'Shadow Trap', desc: 'Your traps are hidden from Vigil and Scout, and a rival you catch loses 2 more gold to you' },
    engineer: { id: 'engineer', name: 'Engineer', icon: '🔧', abIcon: '🗼', ab: 'turret', abName: 'Trap Turret', desc: 'Your trap also covers one door right next to it' },
    // 8.21: a starter hero with no power (so random power cards come instead), and four new heroes.
    squire: { id: 'squire', name: 'Squire', icon: '🧑‍🌾', abIcon: '🃏', ab: null, abName: 'No power', desc: 'No hero power. Instead you may draw a random power card every 4 rounds' },
    bard:   { id: 'bard', name: 'Bard', icon: '🪕', abIcon: '🎶', ab: 'lullaby', abName: 'Lullaby', desc: 'Sing every rival’s traps to sleep: no trap can catch anyone this round' },
    merchant: { id: 'merchant', name: 'Merchant', icon: '🧔', abIcon: '⚖️', ab: 'haggle', abName: 'Haggle', desc: 'A safe claim this round pays 5 extra gold' },
    warden: { id: 'warden', name: 'Warden', icon: '🛡️', abIcon: '🪞', ab: 'reflect', abName: 'Mirror Shield', desc: 'If a trap catches you this round, the trapper loses the gold instead' },
    pirate: { id: 'pirate', name: 'Pirate', icon: '🏴‍☠️', abIcon: '🦜', ab: 'plunder', abName: 'Plunder', desc: 'A safe claim this round takes 2 gold from every rival' }
  };
  var HAGGLE = 5, PLUNDER = 2;
  var SHADOW_CUT = 2, VINE_CUT = 2;
  // New heroes go at the end (emote numbers follow this order); HERO_ORDER is how lists show them.
  var HERO_IDS = ['knight', 'thief', 'mage', 'archer', 'alchemist', 'necro', 'paladin', 'druid', 'assassin', 'engineer', 'squire', 'bard', 'merchant', 'warden', 'pirate'];
  var HERO_ORDER = ['squire', 'knight', 'thief', 'mage', 'archer', 'alchemist', 'necro', 'paladin', 'druid', 'assassin', 'engineer', 'bard', 'merchant', 'warden', 'pirate'];
  function hasPower(id) { return !!(HEROES[id] && HEROES[id].ab); }

  // 8.21: a safe-name filter. Rude words (stored scrambled) become "Knight".
  function rot13(w) { return w.replace(/[a-z]/g, function (c) { return String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97); }); }
  var BAD_ANY = 'shpx,fuvg,ovgpu,phag,chffl,nffubyr,onfgneq,fyhg,juber,avttre,avttn,snttbg,ergneq,cravf,intvan,uvgyre,gjng,jnax,obbo,qvyqb'.split(',').map(rot13);
  var BAD_WORD = 'qvpx,pbpx,cbea,encr,anmv,gvgf,snt,xlf'.split(',').map(rot13);
  function leet(s) { return String(s || '').toLowerCase().replace(/[0@4]/g, function (c) { return c === '0' ? 'o' : 'a'; }).replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/[5$]/g, 's').replace(/7/g, 't'); }
  function nameIsRude(s) {
    var l = leet(s), squash = l.replace(/[^a-z]/g, '');
    if (BAD_ANY.some(function (w) { return squash.indexOf(w) !== -1; })) return true;
    var words = l.split(/[^a-z]+/).concat([squash]);
    return words.some(function (w) { return BAD_WORD.indexOf(w) !== -1; });
  }
  function cleanName(s) { return nameIsRude(s) ? 'Knight' : s; }
  // A short story for each hero (shown on the My Hero page).
  var HERO_STORY = {
    knight: 'Sir Brannock guarded the castle gate for twenty winters. He sleeps with one eye open and has never missed a trap.',
    thief: 'Nobody knows the Thief’s real name. She grew up in the castle cellars, and she can lift a purse without a sound.',
    mage: 'The Mage studied ice magic in the north tower. One flick of her wand and a door is frozen solid.',
    archer: 'Raised in the forest beyond the moat, the Archer can hit a coin across the great hall.',
    alchemist: 'The Alchemist’s workshop smells of smoke and sulphur. He once turned a trap into a pile of gold, and he’s been doing it ever since.',
    necro: 'The Necromancer lives in the crypt under the chapel. When a rival falls into a trap, the bats bring their gold to her.',
    paladin: 'The Paladin swore an oath to protect the realm. Her shining shield has turned away a thousand traps.',
    druid: 'The Druid tends the wild garden behind the castle walls. Step too close to his doors and the vines will empty your pockets.',
    assassin: 'Nobody has ever seen the Assassin set a trap. Not even Wren. You only know she was there when your gold is gone.',
    engineer: 'The Engineer builds clever machines in the old clock tower. Her little turrets guard two doors at once.',
    squire: 'Every great knight starts as a squire. No tricks, no magic, just a brave heart and whatever luck the cards bring.',
    bard: 'The Bard plays in every tavern in Blitzhold. One soft song and even the sharpest trap snaps shut and falls asleep.',
    merchant: 'The Merchant can sell a bucket of sand in the desert. Every deal he makes ends with a little extra gold.',
    warden: 'The Warden keeps the castle prison. Her polished mirror shield turns every trap back on whoever set it.',
    pirate: 'Captain Saltbeard sailed up the moat one night and never left. When his parrot squawks, everybody pays.'
  };
  // One extra emote per hero.
  var HERO_EMOTE = { knight: ['🤺', 'For honour!'], thief: ['🗡️', 'Mine now!'], mage: ['🔮', 'Freeze!'], archer: ['🏹', 'Bullseye!'],
    alchemist: ['⚗️', 'Eureka!'], necro: ['🦇', 'Rise!'], paladin: ['🦁', 'By the light!'],
    druid: ['🌿', 'Grow!'], assassin: ['🥷', '...'], engineer: ['🔧', 'Built it!'],
    squire: ['🧑‍🌾', 'I’ll do my best!'], bard: ['🪕', 'La la laaa!'], merchant: ['🧔', 'Good deal!'], warden: ['🛡️', 'Not today!'], pirate: ['🏴‍☠️', 'Arrr!'] };
  // Talents: two upgrades per hero, bought with gold once the hero is levelled up.
  var TALENTS = {
    swift: { id: 'swift', name: 'Second Wind', icon: '⏩', desc: 'Use your hero power twice per match instead of once', heroLv: 3, price: 150 },
    mighty: { id: 'mighty', name: 'Mighty Power', icon: '💪', desc: '+1 gold on any round you use your power and claim safely', heroLv: 6, price: 300 }
  };
  function abilityReady(last) { return typeof last !== 'number'; }   // 8.20: a hero power works once per match
  // Ultimate: charges one point per round played; at full charge a safe claim pays triple.
  var ULT_CHARGE = 8;

  // Weekly events: one per week for everyone, picked from the date.
  var EVENTS = {
    dragon:   { id: 'dragon', name: 'Dragon’s Lair', icon: '🐉', desc: 'A dragon sleeps on one door. Claim it: lose 5. Trap it: slay it for +3' },
    goldmoon: { id: 'goldmoon', name: 'Gold Moon', icon: '🌕', desc: 'Every door is worth 1 more gold' },
    frost:    { id: 'frost', name: 'Winterfest', icon: '❄️', desc: 'Two doors freeze solid each round' }
  };
  var EVENT_IDS = ['dragon', 'goldmoon', 'frost'];
  function eventFor(d) {
    d = d || new Date();
    var t = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    var week = Math.floor((t / 86400000 + 3) / 7);   // weeks start on Monday
    return EVENT_IDS[((week % EVENT_IDS.length) + EVENT_IDS.length) % EVENT_IDS.length];
  }
  var ROUND_MS = 15000;   // 9.2: a calmer pace (was 12 s)
  var REVEAL_MS = 7000;    // 9.2: time to read the round report (was 3.8 s)
  var MIN_VALUE = 1;
  var MAX_VALUE = 5;
  var CROWN_MULT = 2;        // the golden crown door pays double
  var CHEST_VALUE = 10;      // treasure chest: only there for one round
  var CHEST_CHANCE = 0.35;
  var MYSTERY_MIN = -2;      // mystery door rolls -2..+8 when claimed
  var MYSTERY_MAX = 8;
  var STREAK_FROM = 3;       // 3rd safe claim in a row and onward earns +1
  var STREAK_BONUS = 1;
  var CARD_EVERY = 4;        // 8.20: heroes without a power may draw one card every 4th round
  var MAX_CARDS = 1;         // ...and hold only one; once used, no more that match
 
  var MODES = {
    classic: { id: 'classic', name: 'Classic', desc: 'First to 25 gold. Pure skill: no cards or hero powers', target: 25, penalty: 3, noPowers: true },
    quick:   { id: 'quick', name: 'Quick Skirmish', desc: 'First to 15 gold', target: 15, penalty: 3 },
    turns:   { id: 'turns', name: 'Turn by Turn', desc: 'No timer! Take your time, then tap Lock in. First to 15', target: 15, penalty: 3, roundMs: 600000, turns: true },
    reverse: { id: 'reverse', name: 'Low Tide', desc: 'Lowest gold after 8 rounds wins! Grab small doors, and clashes are free', target: 99, penalty: 3, reverse: true, rounds: 8, noPowers: true },
    sudden:  { id: 'sudden', name: 'Sudden Death', desc: 'Traps cost 6! First to 25', target: 25, penalty: 6 },
    bo3:     { id: 'bo3', name: 'Best of 3', desc: 'Win 2 games to 15 gold', target: 15, penalty: 3, bestOf: 3 },
    chaos:   { id: 'chaos', name: 'Chaos Hall', desc: 'Mystery doors galore, a chest every round', target: 25, penalty: 3, mysteries: 8, chest: 1 },
    marathon:{ id: 'marathon', name: 'Marathon', desc: 'First to 40, long and tense', target: 40, penalty: 3 },
    tourney: { id: 'tourney', name: 'Tournament', desc: '1v1 bracket, bouts to 15. Computer knights fill empty seats', target: 15, penalty: 3, tourney: true },
    teams:   { id: 'teams', name: 'Team Battle', desc: '2 vs 2, shared gold, first team to 40. Needs 4 knights', target: 40, penalty: 3, teams: true },
    speed:   { id: 'speed', name: 'Speed Blitz', desc: '4-second rounds! First to 15 gold', target: 15, penalty: 3, roundMs: 4000 },
    royale:  { id: 'royale', name: 'Battle Royale', desc: 'The edge of the board closes every 3 rounds. Richest knight at the end wins', target: 99, penalty: 3, royale: true },
    ctf:     { id: 'ctf', name: 'Capture the Flag', desc: 'Each knight has a flag door. Claim 2 rival flags (or reach 30 gold) to win. Trap your own flag to guard it!', target: 30, penalty: 3, ctf: true },
    hardcore:{ id: 'hardcore', name: 'Hardcore', desc: 'One life! Fall in a single trap and you’re out. Last knight standing (or first to 20) wins', target: 20, penalty: 3, hardcore: true },
    arena:   { id: 'arena', name: 'Duel Arena', desc: '1 vs 1 on a tiny 3×3 board, a fresh one every round. First to 15', target: 15, penalty: 3, arena: true },
    climb:   { id: 'climb', name: 'Castle Climb', desc: 'Story battle', target: 15, penalty: 3, hidden: true },
    raid:    { id: 'raid', name: 'Boss Raid', desc: 'All knights together vs a giant boss. Drain its HP before it hoards 25 gold', target: 25, penalty: 3, raid: true },
    siege:   { id: 'siege', name: 'Siege', desc: 'All knights storm an enemy castle. Smash its walls (gold you claim) before its archers hoard 30 gold', target: 30, penalty: 3, raid: true, siege: true },
    escort:  { id: 'escort', name: 'Escort the King', desc: 'The King walks the board. Claim his door to escort him (+4). Escort him 3 times, or reach 25 gold, to win', target: 25, penalty: 3, escort: true },
    fog:     { id: 'fog', name: 'Fog of War', desc: 'Thick fog hides the gold on half the doors every round. First to 25', target: 25, penalty: 3, fog: true }
  };
  var MODE_IDS = ['classic', 'quick', 'turns', 'speed', 'reverse', 'sudden', 'bo3', 'chaos', 'fog', 'marathon', 'ctf', 'escort', 'royale', 'hardcore', 'arena', 'raid', 'siege', 'teams', 'tourney'];
  var FLAG_BONUS = 8, FLAGS_TO_WIN = 2;

  // ---------------------------------------------------------- knight level: unlocks battle modes
  // 8.20: a longer, steadier climb. Levels 1-10 from the table, then each level needs 40 XP more than the last.
  var KNIGHT_XP = [0, 60, 150, 270, 420, 600, 810, 1050, 1320, 1620];
  var MAX_LEVEL = 60;
  /** XP needed to reach a level. */
  function levelXP(lv) {
    if (lv <= KNIGHT_XP.length) return KNIGHT_XP[Math.max(0, lv - 1)];
    var xp = KNIGHT_XP[KNIGHT_XP.length - 1];
    for (var k = KNIGHT_XP.length; k < lv; k++) xp += 300 + 40 * (k - KNIGHT_XP.length);
    return xp;
  }
  function knightLevel(xp) {
    xp = xp || 0;
    var l = 1;
    while (l < MAX_LEVEL && xp >= levelXP(l + 1)) l++;
    return l;
  }
  /** The level a save had under the old (pre-8.20) curve, so nobody loses a level when the curve changes. */
  function oldKnightLevel(xp) {
    var T = [0, 25, 60, 110, 170, 240, 320], l = 1;
    xp = xp || 0;
    for (var i = 1; i < T.length; i++) if (xp >= T[i]) l = i + 1;
    if (xp >= 320) l += Math.floor((xp - 320) / 100);
    return l;
  }
  function migrateXP(xp) { return Math.max(xp || 0, levelXP(Math.min(MAX_LEVEL, oldKnightLevel(xp)))); }
  var MODE_LEVEL = { classic: 1, turns: 1, quick: 2, speed: 3, reverse: 4, sudden: 5, bo3: 6, fog: 7, chaos: 8, ctf: 9, marathon: 10, escort: 11, royale: 12, raid: 13, teams: 14, arena: 15, tourney: 16, hardcore: 17, siege: 18 };
  // Powers open with levels too (never in Classic).
  var CARD_LEVEL = { shield: 2, scout: 4, double: 6, rush: 9 };
  var HERO_LEVEL = { squire: 1, knight: 2, thief: 3, mage: 5, archer: 7, alchemist: 9, necro: 11, paladin: 13, druid: 15, assassin: 17, engineer: 20, bard: 22, merchant: 24, warden: 26, pirate: 28 };
  var ULT_LEVEL = 8;
  // Card upgrades (bought with gold): each card gets stronger.
  var CARD_UP = {
    shield: { name: 'Shield+', desc: 'Also +1 gold when it blocks a trap', price: 120 },
    scout: { name: 'Scout+', desc: 'Shows every rival trap, not just one', price: 120 },
    double: { name: 'Double Trap+', desc: '+1 gold for each knight your traps catch', price: 150 },
    rush: { name: 'Gold Rush+', desc: 'A safe claim pays triple instead of double', price: 200 }
  };
  // Magic doors open with levels as well (they appear in every mode except Classic).
  var MAGIC = {
    ward:  { id: 'ward', name: 'Ward Door', icon: '🔰', desc: 'Traps don’t work on this door' },
    tele:  { id: 'tele', name: 'Teleport Door', icon: '💫', desc: 'Claim it and you jump to a random door and take its gold' },
    chain: { id: 'chain', name: 'Chain Doors', icon: '⛓️', desc: 'Two linked doors: claim one safely and you get both' },
    chill: { id: 'chill', name: 'Frostbite Door', icon: '🥶', desc: 'Pays its gold, but you sit out the next round' },
    swap:  { id: 'swap', name: 'Trickster Door', icon: '🎭', desc: 'Claim it safely while behind and you swap gold with the leader' }
  };
  var MAGIC_IDS = ['ward', 'tele', 'chain', 'chill', 'swap'];
  var MAGIC_LEVEL = { ward: 4, tele: 6, chain: 8, chill: 10, swap: 12 };
  function magicOpen(lv) { return MAGIC_IDS.filter(function (k) { return (lv || 1) >= MAGIC_LEVEL[k]; }); }
  function cardsOpen(lv) { return Object.keys(CARD_LEVEL).filter(function (k) { return (lv || 1) >= CARD_LEVEL[k]; }); }
  function heroOpen(id, lv) { return (lv || 1) >= (HERO_LEVEL[id] || 99); }
  /** Everything a level brings: { modes: [...], cards: [...], heroes: [...] }. */
  function levelRewards(lv) {
    function at(map) { return Object.keys(map).filter(function (k) { return map[k] === lv; }); }
    return { modes: at(MODE_LEVEL), cards: at(CARD_LEVEL), heroes: at(HERO_LEVEL), magic: at(MAGIC_LEVEL), ult: false };
  }
  function modeOpen(id, lv) { return (lv || 1) >= (MODE_LEVEL[id] || 1); }
  /** Modes that open at exactly this level. */
  function modesAt(lv) { return MODE_IDS.filter(function (k) { return MODE_LEVEL[k] === lv; }); }

  // ---------------------------------------------------------- gold unlocks for room options
  var UNLOCK_COST = {
    map: { dungeon: 150, tower: 250, moat: 350 },
    event: { goldmoon: 150, dragon: 250, frost: 250 },
    hz: { bomb: 200, lava: 250, ghost: 250 }
  };
  function unlockCost(kind, id) { return (UNLOCK_COST[kind] && UNLOCK_COST[kind][id]) || 0; }

  // ---------------------------------------------------------- hazards: bombs, lava, a ghost
  var HAZARDS = {
    bomb:  { id: 'bomb', name: 'Bombs', icon: '💣', desc: 'Claim the bomb: +3, and every door around it blows away' },
    lava:  { id: 'lava', name: 'Lava', icon: '🌋', desc: 'Lava spreads one door each round. Nobody can use lava doors' },
    ghost: { id: 'ghost', name: 'Ghost', icon: '👻', desc: 'A ghost drifts across the board and steals 1 gold from each door it passes' }
  };
  var HAZARD_IDS = ['bomb', 'lava', 'ghost'];
  var BOMB_GAIN = 3, BOMB_HURT = 2;
  /** Ring number of a door: 0 on the edge, growing to the middle. */
  function ringOf(i, size) { var g = gridOf(size), r = Math.floor(i / g), c = i % g; return Math.min(r, c, g - 1 - r, g - 1 - c); }
  /** Battle royale: the doors of the outer ring(s) that have closed by round n (one ring every 3 rounds, from round 4). */
  function royaleClosed(n, size) {
    var rings = Math.floor((n - 1) / 3), out = [];
    for (var i = 0; i < size; i++) if (ringOf(i, size) < rings) out.push(i);
    return out;
  }
  /** Lava creeps to one standing neighbour of the current lava. */
  function spreadLava(lava, used, size, rng) {
    var cand = [];
    (lava || []).forEach(function (i) { gridNeighbors(i, size).forEach(function (j) { if (!isUsed(used, j) && lava.indexOf(j) === -1 && cand.indexOf(j) === -1) cand.push(j); }); });
    if (!cand.length) return (lava || []).slice();
    return (lava || []).concat([cand[Math.floor(rngOr(rng)() * cand.length)]]);
  }
  /** The ghost drifts to a standing neighbour (or stays). */
  function moveGhost(at, used, size, rng) {
    var opts = gridNeighbors(at, size).filter(function (j) { return !isUsed(used, j); });
    return opts.length ? opts[Math.floor(rngOr(rng)() * opts.length)] : at;
  }

  // ---------------------------------------------------------- hero looks (cosmetic skins)
  var HERO_SKINS = [
    { id: 'none', name: 'Classic', icon: '🛡️', price: 0 },
    { id: 'viking', name: 'Viking', icon: '🪓', price: 180 },
    { id: 'samurai', name: 'Samurai', icon: '🏯', price: 230 },
    { id: 'pirate', name: 'Pirate', icon: '🏴‍☠️', price: 280 },
    { id: 'wizard', name: 'Grey Wizard', icon: '🧙', price: 400, lv: 8, rarity: 'rare' },
    { id: 'pharaoh', name: 'Sand Pharaoh', icon: '🏺', price: 650, lv: 14, rarity: 'rare' },
    { id: 'ninja', name: 'Ninja', icon: '🥷', gems: 40, rarity: 'epic' },
    { id: 'robot', name: 'Clockwork Knight', icon: '🤖', gems: 60, lv: 10, rarity: 'epic' },
    { id: 'vampire', name: 'Vampire Lord', icon: '🧛', gems: 80, rarity: 'mythic' },
    { id: 'astronaut', name: 'Star Voyager', icon: '🧑‍🚀', gems: 110, lv: 18, rarity: 'mythic' },
    { id: 'king', name: 'High King', icon: '🤴', gems: 150, rarity: 'legendary' },
    { id: 'dragonlord', name: 'Dragon Lord', icon: '🐲', gems: 220, lv: 25, rarity: 'legendary' },
    { id: 'jester', name: 'Season Jester', icon: '🃏', pass: 5, rarity: 'rare' },
    { id: 'stormlord', name: 'Storm Lord', icon: '🌩️', pass: 25, rarity: 'mythic' }
  ];

  // ---------------------------------------------------------- training quest (tutorial)
  var TRAINING = [
    { id: 'play',    icon: '⚔️', text: 'Win a battle against a computer knight', how: 'lesson' },
    { id: 'trap',    icon: '💀', text: 'Catch a rival in your trap', how: 'lesson' },
    { id: 'card',    icon: '🃏', text: 'Use a power-up card (you get one every few rounds)', how: 'lesson' },
    { id: 'ability', icon: '✨', text: 'Use your hero’s special power (the button bottom-left)', how: 'lesson' },
    { id: 'sticker', icon: '🍅', text: 'Throw a sticker at a rival with the 😀 button', how: 'lesson' },
    { id: 'armory',  icon: '🛡️', text: 'Change your banner or crest in the Armory', how: 'armory' },
    { id: 'climb',   icon: '🏯', text: 'Clear Castle Climb floor 1', how: 'climb' },
    { id: 'shop',    icon: '🛒', text: 'Buy or equip something at the Merchant', how: 'shop' },
    { id: 'music',   icon: '🎵', text: 'Pick a music piece in Settings', how: 'settings' },
    { id: 'friend',  icon: '👥', text: 'Add a friend, or send your friend link', how: 'friends' },
    { id: 'unlock', icon: '🔓', text: 'Unlock a hall, event or hazard with gold (in a room you made)', how: 'lesson' },
    { id: 'raid',    icon: '🐲', text: 'Play a Boss Raid (vote for it before a battle)', how: 'lesson' }
  ];
  var TRAIN_GOLD = 10, TRAIN_BONUS = 50;

  // ---------------------------------------------------------- season pass (free, 30 tiers, one season a month)
  var PASS_TIERS = 30, TIER_XP = 100;
  var SEASON_NAMES = ['Frostfall', 'Ember Hearts', 'Thawing Banners', 'Rain Lances', 'Bloom Tourney', 'Midsummer Blades',
    'Sun Crowns', 'Harvest Moon', 'Falling Leaves', 'Lantern Night', 'Iron Mist', 'Winter Feast'];
  function seasonKey(d) { d = d || new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }
  function seasonName(d) { d = d || new Date(); return 'Season of ' + SEASON_NAMES[d.getMonth()]; }
  /** Season XP for one match. */
  function matchXP(score, won, extra) { return 25 + (won ? 15 : 0) + Math.max(0, Math.min(40, score || 0)) + (extra || 0); }
  function tierOf(xp) { return Math.min(PASS_TIERS, Math.floor((xp || 0) / TIER_XP)); }
  /** What a tier gives: gold most tiers, a cosmetic every 10th. */
  // 8.20: every tier gives something different. Big prizes at 5, 10, 15, 20, 25 and 30 are Season Pass only.
  var PASS_BIG = { 5: { kind: 'look', id: 'jester' }, 10: { kind: 'skin', id: 'aurora' }, 15: { kind: 'fall', id: 'runes' },
                   20: { kind: 'dance', id: 'banners' }, 25: { kind: 'look', id: 'stormlord' }, 30: { kind: 'skin', id: 'champion' } };
  function passReward(tier) {
    var cos = PASS_BIG[tier];
    if (cos) return { cosmetic: cos, gold: 150, gems: tier === 30 ? 20 : 5 };
    if (tier % 7 === 0 || tier === 18) return { chest: 1, gems: 6, gold: 60 };   // a treasure chest
    if (tier % 4 === 0) return { gems: 3 + Math.floor(tier / 8), gold: 0 };
    if (tier % 3 === 0) return { gold: 40 + tier * 3 };
    return { gold: 15 + tier * 3 };
  }
  /** After tier 30 the pass keeps going: a bonus chest every 150 XP. */
  var PASS_BONUS_XP = 150;
  function passBonusChests(xp) { return Math.max(0, Math.floor(((xp || 0) - PASS_TIERS * TIER_XP) / PASS_BONUS_XP)); }
  // Weekly season quests: three a week, the same for everyone. Each fills a big chunk of the pass.
  var PASS_QUESTS = [
    { id: 'pq-wins', icon: '⚔️', text: 'Win 5 battles', stat: 'wins', need: 5, xp: 150 },
    { id: 'pq-games', icon: '📜', text: 'Play 8 battles', stat: 'games', need: 8, xp: 120 },
    { id: 'pq-safe', icon: '🪙', text: 'Make 30 safe claims', stat: 'safe', need: 30, xp: 150 },
    { id: 'pq-sprung', icon: '💀', text: 'Catch 10 knights in traps', stat: 'sprung', need: 10, xp: 180 },
    { id: 'pq-treasure', icon: '👑', text: 'Claim 6 crowns or chests', stat: 'treasure', need: 6, xp: 150 },
    { id: 'pq-arcade', icon: '🎪', text: 'Win 3 Arcade games', stat: 'arcade', need: 3, xp: 120 },
    { id: 'pq-wins2', icon: '🏆', text: 'Win 10 battles', stat: 'wins', need: 10, xp: 250 }
  ];
  function weekKey(d) {
    d = d || new Date();
    var t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    t.setDate(t.getDate() - ((t.getDay() + 6) % 7));            // back to Monday
    return t.getFullYear() + '-w' + ('0' + (t.getMonth() + 1)).slice(-2) + ('0' + t.getDate()).slice(-2);
  }
  function passQuestsFor(key) {
    var h = 7; String(key).split('').forEach(function (c) { h = (h * 33 + c.charCodeAt(0)) % 100019; });
    var ids = PASS_QUESTS.slice(), out = [];
    while (out.length < 3 && ids.length) { out.push(ids.splice(h % ids.length, 1)[0]); h = Math.floor(h / 3) + 11; }
    return out;
  }

  // ---------------------------------------------------------- hero levels
  var HERO_XP = [0, 40, 100, 180, 280, 400, 550, 720, 920, 1150];
  var PRESTIGE_GEMS = 50;
  /** A hero at the top level can start again from level 1 for a prestige star and gems. */
  function canPrestige(xp) { return heroLevel(xp) >= HERO_XP.length; }
  function heroLevel(xp) { var l = 1; for (var i = 1; i < HERO_XP.length; i++) if ((xp || 0) >= HERO_XP[i]) l = i + 1; return l; }
  function heroNext(xp) { var l = heroLevel(xp); return l >= HERO_XP.length ? null : HERO_XP[l]; }
  var HERO_LOOKS = [
    { lv: 3, id: 'bronze', name: 'Bronze Aura' },
    { lv: 6, id: 'silver', name: 'Silver Aura' },
    { lv: 10, id: 'gold', name: 'Golden Aura' }
  ];
  function heroLook(level) { var out = null; HERO_LOOKS.forEach(function (x) { if (level >= x.lv) out = x.id; }); return out; }

  // ---------------------------------------------------------- your castle
  var CASTLE = [
    { id: 'walls',  name: 'Walls',   levels: ['Wooden fence', 'Stone walls', 'Granite walls', 'Marble walls'] },
    { id: 'keep',   name: 'Keep',    levels: ['Hut', 'Keep', 'Great keep', 'Palace'] },
    { id: 'towers', name: 'Towers',  levels: ['No towers', 'One tower', 'Two towers', 'Four towers'] },
    { id: 'banner', name: 'Banners', levels: ['Bare poles', 'A banner', 'Twin banners', 'Royal standard'] },
    { id: 'garden', name: 'Garden',  levels: ['Weeds', 'Flower beds', 'Fountain', 'Rose garden'] },
    { id: 'moat',   name: 'Moat',    levels: ['Dry ditch', 'Moat', 'Drawbridge', 'Moat with swans'] }
  ];
  var CASTLE_COST = [0, 80, 180, 350];
  function castleCode(c) { return CASTLE.map(function (p) { return Math.max(0, Math.min(3, (c && c[p.id]) || 0)); }).join(''); }
  function castleFrom(code) { var c = {}; CASTLE.forEach(function (p, i) { c[p.id] = Math.max(0, Math.min(3, +String(code || '').charAt(i) || 0)); }); return c; }
  function castleLevel(c) { return CASTLE.reduce(function (n, p) { return n + ((c && c[p.id]) || 0); }, 0); }

  // ---------------------------------------------------------- boss raids
  var RAID_BOSSES = [
    { name: 'The Iron Wyrm', icon: '🐲', crest: 'flame' },
    { name: 'The Bone King', icon: '💀', crest: 'crown' },
    { name: 'The Storm Giant', icon: '🗿', crest: 'tower' }
  ];
  var SIEGE_CASTLE = { name: 'The Enemy Castle', icon: '🏰', crest: 'tower' };
  var KING_ESCORT = 4, KING_WINS = 3;
  /** Escort the King: where he walks next (a random open neighbour, or anywhere open if he's boxed in). */
  function kingStep(prev, used, size, blocked, rng) {
    var r = rngOr(rng), free = function (j) { return !isUsed(used, j) && (blocked || []).indexOf(j) === -1; };
    var near = typeof prev === 'number' ? gridNeighbors(prev, size).filter(free) : [];
    var pool = near.length ? near : activeTiles(used).filter(free);
    return pool.length ? pool[Math.floor(r() * pool.length)] : null;
  }
  /** The boss's health: more knights, a tougher boss. */
  function raidHP(knights) { return 12 + 10 * Math.max(1, knights); }
  /** 'A' when the knights drained the boss, 'B' when the boss hoarded its target, else null. */
  function raidWinner(scores, teams, hp, bossTarget) {
    var t = teamScores(scores, teams);
    if (t.A >= hp && t.A - hp >= t.B - bossTarget) return 'A';
    if (t.B >= bossTarget) return 'B';
    return t.A >= hp ? 'A' : null;
  }

  // ---------------------------------------------------------- weather
  var WEATHER = {
    fog:   { id: 'fog', name: 'Fog', icon: '🌫️', desc: 'Fog hides the gold on half the doors' },
    rain:  { id: 'rain', name: 'Rain', icon: '🌧️', desc: 'Wet doors are slippery: a claim may slide to the next door' },
    storm: { id: 'storm', name: 'Storm', icon: '⛈️', desc: 'Lightning shuffles the gold between rounds' }
  };
  var WEATHER_IDS = ['fog', 'rain', 'storm'];
  var SLIP_CHANCE = 0.25;
  function gridNeighbors(i, size) {
    var g = gridOf(size), r = Math.floor(i / g), c = i % g, out = [];
    if (r > 0) out.push(i - g); if (r < g - 1) out.push(i + g);
    if (c > 0) out.push(i - 1); if (c < g - 1) out.push(i + 1);
    return out;
  }
  /** Fog: which doors hide their gold this round (about half the open ones). */
  function fogDoors(used, rng) {
    return activeTiles(used).filter(function () { return rngOr(rng)() < 0.5; });
  }
  /** Rain: maybe slide a claim onto a standing neighbour. Returns the new door, or the same one. */
  function slipClaim(claim, used, size, blocked, rng) {
    if (typeof claim !== 'number' || rngOr(rng)() >= SLIP_CHANCE) return claim;
    var opts = gridNeighbors(claim, size).filter(function (j) { return !isUsed(used, j) && (blocked || []).indexOf(j) === -1; });
    return opts.length ? opts[Math.floor(rngOr(rng)() * opts.length)] : claim;
  }
  /** Storm: shuffle the gold among the standing ordinary doors. */
  function stormShuffle(values, kinds, used, rng) {
    var idx = activeTiles(used).filter(function (i) { return (kinds || '').charAt(i) === 'n'; });
    var vals = idx.map(function (i) { return values[i]; });
    for (var k = vals.length - 1; k > 0; k--) { var j = Math.floor(rngOr(rng)() * (k + 1)), x = vals[k]; vals[k] = vals[j]; vals[j] = x; }
    var out = values.slice();
    idx.forEach(function (i, k) { out[i] = vals[k]; });
    return out;
  }

  // ---------------------------------------------------------- tie-breaker duel
  /** The players tied for the lead at or over the target (2+), or null. */
  function tiedLeaders(scores, target) {
    var ids = Object.keys(scores).filter(function (id) { return scores[id] >= target; });
    if (ids.length < 2) return null;
    var top = Math.max.apply(null, ids.map(function (id) { return scores[id]; }));
    var tied = ids.filter(function (id) { return scores[id] === top; });
    return tied.length > 1 ? tied : null;
  }
  /** A tiny 3x3 duel hall: gold from 1 to 9, one door each. */
  function duelHall(rng) {
    var v = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (var k = v.length - 1; k > 0; k--) { var j = Math.floor(rngOr(rng)() * (k + 1)), x = v[k]; v[k] = v[j]; v[j] = x; }
    return { values: v, kinds: 'nnnnnnnnn' };
  }
  /** Who won the duel round: the best round haul among the duelists, or null on another tie. */
  function duelWinner(per, ids) {
    var best = null, tie = false;
    ids.forEach(function (id) {
      var d = per[id] ? per[id].delta : -99;
      if (best === null || d > per[best].delta) { best = id; tie = false; }
      else if (d === per[best].delta) tie = true;
    });
    return tie ? null : best;
  }

  /** Teams by seat order: 1st and 3rd knight are Azure, 2nd and 4th are Crimson. */
  function makeTeams(ids) { var t = {}; ids.forEach(function (id, i) { t[id] = i % 2 ? 'B' : 'A'; }); return t; }
  function teamScores(scores, teams) {
    var out = { A: 0, B: 0 };
    Object.keys(teams || {}).forEach(function (id) { out[teams[id]] += (scores && scores[id]) || 0; });
    return out;
  }

  // ---------------------------------------------------------- story campaign
  // Bosses: { name, level, hero, style }. style: 'topTrap' always traps the richest door,
  // 'cheap' claims small doors and traps the crown and chest.
  // ---------------------------------------------------------- story mode (Castle Climb)
  // Speakers in story scenes. 'you' is the player's own hero; 'boss' / 'boss2' are the floor's bosses.
  var CAST = {
    wren:    { name: 'Wren', icon: '🧚', role: 'Lantern sprite' },
    queen:   { name: 'Queen Amara', icon: '👸', role: 'Queen of Blitzhold' },
    morvane: { name: 'Morvane', icon: '🕷️', role: 'The Trap-Weaver' },
    ember:   { name: 'Ember', icon: '🐲', role: 'A young dragon' },
    halric:  { name: 'Master Halric', icon: '🧙', role: 'Old trapsmith' },
    tilda:   { name: 'Tilda', icon: '🥖', role: 'Village baker' },
    bram:    { name: 'Bram', icon: '🔨', role: 'Village blacksmith' },
    moss:    { name: 'Old Moss', icon: '🌾', role: 'Village farmer' }
  };
  // Character profiles for the Court (8.16).
  var PROFILES = {
    wren:    { bio: 'A lantern sprite who has lit the halls of Blitzhold for three hundred years. Brave, chatty, and scared of moths.', likes: 'Warm candles and riddles', fear: 'Moths. Big ones.', meet: 0 },
    queen:   { bio: 'Queen Amara rules Blitzhold from a throne carved out of an old trapdoor. Fair, stubborn, and the best door-picker in the kingdom.', likes: 'Honest knights and honey cake', fear: 'Losing her people', meet: 6 },
    morvane: { bio: 'Once Master Halric’s brightest pupil, Morvane learned to build traps to protect the castle… then decided to use them to rule it.', likes: 'Clever puzzles and the colour purple', fear: 'Being forgotten', meet: 3 },
    ember:   { bio: 'A dragon hatchling who chose you instead of her own mother. She eats gold coins like sweets and sneezes sparks.', likes: 'Shiny coins and belly rubs', fear: 'Thunderstorms', meet: 19 },
    halric:  { bio: 'The old trapsmith who built Blitzhold’s first trapdoors to keep raiders out. He taught Morvane everything, and regrets one lesson.', likes: 'Well-oiled hinges', fear: 'What his pupil became', meet: 10 },
    tilda:   { bio: 'Bakes bread for the whole village and knows every bit of gossip before it happens.', likes: 'Early mornings', fear: 'Burnt crusts', meet: 0 },
    bram:    { bio: 'The village blacksmith. Forged half the hinges in the castle and complains about the other half.', likes: 'A roaring forge', fear: 'Rust', meet: 0 },
    moss:    { bio: 'The oldest farmer in the valley. Talks to his turnips. Claims they talk back.', likes: 'Rain on the fields', fear: 'Crows', meet: 0 }
  };
  // Side stories: Wren's tales and Morvane's backstory. needFloor = Castle Climb floors cleared (climb.best).
  var TALES = [
    { id: 'w1', who: 'wren', icon: '🕯️', title: 'Wren and the Lost Candle', needFloor: 2, gold: 15, lines: [
      ['wren', 'Knight! Before the next floor… can I tell you a secret?'],
      ['wren', 'A hundred years ago my lantern went out. I was just a spark, floating in the dark.'],
      ['wren', 'A little girl found me and put me in her candle. She carried me through every hall of Blitzhold.'],
      ['you', 'What happened to her?'],
      ['wren', 'She grew up. She became Queen Amara’s grandmother. That’s why I’ll never leave this castle.'],
      ['choice', 'Wren looks a bit sad. What do you say?', [
        { t: 'Promise to bring her a new candle', key: 'wren1', v: 'kind', say: ['wren', 'You would? Oh, you’re the best knight I ever haunted!'] },
        { t: 'Tell her a terrible joke', key: 'wren1', v: 'joke', say: ['wren', 'Hehe… that was awful. Thank you. I needed that.'] }]]] },
    { id: 'w2', who: 'wren', icon: '🦋', title: 'The Moth Ambush', needFloor: 5, gold: 20, lines: [
      ['wren', 'Don’t look now, but there is a MOTH in the rafters. A huge one.'],
      ['you', 'It’s just a moth, Wren.'],
      ['wren', 'Just a moth?! Moths eat light! I am ninety percent light!'],
      ['choice', 'The moth flutters closer.', [
        { t: 'Shoo it out of the window', key: 'wren2', v: 'shoo', say: ['wren', 'My hero. I will write a song about this. A short one.'] },
        { t: 'Let Wren chase it herself', key: 'wren2', v: 'brave', gold: 5, say: ['wren', 'HYAAA! …It left. Did you see that? I was TERRIFYING.'] }]],
      ['wren', 'Anyway. Back to saving the kingdom.']] },
    { id: 'w3', who: 'wren', icon: '🌟', title: 'Wren’s Wish', needFloor: 12, gold: 25, lines: [
      ['wren', 'Sprites get one wish every hundred years. Mine is tonight.'],
      ['you', 'What will you wish for?'],
      ['wren', 'I could wish to be a real girl. Or wish for the curse to break all at once.'],
      ['choice', 'What should Wren wish for?', [
        { t: 'Wish for herself', key: 'wren3', v: 'self', say: ['wren', 'Maybe… maybe I’ll stay a sprite. Being your lantern is better.'] },
        { t: 'Wish to help the kingdom', key: 'wren3', v: 'kingdom', say: ['wren', 'Then the next floors will be a little brighter. For everyone.'] }]]] },
    { id: 'm1', who: 'morvane', icon: '🕸️', title: 'Morvane I: The Apprentice', needFloor: 9, gold: 20, lines: [
      ['halric', 'Long ago, a quiet child came to my workshop. Clever hands, sad eyes. Morvane.'],
      ['halric', 'I taught the child to build trapdoors that protect a castle from raiders.'],
      ['morvane', 'Master, why do we only build traps for enemies? A trap could guard anything. Anyone.'],
      ['halric', 'Because a trap that guards everyone soon becomes a cage, little one.'],
      ['wren', 'That’s… where it started?']] },
    { id: 'm2', who: 'morvane', icon: '📜', title: 'Morvane II: The Oath', needFloor: 14, gold: 25, lines: [
      ['halric', 'When the raiders came, Morvane’s traps saved the whole village. The old king gave a medal… to me.'],
      ['morvane', 'MY traps. MY clever hinges. And nobody even remembers my name.'],
      ['halric', 'That night Morvane swore an oath: “One day every door in Blitzhold will be mine.”'],
      ['choice', 'Halric looks at you. “Was I wrong to take that medal?”', [
        { t: '“Yes. You should have shared it.”', key: 'morv2', v: 'fair', say: ['halric', 'I know. I have known for forty years.'] },
        { t: '“Morvane still chose to be cruel.”', key: 'morv2', v: 'firm', say: ['halric', 'Perhaps. But a little kindness might have changed that choice.'] }]]] },
    { id: 'm3', who: 'morvane', icon: '🕯️', title: 'Morvane III: The Letter', needFloor: 18, gold: 30, lines: [
      ['wren', 'Knight, we found a letter in the Weaver’s Spire. It’s addressed to Master Halric.'],
      ['morvane', '“Master. I only wanted someone to say: well done. Nobody ever did. So I made the whole castle listen.”'],
      ['you', 'Morvane wasn’t born a villain.'],
      ['halric', 'No. And maybe, with you, Morvane can still find the way back.']] }
  ];
  // Ember the dragon companion: a questline that grows her up. Stats count from when you accept each step.
  var EMBER_QUEST = [
    { id: 'e1', icon: '🥚', title: 'Warm the egg', goal: 'Win 2 battles', stat: 'wins', need: 2, gold: 15, say: ['ember', '*crack crack* …mew?'] },
    { id: 'e2', icon: '🪙', title: 'Feed the hatchling', goal: 'Make 10 safe claims', stat: 'safe', need: 10, gold: 20, say: ['ember', '*munch* Coins taste like sunshine!'] },
    { id: 'e3', icon: '🔥', title: 'First sparks', goal: 'Catch 5 knights in your traps', stat: 'sprung', need: 5, gold: 25, say: ['ember', '*achoo* Oops. I set your cape on fire. Sorry!'] },
    { id: 'e4', icon: '👑', title: 'Treasure nose', goal: 'Claim 4 crowns or chests', stat: 'treasure', need: 4, gold: 30, say: ['ember', 'I can SMELL gold behind that door. Trust me.'] },
    { id: 'e5', icon: '🐉', title: 'First flight', goal: 'Win 5 more battles', stat: 'wins', need: 5, gold: 50, say: ['ember', 'I’m flying! Knight, I’m FLYING! Hold on tight!'] }
  ];
  var EMBER_STAGES = ['Egg', 'Hatchling', 'Little spark', 'Young dragon', 'Treasure dragon', 'Sky dragon'];
  // Villager requests: three a day, the same for everyone.
  var REQUESTS = [
    { id: 'bread', who: 'tilda', icon: '🥖', text: 'Win 2 battles so I can bake a victory loaf', stat: 'wins', need: 2, gold: 20 },
    { id: 'hinges', who: 'bram', icon: '🔨', text: 'Catch 3 knights in traps so I can test my new hinges', stat: 'sprung', need: 3, gold: 20 },
    { id: 'turnips', who: 'moss', icon: '🌾', text: 'Make 8 safe claims. My turnips need the luck', stat: 'safe', need: 8, gold: 15 },
    { id: 'crowns', who: 'tilda', icon: '👑', text: 'Claim 2 crowns or chests for the festival', stat: 'treasure', need: 2, gold: 20 },
    { id: 'games', who: 'moss', icon: '📜', text: 'Play 3 battles and tell me all about them', stat: 'games', need: 3, gold: 15 },
    { id: 'arcade', who: 'bram', icon: '🎪', text: 'Win an Arcade game. I bet on you!', stat: 'arcade', need: 1, gold: 15 }
  ];
  function requestsFor(key) {
    var h = 0; String(key).split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) % 100003; });
    var ids = REQUESTS.slice(), out = [];
    while (out.length < 3 && ids.length) { out.push(ids.splice(h % ids.length, 1)[0]); h = Math.floor(h / 3) + 7; }
    return out;
  }
  var CHAPTERS = {
    1: { name: 'The Stolen Crown', icon: '🏰', blurb: 'Climb the cursed castle of Blitzhold and find the Queen.' },
    2: { name: 'The Sunken Keep', icon: '🌊', blurb: 'Follow Morvane’s trail into the drowned keep below.' },
    3: { name: 'The Weaver’s Spire', icon: '🕸️', blurb: 'Every floor is a boss battle. Reach the Trap-Weaver.' },
    4: { name: 'The Dragon’s Mountain', icon: '🐲', blurb: 'The Dragon Mother wakes. Climb the burning mountain.' }
  };
  var CAMPAIGN = [
    { id: 1, name: 'The Gate', icon: '🚪', target: 15, map: 'hall', event: null,
      boss: [{ name: 'The Gatekeeper', level: 'easy', hero: 'knight', style: 'topTrap' }],
      story: 'A grumbling old guard blocks the castle gate. He always guards his richest door. Claim the others!',
      intro: [['wren', 'Wake up, knight! The castle of Blitzhold has been cursed.'],
              ['wren', 'Morvane the Trap-Weaver stole Queen Amara’s crown and filled every hall with trapdoors.'],
              ['you', 'Then I’ll climb the castle and take it back.'],
              ['boss', 'Nobody passes my gate! And my richest door stays MINE.']],
      outro: [['boss', 'Hmph. Fine, go in. The Queen was dragged down to the cellar.'],
              ['wren', 'Every floor you clear breaks a piece of the curse. Hurry!']] },
    { id: 2, name: 'The Cellar', icon: '🐀', target: 15, map: 'dungeon', event: null,
      boss: [{ name: 'The Rat King', level: 'normal', hero: 'thief', style: 'cheap' }],
      story: 'The Rat King nibbles at small doors and sets his traps on crowns and chests. Greed will cost you here.',
      intro: [['wren', 'Something squeaks in the dark. Careful with crowns and chests here.'],
              ['boss', 'Gold! Shiny! The Trap-Weaver promised me ALL the gold!']],
      outro: [['boss', 'Squeak... he lied. He always lies.'],
              ['boss', 'The Queen isn’t here. Ask the jesters, they hear everything.']] },
    { id: 3, name: 'The Jesters’ Court', icon: '🃏', target: 20, map: 'hall', event: null,
      boss: [{ name: 'Jester Pip', level: 'easy', hero: 'thief' }, { name: 'Jester Pop', level: 'normal', hero: 'knight' }],
      story: 'Two jesters tumble out at once. They are silly, but there are two of them.',
      intro: [['boss', 'A knight! Let’s play a game!'],
              ['boss2', 'Let’s play TWO games!'],
              ['wren', 'They’re under Morvane’s spell. Beat them and it breaks.']],
      outro: [['boss', 'Ooh, my head feels... clearer.'],
              ['boss2', 'The Witch of the Well has a map of the whole castle!']] },
    { id: 4, name: 'The Well', icon: '🧙', target: 20, map: 'moat', event: 'frost',
      boss: [{ name: 'Witch of the Well', level: 'normal', hero: 'mage' }],
      story: 'Ice creeps over the moat. The Witch freezes the very doors you want most.',
      intro: [['wren', 'Brr. The whole moat is freezing over.'],
              ['boss', 'Morvane gave me the cold, little knight. Shall I share it?']],
      outro: [['boss', 'The ice melts... Here, take my map.'],
              ['boss', 'The Queen is locked in the Throne Room. But the Golem guards the way.']] },
    { id: 5, name: 'The Armory', icon: '🤖', target: 25, map: 'dungeon', event: null,
      boss: [{ name: 'The Iron Golem', level: 'hard', hero: 'knight', style: 'topTrap' }],
      story: 'The Iron Golem never forgets. It traps the richest door every single round.',
      intro: [['wren', 'The Iron Golem was built to protect the castle. Now Morvane controls it.'],
              ['boss', 'TARGET: RICHEST DOOR. TARGET: RICHEST DOOR.']],
      outro: [['boss', '...PROTECT... THE... QUEEN...'],
              ['wren', 'Its old orders are coming back! We’re close.']] },
    { id: 6, name: 'The Gallery', icon: '🥷', target: 25, map: 'tower', event: 'goldmoon',
      boss: [{ name: 'The Shadow Thief', level: 'hard', hero: 'thief' }],
      story: 'Gold glitters on every door, and the Shadow Thief wants all of it. Keep your purse close.',
      intro: [['boss', 'Nice armor, knight. Shame about the purse. It’s about to be mine.'],
              ['wren', 'Don’t let him empty your pockets!']],
      outro: [['boss', 'Alright, alright! Morvane paid me to slow you down.'],
              ['boss', 'Your Queen is through that door. Her champions won’t let you in easily.'],
              ['choice', 'The Shadow Thief is caught. What do you do?', [
                { t: 'Let him go', key: 'thief', v: 'mercy', say: ['boss', 'Huh. A knight with a heart. I won’t forget this.'] },
                { t: 'Take his stolen loot (+20 gold)', key: 'thief', v: 'iron', gold: 20, say: ['boss', 'Hey! That took me YEARS to steal!'] }]]] },
    { id: 7, name: 'The Throne Room', icon: '👑', target: 25, map: 'hall', event: null,
      boss: [{ name: 'Sir Valor', level: 'hard', hero: 'knight' }, { name: 'Dame Vex', level: 'hard', hero: 'thief' }, { name: 'Lord Rime', level: 'normal', hero: 'mage' }],
      story: 'The Queen’s three champions stand before the throne. Outwit all three.',
      intro: [['queen', 'Knight! Beware, my own champions have been bewitched!'],
              ['boss', 'For the Weaver!'],
              ['boss2', 'For the Weaver!']],
      outro: [['queen', 'You freed my champions. Thank you, brave knight.'],
              ['queen', 'Morvane fled to the tower top with my crown. His dragon guards it.'],
              ['you', 'I’ll bring it back, Your Majesty.']] },
    { id: 8, name: 'The Tower Top', icon: '🐲', target: 30, map: 'tower', event: 'dragon', hearts: 3, bossHearts: 3,
      boss: [{ name: 'The Dragon Lord', level: 'hard', hero: 'mage', style: 'topTrap' }],
      taunts: ['My dragon is hungry!', 'Is that all, knight?', 'Burn!'],
      story: 'Boss battle! At the top of the tower waits the Dragon Lord. You have 3 hearts, and so does he.',
      intro: [['boss', 'You climbed all this way for a crown? My dragon is hungry.'],
              ['wren', 'Boss battle! You have 3 hearts. Each time a trap catches you, you lose one.'],
              ['wren', 'Catch him in your traps 3 times, or reach the gold first, to win!']],
      outro: [['boss', 'The crown... it was never here. Morvane tricked us all.'],
              ['wren', 'Look! A trail of wet seaweed, leading down below the castle.'],
              ['you', 'The Sunken Keep. Then down we go.']] },
    // ---- Chapter 2: The Sunken Keep
    { id: 9, chapter: 2, name: 'The Flooded Stair', icon: '🌊', target: 25, map: 'moat', event: null, hazard: 'ghost',
      boss: [{ name: 'Drowned Sir Mort', level: 'normal', hero: 'necro' }],
      story: 'Below the castle lies a sunken keep, and a ghost drifts over its flooded stair.',
      intro: [['wren', 'This keep sank into the lake a hundred years ago. Something still lives here.'],
              ['boss', 'Ooooh... a warm knight. I haven’t had a visitor in a century.']],
      outro: [['boss', 'The king below... the Weaver cursed him first, long ago.'],
              ['wren', 'So Morvane has been at this for a hundred years?!'],
              ['choice', 'Sir Mort is fading. What do you do?', [
                { t: 'Promise to free his king', key: 'mort', v: 'mercy', say: ['boss', 'Then I can rest at last. Thank you...'] },
                { t: 'Take his ghostly lantern (+20 gold)', key: 'mort', v: 'iron', gold: 20, say: ['boss', 'My lantern... it was all I had left...'] }]]] },
    { id: 10, chapter: 2, name: 'The Bomb Works', icon: '💣', target: 25, map: 'dungeon', event: null, hazard: 'bomb',
      boss: [{ name: 'Boomer Bess', level: 'hard', hero: 'archer', style: 'cheap' }, { name: 'Fuse', level: 'normal', hero: 'thief' }],
      story: 'Barrels of black powder line the walls. Boomer Bess loves a big bang. Mind your step.',
      intro: [['boss', 'Welcome to my workshop! Don’t touch anything. Especially that. Or that.'],
              ['wren', 'Morvane pays her in black powder. Step carefully!']],
      outro: [['boss', 'Ka... boom. Okay, okay, you win.'],
              ['boss', 'The Forge Master makes all of Morvane’s trapdoors. Go break his forge.']] },
    { id: 11, chapter: 2, name: 'The Lava Forge', icon: '🌋', target: 30, map: 'hall', event: null, hazard: 'lava',
      boss: [{ name: 'The Forge Master', level: 'hard', hero: 'alchemist', style: 'topTrap' }],
      story: 'Molten rock creeps across the forge floor. The Forge Master turns every trap into gold.',
      intro: [['boss', 'Every trapdoor in this castle was hammered on my anvil.'],
              ['you', 'Then this is where the trapping stops.']],
      outro: [['boss', 'My fire... it’s gone out.'],
              ['boss', 'The Bone Queen guards the way to the drowned throne. She won’t be so kind.']] },
    { id: 12, chapter: 2, name: 'The Crypt', icon: '🪦', target: 30, map: 'tower', event: 'dragon', hazard: 'ghost',
      boss: [{ name: 'The Bone Queen', level: 'hard', hero: 'necro', style: 'topTrap' }, { name: 'Lord Rattle', level: 'hard', hero: 'mage' }],
      story: 'The Bone Queen and her servant guard the crypt. Her traps drain your gold into her purse.',
      intro: [['boss', 'Your gold will feed my crypt, knight.'],
              ['boss2', '*rattle rattle*'],
              ['wren', 'Her traps pull gold straight into her purse. Don’t get caught!']],
      outro: [['boss', 'Go, then. Wake the Sunken King, if you dare.']] },
    { id: 13, chapter: 2, name: 'The Drowned Throne', icon: '🔱', target: 35, map: 'moat', event: 'frost', hazard: 'all', hearts: 3, bossHearts: 3,
      boss: [{ name: 'The Sunken King', level: 'hard', hero: 'paladin', style: 'topTrap' }, { name: 'Sir Kelp', level: 'hard', hero: 'archer' }, { name: 'Dame Brine', level: 'hard', hero: 'thief' }],
      taunts: ['The deep remembers everything.', 'Drown in my court!', 'Kneel to the Sunken King!'],
      story: 'Boss battle! The Sunken King sits on a throne of coral, surrounded by every danger of the keep.',
      intro: [['boss', 'Who disturbs the drowned throne? Morvane? Is that you again?'],
              ['you', 'I’m not Morvane. I’m here to stop him.'],
              ['boss', 'Prove it. Survive my court.'],
              ['wren', 'Boss battle! 3 hearts each. Knock out the King’s whole court to win!']],
      outro: [['boss', 'The curse... it lifts. After a hundred years. Thank you, young knight.'],
              ['boss', 'Morvane is not in this castle at all. He weaves his traps from a spire above the clouds.'],
              ['wren', 'The Weaver’s Spire! Then we climb again. Higher than ever.'],
              ['choice', 'The King offers you his coral trident.', [
                { t: 'Leave it with him', key: 'king', v: 'mercy', say: ['boss', 'A humble knight. My people will sing of you.'] },
                { t: 'Take the trident (+30 gold)', key: 'king', v: 'iron', gold: 30, say: ['boss', 'Use it well. It has a temper.'] }]]] },
    // ---- Chapter 3: The Weaver's Spire (every floor is a hardcore boss battle)
    { id: 14, chapter: 3, name: 'The Loom Bridge', icon: '🧵', target: 30, map: 'tower', event: null, hazard: 'bomb', hearts: 3, bossHearts: 2,
      boss: [{ name: 'Spindle', level: 'hard', hero: 'thief', style: 'cheap' }, { name: 'Thread', level: 'hard', hero: 'archer' }],
      taunts: ['Snip snip!', 'Tangled up yet?', 'We pull the strings!'],
      story: 'Boss battle! A bridge woven from a thousand trapdoors, and two twins pulling the strings.',
      intro: [['boss', 'This bridge is woven from a thousand trapdoors.'],
              ['boss2', 'And WE pull the strings!'],
              ['wren', 'From here on, every floor is a boss battle. Guard your hearts!']],
      outro: [['boss2', 'You cut our threads!'],
              ['wren', 'The whole spire is shaking. Keep going!']] },
    { id: 15, chapter: 3, name: 'The Hall of Mirrors', icon: '🪞', target: 30, map: 'hall', event: null, hazard: 'ghost', hearts: 3, bossHearts: 3,
      boss: [{ name: 'The Mirror Knight', level: 'hard', hero: 'paladin', style: 'topTrap' }],
      taunts: ['I know your next move.', 'Look familiar?', 'You can’t beat yourself!'],
      story: 'Boss battle! The Mirror Knight knows every trick you know.',
      intro: [['boss', 'I am you, knight. Every trick you know, I know.'],
              ['you', 'Then you know I never give up.']],
      outro: [['boss', '*crack*'],
              ['wren', 'The mirror shattered into a thousand pieces! Mind your feet.']] },
    { id: 16, chapter: 3, name: 'The Clockwork Vault', icon: '⚙️', target: 35, map: 'dungeon', event: null, hazard: 'lava', hearts: 3, bossHearts: 3,
      boss: [{ name: 'The Clockmaster', level: 'hard', hero: 'alchemist', style: 'topTrap' }, { name: 'Tick', level: 'normal', hero: 'archer', style: 'cheap' }],
      taunts: ['Tick tock!', 'Right on schedule.', 'Your time is up!'],
      story: 'Boss battle! Gears grind, lava bubbles, and the Clockmaster counts down your time.',
      intro: [['boss', 'Tick, tock. Your time is running out, knight.'],
              ['boss2', 'Tick!']],
      outro: [['boss', 'My gears... have... stopped.'],
              ['wren', 'Listen. Thunder, right above us.']] },
    { id: 17, chapter: 3, name: 'The Storm Gallery', icon: '⛈️', target: 35, map: 'moat', event: 'goldmoon', hazard: 'all', hearts: 3, bossHearts: 4,
      boss: [{ name: 'The Storm Witch', level: 'hard', hero: 'mage', style: 'topTrap' }],
      taunts: ['Feel the thunder!', 'The sky is mine!', 'Run from the storm!'],
      story: 'Boss battle! The Storm Witch has 4 hearts and every hazard of the spire on her side.',
      intro: [['boss', 'Morvane made me queen of the storm. You won’t take my sky!'],
              ['wren', 'She has 4 hearts. Stay calm and keep trapping her.']],
      outro: [['boss', 'The sky... clears.'],
              ['boss', 'He’s waiting at the top. He has been waiting for you all along.'],
              ['choice', 'The Storm Witch kneels. What do you do?', [
                { t: 'Forgive her', key: 'witch', v: 'mercy', say: ['boss', 'Forgive... me? Then I’ll calm the sky for you.'] },
                { t: 'Banish her from the spire', key: 'witch', v: 'iron', gold: 20, say: ['boss', 'Fine! Keep your gloomy castle!'] }]]] },
    { id: 18, chapter: 3, name: 'The Weaver’s Throne', icon: '🕸️', target: 40, map: 'tower', event: 'dragon', hazard: 'all', hearts: 3, bossHearts: 6, final: true,
      phases: [{ map: 'tower', say: 'Morvane spins his web across the tower!' }, { map: 'moat', at: 2, say: 'Phase 2! Morvane drops the floor into the flooded moat!' }, { map: 'dungeon', at: 4, say: 'Final phase! Morvane drags you down into his dungeon!' }],
      boss: [{ name: 'Morvane', level: 'hard', hero: 'necro', style: 'topTrap', giant: true }, { name: 'Web Spinner', level: 'easy', hero: 'thief', minion: true }],
      taunts: ['I wove every door you’re standing on.', 'Tangled yet, little knight?', 'My web never breaks!', 'You can’t trap the Trap-Weaver!'],
      story: 'Final boss! Morvane has 6 hearts, sets two traps every round, and fights across 3 boards.',
      intro: [['morvane', 'So. The little knight from the gate.'],
              ['morvane', 'I wove this whole castle, you know. Every door. Every trap.'],
              ['you', 'And I’ve walked through every one of them. Give back the crown.'],
              ['morvane', 'Come and take it!'],
              ['wren', 'Final battle! He sets TWO traps every round. Good luck, knight!']],
      outro: [['morvane', 'No... my web... is unravelling...'],
              ['queen', 'My crown! Knight, the whole kingdom owes you.'],
              ['ending'],
              ['wren', 'Wait. Do you feel that? The mountain to the north... it’s rumbling.']],
      endings: {
        mercy: [['wren', 'Look who came to the crowning! The Thief, Sir Mort’s spirit, the Sunken King, even the Storm Witch.'],
                ['queen', 'You beat your enemies AND made them friends. Rise, Champion of Blitzhold, the Kind Knight!'],
                ['morvane', '...Perhaps I wove the wrong things. Doors to keep people out, instead of in.']],
        iron:  [['wren', 'The hall is full of treasure you won along the way. But it feels a little lonely.'],
                ['queen', 'You never backed down. Rise, Champion of Blitzhold, the Iron Knight!'],
                ['morvane', 'You fight like me, knight. Careful you don’t become me.']]
      } },
    // ---- Chapter 4: The Dragon's Mountain
    { id: 19, chapter: 4, name: 'The Kobold Mines', icon: '⛏️', target: 30, map: 'dungeon', event: null, hazard: 'bomb', hearts: 3, bossHearts: 3,
      boss: [{ name: 'Chief Grubnik', level: 'hard', hero: 'archer', style: 'cheap' }, { name: 'Kobold Digger', level: 'easy', hero: 'thief', minion: true }, { name: 'Kobold Sapper', level: 'easy', hero: 'thief', minion: true }],
      taunts: ['Dig dig! Boom boom!', 'Shiny gold is for kobolds!', 'Minions, swarm the knight!'],
      story: 'Boss battle! The kobold chief and his diggers guard the mines under the mountain.',
      intro: [['ember', 'Please, knight! My mother, the Dragon Mother, has woken up angry. Her roar is shaking the land.'],
              ['ember', 'The kobolds stole her egg. She thinks people did it!'],
              ['boss', 'Egg? What egg? There is no egg. Minions, ATTACK!'],
              ['wren', 'His diggers have 1 heart each. Knock out the Chief to win!']],
      outro: [['boss', 'Okay okay! The egg went up the mountain. To the wyverns!'],
              ['ember', 'Then we fly... well, you climb. I’ll fly.']] },
    { id: 20, chapter: 4, name: 'The Wyvern Cliffs', icon: '🦅', target: 30, map: 'tower', event: 'goldmoon', hazard: 'ghost', hearts: 3, bossHearts: 3,
      boss: [{ name: 'Rider Skarla', level: 'hard', hero: 'archer', style: 'topTrap' }, { name: 'Gale', level: 'normal', hero: 'mage' }],
      taunts: ['The wind is on MY side!', 'Look down, knight. Far, far down.', 'Gale, dive!'],
      story: 'Boss battle! Wyvern riders swoop over the cliff doors.',
      intro: [['boss', 'Halt! Nobody climbs the cliffs without the wyverns’ say-so.'],
              ['you', 'I’m looking for a dragon egg.'],
              ['boss', 'Then you’ll have to get past us!']],
      outro: [['boss', 'You fight well. The egg is in the crystal caves. A golem guards it now.'],
              ['ember', 'A golem? Mother’s going to be SO mad.']] },
    { id: 21, chapter: 4, name: 'The Crystal Caves', icon: '💎', target: 35, map: 'moat', event: 'frost', hazard: 'lava', hearts: 3, bossHearts: 4,
      boss: [{ name: 'The Crystal Golem', level: 'hard', hero: 'paladin', style: 'topTrap', giant: true }],
      taunts: ['CRYSTAL... NEVER... CRACKS.', 'GUARD... THE... EGG.', 'SHINE.'],
      story: 'Boss battle! The Crystal Golem has 4 hearts and sets two traps every round.',
      intro: [['wren', 'Ooh, sparkly. And VERY big.'],
              ['boss', 'NO... ONE... TAKES... THE... EGG.']],
      outro: [['boss', 'CRACK...'],
              ['ember', 'The egg! It’s here! It’s... gone?! Only a trail of scorch marks.'],
              ['wren', 'Someone got here first. Someone with fire.']] },
    { id: 22, chapter: 4, name: 'The Ember Peak', icon: '🌋', target: 35, map: 'hall', event: 'dragon', hazard: 'lava', hearts: 3, bossHearts: 4,
      boss: [{ name: 'The Dragon Lord', level: 'hard', hero: 'mage', style: 'topTrap' }, { name: 'Cinder', level: 'normal', hero: 'alchemist', minion: true }],
      taunts: ['Back again, knight? My dragon remembers you.', 'This egg will hatch a dragon for ME!', 'Burn, little knight!'],
      story: 'Boss battle! The Dragon Lord is back, and he has the egg.',
      intro: [['boss', 'Back again, knight? You cost me my castle job. Now I’ll raise my own dragon!'],
              ['ember', 'That’s my little brother or sister in there! Give it back!'],
              ['boss', 'Come and get it!']],
      outro: [['boss', 'Fine! Take your silly egg!'],
              ['ember', 'We got it! Now we just have to give it to Mother. Without being eaten.']] },
    { id: 23, chapter: 4, name: 'The Dragon Mother', icon: '🐉', target: 45, map: 'tower', event: 'dragon', hazard: 'all', hearts: 4, bossHearts: 7, final: true,
      phases: [{ map: 'tower', say: 'The Dragon Mother lands on the summit!' }, { map: 'hall', at: 3, say: 'Phase 2! She smashes into the great hall!' }, { map: 'moat', at: 5, say: 'Final phase! Steam rises from the boiling moat!' }],
      boss: [{ name: 'The Dragon Mother', level: 'hard', hero: 'paladin', style: 'topTrap', giant: true }],
      taunts: ['ROOOAR!', 'THIEVES! WHERE IS MY EGG?', 'I will melt every door on this mountain!'],
      story: 'Final boss! The Dragon Mother has 7 hearts and fights across 3 boards. You get 4 hearts.',
      intro: [['boss', 'WHO DARES CLIMB MY MOUNTAIN?'],
              ['you', 'We brought your egg back!'],
              ['boss', 'LIES! You smell of castles and gold. Like the thieves!'],
              ['wren', 'She won’t listen until she calms down. Survive her, knight! You get 4 hearts this time.']],
      outro: [['boss', '...My egg. You really did bring it back.'],
              ['ember', 'Told you, Mom. This knight is the good kind.'],
              ['boss', 'Then from today, the dragons of the mountain will guard Blitzhold. Not fight it.'],
              ['queen', 'Peace with the dragons! Knight, you have done what no one has done in a thousand years.'],
              ['wren', 'The end... for now!']] }
  ];

  /** Which ending the player earned: kind choices (mercy) or hard ones (iron). */
  function storyEnding(choices) {
    var m = 0, n = 0;
    Object.keys(choices || {}).forEach(function (k) { n++; if (choices[k] === 'mercy') m++; });
    return m * 2 >= Math.max(1, n) ? 'mercy' : 'iron';
  }
  /** Board for a phased boss: the furthest phase whose heart count has been reached. */
  function bossPhase(floor, hits) {
    var ph = (floor && floor.phases) || [], at = 0;
    ph.forEach(function (p, i) { if ((p.at || 0) <= (hits || 0)) at = i; });
    return at;
  }

  function climbStars(won, margin, hit) { return !won ? 0 : hit === 0 ? 3 : margin >= 10 ? 2 : 1; }

  // ---------------------------------------------------------- cosmetics shop
  var SHOP = {
    skin: [
      { id: 'oak', name: 'Oak Doors', price: 0, icon: '🪵' },
      { id: 'iron', name: 'Iron Doors', price: 90, icon: '⚙️' },
      { id: 'ice', name: 'Ice Doors', price: 180, icon: '🧊' },
      { id: 'gold', name: 'Gilded Doors', price: 230, icon: '🏅' },
      { id: 'moss', name: 'Mossy Doors', price: 300, icon: '🌿', lv: 5 },
      { id: 'obsidian', name: 'Obsidian Doors', price: 330, icon: '🌑', rarity: 'rare' },
      { id: 'ruby', name: 'Ruby Doors', price: 520, icon: '♦️', lv: 12, rarity: 'rare' },
      { id: 'jade', name: 'Jade Doors', gems: 30, icon: '🟩', rarity: 'epic' },
      { id: 'void', name: 'Void Doors', gems: 75, icon: '🕳️', lv: 15, rarity: 'mythic' },
      { id: 'crystal', name: 'Crystal Doors', gems: 60, icon: '💠', rarity: 'mythic' },
      { id: 'sunforged', name: 'Sunforged Doors', gems: 120, icon: '🌞', rarity: 'legendary' },
      { id: 'aurora', name: 'Aurora Doors', icon: '🌌', pass: 10, rarity: 'epic' },
      { id: 'champion', name: 'Champion Doors', icon: '🏆', pass: 30, rarity: 'legendary' }
    ],
    fall: [
      { id: 'dust', name: 'Dust', price: 0, icon: '💨' },
      { id: 'embers', name: 'Embers', price: 120, icon: '🔥' },
      { id: 'sparkle', name: 'Sparkles', price: 120, icon: '✨' },
      { id: 'bubbles', name: 'Bubbles', price: 150, icon: '🫧' },
      { id: 'leaves', name: 'Autumn Leaves', price: 260, icon: '🍂', lv: 6 },
      { id: 'snow', name: 'Snowfall', price: 380, icon: '❄️', lv: 10, rarity: 'rare' },
      { id: 'goldburst', name: 'Gold Burst', gems: 25, icon: '💥', rarity: 'epic' },
      { id: 'hearts', name: 'Heart Burst', gems: 40, icon: '💖', lv: 8, rarity: 'epic' },
      { id: 'runes', name: 'Rune Circle', icon: '🔮', pass: 15, rarity: 'epic' },
      { id: 'shadow', name: 'Shadow Smoke', gems: 50, icon: '🌫️', rarity: 'mythic' },
      { id: 'starfall', name: 'Starfall', gems: 100, icon: '🌠', rarity: 'legendary' }
    ],
    dance: [
      { id: 'confetti', name: 'Confetti', price: 0, icon: '🎉' },
      { id: 'coins', name: 'Coin Rain', price: 150, icon: '🪙' },
      { id: 'fireworks', name: 'Fireworks', price: 210, icon: '🎆' },
      { id: 'balloons', name: 'Balloons', price: 180, icon: '🎈' },
      { id: 'bats', name: 'Bat Swarm', price: 320, icon: '🦇', lv: 7 },
      { id: 'dragon', name: 'Dragon Flight', price: 380, icon: '🐉', rarity: 'rare' },
      { id: 'petals', name: 'Petal Storm', price: 450, icon: '🌸', lv: 11, rarity: 'rare' },
      { id: 'crowns', name: 'Crown Rain', price: 700, icon: '👑', lv: 16, rarity: 'rare' },
      { id: 'lanterns', name: 'Sky Lanterns', gems: 35, icon: '🏮', rarity: 'epic' },
      { id: 'ghosts', name: 'Ghost Parade', gems: 50, icon: '👻', lv: 9, rarity: 'epic' },
      { id: 'banners', name: 'Banner March', icon: '🚩', pass: 20, rarity: 'epic' },
      { id: 'meteor', name: 'Meteor Shower', gems: 70, icon: '☄️', rarity: 'mythic' },
      { id: 'phoenix', name: 'Phoenix Rising', gems: 140, icon: '🐦‍🔥', rarity: 'legendary' }
    ]
  };
  SHOP.look = HERO_SKINS;
  // ---------------------------------------------------------- rarity, gems and the daily shop
  var RARITY = {
    common: { name: 'Common', color: '#9a8a70' }, rare: { name: 'Rare', color: '#3a8ad8' }, epic: { name: 'Epic', color: '#9a4ad8' },
    mythic: { name: 'Mythic', color: '#d83a6a' }, legendary: { name: 'Legendary', color: '#e8a020' }
  };
  function rarityOf(x) { return x.rarity || (x.gems ? 'epic' : 'common'); }
  var GEMS_PER_LEVEL = 10, GEMS_QUEST = 3;

  // ---------------------------------------------------------- gear (8.7): helm, armor, ring
  // Gear only boosts rewards after a match (gold, XP, a chance of gems), never the battle itself, so it stays fair.
  var GEAR_SLOTS = { helm: { name: 'Helm', icon: '🪖' }, armor: { name: 'Armor', icon: '🥋' }, ring: { name: 'Ring', icon: '💍' } };
  var GEAR_STAT = { gold: '% gold', xp: '% XP', gems: '% gem chance' };
  var GEAR_SETS = {
    squire:  { name: 'Squire', rarity: 'common', bonus: 5 },
    ranger:  { name: 'Ranger', rarity: 'rare', bonus: 8 },
    coral:   { name: 'Coral', rarity: 'epic', bonus: 10, mat: 'coral' },
    weaver:  { name: 'Weaver', rarity: 'mythic', bonus: 15, mat: 'silk' },
    dragon:  { name: 'Dragon', rarity: 'legendary', bonus: 20, mat: 'scale' }
  };
  var GEAR = [
    { id: 'sq-helm', set: 'squire', slot: 'helm', name: 'Squire Helm', icon: '🪖', stat: 'gold', val: 3 },
    { id: 'sq-armor', set: 'squire', slot: 'armor', name: 'Squire Mail', icon: '🥋', stat: 'xp', val: 3 },
    { id: 'sq-ring', set: 'squire', slot: 'ring', name: 'Copper Ring', icon: '💍', stat: 'gold', val: 2 },
    { id: 'rg-helm', set: 'ranger', slot: 'helm', name: 'Ranger Hood', icon: '🪖', stat: 'xp', val: 5 },
    { id: 'rg-armor', set: 'ranger', slot: 'armor', name: 'Leather Jerkin', icon: '🥋', stat: 'gold', val: 5 },
    { id: 'rg-ring', set: 'ranger', slot: 'ring', name: 'Jade Ring', icon: '💍', stat: 'gems', val: 5 },
    { id: 'co-helm', set: 'coral', slot: 'helm', name: 'Coral Crown', icon: '🪖', stat: 'gold', val: 8 },
    { id: 'co-armor', set: 'coral', slot: 'armor', name: 'Scale Armor', icon: '🥋', stat: 'xp', val: 8 },
    { id: 'co-ring', set: 'coral', slot: 'ring', name: 'Pearl Ring', icon: '💍', stat: 'gems', val: 10 },
    { id: 'wv-helm', set: 'weaver', slot: 'helm', name: 'Silk Mask', icon: '🪖', stat: 'gold', val: 10 },
    { id: 'wv-armor', set: 'weaver', slot: 'armor', name: 'Web Cloak', icon: '🥋', stat: 'xp', val: 12 },
    { id: 'wv-ring', set: 'weaver', slot: 'ring', name: 'Spider Ring', icon: '💍', stat: 'gems', val: 15 },
    { id: 'dr-helm', set: 'dragon', slot: 'helm', name: 'Dragon Helm', icon: '🪖', stat: 'gold', val: 15 },
    { id: 'dr-armor', set: 'dragon', slot: 'armor', name: 'Dragonscale', icon: '🥋', stat: 'xp', val: 15 },
    { id: 'dr-ring', set: 'dragon', slot: 'ring', name: 'Ember Ring', icon: '💍', stat: 'gems', val: 20 }
  ];
  var GEAR_BY = {}; GEAR.forEach(function (g) { GEAR_BY[g.id] = g; g.rarity = GEAR_SETS[g.set].rarity; });
  var MATS = { shard: { name: 'Iron Shards', icon: '🔩', from: 0 }, coral: { name: 'Coral', icon: '🐚', from: 2 }, silk: { name: 'Spider Silk', icon: '🕸️', from: 3 }, scale: { name: 'Dragon Scale', icon: '🐉', from: 4 } };
  var RAR_RANK = { common: 1, rare: 2, epic: 3, mythic: 4, legendary: 5 };
  var GEAR_MAX_LV = 5;
  // 8.20: every set can be forged, each needs a knight level. Squire and Ranger use Iron Shards from salvage and wins.
  var CRAFT = {
    squire: { mat: 'shard', mats: 6, gold: 60, lv: 3 },
    ranger: { mat: 'shard', mats: 14, gold: 160, lv: 6 },
    coral: { mats: 4, gold: 250, lv: 9 },
    weaver: { mats: 5, gold: 450, lv: 14 },
    dragon: { mats: 6, gold: 800, lv: 20 }
  };
  function craftMat(setId) { return (CRAFT[setId] && CRAFT[setId].mat) || GEAR_SETS[setId].mat; }
  var SALVAGE = { common: 2, rare: 4, epic: 7, mythic: 11, legendary: 16 };   // Iron Shards for a spare piece
  var SELL_GEMS = { common: 1, rare: 2, epic: 4, mythic: 8, legendary: 15 };
  /** A piece's stat at an upgrade level: +20% of its base per level above 1. */
  function gearVal(id, lv) { var g = GEAR_BY[id]; return g ? Math.round(g.val * (1 + 0.2 * ((lv || 1) - 1))) : 0; }
  function gearUpCost(id, lv) { var g = GEAR_BY[id]; return g ? (lv || 1) * 5 * RAR_RANK[g.rarity] : 0; }
  /** 8.20 upgrade price: gold and Iron Shards (no gems), rising each level. */
  function gearUpPrice(id, lv) {
    var g = GEAR_BY[id]; lv = lv || 1;
    return g ? { gold: lv * 30 * RAR_RANK[g.rarity], shard: lv * 2 + RAR_RANK[g.rarity] } : { gold: 0, shard: 0 };
  }
  /** Might: how strong your equipped gear is. Castle Climb floors ask for a certain Might. */
  function gearMight(eq, lvls) {
    var m = 0, sets = {};
    eq = eq || {}; lvls = lvls || {};
    Object.keys(GEAR_SLOTS).forEach(function (sl) {
      var g = GEAR_BY[eq[sl]];
      if (!g) return;
      m += RAR_RANK[g.rarity] * 5 + ((lvls[g.id] || 1) - 1) * 2;
      sets[g.set] = (sets[g.set] || 0) + 1;
    });
    Object.keys(sets).forEach(function (k) { if (sets[k] === 3) m += 5; });
    return m;
  }
  /** Recommended Might for a Castle Climb floor (index). */
  function floorMight(i) { return i < 2 ? 0 : Math.round(i * 3.1); }
  /** Knight level each chapter needs. */
  var CHAPTER_LEVEL = { 1: 1, 2: 8, 3: 14, 4: 20 };
  /** Under-geared? Each boss starts with a head start of gold. */
  function climbHeadStart(might, rec) { return rec > might ? Math.min(12, Math.ceil((rec - might) / 2)) : 0; }
  /** Total bonuses from what's equipped: { gold, xp, gems, set }. */
  function gearBonus(eq, lvls) {
    var out = { gold: 0, xp: 0, gems: 0, set: null };
    eq = eq || {}; lvls = lvls || {};
    var sets = {};
    Object.keys(GEAR_SLOTS).forEach(function (sl) {
      var g = GEAR_BY[eq[sl]];
      if (!g) return;
      out[g.stat] += gearVal(g.id, lvls[g.id]);
      sets[g.set] = (sets[g.set] || 0) + 1;
    });
    Object.keys(sets).forEach(function (k) { if (sets[k] === 3) { out.set = k; out.gold += GEAR_SETS[k].bonus; } });
    return out;
  }
  /** Best gear per slot from what you own: a full set if it beats mixing, else the strongest piece in each slot. */
  function bestGear(items, lvls) {
    lvls = lvls || {};
    var own = GEAR.filter(function (g) { return (items || {})[g.id] > 0; });
    function score(eq) { var b = gearBonus(eq, lvls); return b.gold + b.xp + b.gems * 0.5; }
    var eq = {};
    Object.keys(GEAR_SLOTS).forEach(function (sl) {
      own.filter(function (g) { return g.slot === sl; }).forEach(function (g) {
        var cur = GEAR_BY[eq[sl]];
        if (!cur || gearVal(g.id, lvls[g.id]) * (g.stat === 'gems' ? 0.5 : 1) > gearVal(cur.id, lvls[cur.id]) * (cur.stat === 'gems' ? 0.5 : 1)) eq[sl] = g.id;
      });
    });
    Object.keys(GEAR_SETS).forEach(function (k) {
      var full = {};
      Object.keys(GEAR_SLOTS).forEach(function (sl) { var g = own.filter(function (x) { return x.set === k && x.slot === sl; })[0]; if (g) full[sl] = g.id; });
      if (Object.keys(full).length === 3 && score(full) > score(eq)) eq = full;
    });
    return eq;
  }
  /** A random gear drop after a win (about 1 in 5): mostly Squire, sometimes Ranger. */
  function gearDrop(rng, sure) {
    var r = rngOr(rng);
    if (!sure && r() > 0.2) return null;
    var pool = GEAR.filter(function (g) { return g.set === (r() < 0.3 ? 'ranger' : 'squire'); });
    return pool[Math.floor(r() * pool.length)].id;
  }
  /** Boss materials from a cleared Castle Climb floor (chapter 2: coral, 3: silk, 4: dragon scales). */
  function floorMats(floor) {
    if (!floor) return null;
    var ch = floor.chapter || 1, mat = null;
    Object.keys(MATS).forEach(function (k) { if (MATS[k].from === ch) mat = k; });
    return mat ? { mat: mat, n: floor.hearts ? 2 : 1 } : null;
  }
  /** Today's 4 deals: one from each shelf, picked from the date, 30% off. */
  function dailyDeals(d) {
    d = d || new Date();
    var seed = d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate();
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    rnd(); rnd();
    return ['skin', 'fall', 'dance', 'look'].map(function (k) {
      var pool = SHOP[k].filter(function (x) { return x.price || x.gems; });
      var x = pool[Math.floor(rnd() * pool.length)];
      return { kind: k, id: x.id, off: 0.3 };
    });
  }
  function dealPrice(x, off) { return x.gems ? { gems: Math.max(1, Math.round(x.gems * (1 - off))) } : { price: Math.max(1, Math.round(x.price * (1 - off))) }; }
  function shopItem(kind, id) { return (SHOP[kind] || []).filter(function (x) { return x.id === id; })[0] || null; }
  /** Gold earned for a finished match: your positive score, +10 for a win. */
  function matchPurse(score, won) { return Math.max(0, score || 0) + (won ? 10 : 0); }

  // ---------------------------------------------------------- friends
  var FRIEND_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function friendCode(rng) { var s = ''; for (var i = 0; i < 6; i++) s += FRIEND_ALPHABET[Math.floor(rngOr(rng)() * FRIEND_ALPHABET.length)]; return s; }
  function normalizeFriendCode(raw) { return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/[01IO]/g, '').slice(0, 6); }
 
  var CARDS = {
    shield: { id: 'shield', name: 'Shield', desc: 'Traps can’t hurt your claim this round' },
    scout:  { id: 'scout', name: 'Scout', desc: 'Reveal a rival’s trap and any cursed doors' },
    double: { id: 'double', name: 'Double Trap', desc: 'Set a second trap this round' },
    rush:   { id: 'rush', name: 'Gold Rush', desc: 'A safe claim pays double this round' }
  };
  var CARD_IDS = ['shield', 'scout', 'double', 'rush'];
  var RUSH_MULT = 2;

  // How sharp the computer knights are.
  var BOT_LEVELS = {
    easy:   { id: 'easy', name: 'Easy' },
    normal: { id: 'normal', name: 'Normal' },
    hard:   { id: 'hard', name: 'Hard' }
  };
  var BOT_LEVEL_IDS = ['easy', 'normal', 'hard'];
 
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
  function generateHall(players, rng, mysteryCount, mapId, bonus) {
    var map = MAPS[mapId] || MAPS.hall;
    var size = map.grid ? map.grid * map.grid : sizeFor(players);
    var values = generateBoard(rng, size).map(function (v) { return v + (bonus || 0); });
    var kinds = [];
    for (var i = 0; i < size; i++) kinds.push('n');
    map.walls.forEach(function (k) { kinds[k] = 'w'; values[k] = 0; });
    map.water.forEach(function (k) { kinds[k] = 'x'; values[k] = 0; });
    var spots = [];
    for (i = 0; i < size; i++) if (kinds[i] === 'n') spots.push(i);
    function take() { return spots.splice(Math.floor(rngOr(rng)() * spots.length), 1)[0]; }
    var mysteries = mysteryCount || (players > 2 ? 3 : 2);
    for (i = 0; i < mysteries; i++) kinds[take()] = 'm';
    kinds[take()] = 'c';
    return { values: values, kinds: kinds.join('') };
  }
 
  /** "used" is a string with '0' (standing) and '1' (fallen) per door. */
  function freshUsed(size) { return new Array((size || 25) + 1).join('0'); }
  /** A new hall's "used": walls and water count as gone from the start. */
  function hallUsed(kinds) { return String(kinds).replace(/[^wx]/g, '0').replace(/[wx]/g, '1'); }
  function isBlock(kinds, i) { var k = (kinds || '').charAt(i); return k === 'w' || k === 'x'; }

  /** Event doors for a round: the dragon's door, or two frozen doors. */
  function pickEventDoors(ev, used, kinds, sp, rng) {
    var free = activeTiles(used).filter(function (i) { return (kinds || '').charAt(i) === 'n' && i !== sp.crown && i !== sp.chest; });
    function take() { return free.length ? free.splice(Math.floor(rngOr(rng)() * free.length), 1)[0] : null; }
    if (ev === 'dragon') return { dragon: take(), ice: null };
    if (ev === 'frost') { var a = take(), b = take(); return { dragon: null, ice: [a, b].filter(function (x) { return x !== null; }) }; }
    return { dragon: null, ice: null };
  }
  /** Doors nobody can use this round (event ice and a mage's frost). */
  function blockedDoors(rd) {
    var out = (rd.ice || []).concat(rd.lava || []);
    if (rd.frozen && typeof rd.frozen.i === 'number') out.push(rd.frozen.i);
    return out;
  }

  // ---------------------------------------------------------- tournament
  /** Bracket from seed order and the winners so far (in match order). */
  function bracket(slots, winners) {
    var rounds = [], prev = slots.slice(), idx = 0;
    while (prev.length > 1) {
      var round = [];
      for (var k = 0; k + 1 < prev.length; k += 2) {
        round.push({ a: prev[k] || null, b: prev[k + 1] || null, w: winners[idx] || null, idx: idx });
        idx++;
      }
      rounds.push(round);
      prev = round.map(function (m) { return m.w; });
    }
    return rounds;
  }
  function nextBout(slots, winners) {
    var rs = bracket(slots, winners);
    for (var r = 0; r < rs.length; r++) for (var k = 0; k < rs[r].length; k++) {
      var m = rs[r][k];
      if (m.a && m.b && !m.w) return { a: m.a, b: m.b, idx: m.idx, round: r, rounds: rs.length };
    }
    return null;
  }
  function champion(slots, winners) {
    var rs = bracket(slots, winners);
    return rs.length ? rs[rs.length - 1][0].w : null;
  }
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
  function pickSpecials(used, kinds, rng, chestChance) {
    var normal = activeTiles(used).filter(function (i) { return !kinds || kinds.charAt(i) === 'n'; });
    var crown = null, chest = null;
    if (normal.length) crown = normal.splice(Math.floor(rngOr(rng)() * normal.length), 1)[0];
    if (normal.length && rngOr(rng)() < (chestChance == null ? CHEST_CHANCE : chestChance)) chest = normal[Math.floor(rngOr(rng)() * normal.length)];
    return { crown: crown, chest: chest };
  }
  function pickCrown(used, rng) { return pickSpecials(used, null, rng).crown; }
 
  function isTile(i, size) {
    return typeof i === 'number' && i >= 0 && i < size && Math.floor(i) === i;
  }
 
  function cardList(s) { return s ? String(s).split(',').filter(function (c) { return CARDS[c]; }) : []; }
  function cardString(list) { return list.length ? list.join(',') : null; }
 
  /** Drop invalid or fallen doors, traps on the player's own claim, and cards they don't hold. */
  function sanitizeMove(move, used, size, owned, blocked) {
    if (blocked && blocked.length) used = markUsed(used || freshUsed(size), blocked);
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
    var heroes = opts.heroes || {};
    var abil = opts.abil || {};
    var n = rd.n || 1;
    var every = opts.every || {}, up = opts.cardUp || {}, mighty = opts.mighty || {};
    function hasUp(id, c) { return (up[id] || '').split(',').indexOf(c) !== -1; }
    function canUse(id, ab) { var h = HEROES[heroes[id]]; return !!h && h.ab === ab && abilityReady(abil[id], n, every[id]); }
    // A mage's frost only counts if that mage's ability was ready.
    var frost = rd.frozen && typeof rd.frozen.i === 'number' && canUse(rd.frozen.by, 'freeze') ? rd.frozen : null;
    var blocked = (rd.ice || []).concat(rd.lava || []);
    if (frost) blocked.push(frost.i);
    var res = {};
    var m = {};
    var magic = rd.magic || {};
    var before0 = opts.scores || {};
    ids.forEach(function (id) {
      m[id] = sanitizeMove(moves && moves[id], used, size, cardList(cards[id]), blocked);
      var ab = moves && moves[id] && moves[id].ab;
      if (ab === 'freeze') ab = null;                       // frost is read from rd.frozen
      m[id].ab = ab && canUse(id, ab) ? ab : null;
      if (frost && frost.by === id) m[id].ab = 'freeze';
      res[id] = { claim: m[id].claim, trap: m[id].trap, trap2: m[id].trap2, card: m[id].card, ab: m[id].ab,
                  delta: 0, outcome: 'none', caught: 0, trappedBy: [], shielded: false,
                  crown: false, chest: false, cursed: false, rush: false, roll: null, bonus: 0, streak: 0,
                  slay: 0, stole: 0, stoleFrom: null, robbed: 0 };
    });
    if (frost && !res[frost.by] && ids.indexOf(frost.by) === -1) frost = null;
    // Engineer's Trap Turret: the trap also covers one open door next to it.
    ids.forEach(function (id) {
      var mv = m[id];
      if (mv.ab !== 'turret') return;
      if (mv.trap === null || mv.trap2 !== null) { mv.ab = res[id].ab = null; return; }
      var near = gridNeighbors(mv.trap, size).filter(function (j) { return !isUsed(used, j) && blocked.indexOf(j) === -1 && j !== mv.claim; });
      if (!near.length) { mv.ab = res[id].ab = null; return; }
      mv.trap2 = res[id].trap2 = near[0]; res[id].turret = near[0];
    });
    // Bard's Lullaby: every rival's traps fall asleep this round (only spent if it stopped a trap).
    ids.forEach(function (id) {
      if (m[id].ab !== 'lullaby') return;
      var slept = 0;
      ids.forEach(function (o) {
        if (o === id || (opts.teams && opts.teams[o] === opts.teams[id])) return;
        if (m[o].trap !== null) { slept++; m[o].trap = null; } if (m[o].trap2 !== null) { slept++; m[o].trap2 = null; }
        res[o].trap = m[o].trap; res[o].trap2 = m[o].trap2; res[o].lulled = true;
      });
      if (!slept) { m[id].ab = res[id].ab = null; return; }
      res[id].lullaby = slept;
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
      var teams = opts.teams || null;
      var trappers = ids.filter(function (o) { return o !== id && (!teams || teams[o] !== teams[id]) && (m[o].trap === c || m[o].trap2 === c); });
      if (trappers.length && magic[c] === 'ward') { r.warded = true; trappers = []; }
      if (trappers.length && m[id].ab === 'reflect') {
        r.shielded = true; r.reflected = trappers.slice();
        trappers.forEach(function (o) { res[o].delta -= penalty; res[o].mirrored = (res[o].mirrored || 0) + penalty; });
      } else if (trappers.length && (m[id].card === 'shield' || m[id].ab === 'aegis')) {
        r.shielded = true;
      } else if (trappers.length) {
        r.outcome = 'trapped';
        r.delta = -penalty;
        r.trappedBy = trappers;
        trappers.forEach(function (o) { res[o].caught++; });
        return;
      }
      if (c === rd.dragon) {
        r.outcome = 'dragon';
        r.delta = -DRAGON_BITE;
        r.streak = 0;
        return;
      }
      var roll = null;
      if ((rd.kinds || '').charAt(c) === 'm' && c !== rd.chest) roll = randInt(opts.rng, MYSTERY_MIN, MYSTERY_MAX);
      var base = doorValue(rd, c, roll);
      r.roll = roll;
      r.crown = c === rd.crown;
      r.chest = c === rd.chest;
      r.cursed = (rd.kinds || '').charAt(c) === 'c' && c !== rd.chest;
      if (m[id].card === 'rush' && !r.cursed && base > 0) { base *= hasUp(id, 'rush') ? 3 : RUSH_MULT; r.rush = true; }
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

    // Escort the King: a safe claim on the King's door escorts him.
    if (typeof rd.king === 'number') ids.forEach(function (id) {
      var r = res[id];
      if (r.claim === rd.king && r.outcome === 'claim') { r.escort = KING_ESCORT; r.delta += KING_ESCORT; }
    });
    // Slaying the dragon: every knight who trapped its door earns gold.
    if (typeof rd.dragon === 'number') ids.forEach(function (id) {
      if (m[id].trap === rd.dragon || m[id].trap2 === rd.dragon) { res[id].slay = DRAGON_SLAY; res[id].delta += DRAGON_SLAY; }
    });

    // Pickpocket: a thief with a safe, paying claim takes gold from the richest rival.
    var before = opts.scores || {};
    ids.forEach(function (id) {
      var r = res[id];
      if (r.ab !== 'steal' || r.outcome !== 'claim' || r.delta <= 0) return;
      var rich = null;
      ids.forEach(function (o) {
        if (o === id || (opts.teams && opts.teams[o] === opts.teams[id])) return;
        if (rich === null || (before[o] || 0) > (before[rich] || 0)) rich = o;
      });
      if (rich === null) return;
      var amt = Math.min(STEAL, Math.max(0, (before[rich] || 0) + res[rich].delta));
      if (!amt) return;
      r.stole = amt; r.stoleFrom = rich; r.delta += amt;
      res[rich].robbed += amt; res[rich].delta -= amt;
    });
    // Merchant's Haggle: a safe paying claim earns 5 more.
    ids.forEach(function (id) {
      var r = res[id];
      if (r.ab !== 'haggle') return;
      if (r.outcome !== 'claim' || r.delta <= 0) { r.ab = null; return; }
      r.haggled = HAGGLE; r.delta += HAGGLE;
    });
    // Pirate's Plunder: a safe paying claim takes 2 gold from every rival.
    ids.forEach(function (id) {
      var r = res[id];
      if (r.ab !== 'plunder') return;
      if (r.outcome !== 'claim' || r.delta <= 0) { r.ab = null; return; }
      var got = 0;
      ids.forEach(function (o) {
        if (o === id || (opts.teams && opts.teams[o] === opts.teams[id])) return;
        var amt = Math.min(PLUNDER, Math.max(0, (before[o] || 0) + res[o].delta));
        if (!amt) return;
        res[o].delta -= amt; res[o].plunderedBy = id; got += amt;
      });
      if (!got) { r.ab = null; return; }
      r.plundered = got; r.delta += got;
    });
    ids.forEach(function (id) { if (res[id].ab === 'reflect' && !res[id].reflected) res[id].ab = null; });
    var penaltyOf = penalty;
    // Shield+ bonus gold (bonus was set while blocking).
    ids.forEach(function (id) { var r = res[id]; if (r.shielded && m[id].card === 'shield' && hasUp(id, 'shield') && r.outcome === 'claim') r.delta += 1; });
    // Double Trap+: +1 per catch.
    ids.forEach(function (id) { if (m[id].card === 'double' && hasUp(id, 'double') && res[id].caught) res[id].delta += res[id].caught; });
    // Necromancer's Soul Drain: take the gold your trap made rivals lose.
    ids.forEach(function (id) {
      var r = res[id];
      if (r.ab !== 'drain') return;
      var got = 0;
      ids.forEach(function (o) { if (res[o].trappedBy.indexOf(id) !== -1) got += penalty; });
      if (!got) { r.ab = null; return; }
      r.drained = got; r.delta += got;
    });
    // Assassin's Shadow Trap: a caught rival loses 2 more gold to the assassin.
    ids.forEach(function (id) {
      var r = res[id];
      if (r.ab !== 'shadow') return;
      var got = 0;
      ids.forEach(function (o) { if (res[o].trappedBy.indexOf(id) !== -1) { res[o].delta -= SHADOW_CUT; res[o].shadowCut = (res[o].shadowCut || 0) + SHADOW_CUT; got += SHADOW_CUT; } });
      if (!got) { r.ab = null; return; }
      r.shadowed = got; r.delta += got;
    });
    // Druid's Creeping Vines: rivals who claim right next to the druid's claim lose 2 gold to the druid.
    ids.forEach(function (id) {
      var r = res[id];
      if (r.ab !== 'vines') return;
      if (r.claim === null) { r.ab = null; return; }
      var near = gridNeighbors(r.claim, size), got = 0;
      ids.forEach(function (o) {
        if (o === id || (opts.teams && opts.teams[o] === opts.teams[id])) return;
        if (res[o].claim !== null && near.indexOf(res[o].claim) !== -1 && res[o].outcome === 'claim') { res[o].delta -= VINE_CUT; res[o].vined = VINE_CUT; got += VINE_CUT; }
      });
      if (!got) { r.ab = null; return; }
      r.vines = got; r.delta += got;
    });
    // Paladin's aegis only counts as used when it blocked something.
    ids.forEach(function (id) { if (res[id].ab === 'aegis' && !res[id].shielded) res[id].ab = null; });
    // Ultimate: a safe claim pays triple.
    ids.forEach(function (id) {
      var r = res[id];
      if (!(opts.ult || {})[id]) return;
      r.ult = true;
      if (r.outcome === 'claim' && r.delta > 0) { r.ultGain = r.delta * 2; r.delta *= 3; }
    });
    // Mighty Power talent.
    ids.forEach(function (id) { var r = res[id]; if (mighty[id] && r.ab && r.outcome === 'claim' && r.delta > 0) { r.delta += 1; r.mighty = true; } });
    // Magic doors (not in Classic): teleport, chain, ice and thief.
    ids.forEach(function (id) {
      var r = res[id], c = r.claim;
      if (c === null || r.outcome !== 'claim' || !magic[c]) return;
      var kind = magic[c];
      if (kind === 'tele') {
        var taken = fallen.concat(blocked);
        var spots = activeTiles(used).filter(function (j) { return taken.indexOf(j) === -1 && (rd.kinds || '').charAt(j) === 'n'; });
        if (!spots.length) return;
        var j = spots[Math.floor(rngOr(opts.rng)() * spots.length)];
        fall(j);
        r.tele = j; r.delta = r.delta - doorValue(rd, c, r.roll) + rd.values[j];
      } else if (kind === 'chain') {
        var other = (rd.chainPair || []).filter(function (k) { return k !== c; })[0];
        if (typeof other !== 'number' || claimCount[other] || isUsed(used, other) || blocked.indexOf(other) !== -1) return;
        fall(other);
        r.chained = other; r.delta += Math.max(0, rd.values[other] || 0);
      } else if (kind === 'chill') {
        r.chilled = true;
      } else if (kind === 'swap') {
        var best = null;
        ids.forEach(function (o) { if (o !== id && (!opts.teams || opts.teams[o] !== opts.teams[id]) && (best === null || (before0[o] || 0) > (before0[best] || 0))) best = o; });
        if (best !== null && (before0[best] || 0) > (before0[id] || 0)) r.swapWith = best;
      }
    });
    // Alchemist: a trap turns into gold (the ability is only spent when it fires).
    ids.forEach(function (id) {
      var r = res[id];
      if (r.ab !== 'transmute') return;
      if (r.outcome !== 'trapped') { r.ab = null; return; }
      var v = Math.max(1, rd.values[r.claim] || 3);
      r.delta = v; r.transmuted = v; r.outcome = 'claim'; r.streak = 0;
    });
    // Ghost: its door pays nothing.
    if (typeof rd.ghost === 'number') ids.forEach(function (id) {
      var r = res[id];
      if (r.claim === rd.ghost && r.outcome === 'claim' && r.delta > 0) { r.delta = r.stole; r.haunted = true; r.streak = 0; }
    });
    // Archer: a second claim from afar.
    ids.forEach(function (id) {
      var r = res[id];
      if (r.ab !== 'arrow') return;
      var c2 = moves && moves[id] && moves[id].claim2;
      if (!isTile(c2, size) || isUsed(used, c2) || blocked.indexOf(c2) !== -1 || c2 === r.claim || claimCount[c2]) { r.ab = null; return; }
      fall(c2);
      r.claim2 = c2;
      var hit = ids.filter(function (o) { return o !== id && (!opts.teams || opts.teams[o] !== opts.teams[id]) && (m[o].trap === c2 || m[o].trap2 === c2); });
      if (hit.length) { r.arrow = -penaltyOf; hit.forEach(function (o) { res[o].caught++; }); }
      else if (c2 === rd.dragon) r.arrow = -DRAGON_BITE;
      else {
        var roll2 = (rd.kinds || '').charAt(c2) === 'm' && c2 !== rd.chest ? randInt(opts.rng, MYSTERY_MIN, MYSTERY_MAX) : null;
        r.arrow = c2 === rd.ghost ? 0 : doorValue(rd, c2, roll2);
      }
      r.delta += r.arrow;
    });
    // Bomb: claim it safely for +3, and every door around it blows away (hurting anyone standing there).
    if (typeof rd.bomb === 'number') ids.forEach(function (id) {
      var r = res[id];
      if (r.claim !== rd.bomb || r.outcome !== 'claim') return;
      r.boom = true; r.delta += BOMB_GAIN;
      gridNeighbors(rd.bomb, size).forEach(function (j) {
        if (isUsed(used, j)) return;
        fall(j);
        ids.forEach(function (o) { if (o !== id && res[o].claim === j && res[o].outcome === 'claim') { res[o].delta -= BOMB_HURT; res[o].blasted = true; } });
      });
    });
    // Capture the flag: claim a rival's flag door safely.
    if (rd.flags) ids.forEach(function (id) {
      var r = res[id];
      if (r.outcome !== 'claim' || r.claim === null) return;
      Object.keys(rd.flags).forEach(function (o) {
        if (o === id || rd.flags[o] !== r.claim || (opts.teams && opts.teams[o] === opts.teams[id])) return;
        r.flag = o; r.delta += FLAG_BONUS;
      });
    });
    return { perPlayer: res, fallen: fallen, clashes: clashes, frozen: frost ? frost.i : null };
  }

  /** Capture the flag: one flag door per knight, on distinct standing ordinary doors. */
  function placeFlags(ids, used, kinds, avoid, rng) {
    var open = activeTiles(used).filter(function (i) { return (kinds || '').charAt(i) !== 'c' && (avoid || []).indexOf(i) === -1; });
    var out = {};
    ids.forEach(function (id) {
      if (!open.length) return;
      out[id] = open.splice(Math.floor(rngOr(rng)() * open.length), 1)[0];
    });
    return out;
  }
  /** Who won capture the flag: enough captures (most captures, then most gold), or null. */
  function flagWinner(caps, scores) {
    var ids = Object.keys(caps || {}).filter(function (id) { return caps[id] >= FLAGS_TO_WIN; });
    if (!ids.length) return null;
    ids.sort(function (a, b) { return (caps[b] - caps[a]) || ((scores[b] || 0) - (scores[a] || 0)); });
    return ids[0];
  }
 
  /** Remove the cards players used; every CARD_EVERY rounds deal a new one. Returns { id: 'a,b' }. */
  function nextCards(cards, perPlayer, ids, roundN, rng, every, allowed, spent) {
    var out = {};
    ids.forEach(function (id) {
      var list = cardList(cards && cards[id]);
      var used = perPlayer && perPlayer[id] && perPlayer[id].card;
      if (used && list.indexOf(used) !== -1) { list.splice(list.indexOf(used), 1); if (spent) spent[id] = 1; }
      if (spent && spent[id]) { out[id] = cardString(list); return; }
      var pool = allowed && allowed[id] ? allowed[id] : CARD_IDS;
      if (roundN % (every || CARD_EVERY) === 0 && list.length < MAX_CARDS && pool.length) list.push(pool[Math.floor(rngOr(rng)() * pool.length)]);
      out[id] = cardString(list);
    });
    return out;
  }
 
  /**
   * Who won, given { [id]: score }. Returns an id, or null if nobody yet.
   * Reaching the target wins; if several cross it in the same round the
   * highest score wins; a tie at the top keeps playing (sudden death).
   */
  // Low Tide: every claim adds gold, so you want the small doors. Falling in a trap, or not
  // claiming at all, adds a pile; a clash costs nothing. Lowest after the last round wins.
  var REVERSE_TRAP = 6, REVERSE_SKIP = 5;
  function reverseDelta(p) {
    if (!p) return REVERSE_SKIP;
    if (p.outcome === 'claim') return Math.max(0, p.delta);
    if (p.outcome === 'clash') return 0;
    if (p.outcome === 'none') return REVERSE_SKIP;
    return REVERSE_TRAP;
  }
  function reverseWinner(scores, n, rounds) {
    if (n < rounds) return null;
    var ids = Object.keys(scores).sort(function (a, b) { return scores[a] - scores[b]; });
    if (!ids.length || (ids.length > 1 && scores[ids[0]] === scores[ids[1]])) return null;   // tie: play on
    return ids[0];
  }
  // ---------------------------------------------------------- 8.14: game extras
  // Gear "chests": every 10th gear drop is guaranteed Epic (a Coral piece).
  var PITY_EVERY = 10;
  function gearDropPity(count, rng) {
    var r = rngOr(rng);
    if ((count + 1) % PITY_EVERY !== 0) return null;
    var pool = GEAR.filter(function (g) { return g.set === 'coral'; });
    return pool[Math.floor(r() * pool.length)].id;
  }
  // Daily treasure meter: the first 100 gold each day earns +50%.
  var DAILY_BONUS_CAP = 100, DAILY_BONUS_PCT = 50;
  function dailyBonus(earnedToday, gain) {
    var room = Math.max(0, DAILY_BONUS_CAP - (earnedToday || 0));
    var counted = Math.min(room, Math.max(0, gain));
    return Math.round(counted * DAILY_BONUS_PCT / 100);
  }
  // Practice drills: short goals for a match against the computer.
  var DRILLS = [
    { id: 'traps', icon: '☠️', name: 'Trap Drill', goal: 'Catch the computer knight in 3 traps in one match', gold: 20 },
    { id: 'safe', icon: '🕊️', name: 'Safe Hands', goal: 'Win without falling into a single trap', gold: 25 },
    { id: 'treasure', icon: '👑', name: 'Treasure Run', goal: 'Claim 2 crowns or chests in one match', gold: 20 },
    { id: 'sprint', icon: '⚡', name: 'Sprint', goal: 'Win in 7 rounds or fewer', gold: 25 },
    { id: 'streak', icon: '🔥', name: 'Hot Streak', goal: 'Make 4 safe claims in a row', gold: 20 }
  ];
  function drillDone(id, st, won, rounds) {
    st = st || {};
    if (id === 'traps') return (st.sprung || 0) >= 3;
    if (id === 'safe') return won && !st.hit;
    if (id === 'treasure') return (st.treasure || 0) >= 2;
    if (id === 'sprint') return won && rounds <= 7;
    if (id === 'streak') return (st.best || 0) >= 4;
    return false;
  }
  // The computer knight ladder: 3 wins at a level moves you up.
  var LADDER = ['easy', 'normal', 'hard'], LADDER_WINS = 3;
  function ladderStep(level, winsAtLevel) {
    var i = LADDER.indexOf(level);
    if (i === -1 || i === LADDER.length - 1 || winsAtLevel < LADDER_WINS) return null;
    return LADDER[i + 1];
  }
  // Prestige titles from all your hero prestige stars together.
  var PRESTIGE_TITLES = [[1, 'Veteran'], [3, 'Elite'], [6, 'Master'], [10, 'Grandmaster'], [15, 'Legend']];
  function prestigeTitle(stars) {
    var t = null;
    PRESTIGE_TITLES.forEach(function (x) { if ((stars || 0) >= x[0]) t = x[1]; });
    return t;
  }
  /** Everything that opens at each level from 1 to the last unlock. */
  function roadmap() {
    var top = 1;
    [MODE_LEVEL, HERO_LEVEL, CARD_LEVEL].forEach(function (m) { Object.keys(m).forEach(function (k) { top = Math.max(top, m[k]); }); });
    var out = [];
    for (var lv = 1; lv <= top; lv++) {
      var at = function (m) { return Object.keys(m).filter(function (k) { return m[k] === lv; }); };
      out.push({ lv: lv, xp: levelXP(lv), modes: at(MODE_LEVEL), heroes: at(HERO_LEVEL), cards: at(CARD_LEVEL) });
    }
    return out;
  }
  /** Bosses of the Castle Climb, for the bestiary. */
  function bestiary() {
    var out = [];
    CAMPAIGN.forEach(function (f, i) {
      (f.boss || []).forEach(function (b) {
        if (b.minion) return;
        out.push({ floor: i, id: f.id, name: b.name, icon: b.icon || f.icon, level: b.level, hero: b.hero, style: b.style || null,
          hearts: f.bossHearts || 0, chapter: f.chapter || 1, place: f.name, story: f.story });
      });
    });
    return out;
  }

  /** Puts impossible profile numbers right. Returns the names of the fields it fixed. */
  function sanitizeProfile(p) {
    var fixed = [];
    function num(k, max) {
      var v = p[k];
      var ok = typeof v === 'number' && isFinite(v) && v >= 0 && v <= max && Math.floor(v) === v;
      if (!ok && v !== undefined) { p[k] = Math.max(0, Math.min(max, Math.floor(+v || 0))); fixed.push(k); }
    }
    num('purse', 5000000); num('gems', 100000); num('xp', 10000000); num('games', 1000000); num('wins', 1000000);
    if ((p.wins || 0) > (p.games || 0)) { p.games = p.wins; fixed.push('games'); }
    return fixed;
  }

  // ---------------------------------------------------------- 8.17: the kingdom around your castle
  var REALM_BUILDINGS = {
    farm:     { name: 'Farms', icon: '🌾', makes: 'food', base: 5, desc: 'Grow food for the village' },
    smith:    { name: 'Smithy', icon: '⚒️', makes: 'iron', base: 2, desc: 'Forge iron. Sell it, or arm your guards' },
    stall:    { name: 'Market stalls', icon: '🏪', makes: 'gold', base: 3, desc: 'Stalls you own earn gold every hour' },
    houses:   { name: 'Houses', icon: '🏘️', makes: 'people', base: 6, desc: 'More villagers pay more taxes' },
    barracks: { name: 'Barracks', icon: '🛡️', makes: 'guards', base: 2, desc: 'Room for more guards' }
  };
  var REALM_IDS = ['farm', 'houses', 'smith', 'stall', 'barracks'];
  var REALM_MAX = 5;
  function realmCost(id, lv) { return [0, 40, 90, 160, 260, 400][Math.min(REALM_MAX, lv + 1)] * (id === 'stall' ? 1.25 : 1) | 0; }
  var TAX = { low: { name: 'Low', gold: 1, mood: 2 }, fair: { name: 'Fair', gold: 2, mood: 0 }, high: { name: 'High', gold: 3, mood: -3 } };
  var SEASONS = [
    { id: 'winter', name: 'Winter', icon: '❄️', crops: 0.5, desc: 'Crops grow slowly. Keep the village fed.' },
    { id: 'spring', name: 'Spring', icon: '🌱', crops: 1.2, desc: 'Fresh fields: farms grow a little faster.' },
    { id: 'summer', name: 'Summer', icon: '☀️', crops: 1.5, desc: 'Long days: the best farming of the year.' },
    { id: 'autumn', name: 'Autumn', icon: '🍂', crops: 1.3, desc: 'Harvest time: full barns.' }
  ];
  function seasonOf(month) { return SEASONS[Math.floor(((month + 1) % 12) / 3)]; }
  var LAWS = {
    none:     { name: 'No special law', icon: '📜', desc: 'Things as they are.' },
    festival: { name: 'Harvest Festival', icon: '🎉', desc: 'Villagers are happier (+3 a day) but taxes bring in a third less.' },
    iron:     { name: 'Iron Edict', icon: '⚒️', desc: 'The smithy makes double iron, but villagers grumble (−2 a day).' },
    markets:  { name: 'Free Markets', icon: '🏪', desc: 'Market stalls earn half again as much; guards are a little less careful.' },
    curfew:   { name: 'Night Curfew', icon: '🌙', desc: 'Raiders almost never get in, but villagers are a bit less happy (−1 a day).' }
  };
  var LAW_IDS = ['none', 'festival', 'iron', 'markets', 'curfew'];
  function realmNew(now) {
    return { t: now || 0, b: { farm: 1, houses: 1, smith: 0, stall: 0, barracks: 0 }, food: 20, iron: 0, taxes: 0, stallGold: 0,
      happy: 60, guards: 1, tax: 'fair', law: 'none', fed: null, routes: {}, council: null, lawDay: null, raids: 0 };
  }
  function realmPeople(r) { return 6 + REALM_BUILDINGS.houses.base * (r.b.houses || 0) + Math.round((r.happy || 0) / 20); }
  function guardRoom(r) { return 1 + REALM_BUILDINGS.barracks.base * (r.b.barracks || 0); }
  function moodMult(r) { return 0.5 + (r.happy || 0) / 100; }   // 0.5 at 0, 1.5 at 100
  /** How much the realm makes per hour right now. */
  function realmRates(r, month) {
    var se = seasonOf(month || 0), m = moodMult(r), law = r.law;
    var food = REALM_BUILDINGS.farm.base * (r.b.farm || 0) * se.crops * m;
    var eat = realmPeople(r) * 0.12 + (r.guards || 0) * 0.25;
    var iron = REALM_BUILDINGS.smith.base * (r.b.smith || 0) * m * (law === 'iron' ? 2 : 1);
    var stall = REALM_BUILDINGS.stall.base * (r.b.stall || 0) * m * (law === 'markets' ? 1.5 : 1);
    var taxes = realmPeople(r) * TAX[r.tax].gold / 4 * m * (law === 'festival' ? 0.67 : 1);
    var routes = Object.keys(r.routes || {}).length * 2;
    return { food: food - eat, iron: iron, gold: stall + routes, taxes: taxes, eat: eat };
  }
  /** Moves the realm forward to `now` (at most 24 hours at a time). Daily mood changes happen here too. */
  function realmTick(r, now, month, dayKeyNow) {
    var hrs = Math.max(0, Math.min(24, (now - (r.t == null ? now : r.t)) / 3600000));
    var rt = realmRates(r, month);
    r.food = Math.max(0, (r.food || 0) + rt.food * hrs);
    r.iron = (r.iron || 0) + rt.iron * hrs;
    r.stallGold = Math.min(500, (r.stallGold || 0) + rt.gold * hrs);
    r.taxes = Math.min(600, (r.taxes || 0) + rt.taxes * hrs);
    // mood: taxes, laws, hunger and care, spread over the day
    var day = hrs / 24, d = TAX[r.tax].mood + ({ festival: 3, iron: -2, curfew: -1 }[r.law] || 0);
    if (r.food <= 0) d -= 6;
    if (r.fed !== dayKeyNow) d -= 2;
    r.happy = Math.max(0, Math.min(100, (r.happy || 0) + d * day));
    r.t = now;
    return rt;
  }
  /** Collecting taxes: raiders may grab a share if there aren't enough guards. */
  function raidRisk(r) {
    var need = Math.ceil(realmPeople(r) / 8);
    var risk = Math.max(0, need - (r.guards || 0)) * 0.12 + 0.03;
    if (r.law === 'curfew') risk *= 0.2;
    if (r.law === 'markets') risk *= 1.3;
    return Math.min(0.6, risk);
  }
  function collectTaxes(r, rng) {
    var g = Math.floor((r.taxes || 0) + (r.stallGold || 0));
    var raided = rngOr(rng)() < raidRisk(r) && g > 5;
    var lost = raided ? Math.ceil(g * 0.3) : 0;
    r.taxes = 0; r.stallGold = 0;
    if (raided) r.raids = (r.raids || 0) + 1;
    return { gold: g - lost, lost: lost };
  }
  var GUARD_COST = 25;
  /** The royal council votes on a law: each of 3 advisors says yes more often when the village is happy. */
  function councilVote(happy, law, rng) {
    var r = rngOr(rng), yes = 0, votes = [];
    var lean = { none: 0.15, festival: 0.25, iron: -0.15, markets: 0.05, curfew: -0.05 }[law] || 0;
    for (var i = 0; i < 3; i++) { var v = r() < 0.35 + (happy || 0) / 200 + lean; votes.push(v); if (v) yes++; }
    return { pass: yes >= 2, votes: votes };
  }
  var COUNCIL_EVENTS = [
    { id: 'seeds', icon: '🌱', title: 'A travelling merchant offers magic seeds', a: { t: 'Buy them (−20 🪙, +25 🌾)', gold: -20, food: 25 }, b: { t: 'Send him away', happy: -2 } },
    { id: 'bridge', icon: '🌉', title: 'The old bridge is cracking', a: { t: 'Repair it (−30 🪙, +8 😊)', gold: -30, happy: 8 }, b: { t: 'Leave it for now (−5 😊)', happy: -5 } },
    { id: 'wolves', icon: '🐺', title: 'Wolves were seen near the farms', a: { t: 'Send the guards (−10 🌾)', food: -10, happy: 3 }, b: { t: 'Hope for the best (−15 🌾)', food: -15 } },
    { id: 'fair', icon: '🎪', title: 'Jesters ask to hold a fair', a: { t: 'Yes! (−15 🪙, +10 😊)', gold: -15, happy: 10 }, b: { t: 'Not this week', happy: -3 } },
    { id: 'ore', icon: '⛏️', title: 'Miners found iron ore in the hills', a: { t: 'Dig it up (+12 ⚒️, −4 😊)', iron: 12, happy: -4 }, b: { t: 'Leave the hills in peace (+4 😊)', happy: 4 } },
    { id: 'feast', icon: '🍗', title: 'Queen Amara suggests a royal feast', a: { t: 'Host it (−20 🌾, +12 😊)', food: -20, happy: 12 }, b: { t: 'Save the food', happy: -2 } },
    { id: 'tax', icon: '💰', title: 'The treasurer wants a one-off tax', a: { t: 'Collect it (+40 🪙, −10 😊)', gold: 40, happy: -10 }, b: { t: 'No, the people are tired (+3 😊)', happy: 3 } }
  ];
  function councilFor(dayKeyNow) {
    var h = 0; String(dayKeyNow).split('').forEach(function (c) { h = (h * 33 + c.charCodeAt(0)) % 99991; });
    return COUNCIL_EVENTS[h % COUNCIL_EVENTS.length];
  }
  /** Applies a council choice; returns the gold change (the realm has no purse of its own). */
  function councilApply(r, ch) {
    if (ch.food) r.food = Math.max(0, (r.food || 0) + ch.food);
    if (ch.iron) r.iron = Math.max(0, (r.iron || 0) + ch.iron);
    if (ch.happy) r.happy = Math.max(0, Math.min(100, (r.happy || 0) + ch.happy));
    return ch.gold || 0;
  }
  var MARKET = { food: { per: 10, gold: 6 }, iron: { per: 5, gold: 8 } };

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
 
  /**
   * Computer knight.
   * opts.level: 'easy' (careless), 'normal' (likes big doors), 'hard' (reads rivals).
   * opts.memory (hard only): { claimTop, trapTop } = how often rivals have
   * claimed / trapped one of the richest doors (0..1), learned during the match.
   */
  function botMove(rd, cards, rng, opts) {
    rng = rngOr(rng);
    opts = opts || {};
    var level = BOT_LEVELS[opts.level] ? opts.level : 'normal';
    var used = markUsed(rd.used || freshUsed(rd.values.length), blockedDoors(rd));
    var open = activeTiles(used);
    if (typeof rd.dragon === 'number' && open.length > 2) open = open.filter(function (i) { return i !== rd.dragon || level === 'easy'; });
    if (!open.length) return {};
    var owned = cardList(cards);
    var mv0 = botPlan();
    if (opts.style) applyStyle(mv0);
    // Brave knights go after the dragon.
    if (typeof rd.dragon === 'number' && level !== 'easy' && mv0.claim !== rd.dragon && rng() < (level === 'hard' ? 0.6 : 0.35) &&
        !isUsed(used, rd.dragon)) { if (mv0.trap2 === rd.dragon) mv0.trap2 = null; mv0.trap = rd.dragon; }
    if (opts.hero === 'thief' && opts.abilityReady) mv0.ab = 'steal';
    if (opts.hero === 'knight' && opts.abilityReady && rng() < 0.5) mv0.ab = 'vigil';
    if (opts.hero === 'alchemist' && opts.abilityReady) mv0.ab = 'transmute';
    if (opts.hero === 'necro' && opts.abilityReady && mv0.trap != null && rng() < 0.6) mv0.ab = 'drain';
    if (opts.hero === 'paladin' && opts.abilityReady && rng() < 0.5) mv0.ab = 'aegis';
    if (opts.hero === 'druid' && opts.abilityReady && mv0.claim != null && rng() < 0.5) mv0.ab = 'vines';
    if (opts.hero === 'assassin' && opts.abilityReady && mv0.trap != null && rng() < 0.6) mv0.ab = 'shadow';
    if (opts.hero === 'engineer' && opts.abilityReady && mv0.trap != null && mv0.trap2 == null && rng() < 0.6) mv0.ab = 'turret';
    if (opts.hero === 'bard' && opts.abilityReady && rng() < 0.4) mv0.ab = 'lullaby';
    if (opts.hero === 'merchant' && opts.abilityReady && mv0.claim != null && rng() < 0.4) mv0.ab = 'haggle';
    if (opts.hero === 'warden' && opts.abilityReady && rng() < 0.4) mv0.ab = 'reflect';
    if (opts.hero === 'pirate' && opts.abilityReady && mv0.claim != null && rng() < 0.4) mv0.ab = 'plunder';
    if (opts.hero === 'archer' && opts.abilityReady && rng() < 0.6) {
      var far = open.filter(function (i) { return i !== mv0.claim && i !== mv0.trap && i !== mv0.trap2 && i !== rd.ghost; });
      if (far.length) { mv0.ab = 'arrow'; mv0.claim2 = far[Math.floor(rng() * far.length)]; }
    }
    // Escort the King: bots like to escort him (and to ambush his door).
    if (typeof rd.king === 'number' && open.indexOf(rd.king) !== -1) {
      var kr = rng();
      if (kr < 0.4 && mv0.trap !== rd.king) mv0.claim = rd.king;
      else if (kr < 0.6 && mv0.claim !== rd.king) mv0.trap = rd.king;
    }
    return mv0;

    function applyStyle(mv) {
      function w(i) { var v = shownValue(rd, i); return v === null ? 3 : v; }
      var rich = open.slice().sort(function (a, b) { return w(b) - w(a); });
      if (opts.style === 'topTrap') {
        var t = rich.filter(function (i) { return i !== mv.claim; })[0];
        if (t != null) mv.trap = t;
      } else if (opts.style === 'cheap') {
        var cheap = rich.slice(Math.floor(rich.length / 2));
        if (cheap.length) mv.claim = cheap[Math.floor(rng() * cheap.length)];
        var bait = [rd.crown, rd.chest].filter(function (i) { return typeof i === 'number' && i !== mv.claim && open.indexOf(i) !== -1; });
        mv.trap = bait.length ? bait[Math.floor(rng() * bait.length)] : rich.filter(function (i) { return i !== mv.claim; })[0];
      }
      if (mv.trap === mv.claim) mv.trap = null;
      if (mv.trap2 === mv.trap || mv.trap2 === mv.claim) { mv.trap2 = null; if (mv.card === 'double') mv.card = null; }
    }
    function botPlan() {
    function worth(i) {
      if (i === rd.chest) return CHEST_VALUE;
      if ((rd.kinds || '').charAt(i) === 'm') return 3;
      return rd.values[i] * (i === rd.crown ? CROWN_MULT : 1);
    }
    function weighted(list, pow, score) {
      var tot = 0, w = list.map(function (i) { var x = Math.pow(Math.max(0.05, (score ? score(i) : worth(i)) + 0.5), pow); tot += x; return x; });
      var r = rng() * tot;
      for (var k = 0; k < list.length; k++) { r -= w[k]; if (r <= 0) return list[k]; }
      return list[list.length - 1];
    }
    function pick(list) { return list[Math.floor(rng() * list.length)]; }
    var byWorth = open.slice().sort(function (a, b) { return worth(b) - worth(a); });
    var mv;

    if (level === 'easy') {
      // Wanders about: mostly random doors, sometimes forgets to trap.
      mv = { claim: weighted(open, 0.5) };
      var restE = open.filter(function (i) { return i !== mv.claim; });
      if (restE.length && rng() < 0.65) mv.trap = pick(restE);
      if (owned.indexOf('rush') !== -1 && rng() < 0.2) mv.card = 'rush';
      return mv;
    }

    if (level === 'hard') {
      var mem = opts.memory || {};
      var trapTop = typeof mem.trapTop === 'number' ? mem.trapTop : 0.5;
      var claimTop = typeof mem.claimTop === 'number' ? mem.claimTop : 0.6;
      var top = byWorth.slice(0, 4);
      // Danger: rivals who keep trapping the richest doors make them risky.
      var danger = function (i) { return top.indexOf(i) !== -1 ? 0.25 + 0.6 * trapTop : 0.08; };
      var hasShield = owned.indexOf('shield') !== -1;
      var claimH = weighted(open, 2.2, function (i) { return worth(i) * (1 - danger(i)); });
      mv = { claim: claimH };
      var restH = open.filter(function (i) { return i !== claimH; });
      if (restH.length) {
        // Trap where rivals are likely to claim: the richest doors if they are greedy, the middle if not.
        var pool = claimTop >= 0.45 ? restH.filter(function (i) { return top.indexOf(i) !== -1; })
                                    : byWorth.filter(function (i) { return i !== claimH; }).slice(3, 9);
        if (!pool.length) pool = restH;
        mv.trap = weighted(pool, 1.5);
        // Habit reader: a rival who keeps claiming the same kind of door (e.g. always the 2nd richest) gets that door trapped.
        if (typeof mem.lastRank === 'number' && (mem.claimSame || 0) > 0.45 && rng() < 0.6) {
          var habit = byWorth[mem.lastRank];
          if (typeof habit === 'number' && habit !== claimH && restH.indexOf(habit) !== -1) mv.trap = habit;
        }
        var others = byWorth.filter(function (i) { return i !== claimH && i !== mv.trap; }).slice(0, 6);
        if (owned.indexOf('double') !== -1 && others.length && rng() < 0.7) {
          mv.card = 'double'; mv.trap2 = weighted(others, 1.5);
        } else if (hasShield && top.indexOf(claimH) !== -1) {
          mv.card = 'shield';
        } else if (owned.indexOf('rush') !== -1 && worth(claimH) >= 4) {
          mv.card = 'rush';
        }
      }
      return mv;
    }

    // normal
    var claim = weighted(open, 1.6);
    var rest = open.filter(function (i) { return i !== claim; });
    mv = { claim: claim };
    if (rest.length) {
      var best = rest.slice().sort(function (a, b) { return worth(b) - worth(a); }).slice(0, 5);
      mv.trap = pick(best);
      if (owned.indexOf('double') !== -1 && rng() < 0.5) {
        var more = best.filter(function (i) { return i !== mv.trap; });
        if (more.length) { mv.card = 'double'; mv.trap2 = pick(more); }
      } else if (owned.indexOf('shield') !== -1 && rng() < 0.35) {
        mv.card = 'shield';
      } else if (owned.indexOf('rush') !== -1 && worth(claim) >= 4 && rng() < 0.6) {
        mv.card = 'rush';
      }
    }
    return mv;
    }
  }

  /** Rank of a door among the standing ones by what it shows (0 = richest). */
  function worthRank(rd, i) {
    var used = rd.used || freshUsed(rd.values.length);
    function w(k) { var v = shownValue(rd, k); return v === null ? 3 : v; }
    var mine = w(i);
    return activeTiles(used).filter(function (k) { return w(k) > mine; }).length;
  }

  // ---------------------------------------------------------- progression
  var TITLES = [[0, 'Squire'], [2, 'Knight'], [5, 'Baron'], [10, 'Earl'], [18, 'Duke'], [30, 'King']];
  var COLORS = [
    { id: 'azure', name: 'Azure', hex: '#2f5fa8', wins: 0 },
    { id: 'crimson', name: 'Crimson', hex: '#a3242a', wins: 0 },
    { id: 'emerald', name: 'Emerald', hex: '#2f7a3a', wins: 1 },
    { id: 'purpure', name: 'Purpure', hex: '#7b2d8e', wins: 3 },
    { id: 'sable', name: 'Sable', hex: '#3a3430', wins: 6 },
    { id: 'gold', name: 'Royal Gold', hex: '#b8862a', wins: 10 },
    // 8.21: more tinctures
    { id: 'sky', name: 'Sky', hex: '#4a9ad8', wins: 0 },
    { id: 'rose', name: 'Rose', hex: '#d85a8a', wins: 0 },
    { id: 'forest', name: 'Forest', hex: '#1f5a2a', wins: 2 },
    { id: 'ember', name: 'Ember', hex: '#d8641a', wins: 4 },
    { id: 'teal', name: 'Teal', hex: '#1a8a8a', lv: 3 },
    { id: 'violet', name: 'Violet', hex: '#5a3ab8', lv: 5 },
    { id: 'snow', name: 'Snow', hex: '#e6e6ea', lv: 7 },
    { id: 'wine', name: 'Wine', hex: '#6a1a3a', lv: 9 },
    { id: 'lime', name: 'Lime', hex: '#7aa82a', wins: 15 },
    { id: 'midnight', name: 'Midnight', hex: '#1a2244', wins: 20 }
  ];
  // 8.21: field patterns (in a second color) and rims.
  var PATTERNS = [
    { id: 'none', name: 'Plain' }, { id: 'pale', name: 'Split' }, { id: 'fess', name: 'Halves' },
    { id: 'quarter', name: 'Quarters', lv: 2 }, { id: 'bend', name: 'Bend', lv: 3 }, { id: 'chevron', name: 'Chevron', lv: 4 },
    { id: 'barry', name: 'Stripes', lv: 6 }, { id: 'bordure', name: 'Border', lv: 8 }, { id: 'checky', name: 'Checks', lv: 10 },
    { id: 'saltire', name: 'Saltire', wins: 8 }, { id: 'gyrony', name: 'Pinwheel', wins: 25 }
  ];
  var RIMS = [
    { id: 'gold', name: 'Gold', hex: '' }, { id: 'silver', name: 'Silver', hex: '#dfe6ee' },
    { id: 'bronze', name: 'Bronze', hex: '#c07a3a', wins: 3 }, { id: 'iron', name: 'Iron', hex: '#2a2a2e', lv: 5 },
    { id: 'ruby', name: 'Ruby', hex: '#e02a4a', lv: 12 }, { id: 'jade', name: 'Jade', hex: '#2ad88a', wins: 30 }
  ];
  var CRESTS = [
    { id: 'plain', name: 'Plain', wins: 0 },
    { id: 'cross', name: 'Cross', wins: 0 },
    { id: 'chevron', name: 'Chevron', wins: 2 },
    { id: 'star', name: 'Star', wins: 4 },
    { id: 'tower', name: 'Tower', wins: 7 },
    { id: 'crown', name: 'Crown', wins: 12 },
    { id: 'key', name: 'Key', wins: 0, deeds: 4 },
    { id: 'flame', name: 'Flame', wins: 0, deeds: 8 },
    { id: 'sun', name: 'Sun', wins: 0, deeds: 12 },
    { id: 'moon', name: 'Moon', wins: 0 }, { id: 'heart', name: 'Heart', wins: 0 },
    { id: 'sword', name: 'Sword', wins: 1 }, { id: 'leaf', name: 'Leaf', wins: 3 },
    { id: 'bolt', name: 'Bolt', lv: 4 }, { id: 'anchor', name: 'Anchor', lv: 6 },
    { id: 'diamond', name: 'Gem', lv: 8 }, { id: 'paw', name: 'Paw', wins: 9 },
    { id: 'skull', name: 'Skull', lv: 11 }, { id: 'wing', name: 'Wing', lv: 14 },
    { id: 'eye', name: 'Eye', deeds: 16 }, { id: 'dragon', name: 'Dragon', wins: 40 }
  ];

  // Deeds: little achievements saved in the browser. Some unlock crests.
  var DEEDS = [
    { id: 'win', icon: '⚔️', name: 'First Blood', desc: 'Win a match' },
    { id: 'chest', icon: '💰', name: 'Treasure Hunter', desc: 'Claim a treasure chest' },
    { id: 'crown', icon: '👑', name: 'Crowned', desc: 'Claim the crown door safely' },
    { id: 'streak', icon: '🔥', name: 'On Fire', desc: '5 safe claims in a row' },
    { id: 'lucky', icon: '🍀', name: 'Fortune’s Favor', desc: 'Roll +7 or more on a mystery door' },
    { id: 'block', icon: '🛡️', name: 'Unbreakable', desc: 'Block a trap with a Shield' },
    { id: 'multi', icon: '☠️', name: 'Mass Trap', desc: 'Catch 2 knights in one round' },
    { id: 'haul', icon: '✨', name: 'Big Haul', desc: 'Win 12+ gold in one round' },
    { id: 'flawless', icon: '🕊️', name: 'Untouchable', desc: 'Win without hitting a trap or curse' },
    { id: 'comeback', icon: '🔄', name: 'Comeback', desc: 'Win after trailing by 10 or more' },
    { id: 'slayer', icon: '🐉', name: 'Giant Slayer', desc: 'Beat a Hard computer knight' },
    { id: 'melee', icon: '🏰', name: 'Lord of the Hall', desc: 'Win a 4-knight match' },
    { id: 'swift', icon: '⚡', name: 'Lightning', desc: 'Win Quick Skirmish in 7 rounds or fewer' },
    { id: 'series', icon: '🏆', name: 'Champion', desc: 'Win a Best of 3' },
    { id: 'friends', icon: '🤝', name: 'Fellowship', desc: 'Finish a match against a friend online' },
    { id: 'veteran', icon: '📜', name: 'Veteran', desc: 'Play 25 matches' },
    { id: 'chaos', icon: '🌀', name: 'Master of Chaos', desc: 'Win a Chaos Hall match' },
    { id: 'marathon', icon: '🏃', name: 'Marathoner', desc: 'Win a Marathon' },
    { id: 'devoted', icon: '📅', name: 'Devoted', desc: 'Finish daily quests 3 days in a row' },
    { id: 'grand', icon: '🏆', name: 'Grand Champion', desc: 'Win a Tournament' },
    { id: 'slayer2', icon: '🗡️', name: 'Dragonslayer', desc: 'Slay the dragon' },
    { id: 'thief', icon: '💰', name: 'Light Fingers', desc: 'Steal gold as a Thief' },
    { id: 'team', icon: '🤜', name: 'Brothers in Arms', desc: 'Win a Team Battle' },
    { id: 'climb', icon: '🏯', name: 'Lord of the Castle', desc: 'Beat the Dragon Lord at the tower top' },
    // Secret deeds: hidden as ??? until you earn them.
    { id: 'clashy', icon: '🎭', name: 'Clash King', desc: 'Clash 3 times in one match', secret: true },
    { id: 'owl', icon: '🦉', name: 'Night Owl', desc: 'Finish a match between midnight and 4 AM', secret: true },
    { id: 'lowtide', icon: '🌊', name: 'Low Tide Legend', desc: 'Win Low Tide with 10 gold or less', secret: true },
    { id: 'patient', icon: '🐢', name: 'Patient Knight', desc: 'Win a Turn by Turn match', secret: true },
    { id: 'squeaker', icon: '😅', name: 'By a Whisker', desc: 'Win by exactly 1 gold', secret: true },
    { id: 'arcade', icon: '🎪', name: 'Arcade Ace', desc: 'Win all three Arcade games', secret: true }
  ];

  // Daily quests: one a day, the same for everyone, picked from the date.
  var QUESTS = [
    { id: 'win1', icon: '⚔️', text: 'Win a match', need: 1, stat: 'wins' },
    { id: 'gold60', icon: '🪙', text: 'Earn 60 gold across matches', need: 60, stat: 'gold' },
    { id: 'traps4', icon: '☠️', text: 'Catch 4 knights in your traps', need: 4, stat: 'sprung' },
    { id: 'treasure2', icon: '💰', text: 'Claim 2 crowns or chests', need: 2, stat: 'treasure' },
    { id: 'safe8', icon: '🛡️', text: 'Make 8 safe claims', need: 8, stat: 'safe' },
    { id: 'cards3', icon: '🂠', text: 'Play 3 power-up cards', need: 3, stat: 'cards' },
    { id: 'matches3', icon: '📜', text: 'Finish 3 matches', need: 3, stat: 'matches' }
  ];
  function dayKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function questFor(day) {
    var h = 0;
    for (var i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) >>> 0;
    return QUESTS[h % QUESTS.length];
  }
  /** Days between two 'YYYY-MM-DD' keys (b - a). */
  function dayGap(a, b) {
    function t(k) { var p = k.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
    return Math.round((t(b) - t(a)) / 86400000);
  }
  /**
   * Add progress to today's quest. q = { day, id, have, done, streak, lastDone }.
   * Returns the updated quest record (a fresh one on a new day) and whether it was just completed.
   */
  function questProgress(q, day, add) {
    var quest = questFor(day);
    if (!q || q.day !== day) {
      var streak = q && q.lastDone && dayGap(q.lastDone, day) <= 1 ? (q.streak || 0) : 0;
      q = { day: day, id: quest.id, have: 0, done: false, streak: streak, lastDone: q ? q.lastDone || null : null };
    }
    var just = false;
    if (!q.done && add) {
      q.have = Math.min(quest.need, q.have + (add[quest.stat] || 0));
      if (q.have >= quest.need) {
        q.done = true; just = true;
        q.streak = q.lastDone && dayGap(q.lastDone, day) === 1 ? (q.streak || 0) + 1 : 1;
        q.lastDone = day;
      }
    }
    return { q: q, quest: quest, just: just };
  }

  /** Deeds earned this round, from my result row. */
  function roundDeeds(p, ctx) {
    var out = [];
    if (!p) return out;
    ctx = ctx || {};
    if (p.outcome === 'claim' && p.chest && p.delta > 0) out.push('chest');
    if (p.outcome === 'claim' && p.crown && p.delta > 0) out.push('crown');
    if (p.outcome === 'claim' && p.streak >= 5) out.push('streak');
    if (p.roll != null && p.roll >= 7 && p.outcome === 'claim') out.push('lucky');
    if (p.shielded) out.push('block');
    if (p.caught >= 2) out.push('multi');
    if (p.delta >= 12) out.push('haul');
    if (p.slay) out.push('slayer2');
    if (p.stole) out.push('thief');
    return out;
  }

  /** Deeds earned at the end of a match. ctx: { won, mode, rounds, players, hardBot, humans, hit, cursed, worstGap, series, games } */
  function matchDeeds(ctx) {
    var out = [];
    if (ctx.games >= 25) out.push('veteran');
    if (ctx.humans >= 2 && !ctx.solo) out.push('friends');
    if ((ctx.clash || 0) >= 3) out.push('clashy');
    if (ctx.hour != null && ctx.hour < 4) out.push('owl');
    if (!ctx.won) return out;
    out.push('win');
    if (!ctx.hit && !ctx.cursed) out.push('flawless');
    if (ctx.worstGap <= -10) out.push('comeback');
    if (ctx.hardBot) out.push('slayer');
    if (ctx.players >= 4) out.push('melee');
    if (ctx.mode === 'quick' && ctx.rounds <= 7) out.push('swift');
    if (ctx.series) out.push('series');
    if (ctx.mode === 'chaos') out.push('chaos');
    if (ctx.mode === 'marathon') out.push('marathon');
    if (ctx.tourney) out.push('grand');
    if (ctx.mode === 'teams') out.push('team');
    if (ctx.climbTop) out.push('climb');
    if (ctx.mode === 'reverse' && ctx.score <= 10) out.push('lowtide');
    if (ctx.mode === 'turns') out.push('patient');
    if (ctx.margin === 1 && ctx.mode !== 'reverse') out.push('squeaker');
    return out;
  }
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
 
  // ---------------------------------------------------------- 8.11: tips, coach and the next unlock
  var TIPS = [
    'Rivals love the biggest door. Trapping it catches the greedy.',
    'The second-best door is often the safest gold on the board.',
    'Press and hold a door to trap it straight away.',
    'A 👑 crown door pays double. Expect it to be trapped!',
    'Doors two knights both claim CLASH and pay nobody.',
    'Every door that was claimed or trapped falls away for good.',
    'Hero powers charge up every few rounds. Watch the ring on the button.',
    'Power-up cards are dealt as you play. Use them before the sand runs out.',
    'Gear never changes a battle. It only boosts the rewards afterwards.',
    'Win streaks pay a bonus. Play safe when you are on a roll.',
    'Losing badly? Try trapping the door you would have picked yourself.',
    'The Arcade on the Play tab has quick games that also pay gold.'
  ];
  function tipFor(n) { return TIPS[((n || 0) % TIPS.length + TIPS.length) % TIPS.length]; }
  /** A friendly piece of advice based on how the last match went. */
  function coachHint(st, rounds, won) {
    st = st || {}; rounds = rounds || 0;
    if ((st.hit || 0) >= 3) return { k: 'hit', t: 'You fell into ' + st.hit + ' traps. Rivals trap the richest door most, so try the second-best one.' };
    if ((st.clash || 0) >= 3) return { k: 'clash', t: st.clash + ' clashes this game. When everyone wants the big door, a smaller safe door wins more.' };
    if (rounds >= 4 && !(st.sprung)) return { k: 'trap', t: 'None of your traps caught anyone. Trap the door with the most gold: that’s where rivals go.' };
    if (rounds >= 5 && !(st.treasure)) return { k: 'treasure', t: 'Crowns and chests are worth extra. Grab them when they appear.' };
    if (won) return { k: 'won', t: 'Great battle! Ready for a tougher computer knight?' };
    return { k: 'tip', t: tipFor(rounds) };
  }
  /** What opens at the next level that unlocks anything: { lv, modes, heroes, cards }. */
  function nextUnlock(lv) {
    lv = lv || 1;
    var best = null;
    function see(map) { Object.keys(map).forEach(function (k) { if (map[k] > lv && (best === null || map[k] < best)) best = map[k]; }); }
    see(MODE_LEVEL); see(HERO_LEVEL); see(CARD_LEVEL);
    if (best === null) return null;
    function at(map) { return Object.keys(map).filter(function (k) { return map[k] === best; }); }
    return { lv: best, modes: at(MODE_LEVEL), heroes: at(HERO_LEVEL), cards: at(CARD_LEVEL) };
  }

  return {
    sanitizeProfile: sanitizeProfile,
    REALM_BUILDINGS: REALM_BUILDINGS, REALM_IDS: REALM_IDS, REALM_MAX: REALM_MAX, realmCost: realmCost, TAX: TAX, SEASONS: SEASONS, seasonOf: seasonOf, LAWS: LAWS, LAW_IDS: LAW_IDS,
    realmNew: realmNew, realmPeople: realmPeople, guardRoom: guardRoom, realmRates: realmRates, realmTick: realmTick, raidRisk: raidRisk, collectTaxes: collectTaxes, GUARD_COST: GUARD_COST,
    councilVote: councilVote, COUNCIL_EVENTS: COUNCIL_EVENTS, councilFor: councilFor, councilApply: councilApply, MARKET: MARKET,
    PROFILES: PROFILES, TALES: TALES, EMBER_QUEST: EMBER_QUEST, EMBER_STAGES: EMBER_STAGES, REQUESTS: REQUESTS, requestsFor: requestsFor,
    PITY_EVERY: PITY_EVERY, gearDropPity: gearDropPity, DAILY_BONUS_CAP: DAILY_BONUS_CAP, DAILY_BONUS_PCT: DAILY_BONUS_PCT, dailyBonus: dailyBonus,
    DRILLS: DRILLS, drillDone: drillDone, LADDER: LADDER, LADDER_WINS: LADDER_WINS, ladderStep: ladderStep, PRESTIGE_TITLES: PRESTIGE_TITLES, prestigeTitle: prestigeTitle,
    roadmap: roadmap, bestiary: bestiary,
    REVERSE_TRAP: REVERSE_TRAP, REVERSE_SKIP: REVERSE_SKIP, reverseDelta: reverseDelta, reverseWinner: reverseWinner,
    TIPS: TIPS, tipFor: tipFor, coachHint: coachHint, nextUnlock: nextUnlock,
    VERSION: VERSION, MAX_PLAYERS: MAX_PLAYERS, ROUND_MS: ROUND_MS, REVEAL_MS: REVEAL_MS,
    CROWN_MULT: CROWN_MULT, CHEST_VALUE: CHEST_VALUE, STREAK_FROM: STREAK_FROM, STREAK_BONUS: STREAK_BONUS,
    CARD_EVERY: CARD_EVERY, MAX_CARDS: MAX_CARDS, MYSTERY_MIN: MYSTERY_MIN, MYSTERY_MAX: MYSTERY_MAX,
    MODES: MODES, MODE_IDS: MODE_IDS, CARDS: CARDS, CARD_IDS: CARD_IDS,
    TITLES: TITLES, COLORS: COLORS, CRESTS: CRESTS, PATTERNS: PATTERNS, RIMS: RIMS, titleFor: titleFor,
    ROOM_MAX: ROOM_MAX, DRAGON_BITE: DRAGON_BITE, DRAGON_SLAY: DRAGON_SLAY, STEAL: STEAL, ABILITY_EVERY: ABILITY_EVERY,
    MAPS: MAPS, MAP_IDS: MAP_IDS, HEROES: HEROES, HERO_IDS: HERO_IDS, abilityReady: abilityReady,
    EVENTS: EVENTS, EVENT_IDS: EVENT_IDS, eventFor: eventFor, pickEventDoors: pickEventDoors, blockedDoors: blockedDoors,
    hallUsed: hallUsed, isBlock: isBlock, bracket: bracket, nextBout: nextBout, champion: champion,
    makeTeams: makeTeams, teamScores: teamScores, CAMPAIGN: CAMPAIGN, CAST: CAST, GEAR: GEAR, GEAR_BY: GEAR_BY, GEAR_SLOTS: GEAR_SLOTS, GEAR_SETS: GEAR_SETS, GEAR_STAT: GEAR_STAT, MATS: MATS,
    GEAR_MAX_LV: GEAR_MAX_LV, CRAFT: CRAFT, SELL_GEMS: SELL_GEMS, RAR_RANK: RAR_RANK, gearVal: gearVal, gearUpCost: gearUpCost, gearBonus: gearBonus,
    bestGear: bestGear, gearDrop: gearDrop, floorMats: floorMats, canPrestige: canPrestige, PRESTIGE_GEMS: PRESTIGE_GEMS, SHADOW_CUT: SHADOW_CUT, VINE_CUT: VINE_CUT, CHAPTERS: CHAPTERS, storyEnding: storyEnding, bossPhase: bossPhase, climbStars: climbStars,
    SHOP: SHOP, shopItem: shopItem, matchPurse: matchPurse, friendCode: friendCode, normalizeFriendCode: normalizeFriendCode,
    DEEDS: DEEDS, QUESTS: QUESTS, dayKey: dayKey, questFor: questFor, dayGap: dayGap, questProgress: questProgress, roundDeeds: roundDeeds, matchDeeds: matchDeeds,
    BOT_LEVELS: BOT_LEVELS, BOT_LEVEL_IDS: BOT_LEVEL_IDS, RUSH_MULT: RUSH_MULT, worthRank: worthRank,
    sizeFor: sizeFor, gridOf: gridOf,
    generateBoard: generateBoard, generateHall: generateHall,
    freshUsed: freshUsed, isUsed: isUsed, activeTiles: activeTiles, markUsed: markUsed,
    minActive: minActive, needsNewBoard: needsNewBoard,
    pickSpecials: pickSpecials, pickCrown: pickCrown,
    cardList: cardList, cardString: cardString, nextCards: nextCards,
    doorValue: doorValue, shownValue: shownValue, tileValue: tileValue,
    sanitizeMove: sanitizeMove, resolveRound: resolveRound,
    checkWinner: checkWinner, tallyVotes: tallyVotes, botMove: botMove,
    generateRoomCode: generateRoomCode, normalizeRoomCode: normalizeRoomCode,
    PASS_TIERS: PASS_TIERS, TIER_XP: TIER_XP, seasonKey: seasonKey, seasonName: seasonName, matchXP: matchXP, tierOf: tierOf, passReward: passReward,
    HERO_XP: HERO_XP, heroLevel: heroLevel, heroNext: heroNext, HERO_LOOKS: HERO_LOOKS, heroLook: heroLook,
    CASTLE: CASTLE, CASTLE_COST: CASTLE_COST, castleCode: castleCode, castleFrom: castleFrom, castleLevel: castleLevel,
    TRAINING: TRAINING, TRAIN_GOLD: TRAIN_GOLD, TRAIN_BONUS: TRAIN_BONUS,
    FLAG_BONUS: FLAG_BONUS, FLAGS_TO_WIN: FLAGS_TO_WIN, HAZARDS: HAZARDS, HAZARD_IDS: HAZARD_IDS, BOMB_GAIN: BOMB_GAIN, BOMB_HURT: BOMB_HURT,
    RARITY: RARITY, rarityOf: rarityOf, GEMS_PER_LEVEL: GEMS_PER_LEVEL, GEMS_QUEST: GEMS_QUEST, dailyDeals: dailyDeals, dealPrice: dealPrice,
    MAGIC: MAGIC, MAGIC_IDS: MAGIC_IDS, MAGIC_LEVEL: MAGIC_LEVEL, magicOpen: magicOpen,
    HERO_STORY: HERO_STORY, HERO_ORDER: HERO_ORDER, hasPower: hasPower, nameIsRude: nameIsRude, cleanName: cleanName, HAGGLE: HAGGLE, PLUNDER: PLUNDER, HERO_EMOTE: HERO_EMOTE, TALENTS: TALENTS, ULT_CHARGE: ULT_CHARGE, ULT_LEVEL: ULT_LEVEL, CARD_UP: CARD_UP,
    CARD_LEVEL: CARD_LEVEL, HERO_LEVEL: HERO_LEVEL, cardsOpen: cardsOpen, heroOpen: heroOpen, levelRewards: levelRewards,
    KNIGHT_XP: KNIGHT_XP, knightLevel: knightLevel, levelXP: levelXP, MAX_LEVEL: MAX_LEVEL, migrateXP: migrateXP, oldKnightLevel: oldKnightLevel,
    gearUpPrice: gearUpPrice, gearMight: gearMight, floorMight: floorMight, CHAPTER_LEVEL: CHAPTER_LEVEL, climbHeadStart: climbHeadStart, SALVAGE: SALVAGE, craftMat: craftMat,
    PASS_BIG: PASS_BIG, PASS_BONUS_XP: PASS_BONUS_XP, passBonusChests: passBonusChests, PASS_QUESTS: PASS_QUESTS, weekKey: weekKey, passQuestsFor: passQuestsFor, MODE_LEVEL: MODE_LEVEL, modeOpen: modeOpen, modesAt: modesAt,
    UNLOCK_COST: UNLOCK_COST, unlockCost: unlockCost,
    placeFlags: placeFlags, flagWinner: flagWinner,
    ringOf: ringOf, royaleClosed: royaleClosed, spreadLava: spreadLava, moveGhost: moveGhost, HERO_SKINS: HERO_SKINS,
    RAID_BOSSES: RAID_BOSSES, SIEGE_CASTLE: SIEGE_CASTLE, KING_ESCORT: KING_ESCORT, KING_WINS: KING_WINS, kingStep: kingStep, raidHP: raidHP, raidWinner: raidWinner,
    WEATHER: WEATHER, WEATHER_IDS: WEATHER_IDS, SLIP_CHANCE: SLIP_CHANCE, gridNeighbors: gridNeighbors, fogDoors: fogDoors, slipClaim: slipClaim, stormShuffle: stormShuffle,
    tiedLeaders: tiedLeaders, duelHall: duelHall, duelWinner: duelWinner
  };
});
 