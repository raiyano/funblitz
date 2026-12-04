// Browser test for 8.7 (local mode): gear slots, sets, auto-equip, gem upgrades with confirm, selling spares, crafting, shop sort/filter, gear gold bonus.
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
  const prof = () => S.evaluate(() => window.__tb.profile);
  await S.goto(BASE);
  await S.fill('#input-name', 'Tristan');
  await S.waitForTimeout(400);
  await S.evaluate(() => { const p = window.__tb.profile; p.tutDone = true; p.xp = 1320; p.purse = 1000; p.gems = 40;
    p.gear.items = { 'sq-helm': 2, 'sq-armor': 1, 'sq-ring': 1, 'rg-armor': 1 }; p.gear.mats = { coral: 4, shard: 10 }; p.gear.fresh = 1; });
  await S.click('[data-tab="kingdom"]');
  await S.evaluate(() => document.getElementById('btn-gear').click());   // refresh the kingdom first
  await S.click('#modal-gear .modal-x');
  assert.ok(await S.locator('#dot-gear').isHidden(), 'opening gear clears the red dot');
  await S.click('#btn-gear');
  // auto-equip: the full Squire set (with its bonus) beats mixing in the Ranger jerkin
  await S.click('#gear-auto');
  let p = await prof();
  assert.deepEqual(p.gear.eq, { helm: 'sq-helm', armor: 'sq-armor', ring: 'sq-ring' });
  assert.match(await S.textContent('#gear-bonus'), /Squire set bonus/);
  // 8.20: upgrades cost gold + Iron Shards and need a second tap
  await S.click('[data-up="sq-helm"]');
  assert.equal((await prof()).purse, 1000);
  assert.ok(await S.locator('#modal-buy').isVisible(), 'asks first, with a preview');
  await S.click('#buy-yes');
  p = await prof(); assert.equal(p.purse, 970); assert.equal(p.gear.mats.shard, 7); assert.equal(p.gear.lv['sq-helm'], 2);
  // salvage the spare helm: shards + a gem
  await S.click('[data-sell="sq-helm"]');
  p = await prof(); assert.equal(p.gear.items['sq-helm'], 1); assert.equal(p.gems, 41); assert.equal(p.gear.mats.shard, 9);
  // forge a Coral Crown (level 9, 4 coral + 250 gold)
  await S.click('#gear-tabs [data-gt="forge"]');
  await S.click('[data-craft="co-helm"]'); await S.click('#buy-yes');
  p = await prof(); assert.equal(p.gear.items['co-helm'], 1); assert.equal(p.gear.mats.coral, 0); assert.equal(p.purse, 720);
  await shot('v87-01-gear');
  await S.click('#modal-gear .modal-x');
  // shop: filter and sort; gem items ask before spending
  await S.click('#btn-shop'); await S.click('#shop-tabs [data-k="skin"]');
  await S.selectOption('#shop-sort', 'rarity');
  const first = await S.locator('.ware').first().getAttribute('class');
  assert.match(first, /rar-legendary|rar-mythic/);
  await S.selectOption('#shop-filter', 'owned');
  assert.ok(await S.locator('.ware').count() >= 1);
  await S.selectOption('#shop-filter', '');
  await S.evaluate(() => { window.__tb.profile.gems = 999; });
  const gemWare = S.locator('.ware.rar-epic:not(.lvlock):not(.own), .ware.rar-mythic:not(.lvlock):not(.own), .ware.rar-legendary:not(.lvlock):not(.own)').first();
  const gid = await gemWare.getAttribute('data-id');
  await gemWare.click();
  assert.ok(!(await prof()).owned.skin[gid], 'first tap only asks');
  assert.ok(await S.locator('#modal-buy').isVisible()); assert.match(await S.textContent('#buy-yes'), /💎/);
  await shot('v87-02-shop-confirm');
  await S.click('#buy-yes');
  assert.ok((await prof()).owned.skin[gid]);
  await S.click('#modal-shop .modal-x');
  // gear gold bonus after a battle
  await S.click('[data-tab="play"]');
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  await S.click('#btn-ready');
  await S.waitForSelector('.mode-card[data-mode="quick"]');
  await S.click('.mode-card[data-mode="quick"]');
  await S.waitForSelector('#screen-game.active', { timeout: 15000 });
  await S.evaluate(() => window.__tb.net.set('rooms/' + window.__tb.room.code + '/scores/' + window.__tb.myId, 15));
  await S.waitForSelector('#screen-result.active', { timeout: 30000 });
  await S.waitForTimeout(800);
  assert.match(await S.textContent('#purse-note'), /gear gold/);
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 8.7 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
