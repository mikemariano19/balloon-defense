'use strict';
// Browser test: Master control > Test fight. It runs from the sign-in page, and leaves no trace in the profile.
const test = require('node:test');
const assert = require('node:assert');
const { openGame, unlockMaster } = require('./browser');

const TUESDAY_NOON_PH = Date.UTC(2026, 11, 1, 4, 0); // no World Boss fight is open

test('Test fight: from the sign-in page, straight at a tier, nothing saved', async (t) => {
  const { page, ev, errors, close } = await openGame({ now: TUESDAY_NOON_PH, width: 1366, height: 860 });
  t.after(close);
  await ev(() => { try { createProfile({ name: 'Rina' }); } catch (e) {} setSession(''); syncLock(); openLogin(); });
  assert.strictEqual(await ev(() => loggedIn()), false);
  // everything kept for the profile: a test must not change any of it
  const kept = () => ev(() => JSON.stringify([PROFILE, TPROG, ['history', 'wbHist', 'runs', 'records', 'run', 'notes'].map(k => Object.entries(store.get(k, null) || {}))]));
  const before = await kept();

  await unlockMaster(page);
  await page.click('[data-act="master-test"]');
  await page.waitForSelector('#tfBoss');
  await page.fill('#tfCash', '-5');
  await page.click('[data-act="master-teststart"]');
  await page.waitForTimeout(60);
  assert.match(await page.locator('#tfErr').innerText(), /Start money must be 0 to 10,000,000/);

  await page.selectOption('#tfBoss', 'wbbastion');
  await page.selectOption('#tfMap', 'wb-lava');
  await page.selectOption('#tfElite', '1');
  await page.selectOption('#tfTier', '3');
  assert.strictEqual(await page.inputValue('#tfCash'), '160000', 'suggested money for tier 3');
  await page.fill('#tfCash', '500000');
  await page.fill('#tf-spd', '900');
  await page.click('[data-act="master-teststart"]');
  await page.waitForTimeout(60);
  assert.match(await page.locator('#tfErr').innerText(), /Speed must be -75% to 200%/);
  for (const [k, v] of [['spd', 100], ['swarm', 50], ['str', 20], ['gold', -10], ['aura', 30]]) await page.fill('#tf-' + k, String(v));
  await page.click('[data-act="master-teststart"]');
  await page.waitForTimeout(400);
  assert.ok(await page.isVisible('#game'), 'the game shows while logged out');
  assert.strictEqual(await ev(() => UI.masterOk), false, 'Master control is locked again');
  assert.match(await ev(() => document.getElementById('hMap').textContent), /^TEST · /);

  const s = await ev(() => {
    const spot = type => { for (let x = 100; x < 900; x += 12) for (let y = 40; y < 560; y += 12) if (!spotProblem(type, x, y)) return [x, y]; };
    const r = { cash: game.cash, boss: game.wb.boss.id, map: game.map.id, elite: game.wb.elite, perk: game.perks.sniper.dmg };
    const h = placeTower('fern', ...spot('fern')), d = placeTower('dart', ...spot('dart'));
    r.heroLv = heroLevel(h);
    r.tier5 = [0, 1, 2, 3, 4].every(() => upgrade(d, 0));
    startRound(); update(0.05);
    r.round = game.round; r.live = wbLive().map(b => b.tier + ':' + b.maxHp).join();
    for (let i = 0; i < 600 && !game.over; i++) update(0.05);
    UI.paused = true;
    return r;
  });
  assert.deepStrictEqual(s, { cash: 500000, boss: 'wbbastion', map: 'wb-lava', elite: true, perk: 5, heroLv: 10, tier5: true, round: 80, live: '3:75000' });

  assert.deepStrictEqual(await ev(() => [...WB_MODS.map(m => game.wb.boss[m.k]), wbWalkTime(game.wb.boss), wbGold()]), [100, 50, 20, -10, 30, 360, 0.9], 'the modifiers are in this fight');
  assert.ok(await ev(() => WB_BOSSES.every(b => wbModsOf(b).length === 0) && !adminData().wb), 'the saved setup is untouched');

  await ev(() => { pause(); UI.paused = true; openSettings(); openTree('dart', 'game'); openPause(); });
  assert.strictEqual(await ev(() => [UI.modal, document.getElementById('tree').classList.contains('on')].join()), 'pause,false', 'Settings and Upgrades are closed');
  await page.click('[data-act="resume"]');

  // the end card: no rank, and the fight can be changed without the master password
  await ev(() => { game.lives = 0; wbEnd(false); });
  await page.waitForSelector('[data-act="test-change"]');
  assert.match(await page.locator('#modalCard').innerText(), /Nothing was saved/);
  await page.click('[data-act="test-change"]');
  await page.waitForSelector('#tfBoss');
  assert.strictEqual(await page.inputValue('#tfMap'), 'wb-lava', 'the form remembers the fight');
  assert.strictEqual(await page.inputValue('#tf-spd'), '100');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(60);
  assert.strictEqual(await ev(() => UI.modal), 'end', 'Escape goes back to the result card');
  await page.click('[data-act="test-change"]');
  await page.click('.row [data-act="test-back"]');
  assert.match(await page.locator('#modalCard').innerText(), /Nothing was saved/, 'Back: the result card');
  await page.click('[data-act="test-change"]');
  await page.selectOption('#tfTier', '0');
  await page.click('[data-act="test-start"]');
  await page.waitForTimeout(200);
  assert.deepStrictEqual(await ev(() => { startRound(); update(0.05); const r = [game.round, wbLive().length]; pause(); return r; }), [1, 0]);
  await page.click('[data-act="test-change"]');
  await page.click('.row [data-act="test-back"]');
  assert.deepStrictEqual(await ev(() => [UI.modal, game.over, UI.paused, game.round]), ['pause', false, true, 1], 'Back: the paused test goes on');

  await page.click('#modal [data-act="menu"]');
  await page.waitForTimeout(200);
  assert.deepStrictEqual(await ev(() => [UI.testing, document.body.classList.contains('locked'), UI.modal, testFight()]), [false, true, 'login', false], 'back on the sign-in page');
  assert.strictEqual(await kept(), before, 'nothing in the profile changed');
  await ev(() => { renderTestFight(true); });
  await page.click('[data-act="test-start"]');
  assert.strictEqual(await ev(() => UI.testing), false, 'a test can only be started from Master control');
  assert.deepStrictEqual(errors, [], 'no errors in the page');
});
