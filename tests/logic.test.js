const test = require('node:test');
const assert = require('node:assert');
const L = require('../game-logic.js');

const vals = Array.from({ length: 25 }, (_, i) => (i % 5) + 1); // 1..5 repeating
const normal = 'n'.repeat(25);
const rd = (extra) => Object.assign({ values: vals, kinds: normal, used: L.freshUsed(25), crown: null, chest: null }, extra);
const ids = ['a', 'b'];
const r2 = (moves, extra, opts) => L.resolveRound(rd(extra), ids, moves, opts);

test('halls: 25 doors for 2 players, 36 for 3-4, with mystery and one cursed', () => {
  const h2 = L.generateHall(2), h4 = L.generateHall(4);
  assert.equal(h2.values.length, 25); assert.equal(h2.kinds.length, 25);
  assert.equal(h4.values.length, 36);
  assert.equal(h2.kinds.split('').filter(k => k === 'c').length, 1);
  assert.equal(h2.kinds.split('').filter(k => k === 'm').length, 2);
  assert.equal(h4.kinds.split('').filter(k => k === 'm').length, 3);
  h4.values.forEach(v => assert.ok(v >= 1 && v <= 5));
});

test('safe claims score; trap costs the mode penalty and credits the trapper', () => {
  let r = r2({ a: { claim: 4, trap: 0 }, b: { claim: 2, trap: 1 } });
  assert.equal(r.perPlayer.a.delta, 5); assert.equal(r.perPlayer.b.delta, 3);
  r = r2({ a: { claim: 4, trap: 0 }, b: { claim: 2, trap: 4 } }, {}, { penalty: 6 });
  assert.equal(r.perPlayer.a.delta, -6); assert.equal(r.perPlayer.a.outcome, 'trapped');
  assert.equal(r.perPlayer.b.caught, 1); assert.deepEqual(r.perPlayer.a.trappedBy, ['b']);
});

test('same claim clashes for 0 even if trapped', () => {
  const r = r2({ a: { claim: 7, trap: 0 }, b: { claim: 7, trap: 1 } });
  assert.equal(r.perPlayer.a.outcome, 'clash'); assert.equal(r.perPlayer.b.delta, 0);
  assert.deepEqual(r.clashes, [7]);
  assert.deepEqual(r.fallen.sort((x, y) => x - y), [0, 1, 7]);
});

test('fallen doors cannot be claimed or trapped', () => {
  const used = L.markUsed(L.freshUsed(25), [4, 2]);
  const r = r2({ a: { claim: 4, trap: 2 }, b: { claim: 3, trap: 1 } }, { used });
  assert.equal(r.perPlayer.a.claim, null); assert.equal(r.perPlayer.a.trap, null);
  assert.equal(r.perPlayer.b.delta, 4);
});

test('crown doubles, chest pays 10, cursed pays negative, mystery rolls', () => {
  let r = r2({ a: { claim: 4 }, b: { claim: 3 } }, { crown: 4, chest: 3 });
  assert.equal(r.perPlayer.a.delta, 10); assert.ok(r.perPlayer.a.crown);
  assert.equal(r.perPlayer.b.delta, 10); assert.ok(r.perPlayer.b.chest);
  const kinds = 'c' + 'm' + 'n'.repeat(23);
  r = r2({ a: { claim: 0 }, b: { claim: 1 } }, { kinds }, { rng: () => 0.999, streaks: { a: 5 } });
  assert.equal(r.perPlayer.a.delta, -1); assert.equal(r.perPlayer.a.outcome, 'cursed'); assert.equal(r.perPlayer.a.streak, 0);
  assert.equal(r.perPlayer.b.roll, 8); assert.equal(r.perPlayer.b.delta, 8);
  r = r2({ b: { claim: 1 } }, { kinds }, { rng: () => 0 });
  assert.equal(r.perPlayer.b.delta, -2);
});

test('streak bonus from 3rd safe claim', () => {
  let r = r2({ a: { claim: 0 } }, {}, { streaks: { a: 2 } });
  assert.equal(r.perPlayer.a.delta, 2); assert.equal(r.perPlayer.a.streak, 3);
  r = r2({ a: { claim: 0 }, b: { trap: 0 } }, {}, { streaks: { a: 5 } });
  assert.equal(r.perPlayer.a.streak, 0);
});

test('cards: shield blocks traps, double trap sets two, only if owned', () => {
  let r = r2({ a: { claim: 4, card: 'shield' }, b: { trap: 4 } }, {}, { cards: { a: 'shield' } });
  assert.equal(r.perPlayer.a.delta, 5); assert.ok(r.perPlayer.a.shielded); assert.equal(r.perPlayer.b.caught, 0);
  r = r2({ a: { claim: 4, card: 'shield' }, b: { trap: 4 } }, {}, { cards: {} });
  assert.equal(r.perPlayer.a.delta, -3);
  r = r2({ a: { claim: 4 }, b: { trap: 1, trap2: 4, card: 'double' } }, {}, { cards: { b: 'scout,double' } });
  assert.equal(r.perPlayer.a.outcome, 'trapped');
  const next = L.nextCards({ a: 'shield', b: 'scout,double' }, r.perPlayer, ids, 2);
  assert.equal(next.a, 'shield'); assert.equal(next.b, 'scout');
  const dealt = L.nextCards({ a: 'shield' }, {}, ['a', 'b'], 4, () => 0);
  assert.equal(dealt.a, 'shield'); assert.equal(dealt.b, 'shield');
  const sp = {}; L.nextCards({ a: 'shield' }, { a: { card: 'shield' } }, ['a'], 1, null, null, null, sp);
  assert.ok(sp.a); assert.equal(L.nextCards({}, {}, ['a'], 4, () => 0, null, null, sp).a, null);
});

