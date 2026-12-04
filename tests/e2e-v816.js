// Browser test for 8.16 (local mode): Queen Amara's Court: people, tales, Ember quest, village requests, music.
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
  await S.evaluate(() => { const p = window.__tb.profile; p.tutDone = true; p.climb.best = 10; p.purse = 0; });
  await S.click('#btn-court');
  assert.equal(await S.locator('#court-body .court-step').count(), 5, 'the guide comes first');
  await S.click('#court-body [data-go="court"]');
  // people: met characters open a profile, unmet ones are hidden
  assert.ok(await S.locator('#court-body [data-cast="wren"]').count());
  assert.ok(await S.locator('#court-body .cast-card.locked').count() >= 1, 'Ember not met yet');
  await S.click('#court-body [data-cast="morvane"]');
  assert.match(await S.textContent('#cast-bio'), /Halric/);
  await shot('v816-01-people');
  // tales: read Wren's first tale (with a choice) for gold
  await S.click('#court-tabs [data-ct="tales"]');
  assert.equal(await S.locator('#court-body [data-tale]').count(), 3, 'floor 10 opens w1, w2 and m1; w3, m2 and m3 stay locked');
  await S.click('#court-body [data-tale="w1"]');
  await S.waitForSelector('#modal-story:not([hidden])');
  assert.match(await S.textContent('#story-chap'), /Wren/);
  for (let i = 0; i < 12; i++) {
    if (await S.locator('#modal-story').isHidden()) break;
    if (await S.locator('#story-choices button').first().isVisible().catch(() => false)) await S.locator('#story-choices button').first().click();
    else await S.click('#story-next');
    await S.waitForTimeout(120);
  }
  await S.waitForSelector('#modal-court:not([hidden])');
  assert.equal(await S.evaluate(() => window.__tb.profile.purse), 15);
  assert.equal(await S.evaluate(() => window.__tb.profile.story.wren1), 'kind');
  // Ember: take the egg, win 2 battles (counted), claim
  await S.click('#court-tabs [data-ct="ember"]');
  await S.click('#ember-start');
  assert.ok(await S.locator('#ember-claim[disabled]').count());
  await S.evaluate(() => { window.__tb.profile.life.wins += 2; });
  await S.click('#court-tabs [data-ct="ember"]');
  await S.click('#ember-claim');
  await S.waitForSelector('#modal-story:not([hidden])');
  await S.click('#story-next'); await S.click('#story-next');
  await S.waitForSelector('#modal-court:not([hidden])');
  assert.equal(await S.evaluate(() => window.__tb.profile.ember.step), 1);
  await shot('v816-02-ember');
  // village requests
  await S.click('#court-tabs [data-ct="village"]');
  assert.equal(await S.locator('#court-body [data-req]').count(), 3);
  await S.evaluate(() => { const l = window.__tb.profile.life; l.wins += 5; l.games += 5; l.sprung += 5; l.safe += 10; l.treasure += 3; l.arcade += 1; });
  await S.click('#court-tabs [data-ct="village"]');
  const before = await S.evaluate(() => window.__tb.profile.purse);
  await S.locator('#court-body [data-req]:not([disabled])').first().click();
  assert.ok(await S.evaluate(b => window.__tb.profile.purse > b, before));
  await shot('v816-03-village');
  // music
  await S.click('#court-tabs [data-ct="music"]');
  assert.equal(await S.locator('#court-body [data-song]').count(), 8);
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 8.16 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
