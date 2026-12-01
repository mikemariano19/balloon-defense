'use strict';
// Browser test: Master control is a proper dialog, locks on every exit, names every field, and survives slow or failed saves.
const test = require('node:test');
const assert = require('node:assert');
const { openGame, unlockMaster } = require('./browser');

/** Presses Tab n times; returns how many times focus ended up outside the window. */
async function tabsOutside(page, n) {
  let out = 0;
  for (let i = 0; i < n; i++) {
    await page.keyboard.press('Tab');
    if (!(await page.evaluate(() => { const c = document.getElementById('modalCard'); return c.contains(document.activeElement) && document.activeElement !== c; }))) out++;
  }
  return out;
}
const unlabeled = page => page.evaluate(() => [...document.querySelectorAll('#modalCard input,#modalCard select')]
  .filter(e => e.offsetParent && !(e.labels && e.labels.length) && !e.getAttribute('aria-label')).length);
const title = page => page.evaluate(() => { const c = document.getElementById('modalCard'), id = c.getAttribute('aria-labelledby'); return id && document.getElementById(id).textContent; });

test('Master control: dialog, keyboard, labels and messages', async (t) => {
  const { page, ev, errors, close } = await openGame();
  t.after(close);
  await ev(() => { try { createProfile({ name: 'Rina' }); } catch (e) {} });

  await page.focus('[data-act="master"]');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#mpIn');
  await page.waitForTimeout(80);
  assert.deepStrictEqual(await ev(() => { const c = document.getElementById('modalCard'); return [c.getAttribute('role'), c.getAttribute('aria-modal')]; }), ['dialog', 'true']);
  assert.strictEqual(await title(page), 'Master control');
  assert.strictEqual(await ev(() => document.activeElement.id), 'mpIn', 'focus starts in the password field');

  await page.click('[data-act="master-unlock"]');
  await page.waitForTimeout(80);
  assert.deepStrictEqual(await ev(() => [mpErr.getAttribute('role'), mpErr.textContent]), ['alert', 'Use at least 4 characters'], 'an empty password is refused out loud');

  await page.fill('#mpIn', 'test1234'); await page.fill('#mp2In', 'test1234');
  await page.click('[data-act="master-unlock"]');
  await page.waitForSelector('[data-act="master-ws"]');
  await page.waitForTimeout(80);
  assert.deepStrictEqual(await ev(() => { const m = document.querySelector('#modalCard .mmsg'); return [m.getAttribute('role'), m.textContent]; }), ['status', 'Master password saved.']);
  assert.strictEqual(await tabsOutside(page, 40), 0, 'Tab never leaves the window');
  assert.ok(await ev(() => [...document.querySelectorAll('[data-act="master-delete"]')].every(b => /^Delete the account of /.test(b.getAttribute('aria-label')))));

  for (const [act, name, n] of [['master-wb', 'World Boss setup', 40], ['master-tw', 'Tower setup', 46], ['master-ws', 'World Boss schedule', 6]]) {
    await page.click(`[data-act="${act}"]`);
    await page.waitForTimeout(80);
    assert.strictEqual(await title(page), name, name + ': the dialog is named by the screen');
    assert.strictEqual(await unlabeled(page), 0, name + ': every field has a name');
    assert.ok(await ev(() => document.querySelectorAll('#modalCard input[aria-label],#modalCard select[aria-label]').length) >= n, name + ': labelled fields');
    assert.strictEqual(await tabsOutside(page, 30), 0, name + ': Tab stays inside');
    await page.click('[data-act="master-back"]');
  }
  assert.deepStrictEqual(errors, [], 'no errors in the page');
});

test('Master control: a failed save says so; a late save does not reopen it; Escape locks it', async (t) => {
  const { page, ev, errors, close } = await openGame();
  t.after(close);
  await unlockMaster(page);

  // a save that fails: the message says so and the button works again
  await page.click('[data-act="master-tw"]'); await page.waitForTimeout(50);
  await page.fill('[data-tw][data-f="cost"]', '5');
  await page.click('[data-act="master-twsave"]'); await page.waitForTimeout(80);
  assert.match(await ev(() => twErr.textContent), /place cost must be 10% to 1000%/);
  await page.fill('[data-tw][data-f="cost"]', '100');
  await ev(() => { window._save = Share.saveAdmin; Share.saveAdmin = () => Promise.reject(new Error('offline')); });
  await page.click('[data-act="master-twsave"]'); await page.waitForTimeout(150);
  assert.match(await ev(() => twErr.textContent), /^Couldn't save: the shared folder didn't answer/);
  assert.strictEqual(await ev(() => document.querySelector('[data-act="master-twsave"]').disabled), false);
  await ev(() => { Share.saveAdmin = window._save; });
  await page.click('[data-act="master-back"]');

  // a slow save that finishes after Escape must not bring Master control back
  await page.click('[data-act="master-ws"]'); await page.waitForTimeout(50);
  await ev(() => { Share.saveAdmin = x => new Promise(r => setTimeout(() => r(window._save.call(Share, x)), 400)); });
  await page.click('[data-act="master-wssave"]');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
  await ev(() => { Share.saveAdmin = window._save; });
  assert.deepStrictEqual(await ev(() => [UI.masterOk, UI.modal === 'master']), [false, false], 'closed and locked (signed out, so the sign-in window shows)');

  // Escape locks: the password is asked again; a wrong one selects the field for a retry
  await ev(() => openMaster()); await page.waitForSelector('#mpIn');
  await page.fill('#mpIn', 'nope'); await page.keyboard.press('Enter'); await page.waitForTimeout(80);
  assert.deepStrictEqual(await ev(() => [mpErr.textContent, document.activeElement.id, document.activeElement.selectionEnd]), ['Wrong master password', 'mpIn', 4]);
  await page.fill('#mpIn', 'test1234'); await page.keyboard.press('Enter');
  await page.waitForSelector('[data-act="master-ws"]');
  await page.keyboard.press('Escape'); await page.waitForTimeout(80);
  assert.strictEqual(await ev(() => UI.masterOk), false, 'Escape locks Master control');
  await ev(() => openMaster()); await page.waitForTimeout(50);
  assert.ok(await ev(() => !!document.querySelector('#mpIn')), 'it asks for the password again');
  await page.keyboard.press('Escape');

  // any window: focus goes back to what opened it
  // (signed out, the sign-in window is open: take it away first, so this window is the first one opened)
  await ev(() => { UI.modal = null; document.getElementById('modal').classList.remove('on'); });
  await ev(() => { const b = document.createElement('button'); b.id = 'opener'; b.textContent = 'x'; b.style.cssText = 'position:fixed;top:0;left:0;z-index:99';
    document.body.classList.remove('locked'); document.body.appendChild(b); b.focus(); openModal('test', '<h2>Test</h2><button>One</button>'); });
  await page.waitForTimeout(50);
  assert.ok(await ev(() => document.getElementById('modalCard').contains(document.activeElement)), 'the window takes focus');
  await ev(() => closeModal());
  assert.strictEqual(await ev(() => document.activeElement.id), 'opener', 'and gives it back');
  assert.deepStrictEqual(errors, [], 'no errors in the page');
});