test('4 players: one trap can hit, three-way clash, double trappers', () => {
  const v = Array(36).fill(3);
  const R = { values: v, kinds: 'n'.repeat(36), used: L.freshUsed(36), crown: null, chest: null };
  const p = ['a', 'b', 'c', 'd'];
  const r = L.resolveRound(R, p, { a: { claim: 1, trap: 9 }, b: { claim: 9, trap: 2 }, c: { claim: 5, trap: 9 }, d: { claim: 5, trap: 1 } });
  assert.equal(r.perPlayer.a.outcome, 'trapped'); assert.deepEqual(r.perPlayer.a.trappedBy, ['d']);
  assert.equal(r.perPlayer.b.outcome, 'trapped'); assert.deepEqual(r.perPlayer.b.trappedBy, ['a', 'c']);
  assert.equal(r.perPlayer.c.outcome, 'clash'); assert.equal(r.perPlayer.d.outcome, 'clash');
  assert.equal(r.perPlayer.a.caught, 1); assert.equal(r.perPlayer.d.caught, 1);
});

test('winner, votes, board refresh, bot', () => {
  assert.equal(L.checkWinner({ a: 24, b: 10 }, 25), null);
  assert.equal(L.checkWinner({ a: 15, b: 10 }, 15), 'a');
  assert.equal(L.checkWinner({ a: 26, b: 28, c: 30 }, 25), 'c');
  assert.equal(L.checkWinner({ a: 27, b: 27 }, 25), null);
  assert.equal(L.tallyVotes({ a: 'quick', b: 'quick', c: 'bo3' }).mode, 'quick');
  const t = L.tallyVotes({ a: 'quick', b: 'sudden' });
  assert.deepEqual(t.tied, ['quick', 'sudden']);
  for (let k = 0; k < 30; k++) assert.ok(['quick', 'sudden'].includes(L.tallyVotes({ a: 'quick', b: 'sudden' }).mode));
  assert.ok(L.MODES[L.tallyVotes({}).mode]);
  let used = L.markUsed(L.freshUsed(25), Array.from({ length: 17 }, (_, i) => i));
  assert.equal(L.needsNewBoard(used, 2), false);
  used = L.markUsed(used, [17]);
  assert.equal(L.needsNewBoard(used, 2), true);
  const R = rd({ used: L.markUsed(L.freshUsed(25), [0, 1, 2]) });
  for (let k = 0; k < 50; k++) {
    const m = L.botMove(R, 'double,shield');
    assert.ok(m.claim >= 3 && m.trap >= 3 && m.claim !== m.trap);
    const s = L.sanitizeMove(m, R.used, 25, ['double', 'shield']);
    assert.equal(s.claim, m.claim);
  }
  assert.equal(L.titleFor(0), 'Squire'); assert.equal(L.titleFor(5), 'Baron'); assert.equal(L.titleFor(99), 'King');
});

test('room codes', () => {
  for (let k = 0; k < 100; k++) assert.match(L.generateRoomCode(), /^[A-HJ-NP-Z2-9]{4}$/);
  assert.equal(L.normalizeRoomCode(' ab-c1 9'), 'ABC1');
});

test('Gold Rush doubles a safe claim, not a trapped or cursed one', () => {
  let r = r2({ a: { claim: 4, card: 'rush' }, b: { claim: 2 } }, {}, { cards: { a: 'rush' } });
  assert.equal(r.perPlayer.a.delta, 10); assert.ok(r.perPlayer.a.rush);
  r = r2({ a: { claim: 4, card: 'rush' } }, {}, { cards: {} });        // not held: ignored
  assert.equal(r.perPlayer.a.delta, 5);
  r = r2({ a: { claim: 4, card: 'rush' }, b: { trap: 4 } }, {}, { cards: { a: 'rush' } });
  assert.equal(r.perPlayer.a.delta, -3);
  r = r2({ a: { claim: 0, card: 'rush' } }, { kinds: 'c' + 'n'.repeat(24) }, { cards: { a: 'rush' } });
  assert.equal(r.perPlayer.a.delta, -1);
  r = r2({ a: { claim: 4, card: 'rush' } }, { crown: 4 }, { cards: { a: 'rush' } });
  assert.equal(r.perPlayer.a.delta, 20);
});

test('bots at every level make legal moves', () => {
  const R = rd({ used: L.markUsed(L.freshUsed(25), [0, 1, 2]), crown: 9, chest: 14 });
  ['easy', 'normal', 'hard'].forEach(level => {
    for (let k = 0; k < 200; k++) {
      const m = L.botMove(R, 'double,shield,rush', null, { level, memory: { trapTop: k % 2, claimTop: (k % 3) / 2 } });
      assert.ok(m.claim >= 3 && m.claim !== m.trap, level);
      if (m.trap != null) assert.ok(m.trap >= 3);
      const s = L.sanitizeMove(m, R.used, 25, ['double', 'shield', 'rush']);
      assert.equal(s.claim, m.claim); assert.equal(s.trap, m.trap == null ? null : m.trap);
      if (m.card) assert.ok(['double', 'shield', 'rush'].includes(m.card));
    }
  });
  // Hard knights who see greedy rivals trap the richest doors.
  let topTraps = 0;
  for (let k = 0; k < 300; k++) {
    const m = L.botMove(R, '', null, { level: 'hard', memory: { claimTop: 1, trapTop: 0 } });
    if (L.worthRank(R, m.trap) < 4) topTraps++;
  }
  assert.ok(topTraps > 250, 'hard bot traps the richest doors: ' + topTraps);
});

