'use strict';
// Browser test: Master control > Boss of the week (5.3.1). The clock is fixed to Tuesday 1 Dec 2026, 12:00 PM PH time (event 47).
const test = require('node:test');
const assert = require('node:assert');
const { openGame, unlockMaster } = require('./browser');

test('Boss of the week screen: pick, save, reload, back to random, locked once the week has started', async (t) => {
  const { page, ev, errors, close } = await openGame({ now: Date.UTC(2026, 11, 1, 4, 0), width: 1366, height: 860 });
  t.after(close);
  const save = async () => {
    await page.click('[data-act="master-wpsave"]');
    await page.waitForFunction(() => /saved/.test((document.querySelector('#modal .mmsg') || {}).textContent || '') && !document.querySelector('[data-act="master-wpsave"]').disabled);
  };
  await unlockMaster(page);
  await page.click('[data-act="master-wp"]');
  await page.waitForSelector('select[data-wp="47"]');
  assert.strictEqual(await page.locator('select[data-wp]').count(), 8);
  const ids = await ev(() => [47, 48].map(k => WB_BOSSES.find(b => b.id !== wbAutoPick(k).boss.id).id));
  await page.selectOption('select[data-wp="47"]', ids[0]);
  await page.selectOption('select[data-wp="48"]', ids[1]);
  await save();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/wp.png' });
  assert.deepStrictEqual(await ev(() => [47, 48].map(k => wbPick(k).boss.id)), ids);
  assert.ok(await ev(() => document.getElementById('wbBox').textContent.includes(wbPick(47).boss.name)) || !(await ev(() => document.getElementById('menu').classList.contains('on'))), 'the banner shows it');

  await page.selectOption('select[data-wp="48"]', '');
  await save();
  assert.strictEqual(await ev(() => wbPick(48).boss.id === wbAutoPick(48).boss.id), true, 'back to random');

  // this week's first fight starts while the form is open: its boss is kept
  await page.selectOption('select[data-wp="47"]', '');
  await ev(() => { window.wbNow = () => Date.UTC(2026, 11, 3, 4, 0); });
  await save();
  assert.strictEqual(await ev(() => wbPick(47).boss.id), ids[0]);
  assert.ok(await page.locator('select[data-wp="47"]').isDisabled());

  await page.setViewportSize({ width: 390, height: 800 });
  assert.strictEqual(await ev(() => { const w = document.querySelector('#modal .histwrap'); return w.scrollWidth > w.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth; }), false, 'fits a phone');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/wp-m.png' });

  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('[data-act="master"]');
  assert.strictEqual(await ev(() => wbPick(47).boss.id), ids[0], 'kept after a reload');
  assert.deepStrictEqual(errors, [], 'no errors in the page');
});
