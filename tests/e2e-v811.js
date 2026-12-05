// Browser test for 8.11 (local mode): pause menu, keyboard shortcuts, one-thumb mode, compact layout,
// breadcrumbs, the next-unlock bar, smart defaults and empty states.
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium, devices } = pw;
const assert = require('assert');
const SHOTS = process.argv[2] || require('path').join(__dirname, 'shots');
require('fs').mkdirSync(SHOTS, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  // ---- a brand-new knight on a phone
  const c = await browser.newContext({ ...devices['Pixel 7'] }); await c.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  const S = await c.newPage();
  S.on('pageerror', e => errors.push(e.message));
  const shot = (P, name) => P.screenshot({ path: SHOTS + '/' + name + '.png' });
  await S.goto('http://127.0.0.1:8766/?local=1');
  await S.fill('#input-name', 'Gaheris');
  await S.waitForTimeout(400);
  await S.evaluate(() => { window.__tb.profile.tutDone = true; });
  // smart default: new knights face Easy computer knights
  assert.equal(await S.evaluate(() => window.__tb.profile.botLevel), 'easy');
  // next unlock bar
  assert.ok(await S.locator('#next-unlock').isVisible());
  assert.match(await S.textContent('#next-unlock'), /Lv 2/);
  assert.match(await S.textContent('#next-unlock'), /XP to go/);
  await shot(S, 'v811-01-next-unlock');
  // breadcrumbs (8.21: gear is gone; the Hall of Foes lives in the Heroes tab)
  await S.click('[data-tab="kingdom"]');
  assert.equal(await S.locator('#btn-gear').isVisible(), false);
  await S.click('#btn-foes');
  assert.match(await S.textContent('#modal-foes .crumbs'), /Home › Heroes/);
  assert.equal(await S.locator('#foes-list .foe').count(), 23);
  await shot(S, 'v811-02-foes');
  await S.click('#modal-foes .modal-x');
  // one-thumb mode: windows open as bottom sheets with a big Close button
  await S.click('#btn-settings'); await S.click('#set-tabs [data-st="look"]');
  await S.click('#set-thumb');
  assert.ok(await S.evaluate(() => document.body.classList.contains('thumb')));
  assert.ok(await S.locator('#modal-settings .thumb-close').isVisible());
  await shot(S, 'v811-03-thumb');
  await S.click('#set-compact');
  assert.ok(await S.evaluate(() => document.body.classList.contains('compact')));
  await S.click('#modal-settings .thumb-close');
  assert.ok(await S.locator('#modal-settings').isHidden());
  await S.click('[data-tab="play"]');
  await shot(S, 'v811-04-compact');
  assert.equal(await S.evaluate(() => localStorage.getItem('tb-thumb')), '1');

  // ---- a computer with a keyboard: shortcuts and the pause menu
  const d = await browser.newContext({ viewport: { width: 1200, height: 800 } }); await d.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  const P = await d.newPage();
  P.on('pageerror', e => errors.push(e.message));
  await P.goto('http://127.0.0.1:8766/?local=1&all=1');
  await P.fill('#input-name', 'Bedwyr');
  await P.waitForTimeout(400);
  await P.evaluate(() => { window.__tb.profile.tutDone = true; window.__tb.profile.coached = true; });
  await P.locator('body').click({ position: { x: 5, y: 5 } });
  await P.keyboard.press('2');
  assert.ok(await P.locator('#screen-home .tab-panel.on[data-panel="kingdom"]').count());
  await P.keyboard.press('1');
  assert.ok(await P.locator('#keys, .keys-help').count());
  await P.click('#btn-solo');
  await P.waitForSelector('#screen-lobby.active');
  await P.click('#btn-ready');
  await P.waitForSelector('.mode-card[data-mode="quick"]');
  await P.click('.mode-card[data-mode="quick"]');
  await P.waitForSelector('#screen-game.active', { timeout: 15000 });
  await P.waitForFunction(() => window.__tb.room.round && window.__tb.room.round.phase === 'choose' && Date.now() > window.__tb.room.round.startAt + 300);
  // pause: the clock stops
  await P.keyboard.press('p');
  await P.waitForSelector('#modal-pause:not([hidden])');
  await P.waitForFunction(() => window.__tb.room.round.phase === 'paused' && window.__tb.room.round.hold);
  assert.match(await P.textContent('#pause-note'), /stopped/);
  await shot(P, 'v811-05-pause');
  await P.waitForTimeout(1500);
  assert.equal(await P.evaluate(() => window.__tb.room.round.phase), 'paused', 'still paused after a wait');
  await P.click('#pause-resume');
  await P.waitForFunction(() => window.__tb.room.round.phase === 'choose' && !window.__tb.room.round.hold);
  assert.ok(await P.evaluate(() => window.__tb.room.round.startAt > Date.now()), 'a 3-2-1 before the clock runs');
  // keyboard: pick door 1, then switch to trap mode and pick door 2
  await P.waitForFunction(() => Date.now() > window.__tb.room.round.startAt + 200);
  await P.keyboard.press('1');
  assert.equal(await P.evaluate(() => window.__tb.sel.claim), 0);
  await P.keyboard.press('t');
  assert.ok(await P.evaluate(() => document.getElementById('mode-trap').classList.contains('active')));
  await P.keyboard.press('2');
  assert.equal(await P.evaluate(() => window.__tb.sel.trap), 1);
  // the round resolves normally after resuming
  await P.waitForFunction(() => window.__tb.room.round.n >= 2 || window.__tb.room.round.phase === 'reveal', null, { timeout: 20000 });
  // pause window: leaving needs two taps
  await P.waitForFunction(() => window.__tb.room.round.phase === 'choose', null, { timeout: 20000 });
  await P.click('#btn-pause');
  await P.click('#pause-leave');
  assert.ok(await P.locator('#modal-pause').isVisible());
  await P.click('#pause-leave');
  await P.waitForSelector('#screen-home.active');

  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 8.11 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
