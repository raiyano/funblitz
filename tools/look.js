const { chromium } = require('playwright');
(async () => {
  const [W, H] = (process.argv[2] || '360x640').split('x').map(Number);
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await c.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  const P = await c.newPage();
  await P.goto('http://127.0.0.1:8766/?local=1&all=1');
  await P.fill('#input-name', 'Gaheris'); await P.waitForTimeout(500);
  await P.evaluate(() => { window.__tb.profile.tutDone = true; });
  let si = 0;
  for (const t of process.argv.slice(3)) { si++;
    if (t.startsWith('#') || t.startsWith('[')) await P.click(t); else if (t.startsWith('js:')) await P.evaluate(t.slice(3)); else await P.click('[data-tab="' + t + '"]');
    await P.waitForTimeout(600);
    const h = await P.evaluate(() => [Math.max(...[...document.querySelectorAll('.screen.active, .modal:not([hidden]) .modal-card')].map(e => e.scrollHeight - e.clientHeight)), innerHeight, (document.querySelector('.modal:not([hidden]) .modal-card') || {}).scrollHeight || 0]);
    console.log(t, JSON.stringify(h));
    await P.screenshot({ path: '/tmp/s-' + si + '-' + t.replace(/[^a-z0-9-]/gi, '').slice(0, 20) + '.png' });
  }
  await b.close();
})();
