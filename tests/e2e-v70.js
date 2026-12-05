// Browser test for 7.0 stage 1 (local mode): tab menu, hands-on tutorial, help topics.
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium, devices } = pw;
const assert = require('assert');
const SHOTS = process.argv[2] || require('path').join(__dirname, 'shots');
require('fs').mkdirSync(SHOTS, { recursive: true });
const BASE = 'http://127.0.0.1:8766/?local=1&all=1';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const c = await browser.newContext({ ...devices['iPhone SE'] }); await c.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  const S = await c.newPage();
  S.on('pageerror', e => errors.push(e.message));
  const shot = name => S.screenshot({ path: SHOTS + '/' + name + '.png' });
  await S.goto(BASE);
  await S.waitForTimeout(600);
  // the tutorial card sits on the Play tab for new players
  assert.ok(await S.locator('#btn-learn').isVisible());
  assert.ok(await S.locator('#set-tutorial').isHidden());
  await shot('v70-01-home');
  // tabs switch panels
  for (const t of ['kingdom', 'progress', 'friends', 'play']) {
    await S.click(`[data-tab="${t}"]`);
    assert.ok(await S.locator(`.tab-panel[data-panel="${t}"]`).isVisible(), t + ' panel shows');
  }
  assert.ok(await S.locator('#friends-body').count() === 1);
  // hands-on tutorial: 5 lessons, driven by whatever it highlights
  await S.click('#btn-learn');
  const seen = [];
  for (let k = 0; k < 18; k++) {
    const st = await S.evaluate(() => { const n = document.getElementById('tu-next'), c = document.getElementById('tu-card');
      return { next: !n.hidden, hi: [...document.querySelectorAll('.tu-door.hi')].map(e => e.dataset.i), trap: document.getElementById('tu-trap').classList.contains('hi'),
        card: !c.hidden && c.classList.contains('hi'), chapter: document.getElementById('tu-chapter').textContent }; });
    if (!seen.includes(st.chapter)) seen.push(st.chapter);
    if (st.card) await S.click('#tu-card');
    else if (st.trap) await S.click('#tu-trap');
    else if (st.hi.length) await S.click(`.tu-door[data-i="${st.hi[0]}"]`, { force: true });
    else if (st.next) await S.click('#tu-next');
    else await S.click('.tu-door:not(.gone) >> nth=0', { force: true });
    await S.waitForTimeout(120);
  }
  assert.ok(seen.filter(c => /^Lesson/.test(c)).length === 5, 'five lessons: ' + seen.join(' | '));
  assert.match(await S.textContent('#tu-next'), /Play a real battle/);
  await shot('v70-02-tutorial-end');
  const before = await S.evaluate(() => window.__tb.profile.purse);
  await S.click('#tu-next');                           // "Play a real battle"
  await S.waitForSelector('#screen-lobby.active', { timeout: 15000 });
  assert.equal(await S.evaluate(() => window.__tb.profile.purse), before + 50);
  assert.ok(await S.evaluate(() => window.__tb.profile.tutDone));
  assert.equal(await S.evaluate(() => window.__tb.profile.xp), 25, 'tutorial gives 25 XP (level 2)');
  await S.click('#btn-leave-lobby');
  await S.waitForSelector('#screen-home.active');
  assert.ok(await S.locator('#btn-learn').isHidden(), 'tutorial card hides after finishing');
  await S.click('#btn-settings'); await S.click('#set-tabs [data-st="help"]');
  assert.ok(await S.locator('#set-tutorial').isVisible(), 'replay lives in Settings');
  await S.click('#modal-settings .modal-x');
  // help: one topic open at a time
  await S.click('#btn-help');
  await S.click('#help-list details:nth-child(3) summary');
  await S.waitForTimeout(200);
  assert.equal(await S.locator('#help-list details[open]').count(), 1);
  await shot('v70-03-help');
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 7.0 PASS');
  await browser.close();
})().catch(e => { console.error('E2E FAIL', e); process.exit(1); });
