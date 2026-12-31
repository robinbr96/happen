// Erst Netz, dann Cache: Updates sind sofort da, offline läuft die App trotzdem.
const CACHE = 'happen-v3';
// Texterkennung: groß und unveränderlich, daher eigener Speicher und Cache zuerst
const OCR = 'happen-ocr-7.0.0';
const FILES = ['./', 'index.html', 'style.css', 'foods.js', 'scanner.js', 'ocr.js', 'app.js', 'manifest.webmanifest', 'icons/icon-180.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== OCR).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (new URL(e.request.url).pathname.includes('/ocr/')) {
    e.respondWith(caches.open(OCR).then(async c => {
      const hit = await c.match(e.request.url); if (hit) return hit;
      const r = await fetch(e.request.url, { cache: 'no-cache' }); if (r.ok) await c.put(e.request.url, r.clone());
      return r;
    }));
    return;
  }
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