test('deeds', () => {
  assert.deepEqual(L.roundDeeds({ outcome: 'claim', chest: true, delta: 20, streak: 5, caught: 2 }).sort(),
    ['chest', 'haul', 'multi', 'streak']);
  assert.deepEqual(L.roundDeeds({ outcome: 'trapped', delta: -3, caught: 0 }), []);
  const d = L.matchDeeds({ won: true, mode: 'quick', rounds: 6, players: 4, hardBot: true, humans: 1, solo: true, hit: 0, cursed: 0, worstGap: -11, series: false, games: 3 });
  assert.deepEqual(d.sort(), ['comeback', 'flawless', 'melee', 'slayer', 'swift', 'win']);
  assert.deepEqual(L.matchDeeds({ won: false, humans: 2, solo: false, games: 25 }).sort(), ['friends', 'veteran']);
  assert.equal(new Set(L.DEEDS.map(x => x.id)).size, L.DEEDS.length);
});

test('Chaos Hall and Marathon modes', () => {
  const h = L.generateHall(2, null, L.MODES.chaos.mysteries);
  assert.equal(h.kinds.split('').filter(k => k === 'm').length, 8);
  for (let k = 0; k < 20; k++) assert.ok(L.pickSpecials(L.freshUsed(25), h.kinds, null, L.MODES.chaos.chest).chest !== null);
  const c = L.nextCards({}, {}, ['a'], 4, () => 0);
  assert.ok(c.a); assert.equal(L.nextCards({}, {}, ['a'], 2).a, null);
  assert.ok(L.MODE_IDS.length >= 7); L.MODE_IDS.forEach(id => assert.ok(L.MODES[id].target));
});

test('daily quests and streaks', () => {
  assert.equal(L.questFor('2026-12-03').id, L.questFor('2026-12-03').id);
  assert.equal(L.dayGap('2026-12-31', '2027-01-01'), 1);
  const day = '2026-12-03', q = L.questFor(day);
  let r = L.questProgress(null, day, null);
  assert.equal(r.q.have, 0); assert.equal(r.q.done, false);
  const add = {}; add[q.stat] = q.need;
  r = L.questProgress(r.q, day, add);
  assert.ok(r.just && r.q.done); assert.equal(r.q.streak, 1);
  r = L.questProgress(r.q, day, add); assert.equal(r.just, false);
  const d2 = '2026-12-04', add2 = {}; add2[L.questFor(d2).stat] = 999;
  r = L.questProgress(r.q, d2, add2); assert.equal(r.q.streak, 2);
  const d4 = '2026-12-06', add4 = {}; add4[L.questFor(d4).stat] = 999;
  r = L.questProgress(r.q, d4, add4); assert.equal(r.q.streak, 1, 'missed a day resets');
});

test('maps: walls and water are never doors', () => {
  L.MAP_IDS.forEach(id => {
    const h = L.generateHall(2, null, 3, id);
    const map = L.MAPS[id];
    assert.equal(h.values.length, map.grid ? map.grid * map.grid : 25);
    const used = L.hallUsed(h.kinds);
    map.walls.concat(map.water).forEach(k => { assert.ok(L.isUsed(used, k)); assert.ok(L.isBlock(h.kinds, k)); });
    assert.equal(h.kinds.split('').filter(k => k === 'c').length, 1);
    for (let k = 0; k < 30; k++) {
      const m = L.botMove({ values: h.values, kinds: h.kinds, used, crown: null, chest: null }, '', null, { level: 'hard' });
      assert.ok(!L.isUsed(used, m.claim));
    }
  });
  assert.ok(L.generateHall(2, null, 2, 'hall', 1).values.every(v => v >= 2 && v <= 6), 'gold moon +1');
});

test('dragon bites claims and pays its slayers; ice blocks doors', () => {
  let r = r2({ a: { claim: 4, trap: 9 }, b: { claim: 2, trap: 6 } }, { dragon: 9 });
  assert.equal(r.perPlayer.a.delta, 5 + 3); assert.equal(r.perPlayer.a.slay, 3);
  r = r2({ a: { claim: 9 }, b: { claim: 2 } }, { dragon: 9 });
  assert.equal(r.perPlayer.a.outcome, 'dragon'); assert.equal(r.perPlayer.a.delta, -5);
  r = r2({ a: { claim: 4, trap: 3 }, b: { claim: 3 } }, { ice: [4] });
  assert.equal(r.perPlayer.a.claim, null); assert.equal(r.perPlayer.b.outcome, 'trapped');
  const ev = L.pickEventDoors('frost', L.freshUsed(25), normal, { crown: 0, chest: 1 });
  assert.equal(ev.ice.length, 2); assert.ok(!ev.ice.includes(0) && !ev.ice.includes(1));
  assert.ok(L.EVENTS[L.eventFor(new Date(2026, 11, 3))]);
});

test('heroes: thief steals, mage freezes, cooldowns hold', () => {
  const heroes = { a: 'thief', b: 'mage' };
  let r = r2({ a: { claim: 4, ab: 'steal' }, b: { claim: 2 } }, { n: 1 }, { heroes, scores: { a: 0, b: 10 } });
  assert.equal(r.perPlayer.a.stole, 3); assert.equal(r.perPlayer.a.delta, 8); assert.equal(r.perPlayer.b.delta, 0);
  r = r2({ a: { claim: 4, ab: 'steal' }, b: { claim: 2 } }, { n: 3 }, { heroes, scores: { a: 0, b: 10 }, abil: { a: 1 } });
  assert.equal(r.perPlayer.a.stole, 0, 'cooldown');
  r = r2({ a: { claim: 4, ab: 'steal' }, b: { claim: 2 } }, { n: 1 }, { heroes: { a: 'knight' }, scores: { b: 10 } });
  assert.equal(r.perPlayer.a.stole, 0, 'only thieves steal');
  r = r2({ a: { claim: 4 }, b: { claim: 2 } }, { n: 2, frozen: { i: 4, by: 'b' } }, { heroes });
  assert.equal(r.perPlayer.a.claim, null); assert.equal(r.perPlayer.b.ab, 'freeze'); assert.equal(r.frozen, 4);
  r = r2({ a: { claim: 4 }, b: { claim: 2 } }, { n: 2, frozen: { i: 4, by: 'a' } }, { heroes });
  assert.equal(r.perPlayer.a.claim, 4, 'a thief cannot freeze');
});

