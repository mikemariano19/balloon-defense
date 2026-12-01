'use strict';
// v5.3.1: the World Boss schedule from master control (day and hours of the Normal and Elite fights, PH time).
const test = require('node:test');
const assert = require('node:assert');
const { loadEngine } = require('./harness');

const iso = t => new Date(t).toISOString();
const sched = (from, n, e) => ({ from, n, e });

test('World Boss schedule: the default is Normal Thursday, Elite Friday, 7:30 AM to 5:00 PM PH time', () => {
  const E = loadEngine();
  assert.strictEqual(iso(E.wbDayStart(47, false)), '2026-12-02T23:30:00.000Z', 'Thursday 3 Dec, 7:30 AM');
  assert.strictEqual(iso(E.wbDayEnd(47, true)), '2026-12-04T09:00:00.000Z', 'Friday 4 Dec, 5:00 PM');
  assert.strictEqual(E.wbSchedTxt(47), 'Normal on Thursday, Elite on Friday, 7:30 AM to 5:00 PM (PH time)');
  assert.strictEqual(E.wbAnnounceTxt(47), 'Friday at 5:01 PM');
});

test('World Boss schedule: master control moves the fights; older events keep theirs', () => {
  const E = loadEngine();
  // from event 47: Normal on Monday 9:00 AM - 12:00 PM, Elite on Wednesday 6:00 PM - 11:00 PM
  E.saveAdminData({ master: null, resets: {}, ws: { at: 5, list: [sched(47, { d: 1, s: 540, e: 720 }, { d: 3, s: 1080, e: 1380 })] } });
  assert.strictEqual(E.WB_SCHED.length, 1);
  assert.strictEqual(iso(E.wbDayStart(46, false)), '2026-11-25T23:30:00.000Z', 'event 46 keeps Thursday 7:30 AM');
  const mon = E.wbDayStart(47, false), wed = E.wbDayStart(47, true);
  assert.strictEqual(iso(mon), '2026-11-30T01:00:00.000Z', 'Monday 30 Nov, 9:00 AM PH');
  assert.strictEqual(iso(wed), '2026-12-02T10:00:00.000Z', 'Wednesday 2 Dec, 6:00 PM PH');
  assert.deepStrictEqual([E.wbOpenMode(mon - 1), E.wbOpenMode(mon), E.wbOpenMode(E.wbDayEnd(47, false)), E.wbOpenMode(wed), E.wbOpenMode(E.wbDayEnd(47, true))],
    ['', 'normal', '', 'elite', '']);
  assert.deepStrictEqual([E.wbNextStart(mon - 1).at, E.wbNextStart(mon + 1).at, E.wbNextStart(E.wbDayEnd(47, true)).at], [mon, wed, E.wbDayStart(48, false)]);
  const end = E.wbDayEnd(47, true);
  assert.strictEqual(E.wbEndsAt(47), end);
  assert.deepStrictEqual([E.wbChampWeek(end + 59e3), E.wbChampWeek(end + 60e3)], [46, 47], 'the champion a minute after Elite closes');
  assert.strictEqual(E.wbAnnounceTxt(47), 'Wednesday at 11:01 PM');
  assert.strictEqual(E.wbSchedTxt(47, true), 'Normal Mon 9:00 AM – 12:00 PM · Elite Wed 6:00 PM – 11:00 PM (PH time)');
  // runs count only inside their own day's hours
  const pl = (key, at) => ({ key: 'k-' + key, id: { name: key, uid: key.toLowerCase().padEnd(10, '0'), tag: '1' }, wbHist: { [key.endsWith('n') ? '47n' : '47']: { d: 100, at } }, me: false });
  assert.strictEqual(E.wbBoard(47, [pl('Okn', mon + 1000)], false).length, 1);
  assert.strictEqual(E.wbBoard(47, [pl('Laten', mon + 4 * 3600e3)], false).length, 0, 'after Normal closed');
  assert.strictEqual(E.wbBoard(47, [pl('Okay', wed + 1000)], true).length, 1);
});

test('World Boss schedule: Elite before Normal in the week, and bad entries are dropped', () => {
  const E = loadEngine();
  E.saveAdminData({ master: null, resets: {}, ws: { at: 5, list: [sched(47, { d: 2, s: 600, e: 900 }, { d: 0, s: 600, e: 900 })] } });
  assert.ok(E.wbDayStart(47, true) < E.wbDayStart(47, false), 'Elite on Sunday comes before Normal on Tuesday');
  assert.strictEqual(E.wbFirstStart(47), E.wbDayStart(47, true));
  assert.strictEqual(E.wbEndsAt(47), E.wbDayEnd(47, false), 'the champion after the later fight (Normal)');
  const c = E.cleanWsConfig({ at: 1, list: [sched(48, { d: 4, s: 600, e: 700 }, { d: 4, s: 650, e: 800 }), sched(49, { d: 9, s: 0, e: 60 }, { d: 5, s: 0, e: 60 }),
    sched(50, { d: 1, s: 600, e: 605 }, { d: 2, s: 0, e: 60 }), sched(51, { d: 1, s: 0, e: 1440 }, { d: 2, s: 0, e: 60 }), sched(52, { d: 4, s: 0, e: 600 }, { d: 4, s: 600, e: 900 })] });
  assert.deepStrictEqual(Array.from(c.list, x => x.from), [52], 'overlap, bad day, under 15 minutes and past midnight are dropped; back-to-back is fine');
});

test('World Boss schedule: the newest save wins when two PCs merge', () => {
  const E = loadEngine();
  const a = { ws: { at: 5, list: [sched(47, { d: 1, s: 0, e: 60 }, { d: 2, s: 0, e: 60 })] } }, b = { ws: { at: 9, list: [sched(48, { d: 3, s: 0, e: 60 }, { d: 4, s: 0, e: 60 })] } };
  assert.strictEqual(E.mergeAdmin(a, b).ws.at, 9);
  assert.strictEqual(E.mergeAdmin(b, a).ws.at, 9);
  assert.strictEqual(E.mergeAdmin(a, {}).ws.at, 5);
});
