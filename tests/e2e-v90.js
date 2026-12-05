// Browser test for 9.0 (local mode): Tournament Hall (the wait between bouts), new bracket,
// computer bouts running side by side, calls and cheers, simpler result screen,
// Team Battle with your ally's picks and traps shown live.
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
  const ctxFor = async dev => { const c = await browser.newContext({ ...devices[dev] }); await c.route(/gstatic|googleapis|jsdelivr/, r => r.abort()); return c; };
  const shot = (p, name) => p.screenshot({ path: SHOTS + '/' + name + '.png' });
  const room = p => p.evaluate(() => window.__tb.room);
  const waitUnlocked = p => p.waitForFunction(() => !document.getElementById('board').classList.contains('locked'), null, { timeout: 25000 });
  const setPath = (p, path, v) => p.evaluate(([path, v]) => window.__tb.net.set('rooms/' + window.__tb.room.code + '/' + path.replace('$me', window.__tb.myId), v), [path, v]);
  const quiet = p => p.evaluate(() => { window.__tb.profile.tutDone = true; window.__tb.profile.coached = true; });

  // ---------------------------------------------------- tournament: 3 humans + 2 bots → 8-knight bracket
  const tctx = await ctxFor('iPhone 13');
  const A = await tctx.newPage(), B = await tctx.newPage(), C = await tctx.newPage();
  watch('A', A); watch('B', B); watch('C', C);
  await A.goto(BASE); await A.fill('#input-name', 'Arthur'); await quiet(A);
  await A.click('#btn-create');
  await A.waitForSelector('#screen-lobby.active');
  const code = (await A.textContent('#lobby-code')).trim();
  for (const [P, n] of [[B, 'Bedivere'], [C, 'Gawain']]) {
    await P.goto(BASE + '&room=' + code); await P.fill('#input-name', n); await quiet(P);
    await P.click('#btn-join'); await P.waitForSelector('#screen-lobby.active');
  }
  for (let k = 0; k < 2; k++) { await A.click('#btn-add-bot'); await A.waitForTimeout(150); }
  await A.waitForFunction(() => Object.keys(window.__tb.room.players).length === 5);
  for (const P of [A, B, C]) await P.click('#btn-ready');
  await A.waitForSelector('#screen-vote.active', { timeout: 6000 });
  for (const P of [A, B, C]) { await P.waitForSelector('#screen-vote.active'); await P.click('.mode-card[data-mode="tourney"]'); }
  await A.waitForFunction(() => window.__tb.room.status === 'playing', null, { timeout: 25000 });
  let r = await room(A);
  assert.equal(r.mode, 'tourney');
  assert.equal(r.tourney.slots.split(',').length, 8);
  const pages = { };
  for (const P of [A, B, C]) pages[await P.evaluate(() => window.__tb.myId)] = P;
  const bout = r.bout.split(',');
  const waiting = Object.keys(pages).filter(id => !bout.includes(id));
  assert.ok(waiting.length >= 1, 'someone waits');
  const W = pages[waiting[0]];
  await W.waitForSelector('#screen-thall.active', { timeout: 5000 });
  assert.ok(await W.locator('#th-bracket .bk-col').count() === 3, 'hall bracket has 3 rounds');
  assert.ok(await W.locator('#th-bracket .bk-m.live').count() >= 1, 'a live bout in the bracket');
  // computer bouts of this round run side by side
  r = await room(A);
  console.log('sims', JSON.stringify(r.tourney.sim));
  // a call and a cheer
  await W.waitForSelector('#th-live [data-call]');
  const callFor = bout[0];
  await W.click('#th-live [data-call="' + callFor + '"]');
  await W.waitForFunction(() => /You called/.test(document.getElementById('th-live').textContent));
  await W.click('#th-live [data-cheer="' + bout[0] + '"]');
  await W.waitForSelector('#th-floats .th-float', { timeout: 3000 });
  // warm-up doors
  await W.click('#th-doors [data-wd="1"]');
  await W.waitForTimeout(400);
  await shot(W, 'v90-01-hall');
  await W.locator('#th-bracket').scrollIntoViewIfNeeded();
  await shot(W, 'v90-02-hall-bracket');
  // the waiting knight can watch the live bout, then go back
  await W.click('#th-live [data-watch]');
  await W.waitForSelector('#screen-game.active');
  assert.ok(await W.locator('#btn-game-hall').isVisible());
  await W.waitForTimeout(600);
  await shot(W, 'v90-03-watch-live');
  await W.click('#btn-game-hall');
  await W.waitForSelector('#screen-thall.active');
  // play through the whole tournament (the first knight of each bout wins it)
  let bouts = 0, shotBout = false, shotWaitNext = false;
  for (;;) {
    r = await room(A);
    if (r.status === 'over' && r.final) break;
    if (r.status === 'playing' && r.round && r.round.phase === 'choose') {
      const b = r.bout.split(',');
      const players = b.filter(x => pages[x]);
      await A.evaluate(([id]) => window.__tb.net.set('rooms/' + window.__tb.room.code + '/scores/' + id, 20), [b[0]]);
      bouts++;
      await A.waitForFunction(mid => { const r = window.__tb.room; return r.status === 'over' && r.matchId === mid; }, r.matchId, { timeout: 45000 });
      if (!shotBout && pages[b[0]]) {
        const P = pages[b[0]];
        await P.waitForSelector('#screen-result.active');
        await P.waitForTimeout(1500);
        assert.ok(await P.locator('#btn-to-hall').isVisible(), 'bout winner can go to the Hall');
        await shot(P, 'v90-04-bout-won');
        await P.click('#btn-to-hall');
        await P.waitForSelector('#screen-thall.active');
        await P.waitForTimeout(500);
        await shot(P, 'v90-05-hall-between');
        shotBout = true;
      }
      continue;
    }
    await A.waitForTimeout(300);
  }
  console.log('human bouts', bouts, 'wins', r.tourney.wins, 'sc', JSON.stringify(r.tourney.sc));
  assert.ok(Object.values(r.tourney.sc).every(x => x === 'wo' || /^-?\d+:-?\d+$/.test(x)), 'bout scores');
  assert.equal(r.tourney.wins.split(',').filter(Boolean).length, 7);
  await A.waitForSelector('#screen-result.active');
  await A.waitForTimeout(1500);
  assert.ok(await A.locator('#bracket .bk-col').count() === 3);
  assert.ok(await A.locator('#bracket .bk-champ.crowned').count() === 1);
  await shot(A, 'v90-06-champion');
  await A.locator('#bracket').screenshot({ path: SHOTS + '/v90-07-final-bracket.png' });
  await tctx.close();

  // ---------------------------------------------------- Team Battle: see your ally's pick and trap live
  const mctx = await ctxFor('iPhone 13');
  const X = await mctx.newPage(), Y = await mctx.newPage(), Z = await mctx.newPage();
  watch('X', X); watch('Y', Y); watch('Z', Z);
  await X.goto(BASE); await X.fill('#input-name', 'Arthur'); await quiet(X);
  await X.click('#btn-create'); await X.waitForSelector('#screen-lobby.active');
  const code2 = (await X.textContent('#lobby-code')).trim();
  for (const [P, n] of [[Y, 'Bors'], [Z, 'Cador']]) {
    await P.goto(BASE + '&room=' + code2); await P.fill('#input-name', n); await quiet(P);
    await P.click('#btn-join'); await P.waitForSelector('#screen-lobby.active');
  }
  await X.click('#btn-add-bot');
  await X.waitForFunction(() => Object.keys(window.__tb.room.players).length === 4);
  for (const P of [X, Y, Z]) await P.click('#btn-ready');
  for (const P of [X, Y, Z]) { await P.waitForSelector('#screen-vote.active', { timeout: 6000 }); await P.click('.mode-card[data-mode="teams"]'); }
  await X.waitForSelector('#screen-game.active', { timeout: 20000 });
  r = await room(X);
  const tid = { X: await X.evaluate(() => window.__tb.myId), Y: await Y.evaluate(() => window.__tb.myId), Z: await Z.evaluate(() => window.__tb.myId) };
  assert.equal(r.teams[tid.X], r.teams[tid.Z]);
  await waitUnlocked(X); await waitUnlocked(Z);
  const free = r.round.values.map((_, i) => i).filter(i => r.round.used[i] === '0' && r.round.kinds[i] === 'n' && i !== r.round.chest && i !== r.round.dragon && !(r.round.ice || []).includes(i));
  await X.click(`#board .tile[data-i="${free[0]}"]`); await X.click(`#board .tile[data-i="${free[1]}"]`);
  await Z.waitForSelector(`#board .tile.mate-claim[data-i="${free[0]}"]`, { timeout: 4000 });
  await Z.waitForSelector(`#board .tile.mate-trap[data-i="${free[1]}"]`, { timeout: 4000 });
  assert.ok(await Z.locator('#ally-strip').isVisible());
  assert.match(await Z.textContent('#ally-strip'), /Arthur/);
  assert.equal(await Y.locator('#board .tile.mate-claim, #board .tile.mate-trap').count(), 0, 'rivals never see it');
  // Cador picks the same door: warned about the clash
  await Z.click(`#board .tile[data-i="${free[0]}"]`);
  // 9.1: teammates can't share a door
  await Z.waitForFunction(() => /Arthur/.test(document.getElementById('toast').textContent) && !document.getElementById('toast').hidden);
  assert.ok(!(await Z.locator(`#board .tile.my-claim[data-i="${free[0]}"]`).count()), 'ally door refused');
  await Z.waitForTimeout(300);
  await shot(Z, 'v90-08-ally-clash-warning');
  // next round: both pick at once and see each other
  await X.waitForFunction(() => { const r = window.__tb.room; return r.round.n === 2 && r.round.phase === 'choose'; }, null, { timeout: 35000 });
  await waitUnlocked(X); await waitUnlocked(Z);
  r = await room(X);
  const f2 = r.round.values.map((_, i) => i).filter(i => r.round.used[i] === '0' && r.round.kinds[i] === 'n' && i !== r.round.chest && i !== r.round.dragon && !(r.round.ice || []).includes(i));
  await X.click(`#board .tile[data-i="${f2[0]}"]`); await X.click(`#board .tile[data-i="${f2[1]}"]`);
  await Z.click(`#board .tile[data-i="${f2[2]}"]`); await Z.click(`#board .tile[data-i="${f2[3]}"]`);
  await X.waitForSelector(`#board .tile.mate-claim[data-i="${f2[2]}"]`, { timeout: 4000 });
  await X.waitForSelector(`#board .tile.mate-trap[data-i="${f2[3]}"]`, { timeout: 4000 });
  await X.waitForTimeout(300);
  await shot(X, 'v90-09-ally-picks');
  await X.locator('#board-frame').screenshot({ path: SHOTS + '/v90-10-pick-vs-trap.png' });
  await setPath(X, 'scores/$me', 45);
  await X.waitForSelector('#screen-result.active', { timeout: 70000 });
  await X.waitForTimeout(1600);
  assert.ok(await X.locator('#team-score').isVisible());
  assert.equal(await X.textContent('#result-title'), 'VICTORY');
  await shot(X, 'v90-11-team-result');
  await mctx.close();

  // ---------------------------------------------------- 9.0b: lobby without pickers, short ballot, VS card, one-screen result
  const sctx = await ctxFor('iPhone 13');
  const S = await sctx.newPage(); watch('S', S);
  await S.goto(BASE); await S.fill('#input-name', 'Gaheris'); await quiet(S);
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  await S.click('#btn-add-bot');
  await S.evaluate(() => document.body.classList.remove('test-hook'));
  assert.equal(await S.locator('#lobby-hero').isVisible(), false, 'no hero picker in the lobby');
  assert.equal(await S.locator('#btn-field').isVisible(), false, 'no battlefield picker in the lobby');
  await S.waitForTimeout(1200);
  await shot(S, 'v90-18-lobby');
  await S.click('#btn-ready');
  await S.waitForSelector('#screen-vote.active', { timeout: 15000 });
  await S.click('#mode-more');   // the test hook opens every mode; fold back to the ballot
  await S.waitForTimeout(500);
  const feat = await S.locator('#mode-grid .mode-card.feat').count();
  assert.ok(feat >= 3 && feat <= 5, 'a short ballot: ' + feat);
  assert.equal(await S.locator('#mode-grid .mode-card[data-mode="classic"]').isVisible(), true);
  await shot(S, 'v90-19-vote-ballot');
  await S.click('.mode-card[data-mode="classic"]');
  await S.waitForSelector('#screen-game.active', { timeout: 30000 });
  await S.waitForSelector('#match-ov .vs-card', { timeout: 5000 });
  await S.waitForTimeout(900);
  assert.match(await S.textContent('#match-ov'), /First to 25 gold wins/);
  assert.ok(await S.locator('#match-ov .vs-count').isVisible(), 'the VS screen counts down');
  await shot(S, 'v90-20-vs-card');
  await S.waitForFunction(() => !document.getElementById('board').classList.contains('locked'), null, { timeout: 30000 });
  assert.match(await S.textContent('#mode-pill'), /First to 25/);
  const fr = await room(S);
  const ok2 = fr.round.values.map((_, i) => i).filter(i => fr.round.used[i] === '0' && fr.round.kinds[i] === 'n' && i !== fr.round.chest && i !== fr.round.dragon);
  await S.click(`#board .tile[data-i="${ok2[0]}"]`); await S.click(`#board .tile[data-i="${ok2[1]}"]`);
  await S.waitForTimeout(400);
  await shot(S, 'v90-21-picked');
  await S.waitForFunction(() => { const r = window.__tb.room; return r.round && r.round.phase === 'reveal'; }, null, { timeout: 45000 });
  await S.waitForSelector('#round-report:not([hidden]) .rr-row.me', { timeout: 4000 });
  assert.match(await S.textContent('#round-report .rr-row.me'), /You/);
  await S.waitForTimeout(500);
  await shot(S, 'v91-01-round-report');
  await setPath(S, 'scores/$me', 31);
  await S.waitForSelector('#screen-result.active', { timeout: 70000 });
  await S.waitForTimeout(2500);
  assert.ok(await S.locator('#my-stats').isVisible());
  assert.equal(await S.textContent('#stat-gold'), '31');
  assert.equal(await S.locator('#chronicle polyline').count(), 0, 'no graph');
  assert.equal(await S.locator('#highlights').isVisible(), false, 'details folded away');
  assert.equal(await S.locator('#btn-same').isVisible(), false, 'no quick play button');
  assert.equal(await S.locator('#purse-note').isVisible(), false, 'no daily bonus note');
  assert.ok(await S.locator('.res-btns #btn-leave-result').isVisible());
  assert.ok(await S.locator('.res-btns #btn-rematch').isVisible());
  await shot(S, 'v90-12-result');
  await S.click('#btn-report');
  assert.ok(await S.locator('#more-stats').isVisible());
  await S.waitForTimeout(400);
  await shot(S, 'v90-13-result-report');
  await sctx.close();

  // ---------------------------------------------------- arcade polish: turn banner, hints, risk meter, combos, result card
  const actx = await ctxFor('iPhone 13');
  const R = await actx.newPage(); watch('R', R);
  await R.goto(BASE); await R.fill('#input-name', 'Gaheris'); await quiet(R);
  await R.waitForTimeout(400);
  await R.evaluate(() => window.__arcade.open('hunt'));
  await R.waitForSelector('#ar-turn.me');
  const ch = await R.evaluate(() => window.__arcade.game.chest);
  const far = [0, 4, 20, 24].sort((a, b) => Math.abs(Math.floor(b / 5) - Math.floor(ch / 5)) + Math.abs(b % 5 - ch % 5) - (Math.abs(Math.floor(a / 5) - Math.floor(ch / 5)) + Math.abs(a % 5 - ch % 5)))[0];
  await R.click(`#ar-board .ar-t[data-i="${far}"]`);
  await R.waitForSelector('#ar-board .ar-t.out');
  assert.match(await R.textContent('#ar-extra'), /could be behind/);
  await R.waitForFunction(() => window.__arcade.game.over || window.__arcade.game.turn === 'me', null, { timeout: 5000 });
  await R.waitForTimeout(300);
  await shot(R, 'v90-14-arcade-hunt');
  if (!(await R.evaluate(() => window.__arcade.game.over))) {
    await R.click(`#ar-board .ar-t[data-i="${ch}"]`);
    await R.waitForSelector('#ar-result:not([hidden])');
    await R.waitForTimeout(700);
    await shot(R, 'v90-15-arcade-win');
  }
  await R.click('#ar-close');
  await R.evaluate(() => window.__arcade.open('hoard'));
  const row = await R.evaluate(() => window.__arcade.game.row);
  const golds = row.map((v, i) => v ? i : -1).filter(i => i >= 0).slice(0, 3);
  for (const i of golds) { await R.click(`#ar-board .ar-t[data-i="${i}"]`); await R.waitForTimeout(250); }
  assert.match(await R.textContent('#ar-extra'), /dragon/);
  await shot(R, 'v90-16-arcade-hoard');
  await R.click('#ar-close');
  await R.evaluate(() => window.__arcade.open('memory'));
  await R.waitForTimeout(400);
  const deck = await R.evaluate(() => window.__arcade.game.deck);
  const p1 = [0, deck.indexOf(deck[0], 1)];
  const k = deck.findIndex((x, i) => !p1.includes(i)); const p2 = [k, deck.findIndex((x, i) => i !== k && x === deck[k])];
  for (const i of [...p1, ...p2]) { await R.click(`#ar-board .ar-t[data-i="${i}"]`); await R.waitForTimeout(200); }
  await R.waitForSelector('#ar-extra .combo');
  await shot(R, 'v90-17-arcade-memory');
  await actx.close();

  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 9.0 PASS');
  await browser.close();
})().catch(e => { console.error('E2E FAIL', e); process.exit(1); });
