// Browser test for 6.0 stage 2 (local mode): castle, season pass, hero levels, trophies, profile card, themes, castle visits.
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
  const ctxFor = async dev => { const c = await browser.newContext({ ...devices[dev] }); await c.route(/gstatic|googleapis|jsdelivr/, r => r.abort()); return c; };
  const shot = (p, name) => p.screenshot({ path: SHOTS + '/' + name + '.png' });

  const ctx = await ctxFor('Pixel 7');
  const A = await ctx.newPage(), B = await ctx.newPage(); watch('A', A); watch('B', B);
  await A.goto(BASE + '&fc=AAAAAA'); await A.fill('#input-name', 'Arthur');
  await A.waitForTimeout(500);
  // ---- castle: build two parts
  await A.evaluate(() => { window.__tb.profile.purse = 400; });
  await A.click('[data-tab="kingdom"]');
  await A.click('#btn-castle');
  assert.equal(await A.locator('.cs-hut').count(), 1, 'a hut to start');
  await A.click('[data-build="keep"]'); await A.click('#buy-yes');
  await A.click('[data-build="walls"]'); await A.click('#buy-yes');
  assert.equal(await A.locator('.cs-keep.k1').count(), 1);
  assert.equal(await A.evaluate(() => window.__tb.profile.purse), 400 - 160);
  await A.locator('#castle-scene').screenshot({ path: SHOTS + '/v61-01-castle.png' });
  await A.click('#modal-castle .modal-x');
  assert.match(await A.textContent('#castle-lv'), /Lv 2/);
  // ---- a battle earns season XP and hero XP
  await A.click('[data-tab="play"]');
  await A.click('#btn-solo');
  await A.waitForSelector('#screen-lobby.active');
  assert.match(await A.textContent('#lobby-hero'), /Your hero/);
  await A.click('#btn-ready');
  await A.waitForSelector('#screen-vote.active');
  await A.click('.mode-card[data-mode="quick"]');
  await A.waitForSelector('#screen-game.active', { timeout: 10000 });
  await A.evaluate(() => window.__tb.net.set('rooms/' + window.__tb.room.code + '/scores/' + window.__tb.myId, 15));
  await A.waitForSelector('#screen-result.active', { timeout: 30000 });
  await A.waitForTimeout(1200);
  assert.match(await A.textContent('#purse-note'), /season XP/);
  const prof = await A.evaluate(() => window.__tb.profile);
  assert.ok(prof.season.xp > 0 && prof.heroXp[prof.hero] > 0);
  await A.click('#btn-leave-result');
  // ---- season pass: claim
  await A.evaluate(() => { window.__tb.profile.season.xp = 1050; });
  await A.click('[data-tab="progress"]');
  await A.click('#btn-pass');
  assert.equal(await A.locator('#pass-tiers li').count(), 30);
  await A.click('#btn-pass-claim');
  assert.ok(await A.evaluate(() => window.__tb.profile.owned.skin.aurora), 'tier 10 gives Aurora Doors');
  assert.equal(await A.evaluate(() => window.__tb.profile.season.got), 10);
  await shot(A, 'v61-02-pass');
  await A.click('#modal-pass .modal-x');
  // ---- trophies + profile card
  await A.click('#btn-trophies');
  await A.click('#trophy-tabs [data-tt="trophies"]');
  assert.ok(await A.locator('.trophy').count() >= 30);
  assert.ok(await A.locator('.trophy.got').count() >= 1);
  await shot(A, 'v61-03-trophies');
  await A.click('#trophy-tabs [data-tt="stats"]');
  await A.click('#btn-card-2');
  const px = await A.evaluate(() => { const c = document.getElementById('profile-canvas'); const d = c.getContext('2d').getImageData(540, 330, 1, 1).data; return d[3]; });
  assert.equal(px, 255, 'card is drawn');
  await shot(A, 'v61-04-card');
  await A.click('#modal-card .modal-x');
  // ---- themes
  await A.click('#btn-settings'); await A.click('#set-tabs [data-st="look"]');
  await A.click('[data-theme="holiday"]');
  assert.equal(await A.evaluate(() => document.documentElement.getAttribute('data-theme')), 'holiday');
  await A.click('#modal-settings .modal-x');
  await shot(A, 'v61-05-holiday');
  await A.click('#btn-settings'); await A.click('[data-theme="dark"]'); await A.click('#modal-settings .modal-x');
  // ---- B befriends A by link and visits A's castle
  await B.goto(BASE + '&fc=BBBBBB&add=AAAAAA&n=Arthur'); await B.fill('#input-name', 'Bors');
  await B.waitForFunction(() => window.__tb.profile.friends.some(f => f.fc === 'AAAAAA'), null, { timeout: 5000 });
  await A.evaluate(() => document.getElementById('input-name').dispatchEvent(new Event('input')));
  await B.click('#btn-friends');
  await B.waitForSelector('#friend-list button[data-visit="AAAAAA"]', { timeout: 6000 });
  await B.click('#friend-list button[data-visit="AAAAAA"]');
  await B.waitForSelector('#modal-visit:not([hidden]) .cs-keep.k1');
  await shot(B, 'v61-06-visit');
  await ctx.close();

  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 6.1 PASS');
  await browser.close();
})().catch(e => { console.error('E2E FAIL', e); process.exit(1); });
