/* Rilievo Misure — service worker: rende l'app utilizzabile offline.
   Aumentare VERSIONE a ogni aggiornamento dei file per forzare il ricaricamento. */
const VERSIONE = 'rilievo-ellesse-v1';
const FILE = [
  './',
  './index.html',
  './app.css',
  './app.js',
  './vendor/jspdf.umd.min.js',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSIONE).then(c => c.addAll(FILE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== VERSIONE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Prima la rete (cosi' gli aggiornamenti arrivano subito), la copia in cache
// serve solo quando il telefono e' senza connessione.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(VERSIONE).then(async cache => {
      try {
        const res = await fetch(req);
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      } catch (err) {
        const hit = await cache.match(req, { ignoreSearch: true });
        return hit || new Response('Non disponibile offline', { status: 503 });
      }
    })
  );
});
