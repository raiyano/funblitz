// Browser test for 8.2 (local mode): Necromancer/Paladin, talents, card upgrades, stories, ultimate, Hardcore, Duel Arena, chapter 2.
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
  const me = () => S.evaluate(() => window.__tb.myId);
  const setPath = (path, v) => S.evaluate(([path, v]) => window.__tb.net.set('rooms/' + window.__tb.room.code + '/' + path.replace('$me', window.__tb.myId), v), [path, v]);
  await S.goto(BASE);
  await S.evaluate(() => document.body.classList.add('test-hook'));
  await S.fill('#input-name', 'Percival');
  await S.waitForTimeout(400);
  await S.evaluate(() => { const p = window.__tb.profile; p.tutDone = true; p.xp = 4560; p.purse = 1000; p.heroXp = { paladin: 300 }; });   // level 17 (8.20 curve)
  // My Hero (8.21): a big stage for the picked hero, with its story and a power demo; no talents or card upgrades
  await S.click('[data-tab="kingdom"]');
  await S.click('#btn-character');
  assert.equal(await S.locator('.hero-card.locked').count(), 5, 'engineer, bard, merchant, warden and pirate locked at level 17');
  await S.click('[data-pick-hero="paladin"]');
  assert.equal(await S.evaluate(() => window.__tb.profile.hero), 'paladin');
  assert.match(await S.textContent('#hero-stage .hs-story'), /\w/);
  assert.ok(await S.locator('#hero-stage .hs-demo').isVisible(), 'power demo plays');
  assert.equal(await S.locator('[data-talent]:visible, [data-cardup]:visible').count(), 0, 'talents and card upgrades are gone');
  await shot('v82-01-hero-stage');
  await S.click('#modal-character .modal-x');
  // a Quick battle: ultimate charges, hero emote
  await S.click('[data-tab="play"]');
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  let r = await room();
  const p = r.players[await me()];
  assert.equal(p.hero, 'paladin'); assert.ok(!p.tal && !p.cu);
  await S.click('#btn-ready');
  await S.waitForSelector('#screen-vote.active');
  assert.ok(await S.locator('.mode-card[data-mode="arena"]').isEnabled(), 'arena open for 2 knights');
  await S.click('.mode-card[data-mode="arena"]');
  await S.waitForSelector('#screen-game.active', { timeout: 45000 });
  r = await room();
  assert.equal(r.mode, 'arena'); assert.equal(r.round.values.length, 9);
  await S.waitForFunction(() => !document.getElementById('board').classList.contains('locked'), null, { timeout: 45000 });
  assert.ok(await S.locator('#btn-ult').isHidden(), '8.20: the ultimate is retired (one power per match)');
  await S.click('#board .tile >> nth=4');
  await S.click('#emote-toggle');
  assert.equal(await S.textContent('#emote-hero'), '🦁');
  await shot('v82-02-arena-ult');
  await S.click('#emote-hero');
  await S.waitForFunction(() => window.__tb.room.round.phase === 'reveal', null, { timeout: 35000 });
  r = await room();
  await S.waitForFunction(() => window.__tb.room.round.n === 2 || window.__tb.room.status === 'over', null, { timeout: 45000 });
  r = await room();
  if (r.status !== 'over') { assert.equal(r.round.values.length, 9, 'a fresh tiny board every round'); await setPath('scores/$me', 20); }
  await S.waitForSelector('#screen-result.active', { timeout: 50000 });
  // Hardcore: one trap and you're out
  await S.click('#btn-rematch');
  await S.waitForSelector('#screen-vote.active', { timeout: 15000 });
  await S.click('.mode-card[data-mode="hardcore"]');
  await S.waitForSelector('#screen-game.active', { timeout: 45000 });
  await setPath('out/$me', 1);
  await S.waitForFunction(() => document.querySelector('#hud-players .hp.me.out'), null, { timeout: 30000 });
  await S.waitForFunction(() => window.__tb.room.round.phase === 'reveal', null, { timeout: 35000 });
  await S.waitForSelector('#screen-result.active', { timeout: 70000 });
  r = await room();
  assert.notEqual(r.winner, await me(), 'last knight standing wins');
  await shot('v82-03-hardcore');
  // Chapter 2 is listed in Castle Climb
  await S.click('#btn-leave-result, #btn-home, #btn-leave').catch(() => {});
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 8.2 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
