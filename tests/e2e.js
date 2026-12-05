// Browser test (local mode): 2 players online-style, solo vs 3 computer knights,
// Best of 3 interlude, cards, long-press trap, landscape layout.
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium, devices } = pw;
const assert = require('assert');
const SHOTS = process.argv[2] || require('path').join(__dirname, 'shots');
require('fs').mkdirSync(SHOTS, { recursive: true });
const BASE = 'http://127.0.0.1:8766/?local=1&all=1';

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const watch = (n, p) => {
    p.on('pageerror', e => errors.push(n + ': ' + e.message));
    p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|firebase|Failed to load/i.test(m.text())) errors.push(n + ' console: ' + m.text()); });
  };
  const ctxFor = async dev => { const c = await browser.newContext({ ...devices[dev] }); await c.route(/gstatic|googleapis|jsdelivr/, r => r.abort()); return c; };
  const shot = (p, name) => p.screenshot({ path: SHOTS + '/' + name + '.png' });
  const room = p => p.evaluate(() => window.__tb.room);
  const waitPhase = (p, ph, n, t = 20000) => p.waitForFunction(([ph, n]) => { const r = window.__tb.room; return r && r.round && r.round.phase === ph && r.round.n === n; }, [ph, n], { timeout: t });
  const waitUnlocked = p => p.waitForFunction(() => !document.getElementById('board').classList.contains('locked'), null, { timeout: 12000 });
  const tap = (p, i) => p.click(`#board .tile[data-i="${i}"]`);
  const setScore = (p, v) => p.evaluate(v => window.__tb.net.set('rooms/' + window.__tb.room.code + '/scores/' + window.__tb.myId, v), v);
  const safeDoors = r => r.round.values.map((_, i) => i).filter(i => r.round.used[i] === '0' && r.round.kinds[i] === 'n');

  // ---------------------------------------------------------------- 2 players
  const ctx = await ctxFor('iPhone 13');
  const A = await ctx.newPage(), B = await ctx.newPage();
  watch('A', A); watch('B', B);
  await A.goto(BASE);
  await A.waitForTimeout(700);
  assert.equal(await A.locator('#tb-alert').count(), 0, 'no startup alert');
  await shot(A, '01-home');
  await A.click('#btn-armory'); await A.waitForTimeout(300); await shot(A, '02-armory'); await A.click('#modal-armory .modal-x');
  await A.fill('#input-name', 'Alice');
  await A.click('#btn-create');
  await A.waitForSelector('#screen-lobby.active');
  const code = (await A.textContent('#lobby-code')).trim();
  await B.goto(BASE + '&room=' + code);
  await B.fill('#input-name', 'Bob');
  await B.click('#btn-join');
  await B.waitForSelector('#screen-lobby.active');
  await A.waitForFunction(() => document.querySelectorAll('#player-list li:not(.empty)').length === 2);
  await A.click('#btn-ready'); await B.click('#btn-ready');
  await A.waitForSelector('#screen-vote.active', { timeout: 6000 });
  await A.waitForTimeout(600);
  await A.click('.mode-card[data-mode="quick"]');
  await B.click('.mode-card[data-mode="quick"]');
  await A.waitForTimeout(500);
  await shot(A, '03-vote');
  await A.waitForSelector('#screen-game.active', { timeout: 10000 });
  assert.equal((await room(A)).mode, 'quick');
  assert.equal(await A.locator('#board .tile').count(), 25);

  await waitUnlocked(A); await waitUnlocked(B);
  let r = await room(A);
  const s1 = safeDoors(r).filter(i => i !== r.round.chest);
  const [ca, ta] = [s1[0], s1[1]];
  await tap(A, ca); await tap(A, ta);
  await tap(B, ta); await tap(B, s1[2]);
  await shot(A, '04-choosing');
  await waitPhase(A, 'reveal', 1);
  await A.waitForTimeout(900);
  await shot(A, '05-reveal');
  r = await room(A);
  const myA = r.round.result[await A.evaluate(() => window.__tb.myId)];
  const myB = r.round.result[await B.evaluate(() => window.__tb.myId)];
  assert.equal(myB.outcome, 'trapped'); assert.equal(myB.delta, -3);
  assert.equal(+(await B.textContent('.hp.me .hp-score')), -3);
  assert.equal(+(await A.textContent('.hp.me .hp-score')), myA.delta);
  await A.waitForTimeout(1600);
  await shot(A, '06-doors-falling');

  await waitPhase(A, 'choose', 2); await waitUnlocked(A);
  for (const i of [ca, ta, s1[2]]) assert.ok(await A.locator(`#board .tile[data-i="${i}"]`).isDisabled(), 'tile ' + i + ' fallen');
  // press and hold = trap
  r = await room(A);
  const s2 = safeDoors(r).filter(i => i !== r.round.chest);
  const box = await A.locator(`#board .tile[data-i="${s2[0]}"]`).boundingBox();
  await A.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await A.mouse.down(); await A.waitForTimeout(550); await A.mouse.up();
  let sel = await A.evaluate(() => window.__tb.sel);
  assert.equal(sel.trap, s2[0], 'long press sets trap');
  await setScore(A, 14);
  await A.click('#mode-claim');
  await tap(A, s2[1]);
  await A.waitForSelector('#screen-result.active', { timeout: 40000 });
  await B.waitForSelector('#screen-result.active');
  await A.waitForTimeout(900);
  await shot(A, '07-victory');
  assert.equal(await A.textContent('#result-title'), 'VICTORY');
  assert.equal(await B.textContent('#result-title'), 'DEFEAT');
  assert.equal(await A.evaluate(() => window.__tb.profile.wins), 1);
  await B.click('#btn-rematch');
  await A.waitForSelector('#screen-vote.active', { timeout: 6000 });
  await ctx.close();

  // ---------------------------------------------------------------- solo vs 3 computer knights
  const sctx = await ctxFor('iPhone SE');
  const S = await sctx.newPage(); watch('S', S);
  await S.goto(BASE);
  await S.fill('#input-name', 'Solo');
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  await S.click('#btn-add-bot'); await S.waitForTimeout(150); await S.click('#btn-add-bot');
  await S.waitForFunction(() => document.querySelectorAll('#player-list li:not(.empty)').length === 4);
  assert.ok(await S.locator('#btn-add-bot').isVisible(), 'rooms seat up to 8 now');
  await shot(S, '08-solo-lobby');
  await S.click('#btn-ready');
  await S.waitForSelector('#screen-vote.active', { timeout: 6000 });
  await S.click('.mode-card[data-mode="sudden"]');
  await S.waitForSelector('#screen-game.active', { timeout: 10000 });
  assert.equal(await S.locator('#board .tile').count(), 36);
  assert.equal(await S.locator('.hp').count(), 4);
  // give cards and use Double Trap
  await S.evaluate(() => window.__tb.net.set('rooms/' + window.__tb.room.code + '/cards/' + window.__tb.myId, 'double,shield,scout'));
  await waitUnlocked(S);
  r = await room(S);
  const s3 = safeDoors(r).filter(i => i !== r.round.chest);
  await S.click('.pcard.double');
  await tap(S, s3[0]); await tap(S, s3[1]); await S.click('#mode-claim'); await tap(S, s3[2]);
  sel = await S.evaluate(() => window.__tb.sel);
  assert.deepEqual([sel.trap, sel.trap2, sel.claim, sel.card], [s3[0], s3[1], s3[2], 'double']);
  await shot(S, '09-solo-4p-choosing');
  await waitPhase(S, 'reveal', 1);
  await S.waitForTimeout(900);
  await shot(S, '10-solo-4p-reveal');
  r = await room(S);
  const bots = Object.keys(r.players).filter(id => r.players[id].bot);
  assert.equal(bots.length, 3);
  bots.forEach(id => assert.ok(r.round.result[id].claim != null, 'bot ' + id + ' moved'));
  assert.equal(r.cards[await S.evaluate(() => window.__tb.myId)], 'shield,scout');
  const lay = await S.evaluate(() => { const s = document.getElementById('screen-game'); return [s.scrollHeight, s.clientHeight, document.documentElement.scrollWidth, innerWidth]; });
  console.log('SE game layout', lay);
  assert.ok(lay[0] <= lay[1] + 1 && lay[2] <= lay[3]);
  await setScore(S, 30);
  await S.waitForSelector('#screen-result.active', { timeout: 40000 });
  await S.waitForTimeout(1200);
  await shot(S, '11-solo-result');
  assert.equal(await S.locator('#rank-list li').count(), 4);
  await sctx.close();

  // ---------------------------------------------------------------- best of 3 + landscape
  const lctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await lctx.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  const P = await lctx.newPage(); watch('P', P);
  await P.goto(BASE);
  await P.fill('#input-name', 'Lan');
  await P.click('#btn-solo');
  await P.waitForSelector('#screen-lobby.active');
  await P.click('#btn-ready');
  await P.waitForSelector('#screen-vote.active', { timeout: 6000 });
  await shot(P, '12-landscape-vote');
  await P.click('.mode-card[data-mode="bo3"]');
  await P.waitForSelector('#screen-game.active', { timeout: 10000 });
  await waitUnlocked(P);
  await shot(P, '13-landscape-game');
  const lw = await P.evaluate(() => { const s = document.getElementById('screen-game'); return [s.scrollHeight, s.clientHeight, document.getElementById('board').getBoundingClientRect().height]; });
  console.log('landscape layout', lw);
  assert.ok(lw[0] <= lw[1] + 1 && lw[2] > 200);
  await setScore(P, 40);
  await P.waitForSelector('#screen-result.active', { timeout: 40000 });
  assert.equal(await P.textContent('#result-title'), 'GAME WON');
  await shot(P, '14-bo3-interlude');
  await P.waitForSelector('#screen-game.active', { timeout: 12000 });
  assert.equal((await room(P)).series.game, 2);
  await lctx.close();

  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E PASS');
  await browser.close();
})().catch(e => { console.error('E2E FAIL', e); process.exit(1); });
