'use strict';
// Browser tests: phones and tablets (5.4). Emulated touch devices in Chrome; `SHOT=<folder>` saves screenshots.
const test = require('node:test');
const assert = require('node:assert');
const { chromium } = require('playwright-core');
const { openGame } = require('./browser');

const DEVICES = [['small phone', 667, 375], ['phone', 844, 390], ['tablet', 1180, 820], ['small tablet', 960, 600]];
const shot = (page, n) => process.env.SHOT && page.screenshot({ path: process.env.SHOT + '/' + n.replace(' ', '-') + '.png' });

async function device(t, w, h, url = '') {
  const o = await openGame();
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(async () => { await browser.close(); await o.close(); });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, screen: { width: w, height: h }, userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', hasTouch: true, isMobile: true, deviceScaleFactor: 1.5 });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(o.URL + url);
  await page.waitForSelector('[data-act="master"]');
  return { page, ctx, errors };
}
const start = async (page) => {
  await page.evaluate(() => document.querySelector('[data-act*="guest"]').click());
  await page.waitForTimeout(1200);
  await page.evaluate(() => { closeModal(); startGame({ mapIdx: 0, diffKey: 'medium', mode: 'standard' }); closeModal(); game.cash = 5000; refreshHUD(true); });
  await page.waitForTimeout(400);
};

for (const [name, w, h] of DEVICES)
  test(name + ': view offered, everything on screen, touch to place and upgrade', async (t) => {
    const { page, errors } = await device(t, w, h);
    assert.match(await page.locator('#viewBar').innerText(), /phone/.test(name) ? /Phone detected/ : /Tablet detected/);
    await shot(page, name + '-login');
    await page.locator('#viewBar .primary').tap();
    assert.ok(!(await page.locator('#viewBar').isVisible()));
    assert.ok(await page.evaluate(() => !Share.supported()), 'no shared folder on a phone or tablet');
    await page.evaluate(() => document.querySelector('[data-act*="guest"]').click());
    await page.waitForTimeout(1000);
    await page.evaluate(() => closeModal());
    await shot(page, name + '-home');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('menu').scrollWidth <= document.getElementById('menu').clientWidth), 'home fits');
    await page.evaluate(() => { startGame({ mapIdx: 0, diffKey: 'medium', mode: 'standard' }); closeModal(); game.cash = 5000; refreshHUD(true); });
    await page.waitForTimeout(400);
    // all the controls are inside the window and nothing overlaps in the top bar
    const bad = await page.evaluate(() => {
      const out = [], R = e => e.getBoundingClientRect();
      for (const s of ['#cv', '#roundBtn', '#gPause', '#gSettings', '#sCash', '#side', '#gUpgrades']) { const r = R(document.querySelector(s)); if (!r.width || r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(s); }
      const [a, b] = document.querySelectorAll('#hudTop .hgroup'); if (R(a).right > R(b).left) out.push('hud overlap');
      const ch = R(document.getElementById('nextChips')); if (document.getElementById('nextChips').children.length && ch.right > R(b).left + 1) out.push('chips overlap');
      if (R(document.getElementById('cv')).width < innerWidth * 0.6) out.push('map small');
      return out;
    });
    await shot(page, name + '-game');
    assert.deepStrictEqual(bad, []);
    assert.strictEqual(await page.evaluate(() => new Set([...document.querySelectorAll('#shop .shopbtn')].map(b => Math.round(b.getBoundingClientRect().left))).size), 2, '2 towers across');
    await page.evaluate(() => document.querySelector('#shop').lastElementChild.scrollIntoView());
    assert.ok(await page.evaluate(() => document.querySelector('#shop').lastElementChild.getBoundingClientRect().bottom <= document.getElementById('side').getBoundingClientRect().bottom + 1), 'the last tower can be reached');
    // a free spot near the middle
    const at = await page.evaluate(() => { let best = null; for (let x = 100; x < 860; x += 12) for (let y = 100; y < 500; y += 12) if (!spotProblem('dart', x, y)) { const d = Math.hypot(x - 480, y - 300); if (!best || d < best.d) best = { x, y, d }; } const r = cv.getBoundingClientRect(); return { x: r.left + best.x * r.width / W, y: r.top + best.y * r.height / H, n: game.towers.length }; });
    await page.locator('.shopbtn[data-type="dart"]').tap();
    await page.waitForSelector('#placeBar.on');
    await page.locator('#placeNo').tap();
    assert.ok(await page.evaluate(() => UI.shop === null && game.towers.length === 0), 'the X cancels');
    await page.locator('.shopbtn[data-type="dart"]').tap();
    await page.touchscreen.tap(at.x, at.y);
    assert.strictEqual(await page.evaluate(() => game.towers.length), 0, 'a tap only moves it');
    await shot(page, name + '-place');
    await page.locator('#placeOk').tap();
    assert.strictEqual(await page.evaluate(() => game.towers.length), 1);
    // drag: a real touch sequence moves the next tower by the same distance
    await page.locator('#panel [data-act="deselect"]').tap();
    await page.locator('.shopbtn[data-type="tack"]').tap();
    const c = await page.context().newCDPSession(page), m0 = await page.evaluate(() => ({ ...UI.mouse }));
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 150, y: 200 }] });
    for (let i = 1; i <= 4; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 150 + i * 12, y: 200 }] });
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const m1 = await page.evaluate(() => ({ ...UI.mouse, k: W / cv.clientWidth }));
    assert.ok(Math.abs(m1.x - m0.x - 48 * m1.k) < 2 && Math.abs(m1.y - m0.y) < 0.01, 'dragged ' + JSON.stringify([m0, m1]));
    await page.locator('#placeNo').tap();
    assert.strictEqual(await page.evaluate(() => UI.shop), null, 'cancelled after the drag');
    // upgrade: first tap explains, second buys
    await page.evaluate(() => { UI.selected = game.towers[0]; renderPanel(); });
    await page.waitForTimeout(250);
    await page.locator('[data-up="0"]').tap();
    assert.strictEqual(await page.evaluate(() => game.towers[0].lv[0]), 0);
    assert.match(await page.locator('#uDesc').innerText(), /Tap again to buy/);
    await shot(page, name + '-panel');
    await page.locator('[data-up="0"]').tap();
    assert.strictEqual(await page.evaluate(() => game.towers[0].lv[0]), 1);
    // World Boss bar and ability tray
    await page.evaluate(() => { UI.selected = null; renderPanel(); startGame({ mode: 'worldboss', wbBoss: 'wbgale', wbMap: 'wb-jungle', test: undefined }); closeModal(); startRound(); game.lives = 1e6; game.round = 39; wbNextRound(false); update(0.01); refreshHUD(true); UI.paused = true; });
    await page.waitForTimeout(500);
    await shot(page, name + '-boss');
    await page.evaluate(() => openSettings());
    await page.waitForTimeout(300);
    await shot(page, name + '-settings');
    assert.ok(await page.evaluate(() => { const m = document.getElementById('modalCard'); return m.scrollWidth <= m.clientWidth + 1; }), 'settings fits');
    assert.deepStrictEqual(errors, []);
  });