test('tournament bracket', () => {
  const s = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  assert.deepEqual(L.nextBout(s, []).a + L.nextBout(s, []).b, 'ab');
  assert.deepEqual([L.nextBout(s, ['a']).a, L.nextBout(s, ['a']).b], ['c', 'd']);
  assert.deepEqual([L.nextBout(s, ['a', 'c', 'e', 'g']).a, L.nextBout(s, ['a', 'c', 'e', 'g']).b], ['a', 'c']);
  assert.equal(L.nextBout(s, ['a', 'c', 'e', 'g', 'a', 'e', 'e']), null);
  assert.equal(L.champion(s, ['a', 'c', 'e', 'g', 'a', 'e', 'e']), 'e');
  assert.equal(L.bracket(['a', 'b', 'c', 'd'], []).length, 2);
});

test('7.1 heroes: archer claims a second door, alchemist turns a trap into gold', () => {
  const ar = r2({ a: { claim: 0, ab: 'arrow', claim2: 4 }, b: { claim: 10, trap: 7 } }, {}, { heroes: { a: 'archer' } });
  assert.equal(ar.perPlayer.a.claim2, 4); assert.equal(ar.perPlayer.a.delta, 1 + 5);
  assert.ok(ar.fallen.includes(4));
  const hit = r2({ a: { claim: 0, ab: 'arrow', claim2: 4 }, b: { claim: 10, trap: 4 } }, {}, { heroes: { a: 'archer' } });
  assert.equal(hit.perPlayer.a.delta, 1 - 3); assert.equal(hit.perPlayer.b.caught, 1);
  const al = r2({ a: { claim: 4, ab: 'transmute' }, b: { claim: 10, trap: 4 } }, {}, { heroes: { a: 'alchemist' } });
  assert.equal(al.perPlayer.a.delta, 5); assert.equal(al.perPlayer.a.transmuted, 5);
  const idle = r2({ a: { claim: 4, ab: 'transmute' }, b: { claim: 10 } }, {}, { heroes: { a: 'alchemist' } });
  assert.equal(idle.perPlayer.a.ab, null, 'transmute is not spent when no trap fires');
});

test('7.1 hazards: bomb, ghost; flags; royale rings', () => {
  const bo = r2({ a: { claim: 12 }, b: { claim: 13 } }, { bomb: 12 });
  assert.equal(bo.perPlayer.a.delta, 3 + 3); assert.equal(bo.perPlayer.b.delta, 4 - 2);
  [7, 11, 13, 17].forEach(i => assert.ok(bo.fallen.includes(i)));
  const gh = r2({ a: { claim: 12 }, b: { claim: 3 } }, { ghost: 12 });
  assert.equal(gh.perPlayer.a.delta, 0); assert.ok(gh.perPlayer.a.haunted);
  const fl = r2({ a: { claim: 3 }, b: { claim: 9 } }, { flags: { a: 9, b: 3 } });
  assert.equal(fl.perPlayer.a.flag, 'b'); assert.equal(fl.perPlayer.a.delta, 4 + L.FLAG_BONUS);
  assert.equal(L.flagWinner({ a: 2, b: 1 }, {}), 'a'); assert.equal(L.flagWinner({ a: 1 }, {}), null);
  assert.deepEqual(L.royaleClosed(3, 25), []); assert.equal(L.royaleClosed(4, 25).length, 16);
  const lava = L.spreadLava([12], L.freshUsed(25), 25);
  assert.equal(lava.length, 2); assert.ok(L.gridNeighbors(12, 25).includes(lava[1]));
  const lv = r2({ a: { claim: 12 }, b: { claim: 3 } }, { lava: [12] });
  assert.equal(lv.perPlayer.a.claim, null, 'lava doors cannot be claimed');
  assert.ok(L.MODE_IDS.length >= 12); assert.ok(L.HERO_IDS.length >= 5);
});

test('8.1 magic doors, levels, gems and daily deals', () => {
  const w = r2({ a: { claim: 3 }, b: { claim: 0, trap: 3 } }, { magic: { 3: 'ward' } });
  assert.ok(w.perPlayer.a.warded); assert.equal(w.perPlayer.a.delta, 4);
  const ch = r2({ a: { claim: 3 }, b: { claim: 0 } }, { magic: { 3: 'chain', 8: 'chain' }, chainPair: [3, 8] });
  assert.equal(ch.perPlayer.a.delta, 4 + 4); assert.ok(ch.fallen.includes(8));
  const sw = r2({ a: { claim: 3 }, b: { claim: 0 } }, { magic: { 3: 'swap' } }, { scores: { a: 1, b: 9 } });
  assert.equal(sw.perPlayer.a.swapWith, 'b');
  const tp = r2({ a: { claim: 3 }, b: { claim: 0 } }, { magic: { 3: 'tele' } });
  assert.ok(typeof tp.perPlayer.a.tele === 'number' && tp.fallen.includes(tp.perPlayer.a.tele));
  assert.deepEqual(L.levelRewards(4).magic, ['ward']);
  assert.ok(L.MODES.classic.noPowers);
  assert.deepEqual(L.cardsOpen(1), []); assert.deepEqual(L.cardsOpen(4), ['shield', 'scout']);
  const deals = L.dailyDeals(new Date(2026, 11, 4));
  assert.equal(deals.length, 4); assert.deepEqual(deals, L.dailyDeals(new Date(2026, 11, 4)));
  assert.equal(L.dealPrice({ gems: 100 }, 0.3).gems, 70);
  assert.equal(L.rarityOf(L.shopItem('dance', 'phoenix')), 'legendary');
});

