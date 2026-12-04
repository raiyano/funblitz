// Browser test for 8.18 (local mode): online Arcade duels between two players (two tabs share the local database).
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium, devices } = pw;
const assert = require('assert');
const SHOTS = process.argv[2] || require('path').join(__dirname, 'shots');
require('fs').mkdirSync(SHOTS, { recursive: true });
const BASE = 'http://127.0.0.1:8766/?local=1&all=1';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const c = await browser.newContext({ ...devices['Pixel 7'] }); await c.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  async function player(name) {
    const P = await c.newPage();
    P.on('pageerror', e => errors.push(name + ': ' + e.message));
    await P.goto(BASE);
    await P.fill('#input-name', name);
    await P.waitForTimeout(400);
    await P.evaluate(() => { window.__tb.profile.tutDone = true; });
    return P;
  }
  const A = await player('Gaheris'), B = await player('Lina');
  const st = P => P.evaluate(() => window.__arcade.online && window.__arcade.online.room && window.__arcade.online.room.s);
  const until = async (P, fn, what) => { for (let i = 0; i < 60; i++) { if (await P.evaluate(fn)) return; await P.waitForTimeout(100); } throw new Error('timed out: ' + what); };

  // --- Treasure Hunt: A hosts, B joins by code
  await A.click('#btn-arcade');
  assert.equal(await A.locator('#arcade-list [data-host]').count(), 3);
  await A.click('#arcade-list [data-host="hunt"]');
  await A.waitForSelector('#ar-code');
  const code = (await A.textContent('#ar-code')).trim();
  assert.match(code, /^[A-Z2-9]{4}$/);
  await A.screenshot({ path: SHOTS + '/v818-01-waiting.png' });
  await B.click('#btn-arcade');
  await B.fill('#ar-join-code', code.toLowerCase());
  await B.click('#ar-online [data-join]');
  await until(A, () => /Your dig/.test(document.getElementById('ar-msg').textContent), 'A sees friend joined');
  assert.match(await A.textContent('#ar-score'), /Lina/);
  await until(B, () => /Gaheris/.test(document.getElementById('ar-score').textContent), 'B sees host');
  // B cannot dig on A's turn
  let s = await st(B);
  await B.locator('#ar-board .ar-t').nth(s.chest === 0 ? 1 : 0).click();
  await B.waitForTimeout(200);
  assert.equal(Object.keys((await st(B)).dug || {}).length, 0, 'not B’s turn');
  // A digs a wrong door, B digs the chest
  const wrong = s.chest === 0 ? 24 : 0;
  await A.locator('#ar-board .ar-t').nth(wrong).click();
  await until(B, () => /Your dig/.test(document.getElementById('ar-msg').textContent), 'B turn');
  assert.equal(await B.locator('#ar-board .ar-t.dug').count(), 1);
  const goldB = await B.evaluate(() => window.__tb.profile.purse), goldA = await A.evaluate(() => window.__tb.profile.purse);
  await B.locator('#ar-board .ar-t').nth(s.chest).click();
  await until(B, () => /You beat/.test(document.getElementById('ar-msg').textContent), 'B wins');
  await until(A, () => /Lina wins/.test(document.getElementById('ar-msg').textContent), 'A loses');
  assert.equal(await B.evaluate(g => window.__tb.profile.purse - g, goldB), 12);
  assert.equal(await A.evaluate(g => window.__tb.profile.purse - g, goldA), 2);
  await B.screenshot({ path: SHOTS + '/v818-02-hunt-won.png' });
  // rematch: the other player starts
  await A.click('[data-ar="rematch"]');
  await until(B, () => /Your dig/.test(document.getElementById('ar-msg').textContent), 'rematch: B starts');
  assert.equal(await B.locator('#ar-board .ar-t.dug').count(), 0);
  await A.click('#ar-close'); await B.click('#ar-close');

  // --- Memory Duel (joined from a shared link)
  await A.click('#btn-arcade');
  await A.click('#arcade-list [data-host="memory"]');
  await A.waitForSelector('#ar-code');
  const code2 = (await A.textContent('#ar-code')).trim();
  await B.evaluate(c => window.__arcadeJoin(c), code2);
  await until(A, () => /flip two/.test(document.getElementById('ar-msg').textContent), 'memory starts');
  s = await st(A);
  const a0 = 0, pair = s.deck.indexOf(s.deck[0], 1), miss = s.deck.findIndex((x, i) => i > 0 && x !== s.deck[0]);
  await A.locator('#ar-board .ar-t').nth(a0).click();
  await until(B, () => document.querySelectorAll('#ar-board .ar-t.up').length === 1, 'B sees A flip');
  await A.locator('#ar-board .ar-t').nth(pair).click();
  await until(A, () => document.querySelectorAll('#ar-board .ar-t.got').length === 2, 'pair kept');
  assert.equal((await st(A)).sc[0], 1);
  // a miss passes the turn
  const s2 = await st(A); const m1 = s2.deck.findIndex((x, i) => !(('k' + i) in s2.gone)); const m2 = s2.deck.findIndex((x, i) => !(('k' + i) in s2.gone) && x !== s2.deck[m1]);
  await A.locator('#ar-board .ar-t').nth(m1).click();
  await A.waitForTimeout(150);
  await A.locator('#ar-board .ar-t').nth(m2).click();
  await until(B, () => /Your turn/.test(document.getElementById('ar-msg').textContent), 'B turn after miss');
  await B.screenshot({ path: SHOTS + '/v818-03-memory.png' });
  // B leaves: A is told
  await B.click('#ar-close');
  await until(A, () => /left the table/.test(document.getElementById('ar-msg').textContent), 'A told B left');
  await A.click('#ar-close');

  // --- Dragon's Hoard: open a door, bank, turn passes
  await A.click('#btn-arcade');
  await A.click('#arcade-list [data-host="hoard"]');
  await A.waitForSelector('#ar-code');
  const code3 = (await A.textContent('#ar-code')).trim();
  await B.evaluate(c => window.__arcadeJoin(c), code3);
  await until(A, () => /Your turn/.test(document.getElementById('ar-msg').textContent), 'hoard starts');
  s = await st(A);
  const goldDoor = s.row.findIndex(v => v > 0);
  await A.locator('#ar-board .ar-t').nth(goldDoor).click();
  await until(A, () => !document.querySelector('[data-ar="olbank"]').disabled, 'bank enabled');
  await A.click('[data-ar="olbank"]');
  await until(B, () => /Your turn/.test(document.getElementById('ar-msg').textContent), 'B turn after bank');
  assert.equal((await st(B)).sc[0], s.row[goldDoor]);
  // B wakes a dragon: after a moment A gets fresh doors
  const s3 = await st(B), drag = s3.row.indexOf(0);
  await B.locator('#ar-board .ar-t').nth(drag).click();
  await until(A, () => { const o = window.__arcade.online.room.s; return o.turn === 0 && !o.bust; }, 'new row for A');
  assert.equal(await A.locator('#ar-board .ar-t.dragon').count(), 0);
  await A.screenshot({ path: SHOTS + '/v818-04-hoard.png' });

  // bad code
  await B.click('#ar-close');
  await B.click('#btn-arcade');
  await B.fill('#ar-join-code', 'ZZZZ');
  await B.click('#ar-online [data-join]');
  await until(B, () => /No arcade table/.test(document.body.textContent), 'bad code message');

  console.log('page errors:', errors.length ? errors : 'none');
  assert.equal(errors.length, 0);
  console.log('E2E 8.18 PASS');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
