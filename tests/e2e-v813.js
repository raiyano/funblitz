// Browser test for 8.13 (local mode): animated portraits, hero trapdoor falls, slow-mo camera, match overlays, dynamic music, ambience.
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
  await S.evaluate(() => { const p = window.__tb.profile; p.tutDone = true; p.coached = true; p.hero = 'mage'; });
  // ambience cycles Off → Castle → Rain → Off
  await S.click('#btn-settings');
  await S.click('#set-amb'); assert.match(await S.textContent('#set-amb b'), /Castle/);
  await S.click('#set-amb'); assert.match(await S.textContent('#set-amb b'), /Rain/);
  assert.equal(await S.evaluate(() => localStorage.getItem('tb-amb')), 'rain');
  await S.click('#set-amb'); assert.match(await S.textContent('#set-amb b'), /Off/);
  await S.click('#modal-settings .modal-x');
  // hero portraits have their own idle animation
  await S.click('[data-tab="kingdom"]'); await S.click('#btn-character');
  assert.equal(await S.evaluate(() => getComputedStyle(document.querySelector('.hc-ic[data-h="mage"]')).animationName), 'idleMage');
  await S.click('#modal-character .modal-x');
  await S.click('[data-tab="play"]');
  // battle: VS overlay at the start
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  await S.click('#btn-ready');
  await S.waitForSelector('.mode-card[data-mode="quick"]');
  await S.click('.mode-card[data-mode="quick"]');
  await S.waitForSelector('#screen-game.active', { timeout: 30000 });
  await S.waitForSelector('#match-ov.vs:not([hidden])', { timeout: 15000 });
  assert.equal(await S.locator('#match-ov .mo-p').count(), 2);
  await shot('v813-01-vs');
  assert.ok(await S.locator('.hp .hero-ic[data-h="mage"]').count());
  // music heats up near the end
  assert.equal(await S.evaluate(() => window.__tb.fx.heat), 0);
  // a hero falls into a trapdoor, with the slow-mo camera
  await S.waitForSelector('#match-ov', { state: 'hidden', timeout: 5000 });
  await S.evaluate(() => { const t = document.querySelector('#board .tile'); window.__tb.fx.heroFall(t, 'druid'); window.__tb.fx.slowMo(t); });
  assert.ok(await S.locator('#board .hero-fall.hf-druid').count());
  assert.ok(await S.locator('#board-frame.slowmo').count());
  assert.ok(await S.locator('.slowmo-tag').isVisible());
  await S.waitForTimeout(600);
  await shot('v813-02-fall');
  await S.waitForTimeout(1800);
  assert.equal(await S.locator('#board-frame.slowmo').count(), 0);
  assert.equal(await S.locator('#board .hero-fall').count(), 0);
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 8.13 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
