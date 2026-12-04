// Browser test for 8.17 (local mode): the kingdom around My Castle.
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
  await S.evaluate(() => { const p = window.__tb.profile; p.tutDone = true; p.purse = 1000; p.friends = [{ fc: 'ABC123', name: 'Lina' }]; });
  await S.click('[data-tab="kingdom"]');
  await S.click('#btn-castle');
  assert.ok(await S.locator('#castle-view').isVisible());
  await S.click('#castle-tabs [data-cv="realm"]');
  assert.ok(await S.locator('#realm-view').isVisible());
  assert.ok(await S.locator('#castle-view').isHidden());
  assert.equal(await S.locator('.rv-scene.s-winter').count(), 1, 'December is winter');
  assert.match(await S.textContent('#realm-view'), /Winter/);
  await shot('v817-01-kingdom');
  // pretend 5 hours passed, then collect
  await S.evaluate(() => { window.__tb.profile.realm.t -= 5 * 3600000; window.__tb.profile.realm.guards = 3; });
  await S.click('#castle-tabs [data-cv="realm"]');
  const pend = +(await S.textContent('#realm-pend'));
  assert.ok(pend > 0, 'taxes waiting');
  let before = await S.evaluate(() => window.__tb.profile.purse);
  await S.click('#btn-realm-collect');
  assert.ok(await S.evaluate(b => window.__tb.profile.purse > b, before), 'gold collected');
  assert.equal(+(await S.textContent('#realm-pend')), 0);
  // feed villagers
  await S.evaluate(() => { window.__tb.profile.realm.food = 60; });
  await S.click('#castle-tabs [data-cv="realm"]');
  await S.click('[data-r="feed"]');
  assert.ok(await S.evaluate(() => !!window.__tb.profile.realm.fed));
  assert.ok(await S.locator('[data-r="feed"][disabled]').count());
  // upgrade the farm
  await S.click('#realm-tabs [data-rt="build"]');
  before = await S.evaluate(() => window.__tb.profile.purse);
  await S.click('[data-rb="farm"]'); await S.click('#buy-yes');
  assert.equal(await S.evaluate(() => window.__tb.profile.realm.b.farm), 2);
  assert.ok(await S.evaluate(b => window.__tb.profile.purse < b, before));
  // tax setting
  await S.click('#realm-tabs [data-rt="village"]');
  await S.click('[data-tax="low"]');
  assert.equal(await S.evaluate(() => window.__tb.profile.realm.tax), 'low');
  // council: once per day
  await S.click('#realm-tabs [data-rt="council"]');
  await S.locator('#realm-council [data-council]').first().click();
  assert.ok(await S.evaluate(() => !!window.__tb.profile.realm.council));
  assert.equal(await S.locator('#realm-council [data-council]').count(), 0);
  // law vote: once per day
  await S.locator('[data-law]').first().click();
  assert.ok(await S.evaluate(() => !!window.__tb.profile.realm.lawDay));
  assert.equal(await S.locator('[data-law]').count(), 0);
  // market + trade road
  await S.evaluate(() => { window.__tb.profile.realm.iron = 20; });
  await S.click('#realm-tabs [data-rt="trade"]');
  before = await S.evaluate(() => window.__tb.profile.purse);
  await S.click('[data-sell="iron"]');
  assert.equal(await S.evaluate(b => window.__tb.profile.purse - b, before), 8);
  await S.click('[data-route="ABC123"]'); await S.click('#buy-yes');
  assert.ok(await S.evaluate(() => !!window.__tb.profile.realm.routes.ABC123));
  // hire a guard (room permitting)
  await S.evaluate(() => { window.__tb.profile.realm.guards = 0; });
  await S.click('#realm-tabs [data-rt="village"]');
  await S.click('[data-r="guard"]'); await S.click('#buy-yes');
  assert.equal(await S.evaluate(() => window.__tb.profile.realm.guards), 1);
  await shot('v817-02-kingdom-after');
  // phone fit: nothing wider than the screen
  const over = await S.evaluate(() => { const m = document.querySelector('#modal-castle .modal-card'); return m.scrollWidth - m.clientWidth; });
  assert.ok(over <= 1, 'no sideways overflow');
  // back to the castle tab still works
  await S.click('#castle-tabs [data-cv="castle"]');
  assert.ok(await S.locator('#castle-parts li').count() > 0);
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 8.17 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
