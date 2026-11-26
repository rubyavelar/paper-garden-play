// Paper Garden service worker: cache the game after the first successful visit so it opens offline.
const CACHE = 'paper-garden-v3';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const c = await caches.open(CACHE);
      await c.addAll(CORE);
      // Also precache the hashed JS/CSS that index.html points at, so the very first visit is enough.
      const html = await (await fetch('./index.html', { cache: 'no-store' })).text();
      const assets = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);
      await c.addAll(assets);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// Network first for pages (so updates arrive), cache first for hashed assets; everything fetched is cached.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const isPage = req.mode === 'navigate';
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (!isPage) {
        const hit = await cache.match(req, { ignoreVary: true, ignoreSearch: true });
        if (hit) return hit;
      }
      try {
        const res = await fetch(req);
        if (res.ok) cache.put(isPage ? './index.html' : req, res.clone());
        return res;
      } catch {
        return (await cache.match(isPage ? './index.html' : req, { ignoreVary: true })) || (isPage ? await cache.match('./', { ignoreVary: true }) : undefined) || Response.error();
      }
    })(),
  );
});
