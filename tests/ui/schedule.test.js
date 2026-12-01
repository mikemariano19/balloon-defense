'use strict';
// Browser test: Master control > World Boss schedule (5.3.1).
// The World Boss clock is fixed to Tuesday 1 Dec 2026, 12:00 PM PH time (event 47: Thursday 3 and Friday 4 Dec).
const test = require('node:test');
const assert = require('node:assert');
const { openGame, unlockMaster } = require('./browser');

const TUESDAY_NOON_PH = Date.UTC(2026, 11, 1, 4, 0);

test('World Boss schedule screen: defaults, errors, saving this week or next, reset, reload, phone width', async (t) => {
  const { page, ev, errors, close } = await openGame({ now: TUESDAY_NOON_PH, width: 1366, height: 860 });
  t.after(close);
  const msg = () => page.locator('#modal .mmsg').innerText();
  const err = async () => { await page.waitForTimeout(60); return page.locator('#wsErr').innerText(); };
  const set = async (m, d, s, e) => {
    await page.selectOption(`#modal select[data-ws="${m}"]`, String(d));
    await page.fill(`#modal input[data-ws="${m}"][data-f="s"]`, s);
    await page.fill(`#modal input[data-ws="${m}"][data-f="e"]`, e);
  };

  await unlockMaster(page);
  await page.click('[data-act="master-ws"]');
  await page.waitForSelector('#wsErr');
  assert.deepStrictEqual(await ev(() => [...document.querySelectorAll('#modal [data-ws]')].map(e => e.dataset.ws + e.dataset.f + '=' + e.value)),
    ['nd=4', 'ns=07:30', 'ne=17:00', 'ed=5', 'es=07:30', 'ee=17:00'], 'default: Normal Thursday, Elite Friday, 7:30 AM to 5:00 PM');

  // bad input is refused and nothing is saved
  await set('n', 4, '09:00', '12:00'); await set('e', 4, '11:00', '15:00');
  await page.click('[data-act="master-wssave"]');
  assert.match(await err(), /can't be open at the same time/);
  await set('e', 5, '15:00', '10:00');
  await page.click('[data-act="master-wssave"]');
  assert.match(await err(), /^Elite: it must close at least 15 minutes after it opens/);
  await set('e', 5, '10:00', '10:10');
  await page.click('[data-act="master-wssave"]');
  assert.match(await err(), /at least 15 minutes/, 'the same error again is shown again');
  assert.strictEqual(await ev(() => adminData().ws), null, 'nothing saved');

  // Monday has passed this week: starts next week
  await set('n', 1, '09:00', '12:00'); await set('e', 3, '18:00', '23:00');
  await page.click('[data-act="master-wssave"]');
  await page.waitForFunction(() => /saved/.test((document.querySelector('#modal .mmsg') || {}).textContent || ''));
  assert.match(await msg(), /starts next week \(the new days for this week have already passed\)/);
  assert.strictEqual(await ev(() => wbSchedTxt(wbWeek() + 1)), 'Normal on Monday, 9:00 AM to 12:00 PM, Elite on Wednesday, 6:00 PM to 11:00 PM (PH time)');
  assert.match(await ev(() => wbSchedTxt(wbWeek())), /^Normal on Thursday, Elite on Friday/, 'this week keeps Thursday / Friday');

  // Thursday / Friday with new hours: nothing of this week has started, so this week
  await set('n', 4, '10:00', '18:00'); await set('e', 5, '08:00', '20:00');
  await page.click('[data-act="master-wssave"]');
  await page.waitForFunction(() => /this week/.test((document.querySelector('#modal .mmsg') || {}).textContent || ''));
  assert.strictEqual(await ev(() => wbSchedTxt(wbWeek())), 'Normal on Thursday, 10:00 AM to 6:00 PM, Elite on Friday, 8:00 AM to 8:00 PM (PH time)');

  // reset needs two clicks
  await page.click('[data-act="master-wsreset"]');
  assert.match(await page.locator('[data-act="master-wsreset"]').innerText(), /Click again/);
  await page.click('[data-act="master-wsreset"]');
  await page.waitForFunction(() => /saved/.test((document.querySelector('#modal .mmsg') || {}).textContent || ''));
  assert.strictEqual(await ev(() => wbSchedTxt(wbWeek())), 'Normal on Thursday, Elite on Friday, 7:30 AM to 5:00 PM (PH time)');

  // kept after a reload
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('[data-act="master"]');
  assert.ok(await ev(() => WB_SCHED.length >= 1), 'the saved schedule is still there');

  // phone width: the schedule fits without sideways scrolling
  await page.setViewportSize({ width: 390, height: 800 });
  await page.click('[data-act="master"]'); await page.fill('#mpIn', 'test1234'); await page.click('[data-act="master-unlock"]');
  await page.click('[data-act="master-ws"]'); await page.waitForSelector('#wsErr');
  assert.strictEqual(await ev(() => document.documentElement.scrollWidth > innerWidth), false, 'no sideways scroll');
  assert.strictEqual(await ev(() => { const w = document.querySelector('#modal .histwrap'); return w.scrollWidth > w.clientWidth + 1; }), false, 'the table fits');

  assert.deepStrictEqual(errors, [], 'no errors in the page');
});
