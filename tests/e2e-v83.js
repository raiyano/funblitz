// Browser test for 8.3 (local mode): minified files load, connection banner, alerts row, slow-net mode.
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium, devices } = pw;
const assert = require('assert');
const BASE = 'http://127.0.0.1:8766/?local=1';

(async () => {
  const browser = await chromium.launch();
  const errors = [], loaded = [];
  const c = await browser.newContext({ ...devices['Pixel 7'] }); await c.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  const S = await c.newPage();
  S.on('pageerror', e => errors.push(e.message));
  S.on('request', r => loaded.push(r.url()));
  await S.goto(BASE);
  await S.fill('#input-name', 'Gawain');
  await S.waitForTimeout(400);
  for (const f of ['app.min.js', 'game-logic.min.js', 'net.min.js', 'style.min.css']) assert.ok(loaded.some(u => u.includes(f)), f + ' loaded');
  assert.ok(!loaded.some(u => /\/app\.js/.test(u)), 'full app.js not loaded');
  assert.equal(await S.evaluate(() => window.__tb && typeof window.__tb.net.reconnect), 'function');
  assert.ok(await S.locator('#net-banner').count() === 1 && await S.locator('#net-banner').isHidden(), 'banner hidden in local mode');
  assert.ok(await S.locator('#set-alerts').isHidden(), 'alerts row hidden in local mode');
  // slow connection: fonts skipped and lite look on
  const c2 = await browser.newContext({ ...devices['Pixel 7'] }); await c2.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  await c2.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true, effectiveType: '2g' } }));
  const P = await c2.newPage();
  P.on('pageerror', e => errors.push(e.message));
  await P.goto(BASE);
  await P.waitForTimeout(400);
  assert.ok(await P.evaluate(() => document.documentElement.classList.contains('slow-net') || document.body.classList.contains('slow-net')), 'slow-net class set');
  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 8.3 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
