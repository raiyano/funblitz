// Browser test for 8.4 (local mode): story scenes, hearts boss battles, chapter 3, one-tap sign-in card.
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
  const setPath = (path, v) => S.evaluate(([path, v]) => window.__tb.net.set('rooms/' + window.__tb.room.code + '/' + path.replace('$me', window.__tb.myId), v), [path, v]);
  await S.goto(BASE);
  await S.fill('#input-name', 'Gareth');
  await S.waitForTimeout(400);
  await S.evaluate(() => { const p = window.__tb.profile; p.tutDone = true; p.xp = 420; p.climb.best = 17; });
  // the one-tap sign-in card (hidden in local mode; shown here only to check the look)
  await S.evaluate(() => { document.getElementById('signin-card').hidden = false; });
  assert.match(await S.textContent('#btn-signin'), /Continue with Google/);
  await shot('v84-01-signin');
  await S.evaluate(() => { document.getElementById('signin-card').hidden = true; });
  // story map: 3 chapters, boss floors
  await S.click('#btn-climb');
  assert.equal(await S.locator('#floors li.floor').count(), 23);
  assert.equal(await S.locator('#floors .chapter-h').count(), 4);
  assert.equal(await S.locator('#floors li.bossfight').count(), 12);
  await shot('v84-02-chapters');
  // intro scene for the Tower Top boss battle
  await S.click('#floors button[data-floor="7"]'); await S.click('#climb-go'); await S.waitForTimeout(1700);
  await S.waitForSelector('#modal-story:not([hidden])');
  assert.match(await S.textContent('#story-name'), /Dragon Lord/);
  await shot('v84-03-story');
  await S.click('#story-next');
  assert.match(await S.textContent('#story-name'), /Wren/);
  await S.click('#story-next'); await S.click('#story-next');
  await S.waitForSelector('#screen-lobby.active');
  await S.click('#btn-ready');
  await S.waitForSelector('#screen-game.active', { timeout: 15000 });
  await S.waitForFunction(() => window.__tb.room.round);
  assert.equal(await S.locator('.hp-hearts .ht').count(), 6, '3 hearts each');
  let r = await room();
  const bossId = Object.keys(r.players).find(id => r.players[id].bot);
  // the boss loses two hearts
  await setPath('hits/' + bossId, 2);
  await S.waitForTimeout(500);
  assert.equal(await S.locator('.hp-hearts .ht.lost').count(), 2);
  await shot('v84-04-hearts');
  // knock the boss out: the next round ends the battle in your favour
  await setPath('hits/' + bossId, 3);
  await setPath('out/' + bossId, 1);
  await S.waitForSelector('#screen-result.active', { timeout: 50000 });
  r = await room();
  assert.equal(r.winner, await S.evaluate(() => window.__tb.myId), 'knocking out every boss wins');
  await S.waitForSelector('#modal-story:not([hidden])', { timeout: 6000 });
  assert.match(await S.textContent('#story-line'), /crown/);
  await shot('v84-05-ending');
  await S.click('#story-skip');
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 8.4 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
