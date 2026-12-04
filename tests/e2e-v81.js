// Browser test for 8.1 (local mode): gems, rarities, daily shop, magic doors, new victory dances.
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium, devices } = pw;
const assert = require('assert');
const SHOTS = process.argv[2] || require('path').join(__dirname, 'shots');
require('fs').mkdirSync(SHOTS, { recursive: true });
const BASE = 'http://127.0.0.1:8766/?local=1';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const c = await browser.newContext({ ...devices['iPhone SE'] }); await c.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  const S = await c.newPage();
  S.on('pageerror', e => errors.push(e.message));
  const shot = name => S.screenshot({ path: SHOTS + '/' + name + '.png' });
  const room = () => S.evaluate(() => window.__tb.room);
  await S.goto(BASE);
  await S.fill('#input-name', 'Lancelot');
  await S.waitForTimeout(400);
  await S.evaluate(() => { const p = window.__tb.profile; p.tutDone = true; p.xp = 400; p.purse = 50; p.gems = 200; });   // level 8
  // shop opens on today's deals
  await S.click('[data-tab="kingdom"]');
  await S.click('#btn-shop');
  assert.equal(await S.locator('#shop-grid .ware').count(), 4);
  assert.match(await S.textContent('#shop-sub'), /30% off/);
  await shot('v81-01-daily');
  // dances shelf: rarities and a legendary bought with gems
  await S.click('#shop-tabs [data-k="dance"]');
  assert.ok(await S.locator('.ware.rar-legendary').count() >= 1);
  assert.ok(await S.locator('.ware.rar-epic').count() >= 1);
  await S.click('.ware[data-id="lanterns"]'); await S.click('.ware[data-id="lanterns"]');   // gems need a second tap
  assert.equal(await S.evaluate(() => window.__tb.profile.gems), 200 - 35);
  assert.equal(await S.evaluate(() => window.__tb.profile.equip.dance), 'lanterns');
  await S.waitForTimeout(600);
  await shot('v81-02-legendary-shelf');
  await S.click('.ware[data-id="phoenix"]'); await S.click('.ware[data-id="phoenix"]');                    // 140 > 165? yes affordable
  assert.equal(await S.evaluate(() => window.__tb.profile.gems), 165 - 140);
  await S.click('.ware[data-id="meteor"]');                     // 70 > 25: refused
  assert.equal(await S.evaluate(() => window.__tb.profile.equip.dance), 'phoenix');
  await S.click('#modal-shop .modal-x');
  assert.match(await S.textContent('#purse-top'), /25/); assert.equal(await S.locator('#purse-top use[href="#i-gem"]').count(), 1);
  // magic doors show up outside Classic
  await S.click('[data-tab="play"]');
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  await S.click('#btn-ready');
  await S.waitForSelector('#screen-vote.active');
  await S.click('.mode-card[data-mode="quick"]');
  await S.waitForSelector('#screen-game.active', { timeout: 15000 });
  const r = await room();
  const mg = r.round.magic || {};
  const kinds = Object.values(mg).filter(Boolean);
  assert.ok(kinds.length >= 1, 'magic doors placed: ' + JSON.stringify(mg));
  const icons = { ward: '🔰', tele: '💫', chain: '⛓️', chill: '🥶', swap: '🎭' };
  const first = Object.keys(mg).filter(k => mg[k])[0];
  await S.waitForFunction(() => !document.getElementById('board').classList.contains('locked'), null, { timeout: 15000 });
  assert.equal(await S.getAttribute(`#board .tile[data-i="${first}"]`, 'data-hz'), icons[mg[first]]);
  await shot('v81-03-magic-doors');
  // Classic: no magic doors
  await S.evaluate(() => window.__tb.net.set('rooms/' + window.__tb.room.code + '/scores/' + window.__tb.myId, 30));
  await S.waitForSelector('#screen-result.active', { timeout: 30000 });
  await S.click('#btn-rematch');
  await S.waitForSelector('#screen-vote.active', { timeout: 8000 });
  await S.click('.mode-card[data-mode="classic"]');
  await S.waitForSelector('#screen-game.active', { timeout: 15000 });
  assert.ok(!(await room()).round.magic, 'no magic doors in Classic');
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 8.1 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
