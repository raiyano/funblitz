// Browser test for 7.2 (local mode, a brand-new player): modes open by level, gold unlocks, no weather.
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium, devices } = pw;
const assert = require('assert');
const SHOTS = process.argv[2] || require('path').join(__dirname, 'shots');
require('fs').mkdirSync(SHOTS, { recursive: true });
const BASE = 'http://127.0.0.1:8766/?local=1';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const c = await browser.newContext({ ...devices['Pixel 7'] }); await c.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  const S = await c.newPage();
  S.on('pageerror', e => errors.push(e.message));
  const shot = name => S.screenshot({ path: SHOTS + '/' + name + '.png' });
  const room = () => S.evaluate(() => window.__tb.room);
  await S.goto(BASE);
  await S.fill('#input-name', 'Gareth');
  await S.waitForTimeout(400);
  await S.evaluate(() => { window.__tb.profile.tutDone = true; });
  // level card on the Progress tab
  await S.click('[data-tab="progress"]');
  assert.equal(await S.textContent('#lv-num'), '1');
  assert.match(await S.textContent('#lv-next'), /Level 2 opens: .*Quick Skirmish/);
  await shot('v72-01-level');
  await S.click('[data-tab="play"]');
  assert.match(await S.textContent('#pc-sub'), /Level 1/);
  // lobby: no weather, halls/events/hazards locked behind gold
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  await S.evaluate(() => document.body.classList.add('test-hook'));  // 9.0b hides lobby pickers for players
  assert.equal(await S.locator('[data-wx]').count(), 0, 'weather removed');
  assert.match(await S.textContent('[data-map="dungeon"]'), /🔒 150/);
  assert.ok(await S.locator('[data-hz="all"]').isDisabled());
  await S.click('#btn-field');
  await S.click('[data-map="dungeon"]');                       // can't afford
  assert.equal((await room()).map, 'hall');
  await S.evaluate(() => { window.__tb.profile.purse = 300; });
  await S.click('[data-map="dungeon"]');                       // asks first (confirm window)
  assert.equal(await S.evaluate(() => window.__tb.profile.purse), 300);
  await S.click('#buy-yes');                                       // buys
  await S.waitForFunction(() => window.__tb.room.map === 'dungeon');
  assert.equal(await S.evaluate(() => window.__tb.profile.purse), 150 + 10, 'paid 150 (+10 training reward)');
  assert.ok(await S.evaluate(() => window.__tb.profile.unlocks.map.dungeon));
  assert.doesNotMatch(await S.textContent('[data-map="dungeon"]'), /🔒/);
  await shot('v72-02-lobby-unlocked');
  await S.click('#modal-field .modal-x');
  // vote: only Classic is open at level 1
  await S.click('#btn-ready');
  await S.waitForSelector('#screen-vote.active');
  await S.waitForTimeout(1500);
  assert.equal(await S.locator('.mode-card.locked').count(), 17);
  await S.click('.mode-card[data-mode="raid"]');
  assert.ok(!((await room()).vote.picks || {})[await S.evaluate(() => window.__tb.myId)], 'locked mode cannot be voted');
  await shot('v72-03-vote-locked');
  await S.click('.mode-card[data-mode="classic"]');
  await S.waitForSelector('#screen-game.active', { timeout: 45000 });
  assert.equal((await room()).mode, 'classic');
  assert.ok(!(await room()).round.wx);
  await S.evaluate(() => window.__tb.net.set('rooms/' + window.__tb.room.code + '/scores/' + window.__tb.myId, 30));
  await S.waitForSelector('#screen-result.active', { timeout: 50000 });
  await S.waitForTimeout(1500);
  assert.ok(await S.evaluate(() => window.__tb.profile.xp) >= 25);
  assert.match(await S.textContent('#screen-result'), /Level 2!.*Quick Skirmish/);
  await shot('v72-04-level-up');
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 7.2 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
