// Shared setup for the browser tests (npm run test:ui): serves the game on a local port and opens it in the
// Chrome installed on this PC, in a throwaway profile, so nothing touches real player data.
'use strict';
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('playwright-core');

const ROOT = path.join(__dirname, '..', '..');
const PORT = 8100 + Math.floor(Math.random() * 800);
const URL = 'http://localhost:' + PORT + '/';

/** Starts tools/serve.js; resolves once it is listening. */
function startServer() {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [path.join(ROOT, 'tools', 'serve.js'), String(PORT)], { stdio: ['ignore', 'pipe', 'pipe'] });
    const fail = setTimeout(() => reject(new Error('the game server did not start')), 10000);
    p.stdout.on('data', d => { if (/localhost/.test(String(d))) { clearTimeout(fail); resolve(p); } });
    p.stderr.on('data', d => { clearTimeout(fail); reject(new Error(String(d))); });
  });
}

/**
 * Opens the game. Returns { page, ev, errors, close }. `ev(fn, arg)` runs fn in the page.
 * opts: { width, height, now } — `now` (ms) fixes the World Boss clock (wbNow) once the page has loaded.
 */
async function openGame(opts = {}) {
  const server = await startServer();
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
  }
  catch (e) {
    server.kill();
    throw new Error('Chrome was not found. The browser tests use the Chrome installed on this PC. ' + e.message.split('\n')[0]);
  }
  const ctx = await browser.newContext({ viewport: { width: opts.width || 1280, height: opts.height || 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('page error: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForSelector('[data-act="master"]', { timeout: 20000 });
  if (opts.now) await page.evaluate(t => { window.wbNow = () => t; }, opts.now);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const close = async () => { await browser.close(); server.kill(); };
  return { page, ev, errors, close, URL };
}

/** Opens Master control and sets (first time in this throwaway profile) the master password. */
async function unlockMaster(page, pw = 'test1234') {
  await page.click('[data-act="master"]');
  await page.waitForSelector('#mpIn');
  await page.fill('#mpIn', pw);
  if (await page.$('#mp2In')) await page.fill('#mp2In', pw);
  await page.click('[data-act="master-unlock"]');
  await page.waitForSelector('[data-act="master-ws"]');
}

module.exports = { openGame, unlockMaster };
