// Browser test for 6.0 stage 1 (local mode): Boss Raid, sudden-death duel, weather, Squire's Training.
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium, devices } = pw;
const assert = require('assert');
const SHOTS = process.argv[2] || require('path').join(__dirname, 'shots');
require('fs').mkdirSync(SHOTS, { recursive: true });
const BASE = 'http://127.0.0.1:8766/?local=1';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const watch = (n, p) => {
    p.on('pageerror', e => errors.push(n + ': ' + e.message));
    p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|firebase|Failed to load/i.test(m.text())) errors.push(n + ' console: ' + m.text()); });
  };
  const ctxFor = async dev => { const c = await browser.newContext({ ...devices[dev] }); await c.route(/gstatic|googleapis|jsdelivr/, r => r.abort()); return c; };
  const shot = (p, name) => p.screenshot({ path: SHOTS + '/' + name + '.png' });
  const room = p => p.evaluate(() => window.__tb.room);
  const unlocked = p => p.waitForFunction(() => !document.getElementById('board').classList.contains('locked'), null, { timeout: 15000 });
  const setPath = (p, path, v) => p.evaluate(([path, v]) => window.__tb.net.set('rooms/' + window.__tb.room.code + '/' + path.replace('$me', window.__tb.myId), v), [path, v]);

  const ctx = await ctxFor('iPhone SE');
  const S = await ctx.newPage(); watch('S', S);
  await S.goto(BASE);
  await S.waitForTimeout(500);
  // ---- Squire's Training: card on home, list, practice battle with Old Sir Tutor
  assert.match(await S.textContent('#train-prog'), /^0\/12$/);
  await S.click('[data-tab="progress"]');
  await S.click('#train-card');
  assert.equal(await S.locator('#train-list li').count(), 12);
  await shot(S, 'v60-01-training');
  await S.fill('#input-name', 'Gawain').catch(() => {});
  await S.click('#btn-lesson');
  await S.waitForSelector('#screen-lobby.active');
  let r = await room(S);
  assert.ok(Object.values(r.players).some(p => p.name === 'Old Sir Tutor' && p.level === 'easy'));
  // weather: rain
  await S.click('[data-wx="rain"]');
  await S.waitForFunction(() => window.__tb.room.weather === 'rain');
  await S.click('#btn-ready');
  await S.waitForSelector('#screen-vote.active');
  // ---- Boss Raid
  assert.equal(await S.locator('.mode-card').count(), 12);
  await S.click('.mode-card[data-mode="raid"]');
  await S.waitForSelector('#screen-game.active', { timeout: 10000 });
  r = await room(S);
  assert.equal(r.mode, 'raid'); assert.ok(r.players.boss && r.players.boss.boss);
  assert.equal(r.teams.boss, 'B'); assert.equal(r.raid.hp, 32);
  assert.equal(r.round.wx, 'rain');
  assert.match(await S.innerHTML('#hud-target'), /HP/);
  assert.ok(await S.locator('#hud-players .hp.boss').count());
  await unlocked(S);
  await shot(S, 'v60-02-raid');
  await S.click('#board .tile:not(.fallen) >> nth=2'); await S.click('#board .tile:not(.fallen) >> nth=9');
  await S.click('#emote-toggle'); await S.click('.throw-row button[data-s="2"]');
  await S.click('#hud-players .hp.boss', { force: true });
  await S.waitForFunction(() => window.__tb.room.round.phase === 'reveal', null, { timeout: 20000 });
  r = await room(S);
  assert.equal(r.round.result.boss.card, 'double', 'boss sets two traps');
  await S.waitForTimeout(1200);
  await setPath(S, 'scores/$me', 60);
  await S.waitForSelector('#screen-result.active', { timeout: 20000 });
  await S.waitForTimeout(1200);
  assert.equal(await S.textContent('#result-title'), 'BOSS SLAIN');
  await shot(S, 'v60-03-raid-won');
  const prof = await S.evaluate(() => window.__tb.profile.train);
  assert.ok(prof.raid && prof.weather && prof.sticker && prof.play, 'lessons ticked: ' + JSON.stringify(prof));
  // ---- the boss goes home; then a tie forces a sudden-death duel (fog this time)
  await S.click('#btn-rematch');
  await S.waitForSelector('#screen-vote.active', { timeout: 8000 });
  assert.ok(!(await room(S)).players.boss, 'boss removed after the raid');
  await S.evaluate(() => window.__tb.net.set('rooms/' + window.__tb.room.code + '/weather', 'fog'));
  await S.click('.mode-card[data-mode="quick"]');
  await S.waitForSelector('#screen-game.active', { timeout: 10000 });
  await unlocked(S);
  assert.ok(await S.locator('.tile.fogged').count() > 0, 'fog hides doors');
  await shot(S, 'v60-04-fog');
  await S.waitForFunction(() => window.__tb.room.round.phase === 'reveal', null, { timeout: 20000 });
  assert.equal(await S.locator('.tile.fogged').count(), 0, 'fog lifts at the reveal');
  await S.evaluate(() => { const r = window.__tb.room; const ids = Object.keys(r.players); const s = {}; ids.forEach(i => s[i] = 20);
    window.__tb.net.set('rooms/' + r.code + '/scores', s); window.__tb.net.set('rooms/' + r.code + '/duel', ids.join(',')); });
  await S.waitForFunction(() => window.__tb.room.round && window.__tb.room.round.duel, null, { timeout: 15000 });
  assert.equal(await S.locator('#board .tile').count(), 9);
  await S.waitForTimeout(900);
  await shot(S, 'v60-05-duel');
  await unlocked(S);
  await S.click('#board .tile >> nth=4');
  await S.waitForSelector('#screen-result.active', { timeout: 60000 });
  r = await room(S);
  assert.ok(r.round.duelWon && !r.bout);
  assert.equal(await S.locator('.rank-list li').count(), 2);
  await ctx.close();

  // ---- logic: duel helpers and raid winner
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 6.0 PASS');
  await browser.close();
})().catch(e => { console.error('E2E FAIL', e); process.exit(1); });
