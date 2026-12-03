// Writes sw.js: the service worker that keeps the whole game for offline play (npm run build runs this).
// The cache name holds a hash of every file, so any change makes a new version. No dependencies.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const walk = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? walk(d + '/' + e.name) : /^(desktop\.ini|thumbs\.db|\..*)$/i.test(e.name) ? [] : [d + '/' + e.name]);
const files = ['index.html', 'manifest.webmanifest', ...walk('css'), ...walk('js'), ...walk('assets')].sort();
const h = crypto.createHash('sha256');
for (const f of files) {
  const b = fs.readFileSync(path.join(ROOT, f));
  h.update(f).update(/\.png$/.test(f) ? b : b.toString('utf8').replace(/\r\n/g, '\n'));
}
fs.writeFileSync(path.join(ROOT, 'sw.js'), `// Made by tools/make-sw.js (npm run build). Don't edit.
const CACHE = 'balloon-defense-${h.digest('hex').slice(0, 12)}';
const FILES = ${JSON.stringify(files, null, 1)};
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('balloon-defense-') && k !== CACHE).map(k => caches.delete(k))))));
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const want = e.request.mode === 'navigate' ? 'index.html' : e.request;
  e.respondWith(caches.open(CACHE).then(c => c.match(want, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
`);
