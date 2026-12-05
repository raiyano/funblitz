// Browser test for 8.0 stage 1 (local mode): My Hero page, Powers Book, no powers in Classic, level-up window.
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium, devices } = pw;
const assert = require('assert');
const SHOTS = process.argv[2] || require('path').join(__dirname, 'shots');
require('fs').mkdirSync(SHOTS, { recursive: true });
const BASE = 'http://127.0.0.1:8766/?local=1';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const c = await browser.newContext({ ...devices['iPhone 13'] }); await c.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  const S = await c.newPage();
  S.on('pageerror', e => errors.push(e.message));
  const shot = name => S.screenshot({ path: SHOTS + '/' + name + '.png' });
  const room = () => S.evaluate(() => window.__tb.room);
  await S.goto(BASE);
  await S.fill('#input-name', 'Bors');
  await S.waitForTimeout(400);
  await S.evaluate(() => { const p = window.__tb.profile; p.tutDone = true; p.xp = 150; });   // level 3
  // My Hero page
  await S.click('[data-tab="kingdom"]');
  await S.click('#btn-character');
  assert.equal(await S.locator('.hero-card').count(), 15);
  assert.equal(await S.locator('.hero-card.locked').count(), 12, 'only squire, knight and thief open at level 3');
  await S.click('[data-pick-hero="mage"]');                     // locked: refused
  assert.equal(await S.evaluate(() => window.__tb.profile.hero), 'squire', '8.21: new knights start as the Squire');
  await S.click('[data-pick-hero="thief"]');
  assert.equal(await S.evaluate(() => window.__tb.profile.hero), 'thief');
  await shot('v80-01-my-hero');
  await S.click('#modal-character .modal-x');
  assert.match(await S.textContent('#char-sub'), /Thief · 💸 Pickpocket/);
  // Powers Book: every power with its own icon
  await S.click('#btn-powers');
  const icons = await S.$$eval('.pw-ic', els => els.map(e => e.getAttribute('data-ic') || e.textContent));
  assert.ok(icons.length >= 15);
  assert.equal(new Set(icons).size, icons.length, 'each power has its own icon: ' + icons.join(' '));
  assert.ok(await S.locator('.pw-card.locked').count() > 0);
  await shot('v80-02-powers');
  await S.click('#modal-powers .modal-x');
  // Classic: no ability button, no cards
  await S.click('[data-tab="play"]');
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  assert.match(await S.textContent('#lobby-hero'), /Thief/);
  assert.equal((await room()).players[await S.evaluate(() => window.__tb.myId)].kl, 3);
  await S.click('#btn-ready');
  await S.waitForSelector('#screen-vote.active');
  await S.click('.mode-card[data-mode="classic"]');
  await S.waitForSelector('#screen-game.active', { timeout: 30000 });
  await S.waitForFunction(() => !document.getElementById('board').classList.contains('locked'), null, { timeout: 30000 });
  assert.ok(await S.locator('#btn-ability').isHidden(), 'no hero power in Classic');
  assert.equal((await S.textContent('#cards')).trim(), '', 'no cards line in Classic');
  await shot('v80-03-classic-simple');
  // after 3 rounds nobody holds cards in Classic
  await S.evaluate(() => window.__tb.net.set('rooms/' + window.__tb.room.code + '/round/deadline', Date.now()));
  await S.waitForFunction(() => window.__tb.room.round.phase === 'reveal', null, { timeout: 30000 });
  const r = await room();
  assert.ok(!Object.values(r.cards || {}).some(Boolean));
  // win → level-up window lists what level 4 brings
  await S.evaluate(() => { window.__tb.profile.xp = 1049; });   // 8.20 curve: one XP short of level 8
  await S.evaluate(() => window.__tb.net.set('rooms/' + window.__tb.room.code + '/scores/' + window.__tb.myId, 30));
  await S.waitForSelector('#screen-result.active', { timeout: 50000 });
  await S.waitForSelector('#modal-levelup:not([hidden])', { timeout: 15000 });
  const lu = await S.textContent('#lu-list');
  assert.match(lu, /Chaos Hall/); assert.match(lu, /Chain Doors/);
  await shot('v80-04-level-up');
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 8.0 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