test('8.2 new heroes, ultimate, card upgrades, modes, chapter 2', () => {
  const dr = r2({ a: { claim: 0, trap: 3, ab: 'drain' }, b: { claim: 3 } }, {}, { heroes: { a: 'necro' } });
  assert.equal(dr.perPlayer.a.drained, 3); assert.equal(dr.perPlayer.a.delta, 1 + 3);
  const ag = r2({ a: { claim: 3, ab: 'aegis' }, b: { claim: 0, trap: 3 } }, {}, { heroes: { a: 'paladin' } });
  assert.ok(ag.perPlayer.a.shielded); assert.equal(ag.perPlayer.a.delta, 4);
  const ul = r2({ a: { claim: 3 }, b: { claim: 0 } }, {}, { ult: { a: 1 } });
  assert.equal(ul.perPlayer.a.delta, 12);
  const sw = r2({ a: { claim: 3 }, b: { claim: 0 } }, { n: 4 }, { heroes: { a: 'thief' }, abil: { a: 1 }, every: { a: 3 } });
  assert.ok(sw);
  assert.ok(L.abilityReady(undefined, 4)); assert.ok(!L.abilityReady(1, 40));
  const rp = r2({ a: { claim: 3, card: 'rush' }, b: { claim: 0 } }, {}, { cards: { a: 'rush' }, cardUp: { a: 'rush' } });
  assert.equal(rp.perPlayer.a.delta, 12);
  assert.equal(L.MODE_IDS.length, 19); assert.ok(L.MODES.hardcore.hardcore && L.MODES.arena.arena);
  assert.equal(L.CAMPAIGN.length, 23); assert.equal(L.CAMPAIGN[22].chapter, 4); assert.equal(L.storyEnding({ a: "mercy", b: "mercy", c: "iron" }), "mercy"); assert.equal(L.storyEnding({ a: "iron", b: "iron", c: "mercy" }), "iron"); assert.equal(L.CAMPAIGN[12].chapter, 2); assert.equal(L.CAMPAIGN[17].chapter, 3);
  L.CAMPAIGN.forEach(function (f) { assert.ok(f.intro && f.intro.length && f.outro && f.outro.length, "story for floor " + f.id); f.intro.concat(f.outro).forEach(function (l) { assert.ok(l[0] === "you" || l[0] === "choice" || l[0] === "ending" || l[0] === "boss" || (l[0] === "boss2" && f.boss.length > 1) || L.CAST[l[0]], "speaker " + l[0]); }); });
  assert.equal(L.HERO_IDS.length, 15); L.HERO_IDS.forEach(id => assert.ok(L.HERO_STORY[id] && L.HERO_EMOTE[id]));
});

test('8.6 Druid, Assassin, Engineer and prestige', () => {
  const rd = { n: 5, values: [1, 2, 3, 4, 5, 6, 7, 8, 9], kinds: 'nnnnnnnnn', used: '000000000' };
  const heroes = { d: 'druid', a: 'assassin', e: 'engineer', x: 'knight' };
  // vines: x claims 1 (next to the druid's 0) and pays 2
  let out = L.resolveRound(rd, ['d', 'x'], { d: { claim: 0, ab: 'vines' }, x: { claim: 1 } }, { heroes });
  assert.equal(out.perPlayer.d.vines, 2); assert.equal(out.perPlayer.x.delta, 2 - 2); assert.equal(out.perPlayer.d.delta, 1 + 2);
  // shadow: the caught rival loses 2 more
  out = L.resolveRound(rd, ['a', 'x'], { a: { claim: 8, trap: 4, ab: 'shadow' }, x: { claim: 4 } }, { heroes, penalty: 3 });
  assert.equal(out.perPlayer.x.delta, -5); assert.equal(out.perPlayer.a.shadowed, 2);
  // turret: trapping 4 also covers a neighbour
  out = L.resolveRound(rd, ['e', 'x'], { e: { claim: 8, trap: 4, ab: 'turret' }, x: { claim: 1 } }, { heroes, penalty: 3 });
  assert.equal(out.perPlayer.e.turret, 1); assert.equal(out.perPlayer.x.outcome, 'trapped');
  // unused powers aren't spent
  out = L.resolveRound(rd, ['d', 'x'], { d: { claim: 0, ab: 'vines' }, x: { claim: 8 } }, { heroes });
  assert.equal(out.perPlayer.d.ab, null);
  assert.ok(L.canPrestige(L.HERO_XP[L.HERO_XP.length - 1])); assert.ok(!L.canPrestige(0));
  ['druid', 'assassin', 'engineer'].forEach(h => assert.ok(L.HERO_STORY[h] && L.HERO_EMOTE[h] && L.HERO_LEVEL[h]));
});

