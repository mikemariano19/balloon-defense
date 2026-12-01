'use strict';
// Browser test: a World Boss tier that is not popped stays out when the next one comes, and the boss bar shows both.
const test = require('node:test');
const assert = require('node:assert');
const { openGame } = require('./browser');

test('World Boss: two bosses on the map, shown on the boss bar', async (t) => {
  const { page, ev, errors, close } = await openGame({ width: 1366, height: 820 });
  t.after(close);
  await ev(() => {
    const t0 = wbDayStart(wbWeek(), false) + 3600e3; // inside this week's Normal fight
    window.wbNow = () => t0;
    try { createProfile({ name: 'Tia' }); } catch (e) {}
    const k = wbWeek(), p = wbPick(k);
    startGame({ mode: 'worldboss', wbBoss: p.boss.id, wbMap: p.map.id, wbWeek: k, wbElite: false });
  });
  await page.waitForTimeout(300);
  await ev(() => {
    try { closeModal(); } catch (e) {}
    startRound();
    game.lives = 1e7; // no towers in this test: its balloons must not end the run
    game.round = 39; wbNextRound(false); update(0.01);
    for (let i = 0; i < 1500; i++) update(0.1); // tier 1 walks for 2.5 minutes
    game.round = 59; wbNextRound(false); update(0.01);
    for (let i = 0; i < 20; i++) update(0.1);
    UI.paused = true;
  });
  await page.waitForTimeout(400);
  const s = await ev(() => ({ tiers: wbLive().map(b => b.tier).sort().join(), lead: game.wb.ref.tier, over: game.over,
    bar: document.getElementById('bossTxt').textContent, stars: document.querySelectorAll('.wbstars i.now').length }));
  assert.strictEqual(s.over, false);
  assert.strictEqual(s.tiers, '1,2', 'tier 2 came while tier 1 is still out');
  assert.strictEqual(s.lead, 1, 'the bar shows the boss closest to the END');
  assert.match(s.bar, /^Tier 1 \(closest to the END\) · .* · 2 bosses out · next boss R80$/);
  assert.strictEqual(s.stars, 2, 'a glowing star for each boss on the map');

  // pop the leader: the bar moves to tier 2
  await ev(() => { damageBalloon(game.wb.ref, 1e9, 'sharp', null); update(0.01); UI.paused = true; });
  await page.waitForTimeout(300);
  assert.deepStrictEqual(await ev(() => [game.wb.ref.tier, game.wb.tiers, document.querySelectorAll('.wbstars i.now').length]), [2, 1, 1]);
  assert.doesNotMatch(await ev(() => document.getElementById('bossTxt').textContent), /bosses out/);
  assert.deepStrictEqual(errors, [], 'no errors in the page');
});
