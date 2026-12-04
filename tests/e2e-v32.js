// Browser test for 3.2 (local mode): 6-mode vote, Chaos Hall, first-game tips,
// chronicle chart, daily quest. iPhone SE portrait + a landscape phone.
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium, devices } = pw;
const assert = require('assert');
const SHOTS = process.argv[2] || require('path').join(__dirname, 'shots');
require('fs').mkdirSync(SHOTS, { recursive: true });
const BASE = 'http://127.0.0.1:8766/?local=1&all=1';

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const watch = (n, p) => {
    p.on('pageerror', e => errors.push(n + ': ' + e.message));
    p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|firebase|Failed to load/i.test(m.text())) errors.push(n + ' console: ' + m.text()); });
  };
  const shot = (p, name) => p.screenshot({ path: SHOTS + '/' + name + '.png' });
  const room = p => p.evaluate(() => window.__tb.room);
  const waitPhase = (p, ph, n, t = 20000) => p.waitForFunction(([ph, n]) => { const r = window.__tb.room; return r && r.round && r.round.phase === ph && r.round.n === n; }, [ph, n], { timeout: t });
  const waitUnlocked = p => p.waitForFunction(() => !document.getElementById('board').classList.contains('locked'), null, { timeout: 12000 });
  const tap = (p, i) => p.click(`#board .tile[data-i="${i}"]`);
  const setPath = (p, path, v) => p.evaluate(([path, v]) => window.__tb.net.set('rooms/' + window.__tb.room.code + '/' + path.replace('$me', window.__tb.myId), v), [path, v]);

  const ctx = await browser.newContext({ ...devices['iPhone SE'] });
  await ctx.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  const S = await ctx.newPage(); watch('S', S);
  await S.goto(BASE);
  await S.waitForTimeout(700);
  assert.equal(await S.locator('#tb-alert').count(), 0, 'no startup alert');
  assert.match(await S.textContent('#build-tag'), /v\d+\.\d+\.\d+/);
  assert.ok((await S.textContent('#quest-text')).length > 3, 'daily quest shown');
  await shot(S, 'v32-01-home-quest');
  await S.fill('#input-name', 'Sir Percy');
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  await S.click('#btn-ready');
  await S.waitForSelector('#screen-vote.active', { timeout: 6000 });
  await S.waitForTimeout(800);
  assert.equal(await S.locator('.mode-card').count(), 19);
  await shot(S, 'v32-02-vote-6');
  const fit = await S.evaluate(() => { const s = document.getElementById('screen-vote'); return [s.scrollHeight, s.clientHeight]; });
  console.log('vote screen fit (SE)', fit);
  await S.click('.mode-card[data-mode="chaos"]');
  await S.waitForSelector('#screen-game.active', { timeout: 10000 });
  let r = await room(S);
  assert.equal(r.mode, 'chaos');
  assert.equal(r.round.kinds.split('').filter(k => k === 'm').length, 8);
  assert.ok(r.round.chest !== null && r.round.chest !== undefined, 'chest in round 1');
  await waitUnlocked(S);
  assert.ok(await S.locator('#coach').isVisible(), 'first-game tip shows');
  assert.match(await S.textContent('#coach'), /CLAIM/);
  await shot(S, 'v32-03-coach');
  const open = r.round.values.map((_, i) => i).filter(i => r.round.used[i] === '0' && i !== r.round.chest);
  await tap(S, open[7]);
  assert.match(await S.textContent('#coach'), /TRAP/);
  await tap(S, open[8]);
  assert.match(await S.textContent('#coach'), /All set/);
  await waitPhase(S, 'reveal', 1);
  await S.waitForTimeout(500);
  assert.match(await S.textContent('#coach'), /falls away/);
  await waitPhase(S, 'choose', 2);
  r = await room(S);
  assert.ok(r.round.chest !== null && r.round.chest !== undefined, 'chest in round 2');
  await waitPhase(S, 'reveal', 2);
  await waitPhase(S, 'choose', 3);
  assert.equal(await S.evaluate(() => window.__tb.profile.coached), true);
  assert.ok(await S.locator('#coach').isHidden(), 'tips done after round 2');
  r = await room(S);
  assert.ok(r.chron && r.chron.r1 && r.chron.r2, 'chronicle recorded');
  await setPath(S, 'scores/$me', 30);
  await S.waitForSelector('#screen-result.active', { timeout: 20000 });
  await S.waitForTimeout(2600);
  assert.ok(await S.locator('#chronicle polyline').count() === 2, 'chart has a line per knight');
  await S.evaluate(() => document.getElementById('chronicle').scrollIntoView({ block: 'center' }));
  await shot(S, 'v32-04-chronicle');
  const deeds = await S.evaluate(() => Object.keys(window.__tb.profile.deeds));
  assert.ok(deeds.includes('chaos'), 'Master of Chaos deed');
  const q = await S.evaluate(() => window.__tb.profile.quest);
  console.log('quest after match', q);
  assert.ok(q && q.day);
  await S.click('#btn-leave-result');
  await S.waitForSelector('#screen-home.active');
  await shot(S, 'v32-05-home-after');
  await ctx.close();

  // landscape vote with 6 modes
  const lctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await lctx.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  const P = await lctx.newPage(); watch('P', P);
  await P.goto(BASE);
  await P.fill('#input-name', 'Lan');
  await P.click('#btn-solo');
  await P.waitForSelector('#screen-lobby.active');
  await P.click('#btn-ready');
  await P.waitForSelector('#screen-vote.active', { timeout: 6000 });
  await P.waitForTimeout(800);
  await shot(P, 'v32-06-landscape-vote');
  await P.click('.mode-card[data-mode="marathon"]');
  await P.waitForSelector('#screen-game.active', { timeout: 10000 });
  assert.equal((await room(P)).mode, 'marathon');
  assert.match(await P.textContent('#hud-target'), /40/);
  await lctx.close();

  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 3.2 PASS');
  await browser.close();
})().catch(e => { console.error('E2E FAIL', e); process.exit(1); });
