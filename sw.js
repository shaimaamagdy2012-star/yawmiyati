const CACHE_NAME = 'yawmiyati-v3.0.1';
const BG_CACHE_NAME = 'yawmiyati-daily-bg-v1';

const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/fonts.css',
  './css/styles.css',
  './css/warm-glass.css',
  './js/db.js',
  './js/store.js',
  './js/backgrounds.js',
  './js/notifications.js',
  './js/analytics.js',
  './js/charts.js',
  './js/ui.js',
  './js/app.js',
  './assets/logo.png',
  './assets/logo.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png',
  './assets/sounds/tone_calm.wav',
  './assets/sounds/tone_drop.wav',
  './assets/sounds/tone_chime.wav',
  './assets/sounds/tone_harp.wav',
  './assets/fonts/tajawal-400-arabic.woff2',
  './assets/fonts/tajawal-400-latin.woff2',
  './assets/fonts/tajawal-500-arabic.woff2',
  './assets/fonts/tajawal-500-latin.woff2',
  './assets/fonts/tajawal-700-arabic.woff2',
  './assets/fonts/tajawal-700-latin.woff2',
  './assets/fonts/tajawal-800-arabic.woff2',
  './assets/fonts/tajawal-800-latin.woff2',
  './assets/fonts/tajawal-900-arabic.woff2',
  './assets/fonts/tajawal-900-latin.woff2',
  './assets/backgrounds/bg-01.jpg',
  './assets/backgrounds/bg-02.jpg',
  './assets/backgrounds/bg-03.jpg',
  './assets/backgrounds/bg-04.jpg',
  './assets/backgrounds/bg-05.jpg',
  './assets/backgrounds/bg-06.jpg',
  './assets/backgrounds/bg-07.jpg',
  './assets/backgrounds/bg-08.jpg',
  './assets/backgrounds/bg-09.jpg',
  './assets/backgrounds/bg-10.jpg',
  './assets/backgrounds/bg-11.jpg',
  './assets/backgrounds/bg-12.jpg',
  './assets/backgrounds/bg-13.jpg',
  './assets/backgrounds/bg-14.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        ASSETS_TO_CACHE.map((url) => cache.add(url).catch(() => null))
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== BG_CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

// Network-first strategy with offline cache fallback so updates apply immediately online
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;

  let networkReq = event.request;
  try {
    networkReq = new Request(event.request, { cache: 'no-cache' });
  } catch (e) {
    networkReq = event.request;
  }

  event.respondWith(
    fetch(networkReq)
      .then((response) => {
        if (response && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => {
        if (cached) return cached;
        if (event.request.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      }))
  );
});
