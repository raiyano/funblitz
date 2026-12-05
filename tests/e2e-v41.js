// Browser test for 4.1 (local mode): Castle Climb, shop + cosmetics, friends + invites,
// Team Battle (friendly traps, team pings, shared win).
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
  const waitPhase = (p, ph, n, t = 35000) => p.waitForFunction(([ph, n]) => { const r = window.__tb.room; return r && r.round && r.round.phase === ph && r.round.n === n; }, [ph, n], { timeout: t });
  const waitUnlocked = p => p.waitForFunction(() => !document.getElementById('board').classList.contains('locked'), null, { timeout: 25000 });
  const setPath = (p, path, v) => p.evaluate(([path, v]) => window.__tb.net.set('rooms/' + window.__tb.room.code + '/' + path.replace('$me', window.__tb.myId), v), [path, v]);

  // ------------------------------------------------ Castle Climb on a small phone
  const ctx = await ctxFor('iPhone SE');
  const S = await ctx.newPage(); watch('S', S);
  await S.goto(BASE);
  await S.waitForTimeout(600);
  assert.equal(await S.locator('#tb-alert').count(), 0);
  assert.match(await S.textContent('#build-tag'), /v\d+\.\d+\.\d+/);
  await shot(S, 'v41-01-home');
  await S.fill('#input-name', 'Percival');
  await S.click('#btn-climb');
  assert.equal(await S.locator('#floors li.floor').count(), 23);
  assert.equal(await S.locator('#floors li.locked').count(), 22);
  await shot(S, 'v41-02-climb-map');
  await S.click('#floors button[data-floor="0"]'); await S.click('#climb-go');
  await S.waitForSelector('#modal-story:not([hidden])');
  await S.click('#story-skip');
  await S.waitForSelector('#screen-lobby.active');
  assert.match(await S.textContent('#btn-ready'), /Fight/);
  assert.match(await S.textContent('#lobby-hint'), /Gatekeeper|guard/);
  await shot(S, 'v41-03-floor1-lobby');
  await S.click('#btn-ready');
  await S.waitForSelector('#screen-game.active', { timeout: 15000 });
  let r = await room(S);
  const boss = Object.values(r.players).find(p => p.bot);
  assert.equal(boss.name, 'The Gatekeeper'); assert.equal(boss.style, 'topTrap');
  assert.match(await S.textContent('#hud-target'), /Floor 1/);
  await waitPhase(S, 'reveal', 1);
  r = await room(S);
  const bossId = Object.keys(r.players).find(id => r.players[id].bot);
  const res = r.round.result[bossId];
  const shown = i => r.round.kinds[i] === 'm' ? 3 : (i === r.round.chest ? 10 : r.round.values[i] * (i === r.round.crown ? 2 : 1));
  const open = r.round.values.map((_, i) => i).filter(i => r.round.used[i] === '0' && i !== res.claim);
  const top = Math.max(...open.map(shown));
  assert.equal(shown(res.trap), top, 'gatekeeper traps the richest door');
  await setPath(S, 'scores/' + bossId, 0);
  await setPath(S, 'scores/$me', 15);
  await S.waitForSelector('#screen-result.active', { timeout: 70000 });
  await S.waitForTimeout(1200);
  const prof = await S.evaluate(() => window.__tb.profile);
  console.log('after floor 1: purse', prof.purse, 'climb', JSON.stringify(prof.climb));
  assert.ok(prof.purse >= 25 && prof.climb.best === 1 && prof.climb.stars[0] >= 1);
  assert.ok(await S.locator('#btn-climb-next').isVisible());
  await S.evaluate(() => document.getElementById('purse-note').scrollIntoView({ block: 'center' }));
  await shot(S, 'v41-04-floor1-won');
  await S.waitForSelector('#modal-story:not([hidden])', { timeout: 5000 });   // the floor's story ending
  await S.click('#story-skip');
  await S.click('#btn-climb-next');
  await S.click('#story-skip');
  await S.waitForFunction(() => window.__tb.room && window.__tb.room.campaign === 1);
  assert.match(await S.textContent('#lobby-code'), /Cellar/);
  await S.click('#btn-leave-lobby');
  await S.waitForSelector('#screen-home.active');
  // shop
  await S.evaluate(() => { window.__tb.profile.purse = 600; });
  await S.click('[data-tab="kingdom"]');
  await S.click('#btn-shop'); await S.click('#shop-tabs [data-k="skin"]');
  await S.click('.ware[data-id="iron"]'); await S.click('#buy-yes');
  assert.ok(await S.evaluate(() => document.body.classList.contains('skin-iron')));
  await S.click('#shop-tabs button[data-k="dance"]');
  await S.click('.ware[data-id="dragon"]'); await S.click('#buy-yes');
  await S.waitForSelector('.dragon-fly', { timeout: 2000 });
  await S.waitForTimeout(900);
  await shot(S, 'v41-05-shop');
  assert.equal(await S.evaluate(() => window.__tb.profile.purse), 600 - 90 - 380 + 10);   // +10: the shop lesson (8.20 prices)
  await S.click('#modal-shop .modal-x');
  await S.click('[data-tab="play"]');
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  await S.click('#btn-ready');
  await S.waitForSelector('#screen-vote.active', { timeout: 6000 });
  await S.click('.mode-card[data-mode="quick"]');
  await S.waitForSelector('#screen-game.active', { timeout: 20000 });
  await waitUnlocked(S);
  await shot(S, 'v41-06-iron-doors');
  await ctx.close();

  // ------------------------------------------------ friends, invites, team battle
  const tctx = await ctxFor('iPhone 13');
  const A = await tctx.newPage(), B = await tctx.newPage(), C = await tctx.newPage();
  watch('A', A); watch('B', B); watch('C', C);
  await A.goto(BASE + '&fc=AAAAAA'); await B.goto(BASE + '&fc=BBBBBB'); await C.goto(BASE + '&fc=CCCCCC');
  await A.fill('#input-name', 'Arthur'); await B.fill('#input-name', 'Bors'); await C.fill('#input-name', 'Cador');
  await A.waitForTimeout(600);
  await A.click('#btn-create');
  await A.waitForSelector('#screen-lobby.active');
  const code = (await A.textContent('#lobby-code')).trim();
  // B adds Arthur by code and joins his room from the friends list
  await B.click('#btn-friends');
  await B.click('#fr-tabs [data-ft="add"]'); await B.fill('#input-fc', 'aaaaaa');
  await B.click('#btn-add-friend');
  await B.waitForSelector('#friend-list button[data-joinroom="' + code + '"]', { timeout: 5000 });
  // friendship works both ways: Arthur now has Bors without doing anything
  await A.waitForFunction(() => window.__tb.profile.friends.some(f => f.fc === 'BBBBBB'), null, { timeout: 5000 });
  await shot(B, 'v41-07-friends');
  await B.click('#friend-list button[data-joinroom]');
  await B.waitForSelector('#screen-lobby.active');
  // Arthur invites Cador (who is on the home screen) with one tap
  await A.click('#btn-invite');
  await A.click('#fr-tabs [data-ft="add"]'); await A.fill('#input-fc', 'CCCCCC');
  await A.click('#btn-add-friend');
  await A.waitForSelector('#friend-list button[data-invite="CCCCCC"]', { timeout: 5000 });
  await A.click('#friend-list button[data-invite="CCCCCC"]');
  await C.waitForSelector('#invite-pop:not([hidden])', { timeout: 5000 });
  await shot(C, 'v41-08-invite');
  await C.click('#invite-join');
  await C.waitForSelector('#screen-lobby.active');
  await A.click('#modal-friends .modal-x');
  await A.waitForFunction(() => Object.keys(window.__tb.room.players).length === 3);
  assert.equal(await A.locator('#player-list [data-addf="BBBBBB"]').count(), 0, 'already friends: no ＋ button');
  await A.click('#btn-add-bot');                     // seat 3: a bot
  await A.waitForFunction(() => Object.keys(window.__tb.room.players).length === 4);
  for (const p of [A, B, C]) await p.click('#btn-ready');
  await A.waitForSelector('#screen-vote.active', { timeout: 6000 });
  assert.ok(!(await A.locator('.mode-card[data-mode="teams"]').isDisabled()));
  for (const p of [A, B, C]) { await p.waitForSelector('#screen-vote.active'); await p.click('.mode-card[data-mode="teams"]'); }
  await A.waitForSelector('#screen-game.active', { timeout: 20000 });
  r = await room(A);
  const id = { A: await A.evaluate(() => window.__tb.myId), B: await B.evaluate(() => window.__tb.myId), C: await C.evaluate(() => window.__tb.myId) };
  assert.equal(r.mode, 'teams');
  console.log('teams', JSON.stringify(r.teams));
  assert.equal(r.teams[id.A], r.teams[id.C], 'Arthur and Cador share a team');
  assert.notEqual(r.teams[id.A], r.teams[id.B]);
  await waitUnlocked(A); await waitUnlocked(C);
  const free = r.round.values.map((_, i) => i).filter(i => r.round.used[i] === '0' && r.round.kinds[i] === 'n' && i !== r.round.chest && i !== r.round.dragon && !(r.round.ice || []).includes(i));
  // team ping: Arthur points at a door, only Cador sees it
  await A.click('#team-toggle');
  await A.click('#team-chat button[data-t="ping"]');
  await A.click(`#board .tile[data-i="${free[9]}"]`);
  await C.waitForSelector(`#board .tile.pinged[data-i="${free[9]}"]`, { timeout: 4000 });
  await shot(C, 'v41-09-team-ping');
  assert.equal(await B.locator('#board .tile.pinged').count(), 0, 'rivals do not see team pings');
  // friendly trap: Cador traps Arthur's claim, it must not spring
  await A.click(`#board .tile[data-i="${free[0]}"]`); await A.click(`#board .tile[data-i="${free[1]}"]`);
  await C.click(`#board .tile[data-i="${free[2]}"]`); await C.click(`#board .tile[data-i="${free[0]}"]`);
  await waitPhase(A, 'reveal', 1);
  r = await room(A);
  assert.notEqual(r.round.result[id.A].outcome, 'trapped', 'teammate traps never spring: ' + r.round.result[id.A].outcome);
  await A.waitForTimeout(1000);
  await shot(A, 'v41-10-team-reveal');
  await setPath(A, 'scores/$me', 45);
  await A.waitForSelector('#screen-result.active', { timeout: 70000 });
  await C.waitForSelector('#screen-result.active');
  await A.waitForTimeout(1500);
  assert.equal(await A.textContent('#result-title'), 'VICTORY');
  assert.equal(await C.textContent('#result-title'), 'VICTORY');
  assert.equal(await B.textContent('#result-title'), 'DEFEAT');
  await shot(C, 'v41-11-team-result');
  await tctx.close();

  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 4.1 PASS');
  await browser.close();
})().catch(e => { console.error('E2E FAIL', e); process.exit(1); });
