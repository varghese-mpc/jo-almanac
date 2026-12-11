/* Service worker: cache-first app shell (instant load), refreshed in the background; new VERSION = new worker. */
const VERSION = 'v19-push';
const SHELL = [
  './', './index.html', './css/style.css', './manifest.webmanifest',
  './icon.svg', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png',
  "./js/app.js",
  "./js/camera.js",
  "./js/config.js",
  "./js/db.js",
  "./js/deck.js",
  "./js/forecast.js",
  "./js/push.js",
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
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== 'almanac-media').map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const SWR_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'];

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.endsWith('.supabase.co') || url.hostname.endsWith('.supabase.in')) {
    // Private images come as signed URLs with a fresh token each time; cache them by file path
    // (on this device only) so the book and photos open instantly after the first view.
    if (!url.pathname.includes('/storage/v1/object/sign/')) return;
    const key = url.origin + url.pathname;
    e.respondWith(caches.open('almanac-media').then(async (c) => {
      const hit = await c.match(key);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok) c.put(key, r.clone());
      return r;
    }));
    return;
  }

  if (url.origin !== location.origin) {
    if (!SWR_HOSTS.includes(url.hostname)) return;
    e.respondWith(caches.open(VERSION).then(async (c) => {
      const hit = await c.match(req);
      const net = fetch(req).then((r) => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }

  // Cache-first for the app's own files: instant start. A fresh copy is fetched in the
  // background; each deploy bumps VERSION, which installs a new worker and the page reloads once.
  const key = req.mode === 'navigate' ? './index.html' : req;
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const hit = await c.match(key, { ignoreSearch: req.mode === 'navigate' });
    const net = fetch(req, { cache: 'no-cache' }).then((r) => { if (r.ok) c.put(key, r.clone()); return r; });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net.catch(() => caches.match('./index.html'));
  }));
});

// ---- Web Push ----
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  e.waitUntil((async () => {
    await self.registration.showNotification(d.title || 'Our Almanac', {
      body: d.body || '', icon: './icon-192.png', badge: './icon-192.png',
      tag: d.tag || 'almanac', renotify: true, data: { url: d.url || '#/today' },
    });
    try { if (self.navigator.setAppBadge) await self.navigator.setAppBadge(1); } catch {}
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '#/today';
  e.waitUntil((async () => {
    try { if (self.navigator.clearAppBadge) await self.navigator.clearAppBadge(); } catch {}
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (c.url.startsWith(self.registration.scope)) {
        try { await c.focus(); } catch {}
        try { await c.navigate(new URL(url, self.registration.scope).href); } catch { c.postMessage({ hash: url }); }
        return;
      }
    }
    await self.clients.openWindow('./' + url);
  })());
});
