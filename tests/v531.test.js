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

const thuAt = E => E.wbDayStart(46, false) + 3600e3;
const toRound = (E, r) => { E.game.round = r - 1; E.wbNextRound(false); E.update(0.01); };

test('World Boss: a tier that is not popped stays out when the next one comes, so two bosses share the map', () => {
  const E = loadEngine();
  E.createProfile({ name: 'Tia' });
  E.run('wbNow = () => ' + thuAt(E));
  E.createGame({ mode: 'worldboss', wbBoss: 'wbbrood', wbMap: 'wb-arena', wbWeek: 46 });
  E.startRound();
  const g = E.game, w = g.wb;
  toRound(E, 40);
  const t1 = w.ref;
  for (let i = 0; i < 50; i++) E.update(0.1);
  toRound(E, 60);
  const live = E.wbLive();
  assert.strictEqual(live.map(b => b.tier).sort().join(), '1,2', 'round 60: tier 2 joins tier 1');
  const t2 = live.find(b => b.tier === 2);
  assert.ok(t1.dist > t2.dist, 'tier 2 starts at the beginning of the road, tier 1 is further on');
  assert.strictEqual(w.ref, t1, 'the boss bar follows the boss closest to the END');
  // each boss summons on its own timer
  g.balloons = g.balloons.filter(b => E.BT[b.type].wb); g.spawnQ = [];
  t1.summonT = 0; t2.summonT = 0; t1.castT = t2.castT = 0;
  for (let i = 0; i < 151; i++) E.update(0.1);
  assert.strictEqual(g.balloons.filter(b => !b.dead && !E.BT[b.type].wb && !b.wr).length, 8, 'both summon: 4 + 4 balloons');
  // anger belongs to one boss
  E.damageBalloon(t2, 20000 * 0.9 / 0.8, 'sharp', null);
  assert.ok(t2.angry && !t1.angry, 'tier 2 is angry, tier 1 is not');
  // popping the leader: the bar moves to the other one; the run goes on
  E.damageBalloon(t1, 1e9, 'sharp', null);
  assert.deepStrictEqual([w.tiers, w.ref, g.over], [1, t2, false], 'tier 1 popped, tier 2 still out');
  assert.ok(w.angry, 'the bar shows tier 2 angry');
  // the second boss reaching the END still ends the run
  t2.dist = g.paths[0].len - 0.1; t2.castT = 0;
  E.update(0.1);
  assert.ok(g.over && w.escaped && w.escTier === 2, 'tier 2 reached the END: the run is over');
});

test('Signal Tower: a tower touching the edge of the aura gets the buffs and Rally', () => {
  const E = loadEngine();
  E.createGame({ mapIdx: 0, diffKey: 'medium', mode: 'standard' });
  const g = E.game, sig = E.newTower('signal', 300, 300);
  sig.lv = [0, 0, 1];
  const R = 110, h = E.halfSize('dart');
  const inside = E.newTower('dart', 300 + R - 5, 300), edge = E.newTower('dart', 300 + R + h, 300), out = E.newTower('dart', 300 + R + h + 1, 300);
  const corner = E.newTower('dart', 300 - R - h + 5, 300 - R - h + 5); // reaches the circle's bounding square, not the circle
  const all = [inside, edge, out, corner];
  g.towers.push(sig, ...all);
  E.recalcAll();
  assert.deepStrictEqual(all.map(t => t.buffed), [true, true, false, false]);
  assert.ok(edge.s.rate < out.s.rate, 'the edge tower attacks faster');
  sig.lv = [0, 0, 3];
  E.recalcAll();
  g.inRound = true;
  E.useAbility(sig);
  assert.deepStrictEqual(all.map(t => t.boostT > 0), [true, true, false, false], 'Rally reaches the same towers');
});

test('Boss of the week: a picked boss replaces the random one for that week only, and bad entries are dropped', () => {
  const E = loadEngine();
  const auto = E.wbAutoPick(48), next = E.wbPick(49).combo, other = E.WB_BOSSES.find(b => b.id !== auto.boss.id).id;
  E.saveAdminData({ master: null, resets: {}, wp: { at: 5, picks: { 48: other, 50: 'nope', x: other } } });
  assert.deepStrictEqual([E.wbPick(48).boss.id, E.wbPick(48).map.id], [other, auto.map.id], 'the boss changes, the map stays');
  assert.strictEqual(E.wbPick(49).combo, next, 'other weeks are not touched');
  assert.deepStrictEqual(Object.keys(E.adminData().wp.picks), ['48']);
  const b = { wp: { at: 9, picks: {} } };
  assert.strictEqual(E.mergeAdmin(E.adminData(), b).wp.at, 9, 'the newest save wins');
  assert.strictEqual(E.mergeAdmin(b, E.adminData()).wp.at, 9);
  assert.strictEqual(E.mergeAdmin(E.adminData(), {}).wp.at, 5, 'saving something else keeps the picks');
  E.saveAdminData(E.mergeAdmin(E.adminData(), b));
  assert.strictEqual(E.wbPick(48).combo, auto.combo, 'back to random');
});