test('8.7 gear: bonuses, sets, auto-equip, upgrades, drops, materials', () => {
  assert.equal(L.GEAR.length, 15);
  const b = L.gearBonus({ helm: 'sq-helm', armor: 'sq-armor', ring: 'sq-ring' }, {});
  assert.equal(b.set, 'squire'); assert.equal(b.gold, 3 + 2 + 5); assert.equal(b.xp, 3);
  assert.equal(L.gearVal('dr-helm', 1), 15); assert.equal(L.gearVal('dr-helm', 3), 21);
  assert.equal(L.gearUpCost('sq-helm', 1), 5); assert.equal(L.gearUpCost('dr-helm', 2), 50);
  // auto-equip picks the full Coral set over mixed pieces
  const eq = L.bestGear({ 'co-helm': 1, 'co-armor': 1, 'co-ring': 1, 'rg-armor': 1, 'sq-helm': 2 }, {});
  assert.deepEqual(eq, { helm: 'co-helm', armor: 'co-armor', ring: 'co-ring' });
  let n = 0; const rng = () => { n = (n * 9301 + 49297) % 233280; return n / 233280; };
  let drops = 0; for (let i = 0; i < 400; i++) if (L.gearDrop(rng)) drops++;
  assert.ok(drops > 60 && drops < 160, 'about 1 in 4 wins drops gear: ' + drops);
  assert.deepEqual(L.floorMats(L.CAMPAIGN[12]), { mat: 'coral', n: 2 });
  assert.equal(L.floorMats(L.CAMPAIGN[0]), null);
  assert.deepEqual(L.floorMats(L.CAMPAIGN[22]), { mat: 'scale', n: 2 });
});

test('8.8 modes: fog of war, escort the king, siege', () => {
  assert.ok(L.MODES.fog.fog && L.MODES.escort.escort && L.MODES.siege.raid && L.MODES.siege.siege);
  assert.equal(L.MODE_IDS.length, 19);
  const rd = { n: 1, values: [1, 2, 3, 4, 5, 6, 7, 8, 9], kinds: 'nnnnnnnnn', used: '000000000', king: 4 };
  const out = L.resolveRound(rd, ['a', 'b'], { a: { claim: 4 }, b: { claim: 0 } }, {});
  assert.equal(out.perPlayer.a.escort, L.KING_ESCORT); assert.equal(out.perPlayer.a.delta, 5 + L.KING_ESCORT);
  const next = L.kingStep(4, '000000000', 9, [], () => 0);
  assert.ok([1, 7, 3, 5].indexOf(next) !== -1, 'the King walks to a neighbour');
});

test('8.10 arcade: treasure hunt, dragon hoard, memory duel rules', () => {
  const A = require('../arcade.js');
  assert.deepEqual(Object.keys(A.GAMES), ['hunt', 'hoard', 'memory']);
  assert.equal(A.clue(12, 12), 'chest'); assert.equal(A.clue(11, 12), 'hot'); assert.equal(A.clue(6, 12), 'warm'); assert.equal(A.clue(0, 12), 'cold');
  // clues narrow the field: hot at the centre leaves only its 4 neighbours
  assert.deepEqual(A.huntCandidates({ 12: 'hot' }), [7, 11, 13, 17]);
  let n = 3; const rng = () => { n = (n * 9301 + 49297) % 233280; return n / 233280; };
  assert.ok([7, 11, 13, 17].indexOf(A.huntBot({ 12: 'hot' }, 1, rng)) !== -1, 'a smart bot digs a possible door');
  const row = A.hoardRow(rng);
  assert.equal(row.length, 9); assert.equal(row.filter(v => v === 0).length, 2);
  assert.ok(row.every(v => v >= 0 && v <= 5));
  assert.equal(A.hoardBotBanks(5, 1, 26, 0), true, 'banks when the pile wins');
  assert.equal(A.hoardBotBanks(3, 1, 0, 0), false);
  assert.equal(A.hoardBotBanks(9, 3, 0, 20), false, 'braver when far behind');
  assert.equal(A.hoardBotBanks(5, 2, 0, 0, 'easy'), true, 'easy bot banks early');
  assert.equal(A.hoardBotBanks(5, 2, 0, 0, 'hard'), false, 'hard bot pushes on');
  assert.ok(A.DIFFS.easy.smart < A.DIFFS.normal.smart && A.DIFFS.normal.smart < A.DIFFS.hard.smart, 'difficulty ladder');
  assert.ok(A.DIFFS.hard.pay > 1 && A.DIFFS.easy.pay < 1, 'harder pays more');
  const deck = A.memDeck(rng);
  assert.equal(deck.length, 16);
  const counts = {}; deck.forEach(c => counts[c] = (counts[c] || 0) + 1);
  assert.ok(Object.values(counts).every(c => c === 2));
  // knows a pair: plays it
  const a = 0, b = deck.indexOf(deck[0], 1);
  const seen = {}; seen[a] = 1; seen[b] = 1;
  assert.deepEqual(A.memBot(deck, {}, seen, rng).sort((x, y) => x - y), [a, b].sort((x, y) => x - y));
});

test('8.11 tips, coach and next unlock', () => {
  assert.ok(L.TIPS.length >= 10);
  assert.equal(L.tipFor(L.TIPS.length), L.TIPS[0]);
  assert.equal(L.coachHint({ hit: 4 }, 8, false).k, 'hit');
  assert.equal(L.coachHint({ clash: 3, sprung: 1 }, 8, false).k, 'clash');
  assert.equal(L.coachHint({ sprung: 0 }, 6, false).k, 'trap');
  assert.equal(L.coachHint({ sprung: 2, treasure: 1 }, 6, true).k, 'won');
  const nu = L.nextUnlock(4);
  assert.equal(nu.lv, 5); assert.ok(nu.modes.indexOf('sudden') !== -1); assert.ok(nu.heroes.indexOf('mage') !== -1);
  assert.equal(L.nextUnlock(28), null);
});

