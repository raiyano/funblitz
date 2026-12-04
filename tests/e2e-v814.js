// Browser test for 8.14 (local mode): Turn by Turn, Low Tide, Training Grounds, bestiary, roadmap, trophy showcase, secret deeds, daily meter.
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium, devices } = pw;
const assert = require('assert');
const SHOTS = process.argv[2] || require('path').join(__dirname, 'shots');
require('fs').mkdirSync(SHOTS, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const c = await browser.newContext({ ...devices['Pixel 7'] }); await c.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  const S = await c.newPage();
  S.on('pageerror', e => errors.push(e.message));
  const shot = name => S.screenshot({ path: SHOTS + '/' + name + '.png' });
  await S.goto('http://127.0.0.1:8766/?local=1&all=1');
  await S.fill('#input-name', 'Gaheris');
  await S.waitForTimeout(500);
  await S.evaluate(() => { const p = window.__tb.profile; p.tutDone = true; p.coached = true; p.deeds.win = Date.now(); });
  assert.ok(await S.locator('#daily-meter').isVisible());
  assert.match(await S.textContent('#daily-meter'), /0 \/ 100/);
  // Training Grounds
  await S.click('#btn-training');
  assert.equal(await S.locator('#ladder .rung').count(), 3);
  assert.equal(await S.locator('#drill-list .drill').count(), 5);
  await shot('v814-01-training');
  await S.click('#modal-training .modal-x');
  // Progress tab: roadmap and bestiary
  await S.click('[data-tab="progress"]');
  await S.click('#btn-roadmap');
  assert.ok(await S.locator('#roadmap-list .rm-row').count() >= 8);
  await S.click('#modal-roadmap .modal-x');
  await S.click('#btn-bestiary');
  assert.ok(await S.locator('#bestiary-list .beast').count() >= 20);
  await shot('v814-02-bestiary');
  await S.click('#modal-bestiary .modal-x');
  // trophy showcase and secret deeds
  await S.click('#btn-armory');
  assert.ok(await S.locator('#deeds .deed.secret').count() >= 5);
  await S.click('#deeds [data-pin="win"]');
  assert.equal(await S.locator('#showcase .sc-t').count(), 1);
  assert.ok((await S.textContent('#pc-show')).length > 0);
  await S.click('#modal-armory .modal-x');
  await S.click('[data-tab="play"]');
  // Turn by Turn: no timer, Lock in resolves the round
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  await S.click('#btn-ready');
  await S.waitForSelector('.mode-card[data-mode="turns"]');
  assert.ok(await S.locator('.mode-card[data-mode="reverse"]').count());
  await S.click('.mode-card[data-mode="turns"]');
  await S.waitForSelector('#screen-game.active', { timeout: 15000 });
  await S.waitForFunction(() => window.__tb.room.round && window.__tb.room.round.phase === 'choose' && Date.now() > window.__tb.room.round.startAt + 300, null, { timeout: 15000 });
  assert.equal(await S.textContent('#hud-timer'), '∞');
  assert.ok(await S.locator('#btn-lockin').isVisible());
  assert.ok(await S.locator('#btn-lockin').isDisabled());
  await S.locator('#board .tile').nth(0).click();
  await S.waitForSelector('#btn-lockin:not([disabled])');
  await shot('v814-03-turns');
  await S.click('#btn-lockin');
  await S.waitForFunction(() => window.__tb.room.round.phase === 'reveal' || window.__tb.room.round.n > 1, null, { timeout: 8000 });
  // Low Tide: lowest gold wins; the HUD counts rounds instead of a target
  await S.click('#btn-pause'); await S.click('#pause-leave'); await S.click('#pause-leave');
  await S.waitForSelector('#screen-home.active');
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  await S.click('#btn-ready');
  await S.waitForSelector('.mode-card[data-mode="reverse"]');
  await S.click('.mode-card[data-mode="reverse"]');
  await S.waitForSelector('#screen-game.active', { timeout: 15000 });
  await S.waitForFunction(() => window.__tb.room.mode === 'reverse' && window.__tb.room.round && window.__tb.room.round.n >= 2, null, { timeout: 30000 });
  assert.match(await S.textContent('#hud-target'), /round \d\/8/);
  const sc = await S.evaluate(() => window.__tb.room.scores);
  assert.ok(Object.values(sc).every(v => v >= 0), 'Low Tide scores only go up');
  await shot('v814-04-lowtide');
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 8.14 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
