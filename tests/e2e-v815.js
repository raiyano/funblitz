// Browser test for 8.15 (local mode): backups, restore, performance mode, offline pack, network dot, sync helper, gold checks, delete my data.
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium, devices } = pw;
const assert = require('assert');
const fs = require('fs'), path = require('path'), os = require('os');
const SHOTS = process.argv[2] || path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const c = await browser.newContext({ ...devices['Pixel 7'], acceptDownloads: true }); await c.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  const S = await c.newPage();
  S.on('pageerror', e => errors.push(e.message));
  const shot = name => S.screenshot({ path: SHOTS + '/' + name + '.png' });
  // a broken save is put right on load
  await S.goto('http://127.0.0.1:8766/?local=1');
  await S.evaluate(() => localStorage.setItem('tb-profile', JSON.stringify({ wins: 9, games: 4, purse: -50, xp: 30, tutDone: true })));
  await S.reload();
  await S.waitForTimeout(600);
  const p0 = await S.evaluate(() => ({ purse: window.__tb.profile.purse, games: window.__tb.profile.games }));
  assert.equal(p0.purse, 0); assert.equal(p0.games, 9);
  assert.equal(await S.getAttribute('#net-dot', 'data-s'), 'ok');
  // settings: advanced tools
  await S.click('#btn-settings'); await S.click('#set-tabs [data-st="save"]');
  const [dl] = await Promise.all([S.waitForEvent('download'), S.click('#set-backup')]);
  const file = path.join(os.tmpdir(), 'tb-backup.json');
  await dl.saveAs(file);
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(saved.app, 'trapdoor-blitz'); assert.equal(saved.profile.wins, 9);
  await S.click('#set-tabs [data-st="look"]'); await S.click('#set-perf'); await S.click('#set-tabs [data-st="save"]');
  assert.equal(await S.evaluate(() => localStorage.getItem('tb-perf')), 'on');
  assert.ok(await S.evaluate(() => document.documentElement.classList.contains('lite')));
  await S.click('#set-offline');
  await S.waitForFunction(() => /Ready/.test(document.querySelector('#set-offline b').textContent), null, { timeout: 35000 });
  await shot('v815-01-settings');
  // restore from the backup file with more wins
  saved.profile.wins = 12; saved.profile.games = 12;
  fs.writeFileSync(file, JSON.stringify(saved));
  await S.setInputFiles('#restore-file', file);
  await S.waitForTimeout(1500);
  await S.waitForFunction(() => window.__tb && window.__tb.profile.wins === 12, null, { timeout: 30000 });
  // sync conflict helper
  const pick = await S.evaluate(() => new Promise(res => {
    window.__syncTest.ask({ wins: 3, games: 5, xp: 40, purse: 10 }, { wins: 7, games: 9, xp: 90, purse: 4 }, res);
    setTimeout(() => document.querySelector('[data-sync="best"]').click(), 300);
  }));
  assert.equal(pick, 'best');
  // delete my data: two taps, then a fresh start
  await S.click('#btn-settings'); await S.click('#set-tabs [data-st="save"]');
  await S.click('#set-delete');
  assert.ok(await S.evaluate(() => !!localStorage.getItem('tb-profile')), 'first tap only asks');
  await S.click('#set-delete');
  await S.waitForTimeout(2500);
  await S.waitForFunction(() => window.__tb && window.__tb.profile.wins === 0, null, { timeout: 30000 });
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 8.15 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
