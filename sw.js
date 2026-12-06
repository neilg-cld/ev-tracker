// Network first, cache as fallback, so the app opens offline but never runs a stale build when online.
const CACHE = 'ev-shell-v15';
const SHELL = ['./', './index.html', './js/metrics.js', './js/store.js', './js/reader.js', './js/app.js', './css/app.css', './vendor/fonts/saira-semi-condensed-latin-400-normal.woff2', './vendor/fonts/saira-semi-condensed-latin-500-normal.woff2', './vendor/fonts/saira-semi-condensed-latin-600-normal.woff2', './vendor/fonts/saira-semi-condensed-latin-700-normal.woff2', './vendor/chart.umd.min.js', './manifest.webmanifest', './icon-192.png'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {})); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html'))));
});
