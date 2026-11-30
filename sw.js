/* OwlCrest Source Check — service worker (offline copy). (c) 2026 Jon Resendes. All rights reserved.
   BUMP THE VERSION every time you upload changed files, as with Summitide. */
const VERSION = 'source-check-v5';
const FILES = ['./', './index.html', './styles.css', './config.js', './cite.js', './engine.js', './app.js', './manifest.json', './crest.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (e) => {
  // Cache each file on its own, so one missing file cannot break the install.
  e.waitUntil(caches.open(VERSION).then((c) => Promise.all(FILES.map((f) => c.add(new Request(f, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first, saved copy when offline. Only this site's own files are handled; the page reader is never cached.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html'))));
});