test('landscape only: upright shows the rotate screen and pauses; holding a tower shows its card', async (t) => {
  const { page, errors } = await device(t, 844, 390);
  await page.locator('#viewBar .primary').tap();
  await start(page);
  assert.ok(!(await page.locator('#rotate').isVisible()));
  const b = await page.locator('.shopbtn[data-type="dart"]').boundingBox(), c = await page.context().newCDPSession(page);
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + 20, y: b.y + 20 }] });
  await page.waitForTimeout(600);
  assert.ok(await page.evaluate(() => document.getElementById('tipCard').classList.contains('on')));
  await shot(page, 'hold');
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(100);
  assert.ok(await page.evaluate(() => !document.getElementById('tipCard').classList.contains('on') && UI.shop === null), 'holding does not pick it');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  assert.ok(await page.locator('#rotate').isVisible());
  assert.ok(await page.evaluate(() => UI.paused), 'paused');
  await shot(page, 'rotate');
  assert.deepStrictEqual(errors, []);
});

test('view setting: kept on the device; a small window on a computer changes by itself and the mouse still places at once', async (t) => {
  const { page, ev, errors, close } = await openGame({ width: 1366, height: 768 });
  t.after(close);
  const cls = () => ev(() => ['mview', 'mvl', 'mvp', 'handheld'].filter(c => document.body.classList.contains(c)).join());
  assert.strictEqual(await cls(), '');
  assert.ok(!(await page.locator('#viewBar').isVisible()), 'not offered on a computer');
  await page.setViewportSize({ width: 820, height: 600 }); await page.waitForTimeout(500);
  assert.strictEqual(await cls(), 'mview,mvl');
  await page.setViewportSize({ width: 500, height: 800 }); await page.waitForTimeout(500);
  assert.strictEqual(await cls(), 'mview,mvp');
  await start(page);
  await shot(page, 'pc-narrow');
  const at = await ev(() => { for (let x = 100; x < 860; x += 12) for (let y = 100; y < 500; y += 12) if (!spotProblem('dart', x, y)) { const r = cv.getBoundingClientRect(); return { x: r.left + x * r.width / W, y: r.top + y * r.height / H }; } });
  await page.click('.shopbtn[data-type="dart"]');
  assert.ok(!(await page.locator('#placeBar').isVisible()));
  await page.mouse.click(at.x, at.y);
  assert.strictEqual(await ev(() => game.towers.length), 1);
  await ev(() => setView('pc'));
  assert.strictEqual(await cls(), '');
  await page.reload();
  await page.waitForTimeout(800);
  assert.strictEqual(await cls(), '', 'kept after a reload');
  assert.deepStrictEqual(errors, []);
});

test('PWA: manifest and icons load, the game works offline', async (t) => {
  const { page, ctx, errors } = await device(t, 844, 390, '?pwa');
  const m = await page.evaluate(async () => { const r = await fetch(document.querySelector('link[rel=manifest]').href), o = await r.json(); return { o: o.orientation, ok: (await Promise.all(o.icons.map(i => fetch(i.src)))).every(x => x.ok) }; });
  assert.deepStrictEqual(m, { o: 'landscape', ok: true });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForSelector('[data-act="master"]');
  assert.ok(await page.evaluate(() => !!navigator.serviceWorker.controller));
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('[data-act="master"]');
  assert.strictEqual(await page.evaluate(() => ART_FAILED), 0, 'all art came from the cache');
  assert.deepStrictEqual(errors, []);
});
