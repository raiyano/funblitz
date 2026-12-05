// Browser test for 4.0 (local mode): heroes, halls, weekly events, settings,
// replays (in-game and from a link), tournament with 8 seats, spectators.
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
  const ctxFor = async (dev, extra) => { const c = await browser.newContext({ ...(dev ? devices[dev] : {}), ...(extra || {}) }); await c.route(/gstatic|googleapis|jsdelivr/, r => r.abort()); return c; };
  const shot = (p, name) => p.screenshot({ path: SHOTS + '/' + name + '.png' });
  const room = p => p.evaluate(() => window.__tb.liveRoom || window.__tb.room);
  const waitPhase = (p, ph, n, t = 35000) => p.waitForFunction(([ph, n]) => { const r = window.__tb.room; return r && r.round && r.round.phase === ph && r.round.n === n; }, [ph, n], { timeout: t });
  const waitUnlocked = p => p.waitForFunction(() => !document.getElementById('board').classList.contains('locked'), null, { timeout: 45000 });
  const setPath = (p, path, v) => p.evaluate(([path, v]) => window.__tb.net.set('rooms/' + window.__tb.liveRoom.code + '/' + path.replace('$me', window.__tb.myId), v), [path, v]);

  // ---------------------------------------------------- solo: mage, moat hall, dragon week
  const ctx = await ctxFor('iPhone SE');
  const S = await ctx.newPage(); watch('S', S);
  await S.goto(BASE);
  await S.waitForTimeout(600);
  assert.equal(await S.locator('#tb-alert').count(), 0, 'no startup alert');
  assert.match(await S.textContent('#build-tag'), /v\d+\.\d+\.\d+/);
  await S.click('#btn-settings');
  assert.ok(await S.locator('#set-music.on').count() === 1, 'music on by default');
  await S.click('#set-music');
  assert.ok(await S.locator('#set-music.on').count() === 0);
  await S.click('#set-music');
  await shot(S, 'v40-01-settings');
  await S.click('#modal-settings .modal-x');
  await S.fill('#input-name', 'Merlin');
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  await S.click('#lobby-hero'); await S.click('[data-pick-hero="mage"]'); await S.click('#modal-character .modal-x');
  await S.click('#btn-field');
  await S.click('.chip[data-map="moat"]');
  await S.click('.chip[data-event="dragon"]');
  await S.click('#modal-field .modal-x');
  await S.waitForFunction(() => { const r = window.__tb.room; return r.map === 'moat' && r.event === 'dragon' && r.players[window.__tb.myId].hero === 'mage'; });
  await S.evaluate(() => document.querySelector('.opts').scrollIntoView({ block: 'center' }));
  await shot(S, 'v40-02-lobby-options');
  await S.click('#btn-ready');
  await S.waitForSelector('#screen-vote.active', { timeout: 6000 });
  assert.equal(await S.locator('.mode-card:not(.surprise)').count(), 19);
  await S.waitForTimeout(700);
  await shot(S, 'v40-03-vote');
  await S.click('.mode-card[data-mode="marathon"]');
  await S.waitForSelector('#screen-game.active', { timeout: 20000 });
  let r = await room(S);
  assert.equal(r.round.map, 'moat');
  assert.equal(await S.locator('#board .tile.water').count(), 8);
  assert.equal(await S.locator('#board .tile.bridge').count(), 4);
  assert.ok(typeof r.round.dragon === 'number', 'dragon door');
  assert.equal(await S.locator('#board .tile.dragon').count(), 1);
  await waitUnlocked(S);
  assert.match(await S.textContent('#btn-ability'), /Frost/);
  await S.click('#btn-ability');
  const open = r.round.values.map((_, i) => i).filter(i => r.round.used[i] === '0' && i !== r.round.dragon && i !== r.round.chest);
  await S.click(`#board .tile[data-i="${open[5]}"]`);
  await S.waitForFunction(i => { const r = window.__tb.room; return r.round.frozen && r.round.frozen.i === i; }, open[5]);
  await S.waitForSelector(`#board .tile.iced[data-i="${open[5]}"]`);
  await S.click(`#board .tile[data-i="${open[0]}"]`);
  await S.click(`#board .tile[data-i="${r.round.dragon}"]`);   // trap the dragon
  const sel = await S.evaluate(() => window.__tb.sel);
  assert.deepEqual([sel.claim, sel.trap], [open[0], r.round.dragon]);
  await shot(S, 'v40-04-moat-dragon-frost');
  await waitPhase(S, 'reveal', 1);
  r = await room(S);
  const me = await S.evaluate(() => window.__tb.myId);
  assert.equal(r.round.result[me].ab, 'freeze');
  assert.equal(r.round.result[me].slay, 3, 'slew the dragon');
  assert.equal(r.abil[me], 1);
  await S.waitForTimeout(1200);
  await shot(S, 'v40-05-reveal');
  await waitPhase(S, 'choose', 2);
  await waitUnlocked(S);
  assert.ok(await S.locator('#btn-ability').isDisabled(), 'frost cooling down');
  await waitPhase(S, 'reveal', 2);
  await setPath(S, 'scores/$me', 45);
  await S.waitForSelector('#screen-result.active', { timeout: 70000 });
  await S.waitForTimeout(800);
  assert.ok(await S.locator('#replay-row').isVisible(), 'replay buttons');
  const link = await S.evaluate(() => window.__tb.replayLink());
  console.log('replay link length', link.length);
  assert.ok(link.length < 6000);
  await S.click('#btn-watch-replay');
  await S.waitForSelector('body.replaying #screen-game.active');
  assert.match(await S.textContent('#rp-round'), /Round 1 \/ \d/);
  await S.waitForTimeout(1500);
  await shot(S, 'v40-06-replay');
  await S.click('#rp-next');
  assert.match(await S.textContent('#rp-round'), /Round 2 \/ \d/);
  await S.click('#rp-exit');
  await S.waitForSelector('#screen-result.active');
  assert.equal(await S.evaluate(() => document.body.classList.contains('replaying')), false);
  await ctx.close();

  // ---------------------------------------------------- shared replay link on another phone
  const lctx = await ctxFor('Pixel 7');
  const V = await lctx.newPage(); watch('V', V);
  await V.goto(link);
  await V.waitForSelector('body.replaying #screen-game.active', { timeout: 5000 });
  assert.equal(await V.locator('#board .tile.water').count(), 8);
  await V.waitForTimeout(1800);
  await shot(V, 'v40-07-replay-from-link');
  await V.click('#rp-exit');
  await V.waitForSelector('#screen-home.active');
  await lctx.close();

  // ---------------------------------------------------- tournament: 2 humans + 3 bots = 5 seats → 8-knight bracket
  const tctx = await ctxFor('iPhone 13');
  const A = await tctx.newPage(), B = await tctx.newPage(), C = await tctx.newPage();
  watch('A', A); watch('B', B); watch('C', C);
  await A.goto(BASE);
  await A.fill('#input-name', 'Arthur');
  await A.click('#btn-create');
  await A.waitForSelector('#screen-lobby.active');
  const code = (await A.textContent('#lobby-code')).trim();
  await B.goto(BASE + '&room=' + code);
  await B.fill('#input-name', 'Bedivere');
  await B.click('#btn-join');
  await B.waitForSelector('#screen-lobby.active');
  for (let k = 0; k < 3; k++) { await A.click('#btn-add-bot'); await A.waitForTimeout(150); }
  await A.waitForFunction(() => Object.keys(window.__tb.room.players).length === 5);
  assert.match(await A.textContent('#lobby-hint'), /Tournament/);
  await shot(A, 'v40-08-lobby-5');
  await A.click('#btn-ready'); await B.click('#btn-ready');
  await A.waitForSelector('#screen-vote.active', { timeout: 6000 });
  assert.ok(await A.locator('.mode-card[data-mode="classic"]').isDisabled());
  await A.click('.mode-card[data-mode="tourney"]');
  await B.waitForSelector('#screen-vote.active'); await B.click('.mode-card[data-mode="tourney"]');
  await A.waitForSelector('#screen-game.active', { timeout: 45000 });
  r = await room(A);
  assert.equal(r.mode, 'tourney');
  assert.equal(r.tourney.slots.split(',').length, 8);
  assert.equal(r.bout.split(',').length, 2);
  // a watcher joins mid-battle
  await C.goto(BASE + '&room=' + code);
  await C.fill('#input-name', 'Gawain');
  await C.click('#btn-join');
  // 9.0: watchers and waiting knights sit in the Tournament Hall, and can watch the live bout from there
  await C.waitForSelector('#screen-thall.active', { timeout: 15000 });
  await C.click('#th-live [data-watch]');
  await C.waitForSelector('#screen-game.active', { timeout: 15000 });
  assert.ok(await C.evaluate(() => document.body.classList.contains('spectating')), 'watcher spectates');
  await C.waitForTimeout(800);
  await shot(C, 'v40-09-watcher');
  const ids = { A: await A.evaluate(() => window.__tb.myId), B: await B.evaluate(() => window.__tb.myId) };
  let bouts = 0, shotBracket = false;
  for (;;) {
    r = await room(A);
    if (r.status === 'over' && r.final) break;
    if (r.status === 'playing' && r.round && r.round.phase === 'choose') {
      const b = r.bout.split(',');
      const pick = b.includes(ids.A) ? ids.A : b.includes(ids.B) ? ids.B : b[0];
      const other = b.find(x => x !== pick && (x === ids.A || x === ids.B));
      if (other) assert.ok(!(await (other === ids.A ? A : B).evaluate(() => document.body.classList.contains('spectating'))));
      const out = [ids.A, ids.B].find(x => !b.includes(x));
      if (out && bouts === 0) await (out === ids.A ? A : B).waitForSelector('#screen-thall.active', { timeout: 5000 });
      await A.evaluate(([id, mid]) => window.__tb.net.set('rooms/' + window.__tb.room.code + '/scores/' + id, 20), [pick, r.matchId]);
      bouts++;
      await A.waitForFunction(mid => { const r = window.__tb.room; return r.status === 'over' && r.matchId === mid; }, r.matchId, { timeout: 45000 });
      if (!shotBracket) { await A.waitForTimeout(1500); await shot(A, 'v40-10-bracket'); shotBracket = true; }
      continue;
    }
    await A.waitForTimeout(400);
  }
  console.log('human bouts played', bouts, 'champion', r.winner, 'wins', r.tourney.wins);
  assert.ok(bouts >= 1 && bouts <= 6);
  assert.equal(r.tourney.wins.split(',').length, 7);
  await A.waitForTimeout(1500);
  await shot(A, 'v40-11-champion');
  assert.ok(await A.locator('#bracket .bk-col').count() === 3);
  await tctx.close();

  // ---------------------------------------------------- landscape dungeon
  const pctx = await ctxFor(null, { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const P = await pctx.newPage(); watch('P', P);
  await P.goto(BASE);
  await P.fill('#input-name', 'Lan');
  await P.click('#btn-solo');
  await P.waitForSelector('#screen-lobby.active');
  await P.click('#btn-field'); await P.click('.chip[data-map="tower"]'); await P.click('#modal-field .modal-x');
  await P.click('#lobby-hero'); await P.click('[data-pick-hero="thief"]'); await P.click('#modal-character .modal-x');
  await P.waitForFunction(() => window.__tb.room.map === 'tower');
  await P.click('#btn-ready');
  await P.waitForSelector('#screen-vote.active', { timeout: 6000 });
  await P.waitForTimeout(700);
  await shot(P, 'v40-12-landscape-vote');
  await P.click('.mode-card[data-mode="quick"]');
  await P.waitForSelector('#screen-game.active', { timeout: 20000 });
  await waitUnlocked(P);
  assert.equal(await P.locator('#board .tile.wall').count(), 8);
  await P.click('#btn-ability');
  await shot(P, 'v40-13-landscape-tower');
  const lw = await P.evaluate(() => { const s = document.getElementById('screen-game'); return [s.scrollHeight, s.clientHeight]; });
  assert.ok(lw[0] <= lw[1] + 1, 'landscape fits ' + lw);
  await pctx.close();

  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 4.0 PASS');
  await browser.close();
})().catch(e => { console.error('E2E FAIL', e); process.exit(1); });
