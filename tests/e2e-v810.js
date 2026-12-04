// Browser test for 8.10 (local mode): the Arcade and its three sister games, at phone size.
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium, devices } = pw;
const assert = require('assert');
const SHOTS = process.argv[2] || require('path').join(__dirname, 'shots');
require('fs').mkdirSync(SHOTS, { recursive: true });
const BASE = 'http://127.0.0.1:8766/?local=1&all=1';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const c = await browser.newContext({ ...devices['iPhone 13'] }); await c.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  const S = await c.newPage();
  S.on('pageerror', e => errors.push(e.message));
  const shot = name => S.screenshot({ path: SHOTS + '/' + name + '.png' });
  await S.goto(BASE);
  await S.fill('#input-name', 'Gaheris');
  await S.waitForTimeout(400);
  await S.evaluate(() => { window.__tb.profile.tutDone = true; });
  await S.click('#btn-arcade');
  assert.equal(await S.locator('#arcade-list .ar-pick').count(), 3);
  await shot('v810-01-menu');

  // Treasure Hunt: keep digging until someone finds the chest
  await S.click('[data-game="hunt"]');
  await S.waitForSelector('#arcade:not([hidden])');
  assert.equal(await S.locator('#ar-board .ar-t').count(), 25);
  const gold0 = await S.evaluate(() => window.__tb.profile.purse);
  for (let k = 0; k < 30; k++) {
    if (await S.evaluate(() => window.__arcade.game.over)) break;
    await S.waitForFunction(() => window.__arcade.game.over || window.__arcade.game.turn === 'me', null, { timeout: 5000 });
    if (await S.evaluate(() => window.__arcade.game.over)) break;
    await S.locator('#ar-board .ar-t:not(:disabled)').first().click();
    await S.waitForTimeout(150);
  }
  assert.ok(await S.evaluate(() => window.__arcade.game.over));
  await shot('v810-02-hunt');
  assert.ok(await S.evaluate(g => window.__tb.profile.purse > g, gold0), 'gold paid out');
  assert.equal(await S.evaluate(() => window.__tb.profile.arcade.hunt.p), 1);

  // Dragon's Hoard: open a door, bank if it was gold
  await S.click('[data-ar="menu"]');
  await S.click('[data-game="hoard"]');
  assert.equal(await S.locator('#ar-board .ar-t').count(), 9);
  await S.locator('#ar-board .ar-t').first().click();
  const v = await S.evaluate(() => window.__arcade.game.row[0]);
  if (v) { await S.click('[data-ar="bank"]'); assert.equal(await S.evaluate(() => window.__arcade.game.me), v); }
  else assert.ok(await S.locator('#ar-board .ar-t.dragon').count());
  await shot('v810-03-hoard');
  await S.click('#ar-close');
  assert.ok(await S.locator('#arcade').isHidden());

  // Memory Duel: a matching pair scores and keeps the turn
  await S.evaluate(() => window.__arcade.open('memory'));
  assert.equal(await S.locator('#ar-board .ar-t').count(), 16);
  const [a, b] = await S.evaluate(() => { const d = window.__arcade.game.deck; return [0, d.indexOf(d[0], 1)]; });
  await S.locator('#ar-board .ar-t').nth(a).click();
  await S.locator('#ar-board .ar-t').nth(b).click();
  assert.equal(await S.evaluate(() => window.__arcade.game.me), 1);
  assert.equal(await S.evaluate(() => window.__arcade.game.turn), 'me');
  assert.equal(await S.locator('#ar-board .ar-t.got').count(), 2);
  await shot('v810-04-memory');
  // fits a phone screen without sideways scrolling
  assert.ok(await S.evaluate(() => document.getElementById('arcade').scrollWidth <= innerWidth));

  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('v810 OK');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
