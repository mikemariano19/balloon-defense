'use strict';
// Browser test: Play as guest. A guest plays from the sign-in page and leaves nothing behind in the browser's saves.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { openGame } = require('./browser');

for (const own of [true, false]) test('Play as guest, ' + (own ? 'next to a real profile' : 'on a new PC'), async (t) => {
  const { page, ev, errors, close } = await openGame({ width: 1366, height: 860 });
  t.after(close);
  const SHOTS = process.env.SHOTS; // a folder: also takes pictures
  const shot = async name => { if (SHOTS && own) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
  if (own) {
    await ev(() => { createProfile({ name: 'Rina' }); setSession(''); location.reload(); });
    await page.waitForTimeout(1000);
  }
  await page.waitForSelector('[data-act="guest"]');
  await page.waitForTimeout(300);
  await shot('login');
  // save slots and roster: a guest must not change any of them
  const kept = () => ev(() => JSON.stringify(Object.keys(localStorage).filter(k => /players$|\.v2$|\.p\.|\.pc$|lastCrown/.test(k)).sort().map(k => [k, localStorage.getItem(k)])));
  const menuOn = () => page.waitForFunction(() => typeof isGuest === 'function' && isGuest() && document.getElementById('menu').classList.contains('on'));
  const start = async () => { await page.click('[data-act="guest"]'); await menuOn(); await page.waitForTimeout(300); };
  await start();
  const before = await kept(); // after the reload: the sign-in page saves itself when it unloads
  await shot('menu');
  assert.deepStrictEqual(await ev(() => [loggedIn(), document.body.classList.contains('locked'), playerLevel(), SHOP.every(t => isUnlocked(t)), allPlayers().some(p => p.id.uid === 'guest')]), [true, false, 6, true, false]);
  assert.match(await page.locator('#profChip').innerText(), /Guest/);
  assert.strictEqual(await page.isVisible('#protectBar'), false);

  // blocked for a guest
  assert.deepStrictEqual(await ev(async () => {
    window.wbOpenMode = () => 'normal';
    startWorldBoss();
    openChat();
    return [!!game, UI.modal === 'chat', await Share.autoBackup(), await Chat.send({ text: 'hi' }), deleteActiveProfile()];
  }), [false, false, false, 'Guests can\'t chat', '']);
  await ev(() => openSettings('backup'));
  assert.strictEqual(await page.locator('[data-act="copycode"],[data-act="restore"]').count(), 0);
  await ev(() => closeModal());

  // a game: played, lost, kept in this tab through a refresh
  await ev(() => {
    startNew({ mapIdx: 0, diffKey: 'easy', mode: 'standard' });
    const spot = type => { for (let x = 100; x < 900; x += 12) for (let y = 40; y < 560; y += 12) if (!spotProblem(type, x, y)) return [x, y]; };
    game.cash = 5000;
    for (let i = 0; i < 3; i++) placeTower('sniper', ...spot('sniper'));
    startRound();
    for (let i = 0; i < 400; i++) update(0.05);
    game.lives = 0;
    onGameOver();
  });
  const pops = await ev(() => PROFILE.pops);
  assert.ok(pops > 0);
  await ev(() => goMenu());
  await page.reload();
  await menuOn();
  assert.deepStrictEqual(await ev(() => [isGuest(), PROFILE.pops]), [true, pops]);
  await ev(() => { openTree('dart', 'menu'); show('menu'); for (const m of [0, 3]) openMapModal(m); closeModal(); openNotes(); closeModal(); openHistory(); });
  assert.strictEqual(await kept(), before, 'no save slot changed while playing');

  // leaving: everything about the guest is gone
  await page.click('#profChip');
  await page.waitForSelector('[data-act="guest-leave"]');
  await page.waitForTimeout(300);
  await shot('card');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  await shot('card-phone');
  await page.locator('[data-act="guest-leave"]').first().click();
  await page.waitForSelector('[data-act="guest"]');
  await page.waitForTimeout(300);
  await shot('login-phone');
  await page.setViewportSize({ width: 1366, height: 860 });
  assert.deepStrictEqual(await ev(() => [isGuest(), loggedIn(), sessionStorage.getItem('balloonDefense.guest'), (getId() || {}).name || null]), [false, false, null, own ? 'Rina' : null]);
  assert.strictEqual(await kept(), before, 'nor after leaving');

  await start();
  assert.strictEqual(await ev(() => PROFILE.pops), 0, 'a new guest starts fresh');
  await page.click('#profChip');
  await page.click('[data-act="guest-register"]');
  await page.waitForFunction(() => typeof UI !== 'undefined' && UI.modal === 'register');
  assert.deepStrictEqual(errors, []);
});
