// Browser test for 8.12 (local mode): animated logo, wax seals, soft clicks, piano track, parallax, skies per hall, winter snow caps.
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
  await S.goto('http://127.0.0.1:8766/?local=1&all=1&winter=1');
  await S.fill('#input-name', 'Gaheris');
  await S.waitForTimeout(1200);
  await S.evaluate(() => { window.__tb.profile.tutDone = true; window.__tb.profile.coached = true; });
  assert.ok(await S.locator('h1.logo-anim').count());
  assert.ok(await S.locator('#btn-solo .seal').count() && await S.locator('#btn-create .seal').count());
  assert.ok(await S.evaluate(() => document.documentElement.classList.contains('winter')));
  await shot('v812-01-home');
  // soft clicks setting and the piano track
  await S.click('#btn-settings');
  await S.click('#set-tabs [data-st="advanced"]');
  assert.match(await S.textContent('#set-soft'), /On/);
  await S.click('#set-soft');
  assert.equal(await S.evaluate(() => localStorage.getItem('tb-soft')), '0');
  assert.match(await S.textContent('#modal-settings'), /Castle Piano/);
  await S.click('#modal-settings .modal-x');
  // parallax variables follow the mouse (desktop) — simulate a pointer move
  await S.evaluate(() => window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', clientX: 0, clientY: 0 })));
  await S.waitForTimeout(100);
  assert.equal(await S.evaluate(() => document.documentElement.style.getPropertyValue('--px')), '-1.000');
  // battle: the sky follows the hall, doors wear snow caps
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  await S.click('#btn-ready');
  await S.waitForSelector('.mode-card[data-mode="quick"]');
  await S.click('.mode-card[data-mode="quick"]');
  await S.waitForSelector('#screen-game.active', { timeout: 15000 });
  await S.waitForFunction(() => document.body.getAttribute('data-sky'));
  assert.equal(await S.evaluate(() => getComputedStyle(document.querySelector('.castle-bg .sky')).opacity !== '0'), true);
  assert.equal(await S.evaluate(() => getComputedStyle(document.querySelector('.tile'), '::after').content), '""');
  await S.waitForTimeout(800);
  await shot('v812-02-battle');
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 8.12 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
