const CACHE_NAME = 'swiftos-v2.14.2';
const MAP_CACHE_NAME = 'swiftos-map-tiles-v2';

const LOCAL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png?v=4',
  './icons/icon-512.png?v=4',
  './suzuki_swift.glb',
  './css/styles.css',
  './js/state.js',
  './js/scene3d.js',
  './js/map.js',
  './js/sensors.js',
  './js/obd.js',
  './js/ui.js',
  './js/app.js'
];

const EXTERNAL_ASSETS = [
  'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js',
  'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js',
  'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/objects/Reflector.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(LOCAL_ASSETS);
      for (const url of EXTERNAL_ASSETS) {
        try {
          const response = await fetch(url, { mode: 'cors' });
          if (response.ok) {
            await cache.put(url, response);
          }
        } catch (err) {
          console.warn('[SwiftOS SW] Could not precache external asset:', url);
        }
      }
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        // Keep persistent offline map tiles across SwiftOS app updates!
        keys
          .filter((k) => k !== CACHE_NAME && k !== MAP_CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Offline Map Tiles (Esri World Dark Gray Base — 100% free, zero API key): Cache-First, persistent across updates
  if (url.hostname.endsWith('arcgisonline.com')) {
    event.respondWith(
      caches.open(MAP_CACHE_NAME).then((cache) =>
        cache.match(event.request).then((cached) => {
          if (cached) return cached;
          return fetch(event.request).then((response) => {
            if (response && response.ok) {
              cache.put(event.request, response.clone());
            }
            return response;
          });
        })
      )
    );
    return;
  }
  const isHeavyImmutable =
    url.pathname.endsWith('.glb') ||
    url.hostname.includes('cdn.jsdelivr.net') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.png');

  if (isHeavyImmutable) {
    // Heavy 3D model & Three.js library: Cache-First (instant load, 100% offline!)
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          if (response && response.ok && (response.type === 'basic' || response.type === 'cors')) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        });
      })
    );
    return;
  }

  // App code (HTML, CSS, JS): Network-First when online (instant updates with F5!), Cache fallback offline!
  event.respondWith(
    fetch(event.request, { cache: 'no-cache' })
      .then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
  );
});
