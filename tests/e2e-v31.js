// Browser test for 3.1 additions (local mode, phone sizes): computer skill picker,
// Gold Rush card, "close to victory" glow, Deeds, result highlights, armory deeds, manifest.
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium, devices } = pw;
const assert = require('assert');
const SHOTS = process.argv[2] || require('path').join(__dirname, 'shots');
require('fs').mkdirSync(SHOTS, { recursive: true });
const L_DEEDS = require('../game-logic.js').DEEDS.length;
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
  const tap = (p, i) => p.click(`#board .tile[data-i="${i}"]`);
  const setPath = (p, path, v) => p.evaluate(([path, v]) => window.__tb.net.set('rooms/' + window.__tb.room.code + '/' + path.replace('$me', window.__tb.myId), v), [path, v]);

  // ------------------------------------------------ iPhone SE: solo vs 3 Hard knights
  const ctx = await ctxFor('iPhone SE');
  const S = await ctx.newPage(); watch('S', S);
  await S.goto(BASE);
  await S.waitForTimeout(600);
  assert.equal(await S.locator('#tb-alert').count(), 0, 'no startup alert');
  assert.match(await S.textContent('#build-tag'), /v\d+\.\d+\.\d+/);
  await S.fill('#input-name', 'Sir Galahad');
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  assert.ok(await S.locator('#bot-level').isVisible(), 'skill picker shows with a bot');
  await S.click('#btn-add-bot'); await S.waitForTimeout(150); await S.click('#btn-add-bot');
  await S.waitForFunction(() => document.querySelectorAll('#player-list li:not(.empty)').length === 4);
  await S.click('#bot-level button[data-lv="hard"]');
  await S.waitForFunction(() => window.__tb.room.botLevel === 'hard');
  assert.match(await S.textContent('#player-list .tag.bot'), /Hard/);
  // bot names are readable on a 320px phone
  const nameW = await S.evaluate(() => Math.min(...[...document.querySelectorAll('#player-list li.opp .pname')].map(e => e.clientWidth)));
  console.log('narrowest bot name width', nameW);
  assert.ok(nameW >= 90, 'names have room: ' + nameW);
  await S.evaluate(() => document.getElementById('bot-level').scrollIntoView({ block: 'center' }));
  await shot(S, 'v31-01-lobby-hard');
  await S.click('#btn-ready');
  await S.waitForSelector('#screen-vote.active', { timeout: 6000 });
  await S.click('.mode-card[data-mode="quick"]');
  await S.waitForSelector('#screen-game.active', { timeout: 20000 });

  await setPath(S, 'cards/$me', 'rush,shield');
  await setPath(S, 'scores/$me', 11);
  await waitUnlocked(S);
  await S.waitForFunction(() => document.querySelector('.hp.me.near'), null, { timeout: 3000 });
  let r = await room(S);
  const open = r.round.values.map((_, i) => i).filter(i => r.round.used[i] === '0' && r.round.kinds[i] === 'n' && i !== r.round.chest);
  await S.click('.pcard.rush');
  assert.equal((await S.evaluate(() => window.__tb.sel)).card, 'rush');
  await tap(S, open[0]); await tap(S, open[1]);
  await S.waitForTimeout(400);
  await shot(S, 'v31-02-rush-near');
  await setPath(S, 'scores/$me', 0);   // so the reveal doesn't end the match
  await waitPhase(S, 'reveal', 1);
  r = await room(S);
  const me = await S.evaluate(() => window.__tb.myId);
  const mine = r.round.result[me];
  console.log('my round 1:', mine.outcome, mine.delta, 'rush', mine.rush);
  if (mine.outcome === 'claim') assert.ok(mine.rush && mine.delta >= 2, 'gold rush doubled');
  assert.equal(r.cards[me], 'shield', 'rush card used up');
  // bots learned and still move
  Object.keys(r.players).filter(id => r.players[id].bot).forEach(id => assert.ok(r.round.result[id].claim != null));
  await S.waitForTimeout(1000);
  await shot(S, 'v31-03-reveal');

  await waitPhase(S, 'choose', 2);
  await setPath(S, 'scores/$me', 25);
  await S.waitForSelector('#screen-result.active', { timeout: 70000 });
  await S.waitForTimeout(1800);
  await shot(S, 'v31-04-result');
  assert.ok(await S.locator('#highlights li').count() >= 1, 'highlights shown');
  const deeds = await S.evaluate(() => Object.keys(window.__tb.profile.deeds));
  console.log('deeds after win:', deeds);
  assert.ok(deeds.includes('win') && deeds.includes('slayer') && deeds.includes('melee'));
  assert.match(await S.textContent('#unlock-note'), /First Blood/);
  await S.evaluate(() => document.getElementById('highlights').scrollIntoView({ block: 'center' }));
  await shot(S, 'v31-05-result-highlights');
  const lay = await S.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  assert.ok(lay[0] <= lay[1], 'no sideways scroll');
  await S.click('#btn-leave-result');
  await S.waitForSelector('#screen-home.active');
  await S.click('[data-tab="progress"]'); await S.click('#btn-trophies'); await S.click('#trophy-tabs [data-tt="deeds"]');
  await S.waitForTimeout(300);
  await S.evaluate(() => document.getElementById('deeds').scrollIntoView({ block: 'center' }));
  await shot(S, 'v31-06-armory-deeds');
  assert.ok(await S.locator('#deeds li.got').count() >= 3);
  assert.equal(await S.locator('#deeds li').count(), L_DEEDS);
  await ctx.close();

  // ------------------------------------------------ Pixel 7: easy level remembered, manifest + icons
  const pctx = await ctxFor('Pixel 7');
  const P = await pctx.newPage(); watch('P', P);
  await P.goto(BASE);
  const mf = await P.evaluate(async () => { const r = await fetch('manifest.webmanifest'); const j = await r.json(); const i = await fetch(j.icons[1].src); return [j.short_name, i.status]; });
  assert.deepEqual(mf, ['Trapdoor Blitz', 200]);
  await P.fill('#input-name', 'Lady Ada');
  await P.click('#btn-solo');
  await P.waitForSelector('#screen-lobby.active');
  await P.click('#bot-level button[data-lv="easy"]');
  await P.waitForFunction(() => window.__tb.room.botLevel === 'easy');
  await P.click('#btn-ready');
  await P.waitForSelector('#screen-vote.active', { timeout: 6000 });
  await P.click('.mode-card[data-mode="classic"]');
  await P.waitForSelector('#screen-game.active', { timeout: 20000 });
  await waitUnlocked(P);
  await shot(P, 'v31-07-pixel-game');
  await waitPhase(P, 'reveal', 1);
  r = await room(P);
  Object.keys(r.players).filter(id => r.players[id].bot).forEach(id => assert.ok(r.round.result[id].claim != null, 'easy bot moved'));
  await pctx.close();

  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 3.1 PASS');
  await browser.close();
})().catch(e => { console.error('E2E FAIL', e); process.exit(1); });
