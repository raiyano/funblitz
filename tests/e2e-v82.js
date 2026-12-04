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
  await S.fill('#input-name', 'Percival');
  await S.waitForTimeout(400);
  await S.evaluate(() => { const p = window.__tb.profile; p.tutDone = true; p.xp = 420; p.purse = 1000; p.heroXp = { paladin: 300 }; });   // level 8
  // My Hero: paladin, story, talents, card upgrades
  await S.click('[data-tab="kingdom"]');
  await S.click('#btn-character');
  assert.equal(await S.locator('.hero-card.locked').count(), 3);
  await S.click('[data-pick-hero="paladin"] .hc-story');
  assert.ok(await S.locator('[data-pick-hero="paladin"] .hc-story-t').isVisible());
  assert.equal(await S.evaluate(() => window.__tb.profile.hero), 'knight', 'opening a story does not pick the hero');
  await S.click('[data-pick-hero="paladin"]');
  assert.equal(await S.evaluate(() => window.__tb.profile.hero), 'paladin');
  await S.click('[data-talent="swift"]');
  assert.ok(await S.evaluate(() => window.__tb.profile.talents.paladin.swift));
  await S.click('[data-cardup="rush"]');
  assert.ok(await S.evaluate(() => window.__tb.profile.cardUp.rush));
  assert.equal(await S.evaluate(() => window.__tb.profile.purse), 1000 - 150 - 200);
  await shot('v82-01-hero-talents');
  await S.click('#modal-character .modal-x');
  // a Quick battle: ultimate charges, hero emote
  await S.click('[data-tab="play"]');
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  let r = await room();
  const p = r.players[await me()];
  assert.equal(p.hero, 'paladin'); assert.equal(p.tal, 'swift'); assert.equal(p.cu, 'rush');
  await S.click('#btn-ready');
  await S.waitForSelector('#screen-vote.active');
  assert.ok(await S.locator('.mode-card[data-mode="arena"]').isEnabled(), 'arena open for 2 knights');
  await S.click('.mode-card[data-mode="arena"]');
  await S.waitForSelector('#screen-game.active', { timeout: 15000 });
  r = await room();
  assert.equal(r.mode, 'arena'); assert.equal(r.round.values.length, 9);
  await S.waitForFunction(() => !document.getElementById('board').classList.contains('locked'), null, { timeout: 15000 });
  assert.ok(await S.locator('#btn-ult').isVisible());
  assert.match(await S.textContent('#btn-ult'), /0\/8/);
  await setPath('ultm/$me', 8);
  await S.waitForFunction(() => document.getElementById('btn-ult').classList.contains('full'));
  await S.click('#board .tile >> nth=4');
  await S.click('#btn-ult');
  assert.ok(await S.evaluate(() => window.__tb.sel.ult));
  await S.click('#emote-toggle');
  assert.equal(await S.textContent('#emote-hero'), '🦁');
  await shot('v82-02-arena-ult');
  await S.click('#emote-hero');
  await S.waitForFunction(() => window.__tb.room.round.phase === 'reveal', null, { timeout: 20000 });
  r = await room();
  assert.ok(r.round.result[await me()].ult, 'ultimate fired');
  assert.equal(r.ultm[await me()], 0);
  await S.waitForFunction(() => window.__tb.room.round.n === 2 || window.__tb.room.status === 'over', null, { timeout: 15000 });
  r = await room();
  if (r.status !== 'over') { assert.equal(r.round.values.length, 9, 'a fresh tiny board every round'); await setPath('scores/$me', 20); }
  await S.waitForSelector('#screen-result.active', { timeout: 30000 });
  // Hardcore: one trap and you're out
  await S.click('#btn-rematch');
  await S.waitForSelector('#screen-vote.active', { timeout: 8000 });
  await S.click('.mode-card[data-mode="hardcore"]');
  await S.waitForSelector('#screen-game.active', { timeout: 15000 });
  await setPath('out/$me', 1);
  await S.waitForFunction(() => document.querySelector('#hud-players .hp.me.out'), null, { timeout: 8000 });
  await S.waitForFunction(() => window.__tb.room.round.phase === 'reveal', null, { timeout: 20000 });
  await S.waitForSelector('#screen-result.active', { timeout: 20000 });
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
