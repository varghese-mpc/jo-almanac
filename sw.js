/* Service worker: network-first for the app's own files (always fresh), cache as offline fallback. */
const VERSION = 'v17-icons';
const SHELL = [
  './', './index.html', './css/style.css', './manifest.webmanifest',
  './icon.svg', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png',
  "./js/app.js",
  "./js/camera.js",
  "./js/config.js",
  "./js/db.js",
  "./js/deck.js",
  "./js/forecast.js",
  "./js/sparkle.js",
  "./js/tour.js",
  "./js/ui.js",
  "./js/views/book.js",
  "./js/views/find.js",
  "./js/views/firsts.js",
  "./js/views/import.js",
  "./js/views/lexicon.js",
  "./js/views/moments.js",
  "./js/views/notes.js",
  "./js/views/permissions.js",
  "./js/views/records.js",
  "./js/views/us.js",
  "./js/views/gift.js",
  "./js/views/today.js",
  "./js/views/treasure.js",
  "./js/whatsapp.js",
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => Promise.allSettled(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' }))))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const SWR_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'];

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.endsWith('.supabase.co') || url.hostname.endsWith('.supabase.in')) return;

  if (url.origin !== location.origin) {
    if (!SWR_HOSTS.includes(url.hostname)) return;
    e.respondWith(caches.open(VERSION).then(async (c) => {
      const hit = await c.match(req);
      const net = fetch(req).then((r) => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then((r) => {
      const copy = r.clone(); caches.open(VERSION).then((c) => c.put('./index.html', copy)); return r;
    }).catch(() => caches.match('./index.html').then((r) => r || caches.match('./'))));
    return;
  }

  e.respondWith(fetch(req, { cache: 'no-cache' }).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
    return r;
  }).catch(() => caches.match(req)));
});
