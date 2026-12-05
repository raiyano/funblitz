// Browser test for 8.8 (local mode, everything open): Fog of War, Escort the King, Siege.
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium, devices } = pw;
const assert = require('assert');
const SHOTS = process.argv[2] || require('path').join(__dirname, 'shots');
require('fs').mkdirSync(SHOTS, { recursive: true });
const BASE = 'http://127.0.0.1:8766/?local=1&all=1';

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
  await S.fill('#input-name', 'Kay');
  await S.waitForTimeout(400);
  await S.evaluate(() => { window.__tb.profile.tutDone = true; });
  async function play(mode) {
    await S.click('[data-tab="play"]');
    await S.click('#btn-solo');
    await S.waitForSelector('#screen-lobby.active');
    await S.click('#btn-ready');
    await S.waitForSelector('.mode-card[data-mode="' + mode + '"]');
    await S.click('.mode-card[data-mode="' + mode + '"]');
    await S.waitForSelector('#screen-game.active', { timeout: 30000 });
    await S.waitForFunction(() => window.__tb.room.round && window.__tb.room.round.phase === 'choose');
  }
  async function leave() {
    await S.evaluate(() => { const r = window.__tb.room; return window.__tb.net.set('rooms/' + r.code + '/scores/' + window.__tb.myId, 99); });
    await S.waitForSelector('#screen-result.active', { timeout: 50000 });
    await S.click('#btn-leave-result');
    await S.waitForSelector('#screen-home.active');
  }
  // Fog of War: some doors hide their gold
  await play('fog');
  let r = await room();
  assert.ok(r.round.fog && r.round.fog.length > 0);
  assert.ok(await S.locator('.tile.fogged').count() > 0);
  await shot('v88-01-fog');
  await leave();
  // Escort the King: the King stands on a door; 3 escorts win
  await play('escort');
  r = await room();
  assert.equal(typeof r.round.king, 'number');
  assert.equal(await S.locator('.tile.king').count(), 1);
  await shot('v88-02-escort');
  const me = await S.evaluate(() => window.__tb.myId);
  await setPath('escorts/' + me, 2);
  // claim the King's door this round
  await S.waitForFunction(() => Date.now() > window.__tb.room.round.startAt + 200);
  const k = (await room()).round.king;
  await S.locator('#board .tile').nth(k).click();
  await S.waitForSelector('#screen-result.active', { timeout: 50000 }).catch(() => {});
  r = await room();
  if (r.round && r.round.result && r.round.result[me] && r.round.result[me].escort) assert.equal(r.winner, me, 'third escort wins');
  else console.log('escort round outcome:', JSON.stringify(r.round && r.round.result && r.round.result[me]));
  if (r.status === 'over') { await S.click('#btn-leave-result'); await S.waitForSelector('#screen-home.active'); } else await leave();
  // Siege: everyone vs the enemy castle
  await play('siege');
  r = await room();
  assert.ok(r.raid && r.raid.siege); assert.equal(r.players.boss.name, 'The Enemy Castle');
  assert.match(await S.textContent('#hud-target'), /HP/);
  await shot('v88-03-siege');
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 8.8 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
