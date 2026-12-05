// Browser test for 8.5 (local mode): story choices and endings, comic panel, minions, boss phases across boards, rage, taunts, chapter 4.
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
  const room = () => S.evaluate(() => window.__tb.room);
  const setPath = (path, v) => S.evaluate(([path, v]) => window.__tb.net.set('rooms/' + window.__tb.room.code + '/' + path.replace('$me', window.__tb.myId), v), [path, v]);
  await S.goto(BASE);
  await S.fill('#input-name', 'Lancel');
  await S.waitForTimeout(400);
  await S.evaluate(() => { const p = window.__tb.profile; p.tutDone = true; p.xp = 4560; p.purse = 0; p.climb.best = 22; p.climb.stars[5] = 1; });
  // a story choice (replaying floor 6's story)
  await S.click('#btn-climb');
  assert.equal(await S.locator('#floors .chapter-h').count(), 4);
  await S.click('#floors button[data-floor="5"]'); await S.click('#climb-story');
  await S.waitForSelector('#modal-story:not([hidden])');
  assert.ok(await S.locator('#story-panel').isVisible());
  await S.click('#story-skip');                       // skipping still stops at the choice
  await S.waitForSelector('#story-choices:not([hidden])');
  await shot('v85-01-choice');
  await S.click('#story-choices [data-opt="1"]');      // take the loot
  let prof = await S.evaluate(() => window.__tb.profile);
  assert.equal(prof.story.thief, 'iron'); assert.equal(prof.purse, 20);
  await S.click('#story-next');
  await S.waitForSelector('#modal-story', { state: 'hidden' });
  // replaying again doesn't ask twice (or pay twice)
  await S.click('#floors button[data-floor="5"]'); await S.click('#climb-story');
  await S.click('#story-skip');
  await S.waitForSelector('#modal-story', { state: 'hidden' });
  assert.equal(await S.evaluate(() => window.__tb.profile.purse), 20);
  await S.evaluate(() => { const st = window.__tb.profile.story; st.mort = 'mercy'; st.king = 'mercy'; st.witch = 'mercy'; });
  // the final boss: Morvane + a minion, fights across 3 boards
  await S.click('#floors button[data-floor="17"]'); await S.click('#climb-go'); await S.waitForTimeout(1700);
  await S.waitForSelector('#sp-stamp:not([hidden])');
  assert.match(await S.textContent('#sp-stamp'), /FINAL BOSS/);
  await shot('v85-02-boss-intro');
  await S.click('#story-skip');
  await S.waitForSelector('#screen-lobby.active');
  await S.click('#btn-ready');
  await S.waitForSelector('#screen-game.active', { timeout: 15000 });
  await S.waitForFunction(() => window.__tb.room.round);
  let r = await room();
  const bots = Object.keys(r.players).filter(id => r.players[id].bot);
  const boss = bots.find(id => !r.players[id].minion), minion = bots.find(id => r.players[id].minion);
  assert.ok(boss && minion, 'boss and minion');
  assert.equal(r.round.map, 'tower');
  // hearts: me 3, Morvane 6, minion 1
  assert.equal(await S.locator('.hp-hearts .ht').count(), 10);
  // phase 2 once Morvane has lost 2 hearts
  await setPath('hits/' + boss, 2);
  await S.waitForFunction(() => window.__tb.room.phase === 1, null, { timeout: 50000 });
  await S.waitForFunction(() => window.__tb.room.round && window.__tb.room.round.map === 'moat', null, { timeout: 50000 });
  // rage on the last heart
  await setPath('hits/' + boss, 5);
  await S.waitForFunction(b => window.__tb.room.rage && window.__tb.room.rage[b], boss, { timeout: 50000 });
  await S.waitForSelector('.hp.rage');
  await shot('v85-03-rage-phase');
  // knocking out the minion alone doesn't win
  await setPath('out/' + minion, 1);
  await S.waitForTimeout(500);
  r = await room();
  assert.notEqual(r.status, 'over');
  await setPath('hits/' + boss, 6); await setPath('out/' + boss, 1);
  await S.waitForSelector('#screen-result.active', { timeout: 50000 });
  r = await room();
  assert.equal(r.winner, await S.evaluate(() => window.__tb.myId));
  // the ending follows your choices (3 kind out of 4)
  await S.waitForSelector('#modal-story:not([hidden])', { timeout: 6000 });
  let saw = '';
  for (let i = 0; i < 8; i++) { saw += await S.textContent('#story-line') + ' | '; if (await S.locator('#modal-story').isHidden()) break; await S.click('#story-next'); }
  assert.match(saw, /Kind Knight/, saw);
  await shot('v85-04-ending');
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 8.5 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
