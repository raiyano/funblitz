// Browser test for 7.1 (local mode): new modes, hazards, Archer, hero skins, friends leaderboard.
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium, devices } = pw;
const assert = require('assert');
const SHOTS = process.argv[2] || require('path').join(__dirname, 'shots');
require('fs').mkdirSync(SHOTS, { recursive: true });
const BASE = 'http://127.0.0.1:8766/?local=1&all=1';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const watch = (n, p) => {
    p.on('pageerror', e => errors.push(n + ': ' + e.message));
    p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|firebase|Failed to load/i.test(m.text())) errors.push(n + ' console: ' + m.text()); });
  };
  const shot = (p, name) => p.screenshot({ path: SHOTS + '/' + name + '.png' });
  const room = p => p.evaluate(() => window.__tb.room);
  const unlocked = p => p.waitForFunction(() => !document.getElementById('board').classList.contains('locked'), null, { timeout: 30000 });
  const setPath = (p, path, v) => p.evaluate(([path, v]) => window.__tb.net.set('rooms/' + window.__tb.room.code + '/' + path.replace('$me', window.__tb.myId), v), [path, v]);

  const c = await browser.newContext({ ...devices['iPhone SE'] }); await c.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  const S = await c.newPage(); watch('S', S);
  await S.goto(BASE);
  await S.fill('#input-name', 'Tristan');
  await S.evaluate(() => { const p = window.__tb.profile; p.purse = 500; p.tutDone = true; });
  // Google sign-in is hidden in local test mode
  assert.ok(await S.locator('#set-google').isHidden());
  // ---- hero skins in the shop
  await S.click('[data-tab="kingdom"]');
  await S.click('#btn-shop');
  await S.click('#shop-tabs [data-k="look"]');
  assert.equal(await S.locator('#shop-grid .ware').count(), 14);
  await S.click('#shop-grid .ware[data-id="viking"]'); await S.click('#buy-yes');
  assert.equal(await S.evaluate(() => window.__tb.profile.equip.look), 'viking');
  assert.equal(await S.evaluate(() => window.__tb.profile.purse), 500 - 180 + 10);  // +10: shop lesson
  await shot(S, 'v71-01-skins');
  await S.click('#modal-shop .modal-x');
  // ---- friends leaderboard
  await S.evaluate(() => { window.__tb.profile.friends.push({ fc: 'ZZZZZZ', name: 'Percival' }); });
  await S.click('[data-tab="friends"]');
  await S.click('#fr-tabs [data-ft="board"]');
  assert.ok(await S.locator('#friend-board').isVisible());
  assert.equal(await S.locator('#friend-board .lb li').count(), 2);
  await S.click('#friend-board [data-bk="cl"]');
  await shot(S, 'v71-02-leaderboard');
  // ---- lobby: archer + all hazards, then Capture the Flag
  await S.click('[data-tab="play"]');
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  await S.click('#lobby-hero'); await S.click('[data-pick-hero="archer"]'); await S.click('#modal-character .modal-x');
  await S.click('#btn-field'); await S.click('[data-hz="all"]'); await S.click('#modal-field .modal-x');
  await S.waitForFunction(() => window.__tb.room.hazard === 'all');
  let r = await room(S);
  assert.equal(r.players[await S.evaluate(() => window.__tb.myId)].sk, 'viking');
  assert.ok(await S.locator('#screen-lobby .skin-ic').count() >= 1, 'skin shows in the lobby');
  await shot(S, 'v71-03-lobby');
  await S.click('#btn-ready');
  await S.waitForSelector('#screen-vote.active');
  assert.equal(await S.locator('.mode-card:not(.surprise)').count(), 19);
  await shot(S, 'v71-04-vote');
  await S.click('.mode-card[data-mode="ctf"]');
  await S.waitForSelector('#screen-game.active', { timeout: 20000 });
  r = await room(S);
  assert.equal(r.mode, 'ctf');
  const me = await S.evaluate(() => window.__tb.myId);
  assert.ok(r.round.flags && typeof r.round.flags[me] === 'number', 'my flag placed');
  assert.ok(typeof r.round.bomb === 'number' && typeof r.round.ghost === 'number' && r.round.lava && r.round.lava.length === 1, 'hazards placed');
  await unlocked(S);
  assert.ok(await S.locator('#board .tile.flag').count() >= 2);
  assert.ok(await S.locator('#board .tile.lava').count() === 1);
  assert.ok(await S.locator('#board .tile[data-hz="💣"]').count() === 1);
  // Archer: claim one door and shoot another
  const open = await S.evaluate(() => { const rd = window.__tb.room.round; const bad = [rd.bomb, rd.ghost].concat(rd.lava || []).concat(Object.values(rd.flags));
    return Array.from(document.querySelectorAll('#board .tile')).map((t, i) => i).filter(i => !document.querySelectorAll('#board .tile')[i].disabled && !bad.includes(i)); });
  await S.click(`#board .tile[data-i="${open[0]}"]`);
  await S.click('#btn-ability');
  await S.click(`#board .tile[data-i="${open[3]}"]`);
  let sel = await S.evaluate(() => window.__tb.sel);
  assert.equal(sel.claim2, open[3]); assert.equal(sel.ab, 'arrow');
  assert.equal(await S.locator('#board .tile.my-claim').count(), 2);
  await shot(S, 'v71-05-ctf-archer');
  await S.waitForFunction(() => window.__tb.room.round.phase === 'reveal', null, { timeout: 35000 });
  r = await room(S);
  assert.equal(r.round.result[me].claim2, open[3], 'arrow resolved');
  assert.ok(r.round.fallen.includes(open[3]));
  await S.waitForTimeout(900);
  await shot(S, 'v71-06-reveal');
  await setPath(S, 'scores/$me', 40);
  await S.waitForSelector('#screen-result.active', { timeout: 70000 });
  // ---- Speed Blitz: 4-second rounds (9.0)
  await S.click('#btn-rematch');
  await S.waitForSelector('#screen-vote.active', { timeout: 15000 });
  await S.click('.mode-card[data-mode="speed"]');
  await S.waitForSelector('#screen-game.active', { timeout: 20000 });
  r = await room(S);
  assert.equal(r.round.ms, 4000); assert.equal(r.round.deadline - r.round.startAt, 4000);
  await unlocked(S);
  assert.ok(parseFloat(await S.textContent('#hud-timer')) <= 4.1);
  await setPath(S, 'scores/$me', 40);
  await S.waitForSelector('#screen-result.active', { timeout: 70000 });
  // ---- Battle Royale: the edge closes from round 4
  await S.click('#btn-rematch');
  await S.waitForSelector('#screen-vote.active', { timeout: 15000 });
  await S.click('.mode-card[data-mode="royale"]');
  await S.waitForSelector('#screen-game.active', { timeout: 20000 });
  r = await room(S);
  assert.equal(r.mode, 'royale');
  await S.waitForFunction(() => window.__tb.room.round.phase === 'reveal', null, { timeout: 35000 });
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 7.1 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