test('8.14 extras: low tide, pity drops, daily bonus, drills, ladder, prestige titles, roadmap, bestiary', () => {
  assert.ok(L.MODES.turns.turns && L.MODES.reverse.reverse);
  assert.equal(L.reverseDelta({ outcome: 'claim', delta: 4 }), 4);
  assert.equal(L.reverseDelta({ outcome: 'clash', delta: 0 }), 0);
  assert.equal(L.reverseDelta({ outcome: 'trapped', delta: -3 }), L.REVERSE_TRAP);
  assert.equal(L.reverseDelta({ outcome: 'none', delta: 0 }), L.REVERSE_SKIP);
  assert.equal(L.reverseWinner({ a: 5, b: 9 }, 7, 8), null);
  assert.equal(L.reverseWinner({ a: 5, b: 9 }, 8, 8), 'a');
  assert.equal(L.reverseWinner({ a: 5, b: 5 }, 8, 8), null, 'a tie plays on');
  assert.equal(L.gearDropPity(3), null);
  assert.equal(L.GEAR_BY[L.gearDropPity(9)].set, 'coral');
  assert.equal(L.dailyBonus(0, 40), 20); assert.equal(L.dailyBonus(90, 40), 5); assert.equal(L.dailyBonus(150, 40), 0);
  assert.ok(L.drillDone('traps', { sprung: 3 }, false, 9));
  assert.ok(!L.drillDone('safe', { hit: 1 }, true, 9));
  assert.ok(L.drillDone('sprint', {}, true, 7));
  assert.equal(L.ladderStep('easy', 3), 'normal'); assert.equal(L.ladderStep('easy', 2), null); assert.equal(L.ladderStep('hard', 9), null);
  assert.equal(L.prestigeTitle(0), null); assert.equal(L.prestigeTitle(3), 'Elite'); assert.equal(L.prestigeTitle(20), 'Legend');
  const rm = L.roadmap(); assert.equal(rm[0].lv, 1); assert.ok(rm.some(r => r.heroes.indexOf('engineer') !== -1));
  const bs = L.bestiary(); assert.ok(bs.length >= 20); assert.ok(bs.some(b => b.name === 'The Dragon Lord'));
  const secret = L.matchDeeds({ won: true, mode: 'reverse', score: 8, clash: 3, hour: 2, margin: 1 });
  ['lowtide', 'clashy', 'owl'].forEach(d => assert.ok(secret.indexOf(d) !== -1, d));
});

test('8.15 gold checks fix impossible saves', () => {
  const p = { purse: -40, gems: 1e9, xp: 12.5, games: 2, wins: 5 };
  const f = L.sanitizeProfile(p);
  assert.equal(p.purse, 0); assert.equal(p.gems, 100000); assert.equal(p.xp, 12); assert.equal(p.games, 5);
  assert.ok(f.indexOf('purse') !== -1 && f.indexOf('games') !== -1);
  assert.deepEqual(L.sanitizeProfile({ purse: 10, gems: 2, xp: 50, games: 3, wins: 1 }), []);
});

test('8.16 story world: profiles, tales, Ember quest, village requests', () => {
  Object.keys(L.PROFILES).forEach(k => assert.ok(L.CAST[k], k));
  assert.equal(L.TALES.filter(t => t.who === 'wren').length, 3);
  assert.equal(L.TALES.filter(t => t.who === 'morvane').length, 3);
  L.TALES.forEach(t => t.lines.forEach(l => assert.ok(l[0] === 'choice' || L.CAST[l[0]] || l[0] === 'you', t.id + ' speaker ' + l[0])));
  assert.equal(L.EMBER_QUEST.length + 1, L.EMBER_STAGES.length);
  const day = L.requestsFor('2026-12-04');
  assert.equal(day.length, 3); assert.equal(new Set(day.map(r => r.id)).size, 3);
  assert.deepEqual(L.requestsFor('2026-12-04'), day, 'same requests for everyone that day');
});

test('8.17 kingdom: seasons, ticking, taxes, raids, council', () => {
  assert.equal(L.seasonOf(11).id, 'winter'); assert.equal(L.seasonOf(6).id, 'summer'); assert.equal(L.seasonOf(3).id, 'spring'); assert.equal(L.seasonOf(9).id, 'autumn');
  const r = L.realmNew(0);
  L.realmTick(r, 10 * 3600000, 6, 'x');
  assert.ok(r.taxes > 0 && r.food >= 0 && r.happy < 60, 'taxes grow; unfed villagers get a bit sadder');
  const r2 = L.realmNew(0); L.realmTick(r2, 200 * 3600000, 6, 'x');
  assert.ok(r2.t === 200 * 3600000 && r2.taxes <= 600, 'at most a day of catch-up');
  const g = L.collectTaxes(r, () => 0.99); assert.ok(g.gold > 0 && g.lost === 0 && r.taxes === 0);
  r.taxes = 100; const raid = L.collectTaxes(r, () => 0); assert.equal(raid.lost, 30);
  assert.ok(L.realmCost('farm', 0) < L.realmCost('farm', 3));
  assert.equal(L.councilVote(100, 'festival', () => 0).pass, true);
  assert.equal(L.councilVote(0, 'iron', () => 0.99).pass, false);
  const ev = L.councilFor('2026-12-04'); assert.deepEqual(L.councilFor('2026-12-04'), ev);
  const r3 = L.realmNew(0); assert.equal(L.councilApply(r3, { gold: -20, food: 25 }), -20); assert.equal(r3.food, 45);
});

test('8.18 online arcade: shared-state moves only for the player whose turn it is', () => {
  const A = require('../arcade.js');
  const h = A.onNew('hunt', () => 0.5, 0);
  assert.equal(A.onMove('hunt', h, 1, { i: 0 }), null, 'not your turn');
  const h1 = A.onMove('hunt', h, 0, { i: h.chest === 0 ? 1 : 0 });
  assert.equal(h1.turn, 1); assert.equal(A.onMove('hunt', h1, 1, { i: h.chest }).win, 1);
  const m = A.onNew('memory', Math.random, 1); const p = m.deck.indexOf(m.deck[0], 1);
  const m2 = A.onMove('memory', A.onMove('memory', m, 1, { i: 0 }), 1, { i: p });
  assert.deepEqual(m2.sc, [0, 1]); assert.equal(m2.turn, 1, 'a pair goes again');
  const d = A.onNew('hoard', Math.random, 0), z = d.row.indexOf(0);
  const d2 = A.onMove('hoard', d, 0, { i: z });
  assert.equal(d2.bust, 1); assert.equal(d2.turn, 1);
  assert.equal(A.onMove('hoard', d2, 1, { i: 0 }), null, 'new doors first');
  assert.equal(A.onMove('hoard', d2, 1, { next: 1 }).bust, 0);
  const g = d.row.findIndex(v => v > 0), d3 = A.onMove('hoard', A.onMove('hoard', d, 0, { i: g }), 0, { bank: 1 });
  assert.equal(d3.sc[0], d.row[g]); assert.equal(d3.turn, 1);
});

