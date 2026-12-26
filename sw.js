/* LS Arcade service worker: keeps the app usable offline and makes it installable. */
const VERSION = 'nexus-v2';
const APP = 'ls-app'; // the site itself: the page fills this one, because only it knows when a copy is whole (keepSite in src/js-season.js)
const SHELL = ['/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => ![VERSION, APP, 'ls-ai'].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;                       // never touch other sites
  if (url.pathname.startsWith('/api/') || url.pathname === '/events') return; // live data stays live
  if (url.pathname.startsWith('/oss/') || url.pathname.startsWith('/arena') || url.pathname.startsWith('/nimbus') || url.pathname.startsWith('/undercut') || url.pathname.startsWith('/nighttrain') || url.pathname.endsWith('.gguf')) return; // games load straight from the server
  // The AI page: newest from the network, or the copy ai/web/ai.js saved when the AI was downloaded. Its engine has the version in its name, so the copy is used first.
  if (url.pathname === '/ai' || url.pathname.startsWith('/ai/')) {
    e.respondWith(caches.open('ls-ai').then(async c => {
      const hit = await c.match(url.pathname === '/ai' ? '/ai/' : url.pathname);
      if (hit && url.pathname.startsWith('/ai/wllama-')) return hit;
      try {
        const res = await fetch(req);
        if (res.ok && hit) await c.put(url.pathname, res.clone());
        return res;
      } catch (err) { if (hit) return hit; throw err; }
    }));
    return;
  }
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
  // The site's own files have a fingerprint in their name, so a kept one is never out of date.
  if (url.pathname.startsWith('/app/')) { e.respondWith(caches.open(APP).then(c => c.match(url.pathname)).catch(() => null).then(hit => hit || fetch(req))); return; } // the site must open even if the browser's storage is broken
  // The page: always the network first so updates show up, and the kept copy without a connection.
  if (req.mode === 'navigate') { e.respondWith(fetch(req).catch(async err => { const hit = await (await caches.open(APP)).match('/'); if (hit) return hit; throw err; })); return; }
  if (url.pathname === '/manifest.webmanifest') e.respondWith(fetch(req).catch(() => caches.match(req)));
});
