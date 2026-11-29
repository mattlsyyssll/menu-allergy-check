// Service worker: keeps the app itself on the device so it opens with no network.
// It handles only same-origin GET requests for this site's own files. It never touches a request to another
// origin (Firebase AI Logic, App Check, reCAPTCHA), so the cloud step is never cached, replayed or answered here.
const CACHE = 'menu-check-shell-v3'; // v3 (2026-11-28): files without a content hash in their name (/ocr/*, icons, recorded photos) are fetched from the network first, so a new deploy is never hidden behind an old copy; only /assets/* (hashed names) are served from the cache first.
const SHELL = ['/', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/recorded/m56-menu.jpg', '/recorded/r12-menu.jpg'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(SHELL.map((u) => cache.add(u).catch(() => undefined)));
    // The page's own script and style files have hashed names: read them from the page and keep them too.
    try {
      const html = await (await fetch('/', { cache: 'reload' })).text();
      const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
      await Promise.all(assets.map((u) => cache.add(u).catch(() => undefined)));
    } catch { /* offline during install: the next visit tries again */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // cloud calls and other sites: not ours
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        const copy = res.clone();
        (await caches.open(CACHE)).put('/', copy).catch(() => undefined);
        return res;
      } catch {
        return (await caches.match('/')) || Response.error();
      }
    })());
    return;
  }
  const hashed = url.pathname.startsWith('/assets/');
  event.respondWith((async () => {
    if (hashed) {
      const hit = await caches.match(req);
      if (hit) return hit;
    }
    try {
      const res = await fetch(req, hashed ? undefined : { cache: 'no-cache' });
      if (res.ok) (await caches.open(CACHE)).put(req, res.clone()).catch(() => undefined);
      return res;
    } catch {
      return (await caches.match(req)) || Response.error();
    }
  })());
});
