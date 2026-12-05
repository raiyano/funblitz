// Browser test for 5.0 (local mode): music tracks + volume, sticker throws,
// friend links (both ways), recent rivals, link preview tags, auto name, toasts on top.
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

  const ctx = await ctxFor('iPhone SE');
  const S = await ctx.newPage(); watch('S', S);
  await S.goto(BASE);
  await S.waitForTimeout(500);
  // link preview tags
  assert.match(await S.getAttribute('meta[property="og:image"]', 'content'), /^https:\/\/.+og-(image|card)\.jpg$/);
  assert.ok(await S.getAttribute('meta[property="og:title"]', 'content'));
  // settings: six tracks (with the 8.12 piano) plus shuffle, picking one marks it
  await S.click('#btn-settings'); await S.click('#set-tabs [data-st="music"]');
  assert.equal(await S.locator('#set-tracks .track').count(), 9);
  await S.click('#set-tracks .track[data-track="garden"]');
  assert.ok(await S.locator('#set-tracks .track[data-track="garden"].on').count());
  await S.click('#set-tabs [data-st="sound"]');
  await S.fill('#set-mvol', '30');
  await S.locator('#set-mvol').dispatchEvent('input');
  assert.equal(await S.evaluate(() => localStorage.getItem('tb-mvol')), '0.3');
  assert.equal(await S.evaluate(() => localStorage.getItem('tb-track')), 'garden');
  await shot(S, 'v50-01-settings');
  await S.click('#modal-settings .modal-x');
  // no name typed: a knightly one is given, and the toast sits at the top
  await S.fill('#input-name', '');
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  assert.match(await S.inputValue('#input-name'), /^(Sir|Lady|Dame|Lord) /);
  const tb = await S.evaluate(() => document.getElementById('toast').getBoundingClientRect().top);
  assert.ok(tb < 100, 'toast at the top: ' + tb);
  await ctx.close();

  // two knights: stickers + friends via link
  const tctx = await ctxFor('iPhone 13');
  const A = await tctx.newPage(), B = await tctx.newPage();
  watch('A', A); watch('B', B);
  await A.goto(BASE + '&fc=AAAAAA'); await A.fill('#input-name', 'Arthur');
  await B.goto(BASE + '&fc=BBBBBB&add=AAAAAA&n=Arthur');
  await B.waitForFunction(() => window.__tb.profile.friends.some(f => f.fc === 'AAAAAA'), null, { timeout: 5000 });
  assert.ok(!/add=/.test(await B.evaluate(() => location.search)), 'friend link is tidied from the address bar');
  await A.waitForFunction(() => window.__tb.profile.friends.some(f => f.fc === 'BBBBBB'), null, { timeout: 6000 });
  await B.fill('#input-name', 'Bors');
  await A.click('#btn-create');
  await A.waitForSelector('#screen-lobby.active');
  const code = (await A.textContent('#lobby-code')).trim();
  await B.fill('#input-code', code); await B.click('#btn-join');
  await B.waitForSelector('#screen-lobby.active');
  await A.click('#btn-ready'); await B.click('#btn-ready');
  await A.waitForSelector('#screen-vote.active', { timeout: 6000 });
  await A.click('.mode-card[data-mode="quick"]'); await B.click('.mode-card[data-mode="quick"]');
  await A.waitForSelector('#screen-game.active', { timeout: 20000 });
  await B.waitForSelector('#screen-game.active');
  await A.waitForTimeout(3600);
  await A.click('#emote-toggle');
  await shot(A, 'v50-02-stickers');
  await A.click('.throw-row button[data-s="0"]');          // one rival: throws straight away
  await B.waitForSelector('.sticker-hit', { timeout: 4000 });
  await B.waitForTimeout(150);
  await shot(B, 'v50-03-tomato-hit');
  // finish the match so each remembers the other as a recent rival
  await A.evaluate(() => window.__tb.net.set('rooms/' + window.__tb.room.code + '/scores/' + window.__tb.myId, 30));
  await A.waitForSelector('#screen-result.active', { timeout: 70000 });
  await B.waitForSelector('#screen-result.active', { timeout: 70000 });
  assert.ok(await B.evaluate(() => window.__tb.profile.recent.some(x => x.fc === 'AAAAAA')));
  await B.click('#btn-leave-result');
  await B.click('#btn-friends');
  await B.waitForSelector('#friend-list li .f-av');
  await shot(B, 'v50-04-friends');
  await tctx.close();

  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 5.0 PASS');
  await browser.close();
})().catch(e => { console.error('E2E FAIL', e); process.exit(1); });
