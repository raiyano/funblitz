// Browser test for 8.9 (local mode): simple/advanced settings, simple mode, notification centre, red dots, back button, mode guides, same-mode rematch.
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium, devices } = pw;
const assert = require('assert');
const SHOTS = process.argv[2] || require('path').join(__dirname, 'shots');
require('fs').mkdirSync(SHOTS, { recursive: true });
const BASE = 'http://127.0.0.1:8766/?local=1&all=1';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const c = await browser.newContext({ ...devices['Pixel 7'] }); await c.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  const S = await c.newPage();
  S.on('pageerror', e => errors.push(e.message));
  const shot = name => S.screenshot({ path: SHOTS + '/' + name + '.png' });
  await S.goto(BASE);
  await S.fill('#input-name', 'Gaheris');
  await S.waitForTimeout(400);
  await S.evaluate(() => { window.__tb.profile.tutDone = true; });
  // notification centre: the daily-deals note is waiting
  assert.ok(await S.locator('#bell-n').isVisible());
  await S.click('#btn-bell');
  assert.ok(await S.locator('#inbox-list li.new').count() >= 1);
  await shot('v89-01-inbox');
  // phone back button closes the window
  await S.goBack();
  await S.waitForSelector('#modal-inbox', { state: 'hidden' });
  assert.ok(await S.locator('#bell-n').isHidden());
  assert.ok(await S.locator('#screen-home.active').count());
  // red dots: kingdom and shop until the shop is opened
  assert.ok(await S.locator('#dot-kingdom').isVisible());
  await S.click('[data-tab="kingdom"]');
  await S.click('#btn-shop');
  await S.click('#modal-shop .modal-x');
  assert.ok(await S.locator('#dot-shop').isHidden());
  // settings: simple and advanced tabs, simple mode
  await S.click('#btn-settings');
  await S.click('#set-tabs [data-st="look"]');
  assert.ok(await S.locator('#set-svol').isHidden());
  await S.click('#set-tabs [data-st="sound"]');
  assert.ok(await S.locator('#set-svol').isVisible());
  await S.click('#set-tabs [data-st="look"]');
  await S.click('#set-simple');
  assert.ok(await S.evaluate(() => document.body.classList.contains('simple')));
  await shot('v89-02-settings');
  await S.click('#set-simple');
  await S.click('#modal-settings .modal-x');
  // mode guide from the vote screen
  await S.click('[data-tab="play"]');
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  await S.click('#btn-ready');
  await S.waitForSelector('.mode-card[data-mode="escort"]');
  await S.click('.mode-card[data-mode="escort"] .mc-how');
  await S.waitForSelector('#modal-guide:not([hidden])');
  assert.equal(await S.locator('#guide-board .gb-t').count(), 9);
  await S.waitForTimeout(2000);
  await shot('v89-03-guide');
  assert.equal(await S.evaluate(() => (window.__tb.room.vote.picks || {})[window.__tb.myId] || null), null, 'the ? does not vote');
  await S.click('#modal-guide .modal-x');
  await S.click('.mode-card[data-mode="quick"]');
  await S.waitForSelector('#screen-game.active', { timeout: 25000 });
  await S.evaluate(() => window.__tb.net.set('rooms/' + window.__tb.room.code + '/scores/' + window.__tb.myId, 15));
  await S.waitForSelector('#screen-result.active', { timeout: 30000 });
  // same mode again: straight back into Quick, no vote needed
  assert.match(await S.textContent('#btn-same'), /Quick/);
  const before = await S.evaluate(() => window.__tb.room.matchId);
  await S.click('#btn-same');
  await S.waitForFunction(b => window.__tb.room.status === 'playing' && window.__tb.room.matchId !== b, before, { timeout: 20000 });
  assert.equal(await S.evaluate(() => window.__tb.room.mode), 'quick');
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 8.9 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
