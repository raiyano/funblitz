// Browser test for 8.6 (local mode): Druid, Assassin, Engineer, cooldown bar, loadouts, prestige.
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
  await S.goto(BASE);
  await S.fill('#input-name', 'Bedwyr');
  await S.waitForTimeout(400);
  await S.evaluate(() => { const p = window.__tb.profile; p.tutDone = true; p.xp = 2000; p.gems = 0; p.heroXp = { druid: 5000 }; });   // level 11+
  await S.click('[data-tab="kingdom"]');
  await S.click('#btn-character');
  assert.equal(await S.locator('.hero-card').count(), 10);
  assert.equal(await S.locator('.hero-card.locked').count(), 0);
  // loadout: save the Druid, switch away, load it back
  await S.click('[data-pick-hero="druid"]');
  await S.click('[data-lo-save="0"]');
  await S.click('[data-pick-hero="engineer"]');
  assert.equal(await S.evaluate(() => window.__tb.profile.hero), 'engineer');
  await S.click('[data-lo-use="0"]');
  assert.equal(await S.evaluate(() => window.__tb.profile.hero), 'druid');
  // prestige the max-level druid (tap twice)
  await S.click('[data-prestige="druid"]');
  assert.equal(await S.evaluate(() => window.__tb.profile.prestige.druid || 0), 0, 'first tap asks');
  await S.click('[data-prestige="druid"]');
  const p = await S.evaluate(() => window.__tb.profile);
  assert.equal(p.prestige.druid, 1); assert.equal(p.heroXp.druid, 0); assert.equal(p.gems, 50);
  assert.equal(await S.locator('[data-pick-hero="druid"] .hc-stars').count(), 1);
  await shot('v86-01-heroes');
  await S.click('#modal-character .modal-x');
  // a battle as the Assassin: the power button toggles and shows the cooldown bar
  await S.click('[data-tab="kingdom"]'); await S.click('#btn-character'); await S.click('[data-pick-hero="assassin"]'); await S.click('#modal-character .modal-x');
  await S.click('[data-tab="play"]');
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  await S.click('#btn-ready');
  await S.waitForSelector('.mode-card[data-mode="quick"]');
  await S.click('.mode-card[data-mode="quick"]');
  await S.waitForSelector('#screen-game.active', { timeout: 15000 });
  await S.waitForFunction(() => window.__tb.room.round && window.__tb.room.round.phase === 'choose');
  await S.waitForSelector('#btn-ability:not([hidden])');
  assert.match(await S.textContent('#btn-ability'), /Shadow Trap/);
  await S.waitForFunction(() => Date.now() > window.__tb.room.round.startAt + 300);
  await S.click('#btn-ability');
  assert.ok(await S.evaluate(() => document.getElementById('btn-ability').classList.contains('on')));
  await shot('v86-02-assassin');
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 8.6 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
