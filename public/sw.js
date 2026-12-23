const VERSION = 'text-capture-shell-v3';
const BASE = new URL(self.registration.scope);
const SHELL = ['','index.html','manifest.webmanifest','icon.svg'].map(path => new URL(path, BASE).href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll(SHELL);
    // Precache the Vite-built JS and CSS referenced by the production HTML.
    const response = await cache.match(new URL('index.html', BASE).href);
    if (response) {
      const html = await response.text();
      const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)]
        .map(match => new URL(match[1], BASE).href)
        .filter(url => new URL(url).origin === self.location.origin);
      await Promise.allSettled(assets.map(url => cache.add(url)));
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith('text-capture-shell-') && key !== VERSION).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok && ['script','style','document','image','font'].includes(request.destination)) {
      const copy = response.clone();
      caches.open(VERSION).then(cache => cache.put(request, copy));
    }
    return response;
  }).catch(() => caches.match(new URL('index.html', BASE)))));
});