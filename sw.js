/* LS Arcade service worker: keeps the app usable offline and makes it installable. */
const VERSION = 'nexus-v1';
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;                       // never touch other sites
  if (url.pathname.startsWith('/api/') || url.pathname === '/events') return; // live data stays live
  if (url.pathname.startsWith('/oss/') || url.pathname.startsWith('/arena') || url.pathname.startsWith('/nimbus') || url.pathname.startsWith('/undercut')) return; // games load straight from the server
  // Flags and icons rarely change: serve from the cache, fill it on first use.
  if (url.pathname.startsWith('/flags/') || url.pathname.startsWith('/icons/')) {
    e.respondWith(caches.open(VERSION).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }
  // The page itself: always try the network first so updates show up, fall back to the saved copy offline.
  if (req.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html' || url.pathname === '/manifest.webmanifest') {
    e.respondWith(fetch(req).then(res => {
      if (res.ok) caches.open(VERSION).then(c => c.put(url.pathname === '/index.html' || req.mode === 'navigate' ? '/' : req, res.clone()));
      return res;
    }).catch(() => caches.match(req.mode === 'navigate' ? '/' : req).then(r => r || caches.match('/'))));
  }
});