test('8.20 one power per match, longer levels, gear might, season pass', () => {
  assert.ok(L.abilityReady(undefined)); assert.ok(!L.abilityReady(3));
  assert.equal(L.knightLevel(0), 1); assert.equal(L.knightLevel(59), 1); assert.equal(L.knightLevel(60), 2);
  assert.equal(L.knightLevel(L.levelXP(25)), 25); assert.equal(L.knightLevel(L.levelXP(25) - 1), 24);
  assert.ok(L.levelXP(11) - L.levelXP(10) === 300 && L.levelXP(12) - L.levelXP(11) === 340);
  // Old saves keep their level.
  [0, 30, 320, 820, 2000].forEach(xp => assert.ok(L.knightLevel(L.migrateXP(xp)) >= L.oldKnightLevel(xp)));
  assert.equal(L.gearMight({}, {}), 0);
  assert.equal(L.gearMight({ helm: 'sq-helm', armor: 'sq-armor', ring: 'sq-ring' }, {}), 20);
  assert.equal(L.gearMight({ helm: 'dr-helm' }, { 'dr-helm': 3 }), 29);
  assert.equal(L.floorMight(0), 0); assert.ok(L.floorMight(22) > 60);
  assert.equal(L.climbHeadStart(30, 20), 0); assert.equal(L.climbHeadStart(0, 40), 12); assert.equal(L.climbHeadStart(10, 14), 2);
  const up = L.gearUpPrice('sq-helm', 1); assert.ok(up.gold > 0 && up.shard > 0);
  assert.equal(L.craftMat('squire'), 'shard'); assert.equal(L.craftMat('dragon'), 'scale');
  for (let t = 1; t <= L.PASS_TIERS; t++) { const rw = L.passReward(t); assert.ok(rw.gold || rw.gems || rw.cosmetic, 'tier ' + t); }
  Object.keys(L.PASS_BIG).forEach(t => { const c = L.PASS_BIG[t]; assert.ok(L.shopItem(c.kind, c.id).pass); });
  assert.equal(L.passBonusChests(3000), 0); assert.equal(L.passBonusChests(3300), 2);
  assert.equal(L.passQuestsFor('2026-w1130').length, 3); assert.equal(L.weekKey(new Date(2026, 11, 4)), L.weekKey(new Date(2026, 11, 1)));
  const sp = {}; L.nextCards({ a: 'shield' }, { a: { card: 'shield' } }, ['a'], 4, () => 0, null, null, sp);
  assert.equal(L.nextCards({}, {}, ['a'], 8, () => 0, null, null, sp).a, null);
});

test('8.21 new heroes: squire, bard, merchant, warden, pirate', () => {
  assert.ok(!L.hasPower('squire') && L.hasPower('bard') && L.heroOpen('squire', 1));
  assert.equal(L.HERO_ORDER.length, L.HERO_IDS.length);
  // Lullaby: b's trap falls asleep, a's claim is safe
  const lu = r2({ a: { claim: 3, ab: 'lullaby' }, b: { claim: 0, trap: 3 } }, {}, { heroes: { a: 'bard' } });
  assert.equal(lu.perPlayer.a.outcome, 'claim'); assert.ok(lu.perPlayer.a.lullaby);
  // Haggle: +5 on a safe claim
  const hg = r2({ a: { claim: 3, ab: 'haggle' }, b: { claim: 0 } }, {}, { heroes: { a: 'merchant' } });
  const plain = r2({ a: { claim: 3 }, b: { claim: 0 } }, {});
  assert.equal(hg.perPlayer.a.delta, plain.perPlayer.a.delta + L.HAGGLE);
  // Mirror Shield: the trapper pays instead
  const mr = r2({ a: { claim: 3, ab: 'reflect' }, b: { claim: 0, trap: 3 } }, {}, { heroes: { a: 'warden' } });
  assert.ok(mr.perPlayer.a.delta > 0); assert.ok(mr.perPlayer.b.mirrored > 0); assert.equal(mr.perPlayer.a.ab, 'reflect');
  // Plunder: takes 2 from each rival who has gold
  const pl = r2({ a: { claim: 3, ab: 'plunder' }, b: { claim: 0 } }, {}, { heroes: { a: 'pirate' }, scores: { a: 0, b: 10 } });
  assert.equal(pl.perPlayer.a.plundered, L.PLUNDER);
  // squire has no power: an ab is ignored
  const sq = r2({ a: { claim: 3, ab: 'steal' }, b: { claim: 0 } }, {}, { heroes: { a: 'squire' } });
  assert.equal(sq.perPlayer.a.ab, null);
});

test('8.21 safe names', () => {
  assert.equal(L.cleanName('Gaheris'), 'Gaheris');
  assert.equal(L.cleanName('Dickens'), 'Dickens');
  assert.equal(L.cleanName('Therapist'), 'Therapist');
  assert.equal(L.cleanName('Sh1t Lord'), 'Knight');
  assert.equal(L.nameIsRude('d i c k'), true, 'spaced-out words are caught');
});
