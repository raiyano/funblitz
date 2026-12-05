// Browser test for 8.21 (local mode): heroes, banner, arcade difficulty, Hall of Foes, settings, recovery code, safe names.
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium, devices } = pw;
const assert = require('assert');
const SHOTS = process.argv[2] || require('path').join(__dirname, 'shots');
require('fs').mkdirSync(SHOTS, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const c = await browser.newContext({ ...devices['Pixel 7'] }); await c.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  const S = await c.newPage();
  S.on('pageerror', e => errors.push(e.message));
  const shot = name => S.screenshot({ path: SHOTS + '/' + name + '.png' });
  const prof = () => S.evaluate(() => window.__tb.profile);
  await S.goto('http://127.0.0.1:8766/?local=1&all=1');
  await S.fill('#input-name', 'Gaheris');
  await S.waitForTimeout(500);
  await S.evaluate(() => { window.__tb.profile.tutDone = true; });
  // Heroes tab: no castle, gear or training; Hall of Foes is there
  await S.click('[data-tab="kingdom"]');
  for (const id of ['#btn-castle', '#btn-gear', '#train-card']) assert.equal(await S.locator(id).isVisible(), false, id + ' hidden');
  // My Hero: 15 heroes, the Squire has no power, the Pirate demo plays
  await S.click('#btn-character');
  assert.equal(await S.locator('.hero-card').count(), 15);
  assert.equal((await prof()).hero, 'squire');
  assert.match(await S.textContent('#hero-stage'), /No power/);
  await S.click('[data-pick-hero="pirate"]');
  assert.equal((await prof()).hero, 'pirate');
  await S.waitForTimeout(900);
  assert.ok(await S.locator('#hero-stage .hs-demo').isVisible());
  await shot('v821-01-pirate');
  await S.click('#modal-character .modal-x');
  // Banner & Crest: tabs, a pattern, a rim, surprise me
  await S.click('#btn-armory-2');
  await S.click('#her-tabs [data-ht="pattern"]');
  assert.ok(await S.locator('#patterns > *').count() >= 10);
  await S.locator('#patterns [data-pat="chevron"]').click();
  assert.equal((await prof()).pat, 'chevron');
  await S.click('#her-tabs [data-ht="rim"]');
  await S.locator('#rims [data-rim="ruby"]').click();
  await S.click('#her-random');
  await shot('v821-02-banner');
  await S.click('#modal-armory .modal-x');
  // Hall of Foes
  await S.click('#btn-foes');
  assert.equal(await S.locator('#foes-list .foe').count(), 23);
  assert.ok(await S.locator('#foes-list .foe.boss').count() >= 10);
  await shot('v821-03-foes');
  await S.click('#modal-foes .modal-x');
  // Arcade: pick Hard, the bot is Lord Ironclaw
  await S.click('[data-tab="play"]');
  await S.click('#btn-arcade');
  await S.click('[data-diff="hard"]');
  assert.equal((await prof()).arcade.diff, 'hard');
  assert.match(await S.textContent('#arcade-list'), /Lord Ironclaw/);
  await S.click('[data-game="hunt"]');
  assert.match(await S.textContent('#ar-score'), /Lord Ironclaw/);
  await shot('v821-04-arcade-hard');
  await S.click('#ar-close');
  // Settings: voices volume, hall music, high contrast, recovery code
  await S.click('#btn-settings');
  assert.ok(await S.locator('#set-vvol').isVisible());
  await S.click('#set-hallmusic');
  assert.equal(await S.evaluate(() => localStorage.getItem('tb-hallmusic')), '0');
  await S.click('#set-tabs [data-st="look"]');
  await S.click('#set-hc');
  assert.ok(await S.evaluate(() => document.body.classList.contains('hc')));
  await S.click('#set-hc');
  await S.click('#set-tabs [data-st="save"]');
  await S.click('#set-code');
  const code = (await S.textContent('.rc-code')).replace('-', '');
  assert.match(code, /^[A-HJ-NP-Z2-9]{10}$/);
  await S.waitForFunction(c => window.__tb.net.get('recovery/' + c).then(d => !!d), code);
  const saved = await S.evaluate(c => window.__tb.net.get('recovery/' + c), code);
  assert.equal(JSON.parse(saved.p).hero, 'pirate');
  await S.click('#modal-settings .modal-x');
  // Safe names
  await S.fill('#input-name', 'Sh1thead');
  await S.click('#btn-solo');
  await S.waitForSelector('#screen-lobby.active');
  assert.equal(await S.inputValue('#input-name'), 'Knight');
  const r = await S.evaluate(() => window.__tb.room);
  assert.equal(r.players[await S.evaluate(() => window.__tb.myId)].name, 'Knight');
  assert.ok(await S.locator('#player-list .lob-hero').count() >= 1, 'heroes stand in the lobby');
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 8.21 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
